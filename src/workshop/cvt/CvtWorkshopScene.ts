import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { computeCvtKinematics, getRecommendedStarLugs } from './cvtData';
import type {
  CvtCameraPreset,
  CvtFaultScenario,
  CvtGear,
  CvtKinematics,
  CvtPartId,
  CvtXrayMode,
} from './cvtTypes';

export interface CvtSceneInputState {
  engineRunning: boolean;
  gear: CvtGear;
  throttlePct: number;
  faultScenario: CvtFaultScenario;
  xrayMode: CvtXrayMode;
  explodeAmount: number;
  selectedPartId: CvtPartId | null;
  fluidReplaced: boolean;
  beltServiced: boolean;
  wireSpliced: boolean;
  detachedConnectors: CvtPartId[];
  liftRaised: boolean;
  liftArmsLocked: boolean;
  lugsLoosened: number[];
  wheelRemoved: boolean;
  wheelReinstalled: boolean;
  lugsTorqued: number[];
  tieRodToeDeg: number;
}

export interface CvtSceneCallbacks {
  onSelectPart: (partId: CvtPartId) => void;
  onHoverPart: (partId: CvtPartId | null) => void;
  onKinematics: (k: CvtKinematics) => void;
}

// Pre-allocated math helpers — zero GC in animation loop
const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const CAMERA_PRESETS: Record<
  CvtCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [3.75, 2.35, 2.9], target: [0.15, 0.95, -0.75] },
  cvt_cutaway: { pos: [1.35, 1.38, -0.05], target: [0.28, 0.72, -1.05] },
  harness: { pos: [1.15, 1.62, -0.2], target: [0.12, 0.88, -1.02] },
  wheel_lift: { pos: [2.55, 1.15, 0.45], target: [0.88, 0.78, -1.08] },
  alignment: { pos: [2.05, 1.05, -0.2], target: [0.88, 0.78, -1.08] },
};

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBayFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#18202c';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(148,163,184,0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTireTreadTexture(wornInner: boolean, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, 512, 256);

    // 4 longitudinal rain channels
    ctx.fillStyle = '#07090d';
    const channels = [44, 100, 156, 212];
    for (const cy of channels) {
      ctx.fillRect(0, cy - 5, 512, 10);
    }

    // Tread blocks / diagonal sipes
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 14, 128);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }

    // Asymmetric inner-edge camber/toe wear visualization
    if (wornInner) {
      const grad = ctx.createLinearGradient(0, 0, 0, 96);
      grad.addColorStop(0, 'rgba(130, 118, 102, 0.92)');
      grad.addColorStop(0.55, 'rgba(92, 84, 72, 0.65)');
      grad.addColorStop(1, 'rgba(24, 28, 34, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 96);

      // Feathered diagonal cord hints
      ctx.strokeStyle = 'rgba(226, 178, 112, 0.55)';
      ctx.lineWidth = 2;
      for (let x = 0; x < 512; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, 6);
        ctx.lineTo(x + 12, 34);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createHelicalSpringGeometry(
  radius: number,
  height: number,
  turns: number,
  tubeRadius: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = turns * 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, t * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tubeRadius, 8, false);
}

export class CvtWorkshopScene {
  private container: HTMLElement;
  private callbacks: CvtSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;
  private maxAniso: number;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clickables: THREE.Object3D[] = [];
  private partMeshes = new Map<CvtPartId, THREE.Object3D[]>();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;

  // Dynamic animation state
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsedSec = 0;
  private lastTelemetryEmit = 0;

  private camTransitionActive = false;
  private camGoalPos = new THREE.Vector3(...CAMERA_PRESETS.overview.pos);
  private camGoalTarget = new THREE.Vector3(...CAMERA_PRESETS.overview.target);

  private state: CvtSceneInputState;
  private smoothExplode = 0;
  private smoothLiftY = 0;
  private smoothWheelOutX = 0;
  private smoothPrimarySheave = 0.25;
  private smoothToeRad = 0;
  private beltPhase = 0;
  private tcAngle = 0;
  private primaryAngle = 0;
  private secondaryAngle = 0;
  private diffAngle = 0;

  // Scene hierarchy refs
  private carLiftGroup = new THREE.Group();
  private liftArmsGroup = new THREE.Group();
  private lockMeshes: THREE.Mesh[] = [];
  private lockMat!: THREE.MeshStandardMaterial;

  // CVT hierarchy refs
  private cvtRoot = new THREE.Group();
  private cvtCaseFront = new THREE.Group();
  private cvtCaseRear = new THREE.Group();
  private cvtCaseMats: THREE.MeshPhysicalMaterial[] = [];
  private cvtWireOverlays: THREE.LineSegments[] = [];
  private tcGroup = new THREE.Group();
  private planetaryGroup = new THREE.Group();
  private planetRingGroup = new THREE.Group();
  private primaryFixedSheave!: THREE.Mesh;
  private primaryMoveSheave!: THREE.Mesh;
  private primaryGroup = new THREE.Group();
  private secondaryFixedSheave!: THREE.Mesh;
  private secondaryMoveSheave!: THREE.Mesh;
  private secondaryGroup = new THREE.Group();
  private beltInstanced!: THREE.InstancedMesh;
  private readonly beltCount = 34;
  private valveBodyGroup = new THREE.Group();
  private diffGroup = new THREE.Group();
  private axleLeft!: THREE.Mesh;
  private axleRight!: THREE.Mesh;

  // Harness refs
  private connectorGroups = new Map<CvtPartId, { group: THREE.Group; basePos: THREE.Vector3; plugDir: THREE.Vector3 }>();
  private wireBreakMesh!: THREE.Mesh;
  private wireSpliceMesh!: THREE.Mesh;

  // Wheel & alignment refs
  private steerPivotGroup = new THREE.Group();
  private wheelAssemblyGroup = new THREE.Group();
  private tireMesh!: THREE.Mesh;
  private healthyTireTex!: THREE.CanvasTexture;
  private wornTireTex!: THREE.CanvasTexture;
  private currentTireWorn = false;
  private lugMeshes: THREE.Mesh[] = [];
  private lugMats: THREE.MeshStandardMaterial[] = [];
  private lugRings: THREE.Mesh[] = [];
  private brakeRotorGroup = new THREE.Group();
  private tieRodShaft!: THREE.Mesh;

  // Selection highlight ring
  private selectionHighlight!: THREE.Mesh;
  private resizeObserver: ResizeObserver | null = null;
  private texturesToDispose: THREE.Texture[] = [];

  constructor(container: HTMLElement, initialState: CvtSceneInputState, callbacks: CvtSceneCallbacks) {
    this.container = container;
    this.state = { ...initialState };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      throw new Error('WEBGL_UNAVAILABLE');
    }

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c121d');
    this.scene.fog = new THREE.Fog('#0c121d', 9, 24);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.05, 60);
    this.camera.position.set(...CAMERA_PRESETS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 0.7;
    this.controls.maxDistance = 10.5;
    this.controls.target.set(...CAMERA_PRESETS.overview.target);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    this.setupLights();
    this.buildBayEnvironment();
    this.buildTwoPostLift();
    this.buildCarAndEngine();
    this.buildCvtTransaxle();
    this.buildWiringHarness();
    this.buildWheelAndAlignmentCorner();

    // Subtle selection indicator ring
    const ringGeo = new THREE.RingGeometry(0.08, 0.11, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.selectionHighlight = new THREE.Mesh(ringGeo, ringMat);
    this.selectionHighlight.visible = false;
    this.selectionHighlight.renderOrder = 20;
    this.scene.add(this.selectionHighlight);

    this.applyMaterialStates();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 2.0);
    key.position.set(5.5, 8.2, 5.2);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -4.5;
    key.shadow.camera.right = 4.5;
    key.shadow.camera.top = 4.5;
    key.shadow.camera.bottom = -4.5;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-4.5, 3.8, -4.5);
    this.scene.add(rim);

    // Subtle bay worklight centered on CVT cutaway
    const bayLight = new THREE.PointLight(0xe0f2fe, 1.3, 6.5, 1.6);
    bayLight.position.set(0.7, 2.25, -0.45);
    this.scene.add(bayLight);
  }

  private registerPart(partId: CvtPartId, obj: THREE.Object3D): void {
    obj.userData.partId = partId;
    this.clickables.push(obj);
    const list = this.partMeshes.get(partId) || [];
    list.push(obj);
    this.partMeshes.set(partId, list);
  }

  private buildBayEnvironment(): void {
    const floorTex = createBayFloorTexture(this.maxAniso);
    this.texturesToDispose.push(floorTex);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.62,
        metalness: 0.12,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Safety yellow bay boundary rectangle (offset Y to avoid Z-fighting)
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.7,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const borderW = 4.2;
    const borderL = 5.4;
    const segs: Array<[number, number, number, number]> = [
      [0, -borderL / 2, borderW, 0.07],
      [0, borderL / 2, borderW, 0.07],
      [-borderW / 2, 0, 0.07, borderL],
      [borderW / 2, 0, 0.07, borderL],
    ];
    for (const [x, z, w, l] of segs) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, l), lineMat);
      strip.position.set(x, 0.01, z);
      strip.receiveShadow = true;
      this.scene.add(strip);
    }

    // Back workshop wall & ceiling light fixtures
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x162032,
      roughness: 0.9,
      metalness: 0.05,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 4.6, 0.2), wallMat);
    backWall.position.set(0, 2.3, -4.6);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    // Safety stripe along back wall
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.14, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, metalness: 0.2 })
    );
    stripe.position.set(0, 1.15, -4.58);
    this.scene.add(stripe);

    // LED overhead light bars
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xdbeafe,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    for (const lx of [-1.4, 1.4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 3.6), ledMat);
      bar.position.set(lx, 3.6, -0.8);
      this.scene.add(bar);
    }

    // Red rolling tool cabinet in background corner
    const cabGroup = new THREE.Group();
    const redPaint = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.45 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 });
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 0.48), redPaint);
    cabBody.position.y = 0.54;
    cabBody.castShadow = true;
    cabGroup.add(cabBody);
    for (let i = 0; i < 4; i++) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.04), chrome);
      handle.position.set(0, 0.26 + i * 0.2, 0.25);
      cabGroup.add(handle);
    }
    for (const cx of [-0.38, 0.38]) {
      for (const cz of [-0.18, 0.18]) {
        const caster = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
        );
        caster.rotation.z = Math.PI / 2;
        caster.position.set(cx, 0.05, cz);
        cabGroup.add(caster);
      }
    }
    cabGroup.position.set(-2.6, 0, -3.5);
    this.scene.add(cabGroup);
  }

  private buildTwoPostLift(): void {
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.4,
      metalness: 0.6,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.78,
    });
    const armYellowMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.42,
      metalness: 0.35,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.9,
      metalness: 0.05,
    });

    for (const side of [-1, 1]) {
      const px = side * 1.78;
      // Floor base plate
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.56), steelMat);
      base.position.set(px, 0.02, -0.35);
      base.receiveShadow = true;
      this.scene.add(base);

      // Upright column
      const column = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.05, 0.22), postMat);
      column.position.set(px, 1.54, -0.35);
      column.castShadow = true;
      column.receiveShadow = true;
      this.scene.add(column);
    }

    // Overhead crossbeam
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.14, 0.18), postMat);
    beam.position.set(0, 3.05, -0.35);
    beam.castShadow = true;
    this.scene.add(beam);

    // Moving lift carriages & swing arms
    this.lockMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.38,
      metalness: 0.35,
    });

    for (const side of [-1, 1]) {
      const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.55, 0.28), steelMat);
      carriage.position.set(side * 1.66, 0.36, -0.35);
      this.liftArmsGroup.add(carriage);

      // Clickable safety lock lever on each post
      const lockLever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.11), this.lockMat);
      lockLever.position.set(side * 1.54, 0.52, -0.22);
      this.registerPart('lift_locks', lockLever);
      this.lockMeshes.push(lockLever);
      this.liftArmsGroup.add(lockLever);

      // Front & rear swing arms reaching under pinch welds
      for (const zTarget of [-1.05, 0.55]) {
        const armOrigin = new THREE.Vector3(side * 1.58, 0.13, -0.35);
        const armTip = new THREE.Vector3(side * 0.72, 0.13, zTarget);
        const dir = new THREE.Vector3().subVectors(armTip, armOrigin);
        const len = dir.length();
        const arm = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.09), armYellowMat);
        arm.position.copy(armOrigin).addScaledVector(dir, 0.5);
        arm.rotation.y = -Math.atan2(dir.z, dir.x);
        arm.castShadow = true;
        this.liftArmsGroup.add(arm);

        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.05, 16), rubberMat);
        pad.position.set(armTip.x, 0.175, armTip.z);
        this.liftArmsGroup.add(pad);
      }
    }

    this.scene.add(this.liftArmsGroup);
    this.scene.add(this.carLiftGroup);
  }

  private buildCarAndEngine(): void {
    // Semi-transparent cutaway Toyota Vitz silhouette so CVT & suspension stay heroically visible
    const bodyPaint = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      metalness: 0.45,
      roughness: 0.28,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.25,
    });
    const chassisSteel = new THREE.MeshStandardMaterial({
      color: 0x263244,
      roughness: 0.55,
      metalness: 0.65,
    });

    // Underbody subframe & rails
    const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 2.75), chassisSteel);
    floorPan.position.set(0, 0.22, -0.05);
    floorPan.castShadow = true;
    this.carLiftGroup.add(floorPan);

    // Ghosted hatchback cabin silhouette
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.88, 1.85), bodyPaint);
    cabin.position.set(0, 1.02, 0.22);
    cabin.renderOrder = 10;
    this.carLiftGroup.add(cabin);

    const roofEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.52, 0.88, 1.85)),
      new THREE.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.35 })
    );
    roofEdges.position.copy(cabin.position);
    this.carLiftGroup.add(roofEdges);

    // Rear wheels & front-right wheel (for grounded vehicle balance)
    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.19, 24);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.2, 16);
    rimGeo.rotateZ(Math.PI / 2);
    const darkRubber = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.88 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.82 });

    const extraWheels: Array<[number, number, number]> = [
      [-0.84, 0.3, -1.08], // FR
      [-0.84, 0.3, 1.15], // RR
      [0.84, 0.3, 1.15], // RL
    ];
    for (const [wx, wy, wz] of extraWheels) {
      const wg = new THREE.Group();
      wg.add(new THREE.Mesh(wheelGeo, darkRubber));
      wg.add(new THREE.Mesh(rimGeo, alloyMat));
      wg.position.set(wx, wy, wz);
      this.carLiftGroup.add(wg);
    }

    // 1NZ-FE 1.5L / 1.3L transverse engine block (adjacent to CVT transaxle)
    const engGroup = new THREE.Group();
    const blockMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.72 });
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.45 });
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.38), blockMat);
    block.castShadow = true;
    engGroup.add(block);
    const valveCover = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.28), coverMat);
    valveCover.position.set(0, 0.25, 0);
    engGroup.add(valveCover);
    // 4 ignition coils
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 10), trimMat);
      coil.position.set(-0.14 + i * 0.095, 0.32, 0);
      engGroup.add(coil);
    }
    // Engine front grille/bumper outline bar
    const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 0.1), chassisSteel);
    frontBeam.position.set(0.34, -0.05, -0.45);
    engGroup.add(frontBeam);

    engGroup.position.set(-0.34, 0.62, -1.08);
    this.carLiftGroup.add(engGroup);
  }

  private buildCvtTransaxle(): void {
    this.cvtRoot.position.set(0.28, 0.68, -1.08);
    this.carLiftGroup.add(this.cvtRoot);

    const aluSteel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.82 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.38, metalness: 0.72 });

    // --- 1. Split Aluminum Transaxle Case (interactive X-Ray / Wireframe) ---
    const frontShellGeo = new THREE.BoxGeometry(0.56, 0.44, 0.24);
    const frontMat = new THREE.MeshPhysicalMaterial({
      color: 0xb8c5d6,
      metalness: 0.68,
      roughness: 0.3,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const frontMesh = new THREE.Mesh(frontShellGeo, frontMat);
    frontMesh.position.set(0, 0, 0.12);
    frontMesh.renderOrder = 8;
    const frontWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(frontShellGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    frontWire.position.copy(frontMesh.position);
    this.cvtCaseFront.add(frontMesh, frontWire);
    this.registerPart('cvt_case', frontMesh);
    this.cvtCaseMats.push(frontMat);
    this.cvtWireOverlays.push(frontWire);
    this.cvtRoot.add(this.cvtCaseFront);

    const rearShellGeo = new THREE.BoxGeometry(0.56, 0.44, 0.24);
    const rearMat = frontMat.clone();
    const rearMesh = new THREE.Mesh(rearShellGeo, rearMat);
    rearMesh.position.set(0, 0, -0.12);
    rearMesh.renderOrder = 8;
    const rearWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(rearShellGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    rearWire.position.copy(rearMesh.position);
    this.cvtCaseRear.add(rearMesh, rearWire);
    this.registerPart('cvt_case', rearMesh);
    this.cvtCaseMats.push(rearMat);
    this.cvtWireOverlays.push(rearWire);
    this.cvtRoot.add(this.cvtCaseRear);

    // --- 2. Torque Converter (mated to engine side) ---
    const tcBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.11, 24), aluSteel);
    tcBody.rotation.z = Math.PI / 2;
    this.tcGroup.add(tcBody);
    for (let i = 0; i < 8; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.05), brassMat);
      const a = (i / 8) * Math.PI * 2;
      fin.position.set(0, Math.sin(a) * 0.13, Math.cos(a) * 0.13);
      fin.rotation.x = a;
      this.tcGroup.add(fin);
    }
    this.tcGroup.position.set(-0.31, 0.05, 0.02);
    this.registerPart('torque_converter', tcBody);
    this.cvtRoot.add(this.tcGroup);

    // --- 3. Forward / Reverse Planetary Gearset ---
    const sunGear = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 14), brassMat);
    sunGear.rotation.z = Math.PI / 2;
    const ringGear = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 10, 24), darkSteel);
    ringGear.rotation.y = Math.PI / 2;
    this.planetaryGroup.add(sunGear, ringGear);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const planet = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.075, 12), aluSteel);
      planet.rotation.z = Math.PI / 2;
      planet.position.set(0, Math.sin(a) * 0.078, Math.cos(a) * 0.078);
      this.planetRingGroup.add(planet);
    }
    this.planetaryGroup.add(this.planetRingGroup);
    this.planetaryGroup.position.set(-0.18, 0.05, 0.02);
    this.registerPart('planetary_gearset', sunGear);
    this.cvtRoot.add(this.planetaryGroup);

    // --- 4. Primary (Drive) Conical Hydraulic Pulley ---
    this.primaryFixedSheave = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.135, 0.055, 24),
      aluSteel
    );
    this.primaryFixedSheave.rotation.x = Math.PI / 2;
    this.primaryFixedSheave.position.z = -0.042;
    this.primaryMoveSheave = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.035, 0.055, 24),
      aluSteel
    );
    this.primaryMoveSheave.rotation.x = Math.PI / 2;
    this.primaryMoveSheave.position.z = 0.042;
    const priShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 16), darkSteel);
    priShaft.rotation.x = Math.PI / 2;
    this.primaryGroup.add(this.primaryFixedSheave, this.primaryMoveSheave, priShaft);
    this.primaryGroup.position.set(-0.04, 0.08, 0.02);
    this.registerPart('primary_pulley', this.primaryMoveSheave);
    this.registerPart('primary_pulley', this.primaryFixedSheave);
    this.cvtRoot.add(this.primaryGroup);

    // --- 5. Secondary (Driven) Conical Hydraulic Pulley ---
    this.secondaryFixedSheave = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.135, 0.055, 24),
      aluSteel
    );
    this.secondaryFixedSheave.rotation.x = Math.PI / 2;
    this.secondaryFixedSheave.position.z = -0.042;
    this.secondaryMoveSheave = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.035, 0.055, 24),
      aluSteel
    );
    this.secondaryMoveSheave.rotation.x = Math.PI / 2;
    this.secondaryMoveSheave.position.z = 0.042;
    const secShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 16), darkSteel);
    secShaft.rotation.x = Math.PI / 2;
    this.secondaryGroup.add(this.secondaryFixedSheave, this.secondaryMoveSheave, secShaft);
    this.secondaryGroup.position.set(0.22, 0.02, 0.02);
    this.registerPart('secondary_pulley', this.secondaryMoveSheave);
    this.registerPart('secondary_pulley', this.secondaryFixedSheave);
    this.cvtRoot.add(this.secondaryGroup);

    // --- 6. Animated Segmented Steel Push-Belt (InstancedMesh) ---
    const linkGeo = new THREE.BoxGeometry(0.024, 0.02, 0.038);
    const linkMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.92,
    });
    this.beltInstanced = new THREE.InstancedMesh(linkGeo, linkMat, this.beltCount);
    this.beltInstanced.frustumCulled = false;
    this.registerPart('push_belt', this.beltInstanced);
    this.cvtRoot.add(this.beltInstanced);

    // --- 7. Hydraulic Valve Body & Linear Solenoids (SL1, SL2, DSL) ---
    const vbBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.22), darkSteel);
    this.valveBodyGroup.add(vbBody);
    for (let i = 0; i < 3; i++) {
      const sol = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 12), i === 0 ? brassMat : bronzeMat);
      sol.rotation.z = Math.PI / 2;
      sol.position.set(-0.08 + i * 0.085, 0.01, 0.12);
      this.valveBodyGroup.add(sol);
    }
    this.valveBodyGroup.position.set(0.04, -0.18, 0.02);
    this.registerPart('valve_body', vbBody);
    this.cvtRoot.add(this.valveBodyGroup);

    // --- 8. Front Differential & CV Axles ---
    const diffCarrier = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 18), darkSteel);
    diffCarrier.rotation.z = Math.PI / 2;
    this.diffGroup.add(diffCarrier);
    this.axleLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 12), darkSteel);
    this.axleLeft.rotation.z = Math.PI / 2;
    this.axleLeft.position.set(0.34, 0, 0);
    this.axleRight = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 12), darkSteel);
    this.axleRight.rotation.z = Math.PI / 2;
    this.axleRight.position.set(-0.56, 0, 0);
    this.diffGroup.add(this.axleLeft, this.axleRight);
    this.diffGroup.position.set(0.14, -0.09, -0.14);
    this.registerPart('differential', diffCarrier);
    this.cvtRoot.add(this.diffGroup);
  }

  private addHarnessSpline(points: THREE.Vector3[], hex: number, radius = 0.011): void {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.55,
      metalness: 0.12,
    });
    const tube = new THREE.Mesh(geo, mat);
    this.carLiftGroup.add(tube);
  }

  private createConnector(
    partId: CvtPartId,
    pos: THREE.Vector3,
    plugDir: THREE.Vector3,
    bodyColor: number
  ): void {
    const group = new THREE.Group();
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.048, 0.06),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.15 })
    );
    housing.castShadow = true;
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.9 });
    const pin1 = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.045, 8), pinMat);
    pin1.position.set(-0.014, -0.028, 0);
    const pin2 = pin1.clone();
    pin2.position.set(0.014, -0.028, 0);
    group.add(housing, pin1, pin2);
    group.position.copy(pos);
    this.registerPart(partId, housing);
    this.carLiftGroup.add(group);
    this.connectorGroups.set(partId, {
      group,
      basePos: pos.clone(),
      plugDir: plugDir.clone().normalize(),
    });
  }

  private buildWiringHarness(): void {
    // Toyota standard color-coded splines routed from ECU/engine junction to CVT & ABS
    const ecu = new THREE.Vector3(-0.48, 0.96, -0.78);
    const loomMid = new THREE.Vector3(-0.08, 0.98, -0.84);

    // R/B Power
    this.addHarnessSpline([ecu, loomMid, new THREE.Vector3(0.06, 0.96, -0.92)], 0xdc2626);
    // W/B Chassis ground to engine block
    this.addHarnessSpline(
      [new THREE.Vector3(-0.42, 0.82, -0.82), new THREE.Vector3(-0.62, 0.65, -0.76), new THREE.Vector3(-0.65, 0.3, -0.75)],
      0xe2e8f0
    );
    // LG/R Primary Speed (NT)
    this.addHarnessSpline(
      [loomMid, new THREE.Vector3(0.14, 0.96, -0.98), new THREE.Vector3(0.22, 0.86, -1.0)],
      0x4ade80
    );
    // G/Y Secondary Speed (NOUT) — faulted wire!
    this.addHarnessSpline(
      [loomMid, new THREE.Vector3(0.32, 0.98, -0.96), new THREE.Vector3(0.51, 0.84, -0.96)],
      0xeab308
    );
    // BR Temp sensor
    this.addHarnessSpline(
      [loomMid, new THREE.Vector3(0.22, 0.84, -0.84), new THREE.Vector3(0.32, 0.62, -0.88)],
      0xa16207
    );
    // V/W PNP switch
    this.addHarnessSpline(
      [ecu, new THREE.Vector3(-0.02, 0.94, -0.98), new THREE.Vector3(0.06, 0.91, -1.02)],
      0xa855f7
    );
    // L/O Solenoid pack SL1/SL2/DSL
    this.addHarnessSpline(
      [loomMid, new THREE.Vector3(0.34, 0.72, -0.84), new THREE.Vector3(0.36, 0.56, -0.88)],
      0x38bdf8
    );
    // B/W Front-left ABS wheel speed sensor
    this.addHarnessSpline(
      [new THREE.Vector3(0.12, 0.88, -0.78), new THREE.Vector3(0.58, 0.68, -0.86), new THREE.Vector3(0.84, 0.45, -0.98)],
      0x94a3b8,
      0.009
    );

    // 6 Clickable, detachable 3D harness connectors
    this.createConnector('pnp_switch', new THREE.Vector3(0.06, 0.92, -1.02), new THREE.Vector3(0, 1, 0), 0x7e22ce);
    this.createConnector('speed_sensor_nt', new THREE.Vector3(0.22, 0.86, -1.0), new THREE.Vector3(0, 1, 0), 0x15803d);
    this.createConnector('speed_sensor_nout', new THREE.Vector3(0.51, 0.84, -0.96), new THREE.Vector3(0, 1, 0.25), 0xa16207);
    this.createConnector('cvt_temp_sensor', new THREE.Vector3(0.32, 0.62, -0.88), new THREE.Vector3(0, 0, 1), 0x78350f);
    this.createConnector('solenoid_pack', new THREE.Vector3(0.36, 0.56, -0.88), new THREE.Vector3(0, -0.2, 1), 0x0284c7);
    this.createConnector('abs_sensor_fl', new THREE.Vector3(0.84, 0.45, -0.98), new THREE.Vector3(0.6, 0.6, 0), 0x475569);

    // Hidden frayed wire break / green repair splice on NOUT wire
    this.wireBreakMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.95,
        roughness: 0.4,
      })
    );
    this.wireBreakMesh.position.set(0.42, 0.92, -0.96);
    this.registerPart('speed_sensor_nout', this.wireBreakMesh);
    this.carLiftGroup.add(this.wireBreakMesh);

    this.wireSpliceMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.08, 12),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        roughness: 0.45,
        metalness: 0.1,
      })
    );
    this.wireSpliceMesh.rotation.z = Math.PI / 2;
    this.wireSpliceMesh.position.copy(this.wireBreakMesh.position);
    this.wireSpliceMesh.visible = false;
    this.carLiftGroup.add(this.wireSpliceMesh);
  }

  private buildWheelAndAlignmentCorner(): void {
    this.steerPivotGroup.position.set(0.84, 0.31, -1.08);
    this.carLiftGroup.add(this.steerPivotGroup);

    const metalDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.8 });
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.88 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.4 });
    const springMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });

    // Steering knuckle & ventilated brake rotor
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.028, 28), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    this.brakeRotorGroup.add(rotor);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 20), metalDark);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = 0.022;
    this.brakeRotorGroup.add(hub);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.095), caliperMat);
    caliper.position.set(0.02, 0.04, 0.13);
    this.brakeRotorGroup.add(caliper);
    this.registerPart('brake_rotor', rotor);
    this.registerPart('brake_rotor', caliper);
    this.steerPivotGroup.add(this.brakeRotorGroup);

    // MacPherson Strut & Helical Coil Spring
    const strutGroup = new THREE.Group();
    const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.48, 16), metalDark);
    damper.position.set(-0.08, 0.3, 0);
    strutGroup.add(damper);
    const coilGeo = createHelicalSpringGeometry(0.068, 0.28, 6, 0.011);
    const coil = new THREE.Mesh(coilGeo, springMat);
    coil.position.set(-0.08, 0.18, 0);
    strutGroup.add(coil);
    this.registerPart('macpherson_strut', damper);
    this.registerPart('macpherson_strut', coil);
    this.steerPivotGroup.add(strutGroup);

    // Adjustable Outer Tie-Rod End
    this.tieRodShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.65 })
    );
    this.tieRodShaft.rotation.z = Math.PI / 2;
    this.tieRodShaft.position.set(-0.14, -0.02, 0.12);
    const rodJoint = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 12), metalDark);
    rodJoint.position.set(-0.02, -0.02, 0.12);
    this.registerPart('tie_rod_end', this.tieRodShaft);
    this.registerPart('tie_rod_end', rodJoint);
    this.steerPivotGroup.add(this.tieRodShaft, rodJoint);

    // Removable 185/60R15 Wheel Assembly
    this.healthyTireTex = createTireTreadTexture(false, this.maxAniso);
    this.wornTireTex = createTireTreadTexture(true, this.maxAniso);
    this.texturesToDispose.push(this.healthyTireTex, this.wornTireTex);

    const tireGeo = new THREE.CylinderGeometry(0.305, 0.305, 0.195, 32, 1, false);
    tireGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({
      map: this.healthyTireTex,
      roughness: 0.85,
      metalness: 0.04,
    });
    const sidewallMat = new THREE.MeshStandardMaterial({ color: 0x13171d, roughness: 0.88 });
    this.tireMesh = new THREE.Mesh(tireGeo, [tireMat, sidewallMat, sidewallMat]);
    this.tireMesh.castShadow = true;
    this.registerPart('tread_surface', this.tireMesh);
    this.wheelAssemblyGroup.add(this.tireMesh);

    // 4-spoke alloy rim
    const rimBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.185, 0.2, 24),
      new THREE.MeshStandardMaterial({ color: 0xb8c5d6, roughness: 0.26, metalness: 0.85 })
    );
    rimBarrel.rotation.z = Math.PI / 2;
    this.registerPart('wheel_fl', rimBarrel);
    this.wheelAssemblyGroup.add(rimBarrel);

    // 4x100mm individual clickable lug nuts (0=Top, 1=Bottom, 2=Left, 3=Right)
    const lugOffsets: Array<[number, number]> = [
      [0.068, 0], // Top
      [-0.068, 0], // Bottom
      [0, -0.068], // Left
      [0, 0.068], // Right
    ];
    for (let i = 0; i < 4; i++) {
      const [ly, lz] = lugOffsets[i];
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.22,
        metalness: 0.9,
      });
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.042, 6), mat);
      lug.rotation.z = Math.PI / 2;
      lug.position.set(0.105, ly, lz);
      this.registerPart(`lug_${i}` as CvtPartId, lug);
      this.lugMeshes.push(lug);
      this.lugMats.push(mat);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.021, 0.029, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0.128, ly, lz);
      ring.visible = false;
      this.lugRings.push(ring);

      this.wheelAssemblyGroup.add(lug, ring);
    }

    this.wheelAssemblyGroup.position.set(0.055, 0, 0);
    this.steerPivotGroup.add(this.wheelAssemblyGroup);
  }

  public setState(next: CvtSceneInputState): void {
    this.state = { ...next };
    this.applyMaterialStates();
  }

  private applyMaterialStates(): void {
    // 1. CVT Case X-ray / Solid / Wireframe shader mode
    for (const mat of this.cvtCaseMats) {
      if (this.state.xrayMode === 'solid') {
        mat.transparent = false;
        mat.opacity = 1.0;
        mat.wireframe = false;
        mat.depthWrite = true;
      } else if (this.state.xrayMode === 'wireframe') {
        mat.transparent = true;
        mat.opacity = 0.08;
        mat.wireframe = true;
        mat.depthWrite = false;
      } else {
        mat.transparent = true;
        mat.opacity = 0.25;
        mat.wireframe = false;
        mat.depthWrite = false;
      }
      mat.needsUpdate = true;
    }
    for (const wire of this.cvtWireOverlays) {
      wire.visible = this.state.xrayMode !== 'solid';
    }

    // 2. Lift safety lock indicator color
    if (this.lockMat) {
      this.lockMat.color.setHex(this.state.liftArmsLocked ? 0x10b981 : 0xf97316);
    }

    // 3. NOUT wire break vs splice visibility
    const showBreak = this.state.faultScenario === 'open_circuit_sensor' && !this.state.wireSpliced;
    this.wireBreakMesh.visible = showBreak;
    this.wireSpliceMesh.visible = this.state.wireSpliced;

    // 4. Tire tread wear texture swap
    const shouldWear = this.state.faultScenario === 'tire_alignment';
    if (shouldWear !== this.currentTireWorn) {
      this.currentTireWorn = shouldWear;
      const mats = this.tireMesh.material as THREE.MeshStandardMaterial[];
      if (Array.isArray(mats) && mats[0]) {
        mats[0].map = shouldWear ? this.wornTireTex : this.healthyTireTex;
        mats[0].needsUpdate = true;
      }
    }

    // 5. Lug nut colors & star-pattern recommendation rings
    const recommended = this.state.wheelReinstalled
      ? getRecommendedStarLugs(this.state.lugsTorqued)
      : !this.state.wheelRemoved
      ? getRecommendedStarLugs(this.state.lugsLoosened)
      : [];

    for (let i = 0; i < 4; i++) {
      const isTorqued = this.state.lugsTorqued.includes(i);
      const isLoose = this.state.lugsLoosened.includes(i) && !this.state.wheelReinstalled;
      this.lugMats[i].color.setHex(isTorqued ? 0x10b981 : isLoose ? 0xf59e0b : 0xe2e8f0);
      this.lugRings[i].visible = recommended.includes(i) && this.state.liftRaised && this.state.liftArmsLocked;
    }

    // 6. Highlight selected part
    if (this.state.selectedPartId) {
      const objs = this.partMeshes.get(this.state.selectedPartId);
      if (objs && objs[0]) {
        objs[0].getWorldPosition(_vec3);
        this.selectionHighlight.position.copy(_vec3);
        this.selectionHighlight.lookAt(this.camera.position);
        this.selectionHighlight.visible = true;
      }
    } else {
      this.selectionHighlight.visible = false;
    }
  }

  public setCameraPreset(preset: CvtCameraPreset): void {
    const p = CAMERA_PRESETS[preset] || CAMERA_PRESETS.overview;
    this.camGoalPos.set(...p.pos);
    this.camGoalTarget.set(...p.target);
    this.camTransitionActive = true;
  }

  public resetCamera(): void {
    this.setCameraPreset('overview');
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return; // drag orbit, not click
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, false);
    if (hits.length > 0) {
      const partId = hits[0].object.userData.partId as CvtPartId | undefined;
      if (partId) {
        this.callbacks.onSelectPart(partId);
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 55) return;
    this.lastHoverCheck = now;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, false);
    const partId = (hits[0]?.object.userData.partId as CvtPartId | undefined) ?? null;
    this.renderer.domElement.style.cursor = partId ? 'pointer' : 'grab';
    this.callbacks.onHoverPart(partId);
  };

  private updateBeltInstances(r1: number, r2: number, phase: number, slipJitter: number): void {
    const x1 = this.primaryGroup.position.x;
    const y1 = this.primaryGroup.position.y;
    const x2 = this.secondaryGroup.position.x;
    const y2 = this.secondaryGroup.position.y;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const baseAngle = Math.atan2(dy, dx);
    const centerDist = Math.hypot(dx, dy);

    for (let i = 0; i < this.beltCount; i++) {
      const u = ((i / this.beltCount) + phase) % 1;
      let px = 0;
      let py = 0;
      let ang = 0;

      if (u < 0.25) {
        // Top straight span (primary -> secondary)
        const s = u / 0.25;
        px = x1 + (r1 * -Math.sin(baseAngle)) + s * (dx + (r2 - r1) * -Math.sin(baseAngle));
        py = y1 + (r1 * Math.cos(baseAngle)) + s * (dy + (r2 - r1) * Math.cos(baseAngle));
        ang = baseAngle;
      } else if (u < 0.5) {
        // Wrap around secondary pulley
        const s = (u - 0.25) / 0.25;
        const theta = baseAngle + Math.PI / 2 - s * Math.PI;
        px = x2 + Math.cos(theta) * r2;
        py = y2 + Math.sin(theta) * r2;
        ang = theta - Math.PI / 2;
      } else if (u < 0.75) {
        // Bottom straight return (secondary -> primary)
        const s = (u - 0.5) / 0.25;
        px = x2 + (r2 * Math.sin(baseAngle)) - s * (dx + (r2 - r1) * Math.sin(baseAngle));
        py = y2 + (r2 * -Math.cos(baseAngle)) - s * (dy + (r2 - r1) * -Math.cos(baseAngle));
        ang = baseAngle + Math.PI;
      } else {
        // Wrap around primary pulley
        const s = (u - 0.75) / 0.25;
        const theta = baseAngle - Math.PI / 2 - s * Math.PI;
        px = x1 + Math.cos(theta) * r1;
        py = y1 + Math.sin(theta) * r1;
        ang = theta - Math.PI / 2;
      }

      _dummy.position.set(px, py + slipJitter, 0.02 + (centerDist > 0 ? 0 : 0));
      _dummy.rotation.set(0, 0, ang);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.beltInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.beltInstanced.instanceMatrix.needsUpdate = true;
    // Slight copper glow hint if slipping heavily
    if (this.beltInstanced.material instanceof THREE.MeshStandardMaterial) {
      _color.setHex(Math.abs(slipJitter) > 0.002 ? 0xf97316 : 0xe2e8f0);
      this.beltInstanced.material.color.lerp(_color, 0.2);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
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
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsedSec += dt;

    // 1. Compute live CVT kinematics
    const k = computeCvtKinematics({
      engineRunning: this.state.engineRunning,
      gear: this.state.gear,
      throttlePct: this.state.throttlePct,
      faultScenario: this.state.faultScenario,
      fluidReplaced: this.state.fluidReplaced,
      beltServiced: this.state.beltServiced,
      wireSpliced: this.state.wireSpliced,
      sensorUnplugged: this.state.detachedConnectors.includes('speed_sensor_nout'),
      elapsedSec: this.elapsedSec,
    });

    // Emit live telemetry ~8 Hz to avoid React re-render pressure
    if (this.elapsedSec - this.lastTelemetryEmit >= 0.12) {
      this.lastTelemetryEmit = this.elapsedSec;
      this.callbacks.onKinematics(k);
    }

    // 2. Smooth damped transitions
    this.smoothExplode = THREE.MathUtils.damp(this.smoothExplode, this.state.explodeAmount, 6, dt);
    this.smoothLiftY = THREE.MathUtils.damp(this.smoothLiftY, this.state.liftRaised ? 0.88 : 0, 4.5, dt);
    this.smoothWheelOutX = THREE.MathUtils.damp(
      this.smoothWheelOutX,
      this.state.wheelRemoved ? 0.65 : 0.055,
      5,
      dt
    );
    this.smoothPrimarySheave = THREE.MathUtils.damp(
      this.smoothPrimarySheave,
      k.primarySheaveOffset,
      5,
      dt
    );
    this.smoothToeRad = THREE.MathUtils.damp(
      this.smoothToeRad,
      THREE.MathUtils.degToRad(this.state.tieRodToeDeg * 12),
      6,
      dt
    );

    // Lift & wheel motion
    this.carLiftGroup.position.y = this.smoothLiftY;
    this.liftArmsGroup.position.y = this.smoothLiftY;
    this.wheelAssemblyGroup.position.x = this.smoothWheelOutX;
    this.steerPivotGroup.rotation.y = this.smoothToeRad;

    // Exploded view separation along clean mechanical axes
    const ex = this.smoothExplode;
    this.cvtCaseFront.position.z = ex * 0.34;
    this.cvtCaseRear.position.z = -ex * 0.34;
    this.tcGroup.position.x = -0.31 - ex * 0.24;
    this.planetaryGroup.position.x = -0.18 - ex * 0.08;
    this.valveBodyGroup.position.y = -0.18 - ex * 0.2;
    this.diffGroup.position.set(0.14, -0.09 - ex * 0.14, -0.14 - ex * 0.22);

    // Animate hydraulic sheaves expanding/contracting
    const priGap = THREE.MathUtils.lerp(0.058, 0.025, this.smoothPrimarySheave);
    const secGap = THREE.MathUtils.lerp(0.025, 0.058, this.smoothPrimarySheave);
    this.primaryMoveSheave.position.z = priGap;
    this.secondaryMoveSheave.position.z = secGap;

    // Drive spin speeds
    const dir = this.state.gear === 'R' ? -1 : 1;
    const radScale = 0.0022;
    this.tcAngle += k.engineRpm * radScale * dt;
    this.primaryAngle += k.primaryRpm * radScale * dt * dir;
    this.secondaryAngle += k.secondaryRpm * radScale * dt * dir;
    this.diffAngle += k.secondaryRpm * 0.0007 * dt * dir;

    this.tcGroup.rotation.x = this.tcAngle;
    this.planetRingGroup.rotation.x =
      this.state.gear === 'P' || this.state.gear === 'N' ? 0 : this.primaryAngle * 0.55;
    this.primaryGroup.rotation.z = this.primaryAngle;
    this.secondaryGroup.rotation.z = this.secondaryAngle;
    this.diffGroup.rotation.x = this.diffAngle;
    this.axleLeft.rotation.x = this.diffAngle;
    this.axleRight.rotation.x = this.diffAngle;

    if (this.state.engineRunning && (this.state.gear === 'D' || this.state.gear === 'S' || this.state.gear === 'B' || this.state.gear === 'R')) {
      this.beltPhase = (this.beltPhase + dt * (k.primaryRpm / 2200) * 0.55 * dir + 1) % 1;
      if (this.state.liftRaised) {
        this.brakeRotorGroup.rotation.x = this.diffAngle;
        if (!this.state.wheelRemoved) {
          this.wheelAssemblyGroup.rotation.x = this.diffAngle;
        }
      }
    }

    const r1 = THREE.MathUtils.lerp(0.058, 0.118, this.smoothPrimarySheave);
    const r2 = THREE.MathUtils.lerp(0.118, 0.058, this.smoothPrimarySheave);
    const slipJitter =
      k.beltSlipPct > 5 ? Math.sin(this.elapsedSec * 38) * 0.011 : 0;
    this.updateBeltInstances(r1, r2, this.beltPhase, slipJitter);

    // Connector detachment animations
    for (const [id, entry] of this.connectorGroups.entries()) {
      const detached = this.state.detachedConnectors.includes(id);
      _targetPos.copy(entry.basePos).addScaledVector(entry.plugDir, detached ? 0.095 : 0);
      entry.group.position.lerp(_targetPos, 0.18);
    }

    // Smooth camera preset transition
    if (this.camTransitionActive) {
      this.camera.position.lerp(this.camGoalPos, 1 - Math.exp(-5.5 * dt));
      this.controls.target.lerp(this.camGoalTarget, 1 - Math.exp(-5.5 * dt));
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.02 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.02
      ) {
        this.camTransitionActive = false;
      }
    }

    if (this.selectionHighlight.visible) {
      this.selectionHighlight.lookAt(this.camera.position);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();

    this.controls.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();

    for (const tex of this.texturesToDispose) {
      tex.dispose();
    }

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
