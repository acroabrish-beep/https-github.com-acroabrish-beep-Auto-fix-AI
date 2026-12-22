import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  computeVitzTelemetryStep,
  type VitzCameraPreset,
  type VitzFaultMode,
  type VitzPartId,
  type VitzTelemetry,
} from './vitzData';

export interface VitzSceneCallbacks {
  onSelectPart: (partId: VitzPartId | null) => void;
  onHoverPart: (partId: VitzPartId | null) => void;
  onTelemetry: (telemetry: VitzTelemetry) => void;
}

export interface VitzSceneState {
  engineRunning: boolean;
  hoodOpen: boolean;
  throttlePct: number;
  faultMode: VitzFaultMode;
  selectedPartId: VitzPartId | null;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _highlightColor = new THREE.Color(0x38bdf8);
const _faultColor = new THREE.Color(0xf59e0b);
const _criticalColor = new THREE.Color(0xef4444);
const _zeroColor = new THREE.Color(0x000000);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export class VitzSimulationScene {
  private container: HTMLElement;
  private callbacks: VitzSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private resizeObserver: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private state: VitzSceneState = {
    engineRunning: false,
    hoodOpen: true,
    throttlePct: 0,
    faultMode: 'healthy',
    selectedPartId: null,
  };

  private currentRpm = 0;
  private coolantTempC = 28.0;
  private lastTelemetryEmit = 0;
  private hoveredPartId: VitzPartId | null = null;
  private cameraTransitionActive = false;

  private hoodPivot!: THREE.Group;
  private engineGroup!: THREE.Group;
  private fanGroup!: THREE.Group;
  private altPulley!: THREE.Mesh;
  private crankPulley!: THREE.Mesh;
  private headlightMat!: THREE.MeshStandardMaterial;
  private drlMat!: THREE.MeshStandardMaterial;
  private taillightMat!: THREE.MeshStandardMaterial;
  private coil2Mat!: THREE.MeshStandardMaterial;
  private coolantMat!: THREE.MeshPhysicalMaterial;

  private clickables: THREE.Object3D[] = [];
  private partHighlightMeshes = new Map<VitzPartId, THREE.MeshStandardMaterial[]>();
  private disposableTextures: THREE.Texture[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];

  constructor(container: HTMLElement, callbacks: VitzSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f141d);
    this.scene.fog = new THREE.Fog(0x0f141d, 9, 26);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 60);
    this.camera.position.set(3.1, 2.05, 3.65);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      throw new Error('WEBGL_UNAVAILABLE');
    }
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 1.15;
    this.controls.maxDistance = 9.5;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.target.set(0, 0.68, 0.25);
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });

    this.setupLighting();
    this.buildWorkshopFloor();
    this.buildToyotaVitz();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.emitTelemetryNow(0);
    this.startLoop();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMaterials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.disposableTextures.push(t);
    return t;
  }

  private registerClickable(mesh: THREE.Mesh, partId: VitzPartId) {
    mesh.userData.partId = partId;
    this.clickables.push(mesh);
    const mat = mesh.material;
    if (mat instanceof THREE.MeshStandardMaterial) {
      const list = this.partHighlightMeshes.get(partId) || [];
      if (!list.includes(mat)) list.push(mat);
      this.partHighlightMeshes.set(partId, list);
    }
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xcce4ff, 0x1e293b, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 2.0);
    key.position.set(4.5, 7.2, 5.0);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -3.8;
    key.shadow.camera.right = 3.8;
    key.shadow.camera.top = 3.8;
    key.shadow.camera.bottom = -3.8;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 18;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.9);
    rim.position.set(-4.2, 4.0, -4.6);
    this.scene.add(rim);

    const bayLight = new THREE.PointLight(0xe0f2fe, 1.8, 5.2);
    bayLight.position.set(0, 2.1, 1.55);
    this.scene.add(bayLight);
  }

  private buildWorkshopFloor() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const floorTex = this.trackTex(
      makeCanvasTexture(
        512,
        512,
        (ctx, w, h) => {
          ctx.fillStyle = '#18202c';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(148,163,184,0.08)';
          ctx.lineWidth = 2;
          for (let i = 0; i <= w; i += 64) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(w, i);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(56,189,248,0.14)';
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, w - 2, h - 2);
        },
        maxAniso,
        true
      )
    );
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(9, 9);

    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.78,
        metalness: 0.08,
      })
    );
    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(24, 24)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const shadowTex = this.trackTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          const g = ctx.createRadialGradient(w / 2, h / 2, 16, w / 2, h / 2, w / 2);
          g.addColorStop(0, 'rgba(0,0,0,0.68)');
          g.addColorStop(0.58, 'rgba(0,0,0,0.28)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        },
        maxAniso,
        true
      )
    );
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const contactShadow = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(2.55, 4.95)),
      shadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.008;
    this.scene.add(contactShadow);

    // Subtle yellow safety bay border
    const borderMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.65,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const lineGeoH = this.trackGeo(new THREE.PlaneGeometry(2.8, 0.045));
    const lineGeoV = this.trackGeo(new THREE.PlaneGeometry(0.045, 5.1));
    const front = new THREE.Mesh(lineGeoH, borderMat);
    front.rotation.x = -Math.PI / 2;
    front.position.set(0, 0.012, 2.55);
    const back = front.clone();
    back.position.z = -2.55;
    const left = new THREE.Mesh(lineGeoV, borderMat);
    left.rotation.x = -Math.PI / 2;
    left.position.set(-1.4, 0.012, 0);
    const right = left.clone();
    right.position.x = 1.4;
    this.scene.add(front, back, left, right);
  }

  private buildToyotaVitz() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const car = new THREE.Group();
    this.scene.add(car);

    // Shared PBR Materials
    const pearlPaint = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6edf5,
        metalness: 0.25,
        roughness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    const darkTrim = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161b24,
        metalness: 0.2,
        roughness: 0.62,
      })
    );
    const metalBayMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.55,
        roughness: 0.48,
      })
    );
    const alloyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbac7d6,
        metalness: 0.85,
        roughness: 0.24,
      })
    );
    const chromeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.96,
        roughness: 0.12,
      })
    );
    const glassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b1622,
        metalness: 0.1,
        roughness: 0.06,
        transparent: true,
        opacity: this.isSoftwareGl ? 0.55 : 0.72,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const tireMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x11151c,
        roughness: 0.88,
        metalness: 0.05,
      })
    );
    const rotorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8b95a3,
        metalness: 0.86,
        roughness: 0.36,
      })
    );
    const caliperMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc2332a,
        metalness: 0.35,
        roughness: 0.35,
      })
    );
    const copperMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb87333,
        metalness: 0.85,
        roughness: 0.3,
      })
    );
    const hoseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x171a20,
        roughness: 0.82,
        metalness: 0.08,
      })
    );
    const interiorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x202733,
        roughness: 0.85,
        metalness: 0.05,
      })
    );

    this.headlightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xfff3d6,
        emissiveIntensity: 0.25,
        roughness: 0.18,
      })
    );
    this.drlMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      })
    );
    this.taillightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xef4444,
        emissiveIntensity: 0.3,
        roughness: 0.2,
      })
    );

    // 1. Sculpted Toyota Vitz (XP130) Hatchback Profile (rear/cabin/fenders, open front engine bay)
    const bodyWidth = 1.66;
    const underPan = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(bodyWidth - 0.14, 0.12, 3.68)),
      darkTrim
    );
    underPan.position.set(0, 0.24, -0.02);
    underPan.castShadow = true;
    underPan.receiveShadow = true;
    car.add(underPan);

    // Rear + middle lower chassis (leaves z: 0.86 -> 1.84 hollow for real engine bay!)
    const rearBodyShape = new THREE.Shape();
    rearBodyShape.moveTo(-1.88, 0.28);
    rearBodyShape.lineTo(0.86, 0.28);
    rearBodyShape.lineTo(0.86, 0.84);
    rearBodyShape.lineTo(0.68, 0.90);
    rearBodyShape.lineTo(0.28, 1.44);
    rearBodyShape.quadraticCurveTo(-0.4, 1.54, -1.22, 1.48);
    rearBodyShape.quadraticCurveTo(-1.58, 1.42, -1.78, 0.94);
    rearBodyShape.lineTo(-1.90, 0.62);
    rearBodyShape.lineTo(-1.88, 0.28);

    const rearCabinGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(rearBodyShape, {
        depth: bodyWidth - 0.08,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.035,
        bevelSegments: 3,
      })
    );
    rearCabinGeo.translate(0, 0, -(bodyWidth - 0.08) / 2);
    rearCabinGeo.rotateY(Math.PI / 2);
    // Rotate maps Shape X -> -Z, so mirror Z to put cabin at negative Z (rear) and cowl at +0.86
    rearCabinGeo.scale(1, 1, -1);
    rearCabinGeo.computeVertexNormals();
    const rearCabinMesh = new THREE.Mesh(rearCabinGeo, pearlPaint);
    rearCabinMesh.castShadow = true;
    rearCabinMesh.receiveShadow = true;
    car.add(rearCabinMesh);

    // Sculpted front fenders (left & right walls around open engine bay)
    const fenderGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.50, 1.04));
    const leftFender = new THREE.Mesh(fenderGeo, pearlPaint);
    leftFender.position.set(-0.78, 0.58, 1.32);
    leftFender.castShadow = true;
    const rightFender = leftFender.clone();
    rightFender.position.x = 0.78;
    car.add(leftFender, rightFender);

    // Contoured front bumper & upper grille
    const frontBumper = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.68, 0.34, 0.22)),
      pearlPaint
    );
    frontBumper.position.set(0, 0.41, 1.86);
    frontBumper.castShadow = true;
    car.add(frontBumper);

    const lowerGrille = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.98, 0.16, 0.05)),
      darkTrim
    );
    lowerGrille.position.set(0, 0.36, 1.96);
    car.add(lowerGrille);

    const upperGrilleBar = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.84, 0.055, 0.05)),
      chromeMat
    );
    upperGrilleBar.position.set(0, 0.62, 1.94);
    car.add(upperGrilleBar);

    const radiatorSupport = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.48, 0.07, 0.14)),
      metalBayMat
    );
    radiatorSupport.position.set(0, 0.78, 1.82);
    car.add(radiatorSupport);

    // Rear bumper & diffuser
    const rearBumper = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.68, 0.26, 0.18)),
      pearlPaint
    );
    rearBumper.position.set(0, 0.39, -1.90);
    rearBumper.castShadow = true;
    car.add(rearBumper);

    const rearDiffuser = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.16, 0.10, 0.08)),
      darkTrim
    );
    rearDiffuser.position.set(0, 0.28, -1.97);
    car.add(rearDiffuser);

    // Rocker skirts
    const skirtGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.10, 2.05));
    const skirtL = new THREE.Mesh(skirtGeo, darkTrim);
    skirtL.position.set(-0.84, 0.27, 0.0);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.84;
    car.add(skirtL, skirtR);

    // Windshield, Rear Glass & Side Windows (with dark ceramic frit feel)
    const windshield = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.44, 0.72)),
      glassMat
    );
    windshield.position.set(0, 1.15, 0.52);
    windshield.rotation.x = -0.66;
    car.add(windshield);

    const rearGlass = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.32, 0.52)),
      glassMat
    );
    rearGlass.position.set(0, 1.16, -1.59);
    rearGlass.rotation.y = Math.PI;
    rearGlass.rotation.x = -0.45;
    car.add(rearGlass);

    // Side window strips
    const sideWinGeo = this.trackGeo(new THREE.PlaneGeometry(1.68, 0.38));
    const sideWinL = new THREE.Mesh(sideWinGeo, glassMat);
    sideWinL.position.set(-0.845, 1.14, -0.52);
    sideWinL.rotation.y = -Math.PI / 2;
    const sideWinR = sideWinL.clone();
    sideWinR.position.x = 0.845;
    sideWinR.rotation.y = Math.PI / 2;
    car.add(sideWinL, sideWinR);

    // Side B-pillar trim
    const pillarGeo = this.trackGeo(new THREE.BoxGeometry(0.02, 0.40, 0.09));
    const bPillarL = new THREE.Mesh(pillarGeo, darkTrim);
    bPillarL.position.set(-0.848, 1.14, -0.42);
    const bPillarR = bPillarL.clone();
    bPillarR.position.x = 0.848;
    car.add(bPillarL, bPillarR);

    // Rear Roof Spoiler & Antenna
    const spoiler = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.36, 0.055, 0.22)),
      pearlPaint
    );
    spoiler.position.set(0, 1.48, -1.48);
    spoiler.castShadow = true;
    car.add(spoiler);

    const antenna = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.008, 0.015, 0.24, 8)),
      darkTrim
    );
    antenna.position.set(0, 1.60, -1.16);
    antenna.rotation.x = -0.42;
    car.add(antenna);

    // Headlights (housing + projector + DRL + amber corner) & Taillights
    [-1, 1].forEach((side) => {
      const hlGroup = new THREE.Group();
      hlGroup.position.set(side * 0.61, 0.65, 1.88);
      const housing = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.36, 0.16, 0.12)),
        darkTrim
      );
      const lens = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.28, 0.10, 0.04)),
        this.headlightMat
      );
      lens.position.set(-side * 0.02, 0.01, 0.055);
      const drl = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.30, 0.024, 0.045)),
        this.drlMat
      );
      drl.position.set(0, -0.05, 0.056);
      hlGroup.add(housing, lens, drl);
      car.add(hlGroup);

      // Taillight
      const tl = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.22, 0.24, 0.08)),
        this.taillightMat
      );
      tl.position.set(side * 0.69, 0.78, -1.89);
      car.add(tl);

      // Side mirror
      const mirror = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.18, 0.11, 0.14)),
        pearlPaint
      );
      mirror.position.set(side * 0.90, 0.94, 0.56);
      mirror.castShadow = true;
      car.add(mirror);

      // Door handles
      const handleF = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.03, 0.035, 0.14)),
        chromeMat
      );
      handleF.position.set(side * 0.85, 0.82, 0.08);
      const handleR = handleF.clone();
      handleR.position.z = -0.82;
      car.add(handleF, handleR);
    });

    // Wipers
    const wiperGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.02, 0.02));
    const wiperL = new THREE.Mesh(wiperGeo, darkTrim);
    wiperL.position.set(-0.28, 0.91, 0.82);
    wiperL.rotation.z = -0.08;
    const wiperR = new THREE.Mesh(wiperGeo, darkTrim);
    wiperR.position.set(0.24, 0.91, 0.82);
    wiperR.rotation.z = -0.06;
    car.add(wiperL, wiperR);

    // Subtle Interior (Dash + Steering wheel + Seats)
    const dash = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.36, 0.28, 0.34)),
      interiorMat
    );
    dash.position.set(0, 0.82, 0.58);
    car.add(dash);

    const wheelRim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.15, 0.02, 10, 24)),
      darkTrim
    );
    wheelRim.position.set(-0.34, 0.96, 0.38);
    wheelRim.rotation.x = 0.45;
    car.add(wheelRim);

    // 2. ENGINE BAY FLOOR & FIREWALL
    const bayFloor = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.42, 0.10, 1.02)),
      metalBayMat
    );
    bayFloor.position.set(0, 0.40, 1.33);
    car.add(bayFloor);

    const firewall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.46, 0.52, 0.08)),
      metalBayMat
    );
    firewall.position.set(0, 0.62, 0.84);
    car.add(firewall);

    // Strut towers
    [-0.62, 0.62].forEach((x) => {
      const tower = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 16)),
        pearlPaint
      );
      tower.position.set(x, 0.64, 1.06);
      const cap = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12)),
        darkTrim
      );
      cap.position.set(x, 0.78, 1.06);
      car.add(tower, cap);
    });

    // 3. 1NR-FE 1.3L DUAL VVT-i ENGINE ASSEMBLY (animates subtle vibration!)
    this.engineGroup = new THREE.Group();
    this.engineGroup.position.set(-0.1, 0.64, 1.34);
    car.add(this.engineGroup);

    const engineBlockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9aa6b5,
        metalness: 0.78,
        roughness: 0.32,
      })
    );
    const engineBlock = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.64, 0.34, 0.44)),
      engineBlockMat
    );
    engineBlock.castShadow = true;
    this.registerClickable(engineBlock, 'engine_block');
    this.engineGroup.add(engineBlock);

    // Ribbed Valve Cover with procedural 1NR-FE 1.3L Dual VVT-i badge
    const vcTex = this.trackTex(
      makeCanvasTexture(
        512,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 4;
          for (let y = 24; y < h; y += 36) {
            ctx.beginPath();
            ctx.moveTo(16, y);
            ctx.lineTo(w - 16, y);
            ctx.stroke();
          }
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 42px sans-serif';
          ctx.fillText('TOYOTA 1NR-FE', 38, 108);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 28px monospace';
          ctx.fillText('1.3L DUAL VVT-i  •  HEALTHY', 38, 160);
        },
        maxAniso,
        true
      )
    );
    const valveCoverMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: vcTex,
        metalness: 0.48,
        roughness: 0.42,
      })
    );
    const valveCover = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.58, 0.11, 0.38)),
      valveCoverMat
    );
    valveCover.position.y = 0.21;
    valveCover.castShadow = true;
    this.registerClickable(valveCover, 'valve_cover');
    this.engineGroup.add(valveCover);

    // Yellow oil filler cap (clickable!)
    const oilCap = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 16)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35 }))
    );
    oilCap.position.set(-0.20, 0.28, -0.10);
    this.registerClickable(oilCap, 'oil_cap');
    this.engineGroup.add(oilCap);

    // Oil Level Dipstick (yellow ring handle, clickable!)
    const dipTube = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 8)),
      alloyMat
    );
    dipTube.position.set(0.18, 0.14, 0.24);
    const dipRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.028, 0.008, 8, 16)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 }))
    );
    dipRing.position.set(0.18, 0.29, 0.24);
    this.registerClickable(dipTube, 'oil_dipstick');
    this.registerClickable(dipRing, 'oil_dipstick');
    this.engineGroup.add(dipTube, dipRing);

    // Spin-On Oil Filter (orange canister below front of block, clickable!)
    const oilFilter = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.105, 16)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42, metalness: 0.18 }))
    );
    oilFilter.position.set(0.16, -0.22, 0.18);
    this.registerClickable(oilFilter, 'oil_filter');
    this.engineGroup.add(oilFilter);

    // Oil Pan Sump & Drain Plug (clickable under engine!)
    const oilPan = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.34)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.45 }))
    );
    oilPan.position.set(0, -0.29, 0.0);
    const drainPlug = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 6)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.25 }))
    );
    drainPlug.position.set(0, -0.36, 0.0);
    this.registerClickable(oilPan, 'oil_drain_plug');
    this.registerClickable(drainPlug, 'oil_drain_plug');
    this.engineGroup.add(oilPan, drainPlug);

    // 4 Ignition Coils (COP #1–#4)
    const coilBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.25 })
    );
    this.coil2Mat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.25 })
    );
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.065, 0.045, 0.085)),
        i === 1 ? this.coil2Mat : coilBaseMat
      );
      coil.position.set(-0.18 + i * 0.12, 0.285, 0.04);
      this.registerClickable(coil, 'ignition_coils');
      this.engineGroup.add(coil);
    }

    // Crank pulley (spinning)
    this.crankPulley = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 18)),
      darkTrim
    );
    this.crankPulley.rotation.z = Math.PI / 2;
    this.crankPulley.position.set(-0.34, -0.05, 0.04);
    this.engineGroup.add(this.crankPulley);

    // Alternator + spinning pulley
    const altMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa8b5c5, metalness: 0.85, roughness: 0.28 })
    );
    const alternator = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 18)),
      altMat
    );
    alternator.rotation.z = Math.PI / 2;
    alternator.position.set(-0.36, 0.04, 0.22);
    this.registerClickable(alternator, 'alternator');
    this.engineGroup.add(alternator);

    const altCopper = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 12)),
      copperMat
    );
    altCopper.rotation.z = Math.PI / 2;
    altCopper.position.copy(alternator.position);
    this.engineGroup.add(altCopper);

    this.altPulley = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 14)),
      alloyMat
    );
    this.altPulley.rotation.z = Math.PI / 2;
    this.altPulley.position.set(-0.44, 0.04, 0.22);
    this.engineGroup.add(this.altPulley);

    // 4. 12V Battery with crisp label texture
    const batTex = this.trackTex(
      makeCanvasTexture(
        256,
        128,
        (ctx, w, h) => {
          ctx.fillStyle = '#0c4a6e';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(0, 0, w, 26);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText('12V • 340 CCA', 26, 74);
          ctx.fillStyle = '#bae6fd';
          ctx.font = '18px monospace';
          ctx.fillText('MAINTENANCE FREE', 26, 106);
        },
        maxAniso,
        true
      )
    );
    const batteryMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: batTex,
        color: 0x38bdf8,
        roughness: 0.45,
        metalness: 0.18,
      })
    );
    const battery = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.24, 0.21, 0.20)),
      batteryMat
    );
    battery.position.set(0.47, 0.56, 1.16);
    battery.castShadow = true;
    this.registerClickable(battery, 'battery');
    car.add(battery);

    const posBoot = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.055, 0.04, 0.055)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }))
    );
    posBoot.position.set(0.40, 0.685, 1.22);
    const negPost = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.035, 12)),
      alloyMat
    );
    negPost.position.set(0.54, 0.68, 1.10);
    car.add(posBoot, negPost);

    // 5. Air Intake Box & MAF Sensor
    const airBoxMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.65,
        metalness: 0.15,
      })
    );
    const airBox = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.30, 0.18, 0.28)),
      airBoxMat
    );
    airBox.position.set(0.45, 0.60, 1.50);
    airBox.castShadow = true;
    this.registerClickable(airBox, 'air_box');
    car.add(airBox);

    // Intake hose connecting air box to engine
    const intakeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.31, 0.64, 1.48),
      new THREE.Vector3(0.18, 0.72, 1.54),
      new THREE.Vector3(0.06, 0.74, 1.44),
    ]);
    const intakePipe = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(intakeCurve, 16, 0.042, 10, false)),
      hoseMat
    );
    car.add(intakePipe);

    // 6. Aluminum Core Radiator & Animated Cooling Fan
    const radMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.85,
        roughness: 0.30,
      })
    );
    const radiator = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.06, 0.34, 0.07)),
      radMat
    );
    radiator.position.set(0, 0.58, 1.76);
    this.registerClickable(radiator, 'radiator');
    car.add(radiator);

    // Upper & lower radiator hoses
    const upperHoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.70, 1.72),
      new THREE.Vector3(-0.28, 0.73, 1.60),
      new THREE.Vector3(-0.22, 0.70, 1.48),
    ]);
    const upperHose = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(upperHoseCurve, 12, 0.024, 8, false)),
      hoseMat
    );
    const lowerHoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.30, 0.45, 1.72),
      new THREE.Vector3(0.24, 0.41, 1.58),
      new THREE.Vector3(0.12, 0.46, 1.46),
    ]);
    const lowerHose = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(lowerHoseCurve, 12, 0.024, 8, false)),
      hoseMat
    );
    car.add(upperHose, lowerHose);

    // Cooling fan blades (spins cleanly when engine running)
    this.fanGroup = new THREE.Group();
    this.fanGroup.position.set(0.0, 0.58, 1.70);
    const fanHub = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 14)),
      darkTrim
    );
    fanHub.rotation.x = Math.PI / 2;
    this.fanGroup.add(fanHub);
    const bladeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.38,
        metalness: 0.2,
      })
    );
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.13, 0.036, 0.012)),
        bladeMat
      );
      const a = (i / 6) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.088, Math.sin(a) * 0.088, 0);
      blade.rotation.z = a + 0.32;
      this.fanGroup.add(blade);
    }
    car.add(this.fanGroup);

    // 7. Coolant Expansion Reservoir (Toyota Super Long Life Pink)
    this.coolantMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf472b6,
        emissive: 0xdb2777,
        emissiveIntensity: 0.14,
        roughness: 0.22,
        transparent: true,
        opacity: 0.85,
      })
    );
    const coolantTank = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 16)),
      this.coolantMat
    );
    coolantTank.position.set(-0.49, 0.58, 1.56);
    this.registerClickable(coolantTank, 'coolant_reservoir');
    car.add(coolantTank);

    // 8. Brake Fluid Master Cylinder Reservoir
    const brakeTankMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.35,
        metalness: 0.08,
      })
    );
    const brakeTank = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.11, 0.10, 0.11)),
      brakeTankMat
    );
    brakeTank.position.set(0.32, 0.72, 0.96);
    this.registerClickable(brakeTank, 'brake_reservoir');
    car.add(brakeTank);

    // 9. Hinged Hood (Bonnet) smoothly damped open/close
    this.hoodPivot = new THREE.Group();
    this.hoodPivot.position.set(0, 0.84, 0.86);
    const hoodMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.58, 0.045, 0.98)),
      pearlPaint
    );
    hoodMesh.position.set(0, 0, 0.50);
    hoodMesh.rotation.x = 0.04;
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    this.hoodPivot.add(hoodMesh);
    this.hoodPivot.rotation.x = -Math.PI / 3.15;
    car.add(this.hoodPivot);

    // 10. 4 Composite Wheels & Disc Brake Assemblies
    const wheelDefs: Array<{ id: VitzPartId; pos: [number, number, number]; side: number }> = [
      { id: 'wheel_fl', pos: [-0.82, 0.31, 1.24], side: -1 },
      { id: 'wheel_fr', pos: [0.82, 0.31, 1.24], side: 1 },
      { id: 'wheel_rl', pos: [-0.82, 0.31, -1.24], side: -1 },
      { id: 'wheel_rr', pos: [0.82, 0.31, -1.24], side: 1 },
    ];
    for (const wd of wheelDefs) {
      const wGroup = new THREE.Group();
      wGroup.position.set(...wd.pos);

      const tire = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.21, 28)),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      this.registerClickable(tire, wd.id);
      wGroup.add(tire);

      const rim = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.20, 0.20, 0.218, 22)),
        alloyMat
      );
      rim.rotation.z = Math.PI / 2;
      this.registerClickable(rim, wd.id);
      wGroup.add(rim);

      // 8 alloy spokes
      for (let s = 0; s < 8; s++) {
        const spoke = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.02, 0.16, 0.032)),
          chromeMat
        );
        const a = (s / 8) * Math.PI * 2;
        spoke.position.set(wd.side * 0.105, Math.sin(a) * 0.095, Math.cos(a) * 0.095);
        spoke.rotation.x = -a;
        wGroup.add(spoke);
      }

      // Brake disc + caliper
      const rotor = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.032, 20)),
        rotorMat
      );
      rotor.rotation.z = Math.PI / 2;
      rotor.position.x = -wd.side * 0.02;
      wGroup.add(rotor);

      const caliper = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.06, 0.11, 0.075)),
        caliperMat
      );
      caliper.position.set(wd.side * 0.03, 0.06, 0.12);
      wGroup.add(caliper);

      car.add(wGroup);
    }
  }

  public setState(next: Partial<VitzSceneState>) {
    this.state = { ...this.state, ...next };
    this.applyHighlightColors();
    this.emitTelemetryNow(this.clock.getElapsedTime());
  }

  public resetCamera() {
    this.setCameraPreset('overview');
  }

  public setCameraPreset(preset: VitzCameraPreset) {
    if (preset === 'overview') {
      _camTargetPos.set(3.1, 2.05, 3.65);
      _camTargetLook.set(0, 0.68, 0.25);
    } else if (preset === 'engine_bay') {
      _camTargetPos.set(0.85, 1.85, 2.65);
      _camTargetLook.set(0, 0.64, 1.38);
    } else if (preset === 'underbody') {
      _camTargetPos.set(-1.75, 0.58, 2.45);
      _camTargetLook.set(0, 0.34, 1.28);
    } else if (preset === 'wheel') {
      _camTargetPos.set(-2.15, 0.85, 2.05);
      _camTargetLook.set(-0.78, 0.34, 1.24);
    } else {
      _camTargetPos.set(-2.05, 1.55, 0.55);
      _camTargetLook.set(0, 0.92, -0.1);
    }
    this.cameraTransitionActive = true;
  }

  private applyHighlightColors() {
    this.partHighlightMeshes.forEach((mats, partId) => {
      const isSelected = this.state.selectedPartId === partId;
      const isHovered = this.hoveredPartId === partId;
      let target = _zeroColor;
      let intensity = 0;

      if (isSelected) {
        target = _highlightColor;
        intensity = 0.42;
      } else if (isHovered) {
        target = _highlightColor;
        intensity = 0.2;
      } else if (this.state.faultMode === 'bad_ignition_coil' && partId === 'ignition_coils') {
        target = _criticalColor;
        intensity = 0.2;
      } else if (this.state.faultMode === 'overheating_thermostat' && partId === 'radiator') {
        target = _criticalColor;
        intensity = 0.28;
      } else if (this.state.faultMode === 'clogged_air_filter' && partId === 'air_box') {
        target = _faultColor;
        intensity = 0.26;
      } else if (this.state.faultMode === 'weak_battery' && partId === 'battery') {
        target = _faultColor;
        intensity = 0.26;
      }

      for (const m of mats) {
        if (m !== this.coolantMat) {
          m.emissive.copy(target);
          m.emissiveIntensity = intensity;
        }
      }
    });

    if (this.coil2Mat) {
      if (this.state.faultMode === 'bad_ignition_coil') {
        this.coil2Mat.emissive.copy(_criticalColor);
        this.coil2Mat.emissiveIntensity = 0.65;
      } else if (this.state.selectedPartId === 'ignition_coils') {
        this.coil2Mat.emissive.copy(_highlightColor);
        this.coil2Mat.emissiveIntensity = 0.42;
      } else {
        this.coil2Mat.emissive.copy(_zeroColor);
        this.coil2Mat.emissiveIntensity = 0;
      }
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  }

  private onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 60) return;
    this.lastHoverRaycast = now;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, false);
    const nextHover = (hits[0]?.object?.userData?.partId as VitzPartId | undefined) || null;
    if (nextHover !== this.hoveredPartId) {
      this.hoveredPartId = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      this.applyHighlightColors();
      this.callbacks.onHoverPart(nextHover);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, false);
    const partId = (hits[0]?.object?.userData?.partId as VitzPartId | undefined) || null;
    this.state.selectedPartId = partId;
    this.applyHighlightColors();
    this.callbacks.onSelectPart(partId);
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private emitTelemetryNow(elapsed: number) {
    const step = computeVitzTelemetryStep({
      engineRunning: this.state.engineRunning,
      throttlePct: this.state.throttlePct,
      faultMode: this.state.faultMode,
      currentRpm: this.currentRpm,
      coolantTempC: this.coolantTempC,
      deltaSec: 0.016,
      elapsedSec: elapsed,
    });
    this.callbacks.onTelemetry({
      rpm: step.rpm,
      coolantTempC: step.coolantTempC,
      batteryVoltageV: step.batteryVoltageV,
      shortFuelTrimPct: step.shortFuelTrimPct,
      mafGramsPerSec: step.mafGramsPerSec,
      dtcCode: step.dtcCode,
      coolingFanActive: step.coolingFanActive,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const delta = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      // Smooth hood damping
      const targetHoodAngle = this.state.hoodOpen ? -Math.PI / 3.15 : 0;
      this.hoodPivot.rotation.x = THREE.MathUtils.damp(
        this.hoodPivot.rotation.x,
        targetHoodAngle,
        7.5,
        delta
      );

      // Physics step
      const step = computeVitzTelemetryStep({
        engineRunning: this.state.engineRunning,
        throttlePct: this.state.throttlePct,
        faultMode: this.state.faultMode,
        currentRpm: this.currentRpm,
        coolantTempC: this.coolantTempC,
        deltaSec: delta,
        elapsedSec: elapsed,
      });
      this.currentRpm = step.nextRpm;
      this.coolantTempC = step.nextTempC;

      // Engine vibration, fan & pulleys
      if (this.state.engineRunning) {
        const misfireBoost = this.state.faultMode === 'bad_ignition_coil' ? 0.012 : 0;
        const vib = (this.currentRpm / 5500) * 0.008 + 0.0018 + misfireBoost;
        this.engineGroup.position.x = -0.1 + Math.sin(elapsed * 62) * vib;
        this.engineGroup.position.y = 0.64 + Math.cos(elapsed * 54) * vib;

        const beltSpeed = (this.currentRpm / 750) * 8.0;
        this.crankPulley.rotation.x += delta * beltSpeed;
        this.altPulley.rotation.x += delta * beltSpeed * 1.9;
        if (step.coolingFanActive) {
          this.fanGroup.rotation.z +=
            delta * (this.state.faultMode === 'overheating_thermostat' ? 26 : 15);
        }
        this.headlightMat.emissiveIntensity = 1.45;
        this.drlMat.emissiveIntensity = 1.1;
        this.taillightMat.emissiveIntensity = 0.9;
      } else {
        this.engineGroup.position.x = THREE.MathUtils.damp(
          this.engineGroup.position.x,
          -0.1,
          10,
          delta
        );
        this.engineGroup.position.y = THREE.MathUtils.damp(
          this.engineGroup.position.y,
          0.64,
          10,
          delta
        );
        this.headlightMat.emissiveIntensity = 0.25;
        this.drlMat.emissiveIntensity = 0.35;
        this.taillightMat.emissiveIntensity = 0.3;
      }

      // Smooth scripted camera preset transitions
      if (this.cameraTransitionActive) {
        this.camera.position.x = THREE.MathUtils.damp(
          this.camera.position.x,
          _camTargetPos.x,
          6,
          delta
        );
        this.camera.position.y = THREE.MathUtils.damp(
          this.camera.position.y,
          _camTargetPos.y,
          6,
          delta
        );
        this.camera.position.z = THREE.MathUtils.damp(
          this.camera.position.z,
          _camTargetPos.z,
          6,
          delta
        );
        this.controls.target.x = THREE.MathUtils.damp(
          this.controls.target.x,
          _camTargetLook.x,
          6,
          delta
        );
        this.controls.target.y = THREE.MathUtils.damp(
          this.controls.target.y,
          _camTargetLook.y,
          6,
          delta
        );
        this.controls.target.z = THREE.MathUtils.damp(
          this.controls.target.z,
          _camTargetLook.z,
          6,
          delta
        );
        if (this.camera.position.distanceToSquared(_camTargetPos) < 0.0004) {
          this.cameraTransitionActive = false;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      // Throttle telemetry callbacks to ~10 Hz
      if (elapsed - this.lastTelemetryEmit >= 0.1) {
        this.lastTelemetryEmit = elapsed;
        this.callbacks.onTelemetry({
          rpm: step.rpm,
          coolantTempC: step.coolantTempC,
          batteryVoltageV: step.batteryVoltageV,
          shortFuelTrimPct: step.shortFuelTrimPct,
          mafGramsPerSec: step.mafGramsPerSec,
          dtcCode: step.dtcCode,
          coolingFanActive: step.coolingFanActive,
        });
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointermove', this.onPointerMove);
    this.controls.dispose();
    this.envRenderTarget.dispose();
    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
