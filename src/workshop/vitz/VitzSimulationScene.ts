import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  computeVitzTelemetryStep,
  VITZ_CAMERA_PRESETS,
  VITZ_PARTS,
  type VitzCameraPreset,
  type VitzFaultMode,
  type VitzPartId,
  type VitzTelemetry,
} from './vitzData';
import { buildVitzEngineBay } from './vitzEngineBayBuilder';
import { buildVitzExterior } from './vitzExteriorBuilder';
import {
  createSharedVitzMaterials,
  makeCanvasTexture,
  type ExplodableEntry,
  type MaterialIsolationState,
  type SceneBuildContext,
  type SharedVitzMaterials,
} from './vitzSceneHelpers';

export interface ProjectedLabel {
  partId: VitzPartId;
  x: number;
  y: number;
  visible: boolean;
}

export interface VitzSceneCallbacks {
  onSelectPart: (partId: VitzPartId | null) => void;
  onHoverPart: (partId: VitzPartId | null) => void;
  onTelemetry: (telemetry: VitzTelemetry) => void;
  onLabelsUpdate?: (labels: ProjectedLabel[]) => void;
}

export interface VitzSceneState {
  engineRunning: boolean;
  hoodOpen: boolean;
  throttlePct: number;
  faultMode: VitzFaultMode;
  selectedPartId: VitzPartId | null;
  isolatedPartId: VitzPartId | null;
  tourTargetPartId: VitzPartId | null;
  explodeAmount: number;
  showLabels: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _highlightColor = new THREE.Color(0x38bdf8);
const _tourColor = new THREE.Color(0x10b981);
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
    isolatedPartId: null,
    tourTargetPartId: null,
    explodeAmount: 0,
    showLabels: false,
  };

  private currentRpm = 0;
  private coolantTempC = 28.0;
  private currentExplode = 0;
  private lastTelemetryEmit = 0;
  private lastLabelsEmit = 0;
  private hoveredPartId: VitzPartId | null = null;
  private cameraTransitionActive = false;

  private mats!: SharedVitzMaterials;
  private hoodPivot!: THREE.Group;
  private engineGroup!: THREE.Group;
  private fanGroup!: THREE.Group;
  private crankPulley!: THREE.Mesh;
  private altPulley!: THREE.Mesh;
  private wpPulley!: THREE.Mesh;
  private coil2Mat!: THREE.MeshStandardMaterial;
  private coolantMat!: THREE.MeshPhysicalMaterial;

  private clickables: THREE.Mesh[] = [];
  private explodables: ExplodableEntry[] = [];
  private anchorObjects = new Map<VitzPartId, THREE.Object3D>();
  private partHighlightMeshes = new Map<VitzPartId, THREE.MeshStandardMaterial[]>();
  private partObjectMap = new Map<VitzPartId, THREE.Object3D[]>();
  private allMeshes: THREE.Mesh[] = [];
  private meshIsolationDefaults = new Map<THREE.Material, MaterialIsolationState>();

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
    this.scene.fog = new THREE.Fog(0x0f141d, 9.5, 26);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 60);
    this.camera.position.set(3.2, 1.95, 3.65);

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
    this.renderer.toneMappingExposure = 1.14;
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
    this.controls.minDistance = 0.65;
    this.controls.maxDistance = 9.5;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.target.set(0, 0.68, 0.15);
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

  private trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    this.disposableGeometries.push(g);
    return g;
  };

  private trackMat = <T extends THREE.Material>(m: T): T => {
    this.disposableMaterials.push(m);
    return m;
  };

  private trackTex = <T extends THREE.Texture>(t: T): T => {
    this.disposableTextures.push(t);
    return t;
  };

  private cloneHighlightMat = (
    base: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial
  ): THREE.MeshStandardMaterial => {
    const cloned = base.clone();
    return this.trackMat(cloned);
  };

  private registerPartObject = (obj: THREE.Object3D, partId: VitzPartId) => {
    const existing = this.partObjectMap.get(partId) || [];
    if (!existing.includes(obj)) existing.push(obj);
    this.partObjectMap.set(partId, existing);
  };

  private registerClickable = (mesh: THREE.Mesh, partId: VitzPartId) => {
    mesh.userData.partId = partId;
    this.clickables.push(mesh);
    this.registerPartObject(mesh, partId);
    const mat = mesh.material;
    if (mat instanceof THREE.MeshStandardMaterial) {
      const list = this.partHighlightMeshes.get(partId) || [];
      if (!list.includes(mat)) list.push(mat);
      this.partHighlightMeshes.set(partId, list);
    }
  };

  private registerExplodable = (obj: THREE.Object3D, offset: THREE.Vector3) => {
    this.explodables.push({
      object: obj,
      basePos: obj.position.clone(),
      offset: offset.clone(),
    });
  };

  private registerAnchor = (partId: VitzPartId, obj: THREE.Object3D) => {
    this.anchorObjects.set(partId, obj);
  };

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ea, 2.2);
    key.position.set(4.5, 7.2, 5.2);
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

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rim.position.set(-4.2, 4.2, -4.6);
    this.scene.add(rim);

    const bayLight = new THREE.PointLight(0xe0f2fe, 2.0, 5.4);
    bayLight.position.set(0, 2.15, 1.5);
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
          ctx.strokeStyle = 'rgba(56,189,248,0.12)';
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

    // Soft grounded contact shadow under chassis
    const shadowTex = this.trackTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          const g = ctx.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, w / 2);
          g.addColorStop(0, 'rgba(0,0,0,0.72)');
          g.addColorStop(0.58, 'rgba(0,0,0,0.32)');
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
    const car = new THREE.Group();
    car.name = 'toyota_vitz_xp130';
    this.scene.add(car);

    this.mats = createSharedVitzMaterials(this.isSoftwareGl, this.trackMat);

    const ctx: SceneBuildContext = {
      isSoftwareGl: this.isSoftwareGl,
      maxAniso: this.renderer.capabilities.getMaxAnisotropy(),
      mats: this.mats,
      trackGeo: this.trackGeo,
      trackMat: this.trackMat,
      trackTex: this.trackTex,
      registerClickable: this.registerClickable,
      registerPartObject: this.registerPartObject,
      registerExplodable: this.registerExplodable,
      registerAnchor: this.registerAnchor,
      cloneHighlightMat: this.cloneHighlightMat,
    };

    const ext = buildVitzExterior(car, ctx);
    this.hoodPivot = ext.hoodPivot;

    const bay = buildVitzEngineBay(car, ctx);
    this.engineGroup = bay.engineGroup;
    this.fanGroup = bay.fanGroup;
    this.crankPulley = bay.crankPulley;
    this.altPulley = bay.altPulley;
    this.wpPulley = bay.wpPulley;
    this.coil2Mat = bay.coil2Mat;
    this.coolantMat = bay.coolantMat;

    // Cache car meshes and default material isolation properties
    car.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        this.allMeshes.push(child);
        const m = child.material;
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
          if (!this.meshIsolationDefaults.has(m)) {
            this.meshIsolationDefaults.set(m, {
              originalOpacity: m.opacity,
              originalTransparent: m.transparent,
              originalDepthWrite: m.depthWrite,
              originalColor: m.color ? m.color.clone() : null,
            });
          }
        }
      }
    });
  }

  public setState(partial: Partial<VitzSceneState>) {
    const prevIsolated = this.state.isolatedPartId;
    this.state = { ...this.state, ...partial };
    this.applyHighlightColors();
    if (partial.isolatedPartId !== undefined && partial.isolatedPartId !== prevIsolated) {
      this.applyIsolationMode();
    }
  }

  public resetVisibility() {
    this.state.isolatedPartId = null;
    this.state.explodeAmount = 0;
    this.applyIsolationMode();
    this.applyHighlightColors();
  }

  public setCameraPreset(preset: VitzCameraPreset) {
    const found = VITZ_CAMERA_PRESETS.find((p) => p.id === preset) || VITZ_CAMERA_PRESETS[0];
    _camTargetPos.set(found.pos[0], found.pos[1], found.pos[2]);
    _camTargetLook.set(found.target[0], found.target[1], found.target[2]);
    this.cameraTransitionActive = true;
  }

  public focusOnPart(partId: VitzPartId) {
    const spec = VITZ_PARTS[partId];
    if (!spec) return;
    _camTargetPos.set(spec.focusPos[0], spec.focusPos[1], spec.focusPos[2]);
    _camTargetLook.set(spec.focusTarget[0], spec.focusTarget[1], spec.focusTarget[2]);
    this.cameraTransitionActive = true;
  }

  public resetCamera() {
    this.setCameraPreset('overview');
  }

  private applyIsolationMode() {
    const isoId = this.state.isolatedPartId;

    // Collect materials belonging exclusively to the isolated part
    const keepMats = new Set<THREE.Material>();
    if (isoId) {
      const objs = this.partObjectMap.get(isoId) || [];
      objs.forEach((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
          keepMats.add(o.material);
        }
      });
    }

    // First restore every tracked material to its original baseline
    this.meshIsolationDefaults.forEach((def, mat) => {
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        mat.opacity = def.originalOpacity;
        mat.transparent = def.originalTransparent;
        mat.depthWrite = def.originalDepthWrite;
        if (def.originalColor) mat.color.copy(def.originalColor);
        mat.needsUpdate = true;
      }
    });

    if (!isoId) return;

    // Dim all non-isolated materials cleanly
    this.meshIsolationDefaults.forEach((def, mat) => {
      if (keepMats.has(mat)) return;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        mat.transparent = true;
        mat.opacity = Math.min(def.originalOpacity, 0.14);
        mat.depthWrite = false;
        mat.needsUpdate = true;
      }
    });
  }

  private applyHighlightColors() {
    this.partHighlightMeshes.forEach((mats, partId) => {
      let target = _zeroColor;
      let intensity = 0;

      if (this.state.selectedPartId === partId) {
        target = _highlightColor;
        intensity = 0.42;
      } else if (this.state.tourTargetPartId === partId) {
        target = _tourColor;
        intensity = 0.45;
      } else if (this.hoveredPartId === partId) {
        target = _highlightColor;
        intensity = 0.24;
      } else if (this.state.faultMode === 'clogged_air_filter' && partId === 'air_box') {
        target = _faultColor;
        intensity = 0.28;
      } else if (
        this.state.faultMode === 'overheating_thermostat' &&
        (partId === 'radiator' || partId === 'thermostat_housing')
      ) {
        target = _criticalColor;
        intensity = 0.28;
      } else if (this.state.faultMode === 'weak_battery' && partId === 'battery') {
        target = _faultColor;
        intensity = 0.28;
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
        this.coil2Mat.emissiveIntensity = 0.68;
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

  private emitLabelsNow() {
    if (!this.callbacks.onLabelsUpdate) return;
    if (!this.state.showLabels) {
      this.callbacks.onLabelsUpdate([]);
      return;
    }

    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const out: ProjectedLabel[] = [];

    this.anchorObjects.forEach((obj, partId) => {
      // Skip wheels in cramped labels mode unless selected
      if (partId.startsWith('wheel_') && this.state.selectedPartId !== partId) return;
      obj.getWorldPosition(_projVec);
      _projVec.project(this.camera);
      const visible = _projVec.z >= -1 && _projVec.z <= 1 && Math.abs(_projVec.x) <= 0.96 && Math.abs(_projVec.y) <= 0.9;
      if (!visible) return;
      out.push({
        partId,
        x: (_projVec.x * 0.5 + 0.5) * w,
        y: (-_projVec.y * 0.5 + 0.5) * h,
        visible: true,
      });
    });

    this.callbacks.onLabelsUpdate(out);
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

      // Smooth hood hinge damping
      const targetHoodAngle = this.state.hoodOpen ? -Math.PI / 3.1 : 0;
      this.hoodPivot.rotation.x = THREE.MathUtils.damp(
        this.hoodPivot.rotation.x,
        targetHoodAngle,
        7.5,
        delta
      );

      // Smooth exploded engine animation
      const clampedExplode = Math.max(0, Math.min(1, this.state.explodeAmount));
      this.currentExplode = THREE.MathUtils.damp(this.currentExplode, clampedExplode, 6.5, delta);
      for (let i = 0; i < this.explodables.length; i++) {
        const entry = this.explodables[i];
        entry.object.position.set(
          entry.basePos.x + entry.offset.x * this.currentExplode,
          entry.basePos.y + entry.offset.y * this.currentExplode,
          entry.basePos.z + entry.offset.z * this.currentExplode
        );
      }

      // Physics telemetry step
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

      // Engine vibration, pulleys, belt fan & lights
      if (this.state.engineRunning) {
        const misfireBoost = this.state.faultMode === 'bad_ignition_coil' ? 0.011 : 0;
        const vib = (this.currentRpm / 5500) * 0.007 + 0.0016 + misfireBoost;
        this.engineGroup.position.x = -0.1 + Math.sin(elapsed * 62) * vib;
        this.engineGroup.position.y = 0.6 + Math.cos(elapsed * 54) * vib;

        const beltSpeed = (this.currentRpm / 750) * 8.0;
        this.crankPulley.rotation.x += delta * beltSpeed;
        this.wpPulley.rotation.x += delta * beltSpeed * 1.3;
        this.altPulley.rotation.x += delta * beltSpeed * 1.9;
        if (step.coolingFanActive) {
          this.fanGroup.rotation.z +=
            delta * (this.state.faultMode === 'overheating_thermostat' ? 26 : 15);
        }
        this.mats.headlight.emissiveIntensity = 1.45;
        this.mats.drl.emissiveIntensity = 1.1;
        this.mats.taillight.emissiveIntensity = 0.9;
      } else {
        this.engineGroup.position.x = THREE.MathUtils.damp(this.engineGroup.position.x, -0.1, 10, delta);
        this.engineGroup.position.y = THREE.MathUtils.damp(this.engineGroup.position.y, 0.6, 10, delta);
        this.mats.headlight.emissiveIntensity = 0.25;
        this.mats.drl.emissiveIntensity = 0.3;
        this.mats.taillight.emissiveIntensity = 0.3;
      }

      // Smooth damped camera preset / part focus transitions
      if (this.cameraTransitionActive) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 6.2, delta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 6.2, delta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 6.2, delta);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camTargetLook.x, 6.2, delta);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camTargetLook.y, 6.2, delta);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camTargetLook.z, 6.2, delta);
        if (this.camera.position.distanceToSquared(_camTargetPos) < 0.0005) {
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

      // Throttle 3D projected labels to ~15 Hz only when enabled
      if (this.state.showLabels && elapsed - this.lastLabelsEmit >= 0.065) {
        this.lastLabelsEmit = elapsed;
        this.emitLabelsNow();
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
