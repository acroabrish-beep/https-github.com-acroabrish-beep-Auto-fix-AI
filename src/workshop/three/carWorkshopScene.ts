import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  CameraPreset,
  CircuitNodeId,
  CircuitState,
  ComponentId,
  EngineManagementState,
  IgnitionKeyState,
  MultimeterMode,
  ToolId,
} from '../trades/types';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { createWorkshopMaterials, type WorkshopMaterials } from './materials';
import {
  buildEngineCutawayAndPlumbing,
  buildRealisticWheelAssembly,
  buildSculptedExteriorTrim,
  createSculptedDoorGeometry,
  createSculptedHoodGeometry,
} from './realisticCarBuilder';
import { Multimeter3D } from './multimeter3d';

export interface SceneVisualState {
  hoodOpen: boolean;
  doorFLOpen: boolean;
  doorFROpen: boolean;
  trunkOpen: boolean;
  liftRaised: boolean;
  engineHoisted: boolean;
  xrayMode: boolean;
  engineRunning: boolean;
  rpm: number;
  oilDraining: boolean;
  overheating: boolean;
  removedComponents: Set<ComponentId>;
  selectedComponent: ComponentId | null;
  highlightedComponent: ComponentId | null;
  activeTool?: ToolId;
  multimeterMode?: MultimeterMode;
  probedComponent?: ComponentId | null;
  probedComponentName?: string;
  measurementValue?: string;
  measurementUnit?: string;
  measurementStatus?: 'pass' | 'warning' | 'fault';
  keyState?: IgnitionKeyState;
  circuit?: CircuitState;
  ems?: EngineManagementState;
  disconnectedConnectors?: Set<ComponentId>;
  redProbeNode?: CircuitNodeId;
  blackProbeNode?: CircuitNodeId;
  faultedComponents?: Set<ComponentId>;
}

export interface CarWorkshopSceneCallbacks {
  onComponentClick: (componentId: ComponentId | null) => void;
  onComponentHover: (componentId: ComponentId | null) => void;
}

interface CameraTargetSpec {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** Maps each visible harness loom to the component it feeds. */
const HARNESS_WIRE_COMPONENTS: Record<string, ComponentId> = {
  w_neg_ground: 'ground_strap',
  w_pos_main: 'battery_pos',
  w_main_fuse: 'main_fuse',
  w_alt_b_plus: 'alternator',
  w_ign_switch: 'ignition_switch',
  w_starter_ctrl: 'starter_relay',
  w_ecm_power: 'ecm_ecu',
  w_ecm_5v_trunk: 'ecm_ecu',
  w_inj_harness: 'fuel_injectors',
  w_inj_drop_0: 'fuel_injectors',
  w_inj_drop_1: 'fuel_injectors',
  w_inj_drop_2: 'fuel_injectors',
  w_inj_drop_3: 'fuel_injectors',
  w_ign_coils: 'ignition_coils',
  w_cmp_hall: 'cmp_sensor',
  w_maf: 'maf_sensor',
  w_tps: 'tps_throttle',
  w_ect: 'ect_sensor',
  w_ckp_shielded: 'ckp_sensor',
  w_o2_heated: 'o2_sensor',
  w_fuel_pump: 'fuel_pump',
};

const CAMERA_PRESETS: Record<CameraPreset, CameraTargetSpec> = {
  exterior: {
    position: new THREE.Vector3(4.6, 2.55, 4.9),
    target: new THREE.Vector3(0, 0.72, 0.15),
  },
  engine_bay: {
    position: new THREE.Vector3(1.55, 2.05, 2.75),
    target: new THREE.Vector3(0, 0.85, 1.38),
  },
  wiring: {
    position: new THREE.Vector3(-0.35, 1.15, 1.55),
    target: new THREE.Vector3(-0.45, 0.32, 0.1),
  },
  interior: {
    position: new THREE.Vector3(-1.35, 1.52, 0.45),
    target: new THREE.Vector3(-0.32, 0.92, 0.45),
  },
  undercarriage: {
    position: new THREE.Vector3(1.85, 0.95, 2.55),
    target: new THREE.Vector3(0, 1.25, 1.1),
  },
  wheel_brake: {
    position: new THREE.Vector3(-2.35, 1.15, 2.2),
    target: new THREE.Vector3(-0.88, 0.65, 1.32),
  },
  cutaway_top: {
    position: new THREE.Vector3(0.05, 5.4, 0.45),
    target: new THREE.Vector3(0, 0.65, 0.25),
  },
  engine_stand: {
    position: new THREE.Vector3(2.15, 2.45, 3.1),
    target: new THREE.Vector3(0, 1.65, 1.48),
  },
};

const _vec3 = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _dmmBodyPos = new THREE.Vector3();
const _dmmBodyQuat = new THREE.Quaternion();
const _dmmEuler = new THREE.Euler(-0.32, -0.58, 0);
const _redProbePos = new THREE.Vector3();
const _blackProbePos = new THREE.Vector3();
const _compWorldPos = new THREE.Vector3();
const _negWorldPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

export class CarWorkshopScene {
  private container: HTMLElement;
  private callbacks: CarWorkshopSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private materials: WorkshopMaterials;
  private multimeter3d!: Multimeter3D;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Component hit & animation maps
  private componentGroups = new Map<ComponentId, THREE.Group>();
  private componentBasePos = new Map<ComponentId, THREE.Vector3>();
  private componentRemovedOffset = new Map<ComponentId, THREE.Vector3>();
  private componentMaterials = new Map<ComponentId, THREE.MeshStandardMaterial[]>();
  private circuitNodeAnchors = new Map<CircuitNodeId, THREE.Object3D>();
  private wireHarnessMeshes = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }>();
  private mainFuseIndicatorMat: THREE.MeshStandardMaterial | null = null;
  private ignitionKeyPivot = new THREE.Group();
  private currentKeyAngle = 0;
  private raycastTargets: THREE.Object3D[] = [];
  private bodyShellMeshes: THREE.Mesh[] = [];
  private customBlenderGroup: THREE.Group | null = null;
  private headlightMats: THREE.MeshStandardMaterial[] = [];
  private drlMats: THREE.MeshStandardMaterial[] = [];
  private taillightMats: THREE.MeshStandardMaterial[] = [];
  private connectorPlugs = new Map<
    ComponentId,
    { obj: THREE.Object3D; basePos: THREE.Vector3; unplugOffset: THREE.Vector3; wireIds: string[] }
  >();

  // Articulated groups
  private liftCarriageGroup = new THREE.Group();
  private vehicleGroup = new THREE.Group();
  private hoodPivot = new THREE.Group();
  private doorFLPivot = new THREE.Group();
  private doorFRPivot = new THREE.Group();
  private trunkPivot = new THREE.Group();
  private engineAssemblyGroup = new THREE.Group();
  private hoistCraneGroup = new THREE.Group();
  private drainPanGroup = new THREE.Group();
  private oilStreamMesh!: THREE.Mesh;

  // Engine internal & drivetrain moving parts
  private crankshaftGroup = new THREE.Group();
  private pistons: THREE.Group[] = [];
  private conRods: THREE.Mesh[] = [];
  private intakeValves: THREE.Mesh[] = [];
  private exhaustValves: THREE.Mesh[] = [];
  private sparkFlashes: THREE.Mesh[] = [];
  private alternatorPulley!: THREE.Mesh;
  private camSprockets: THREE.Mesh[] = [];
  private crankPulley: THREE.Mesh | null = null;
  private waterPumpPulley: THREE.Mesh | null = null;
  private wheelSpinGroups: THREE.Group[] = [];
  private coolingFanGroup = new THREE.Group();
  private crankPhase = 0;

  // Smooth animated scalars
  private currentLiftY = 0;
  private currentHoistProgress = 0;
  private currentHoodAngle = 0;
  private currentDoorFLAngle = 0;
  private currentDoorFRAngle = 0;
  private currentTrunkAngle = 0;

  // Camera transition state
  private cameraGoalPos: THREE.Vector3 | null = null;
  private cameraGoalTarget: THREE.Vector3 | null = null;

  // Pointer interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private hoveredComponent: ComponentId | null = null;

  private state: SceneVisualState = {
    hoodOpen: false,
    doorFLOpen: false,
    doorFROpen: false,
    trunkOpen: false,
    liftRaised: false,
    engineHoisted: false,
    xrayMode: false,
    engineRunning: true,
    rpm: 850,
    oilDraining: false,
    overheating: false,
    removedComponents: new Set(),
    selectedComponent: null,
    highlightedComponent: null,
    activeTool: 'inspect',
    multimeterMode: 'dc_volts',
    probedComponent: null,
    probedComponentName: '',
    measurementValue: '12.60',
    measurementUnit: 'V DC',
    measurementStatus: 'pass',
    keyState: 'RUN',
    redProbeNode: 'BAT_POS',
    blackProbeNode: 'BAT_NEG',
    faultedComponents: new Set(),
  };

  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: CarWorkshopSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b111a);
    this.scene.fog = new THREE.FogExp2(0x0b111a, 0.032);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.copy(CAMERA_PRESETS.exterior.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 1.25;
    this.controls.maxDistance = 12.5;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.copy(CAMERA_PRESETS.exterior.target);
    this.controls.addEventListener('start', () => {
      // Cancel scripted camera transition when user grabs controls
      this.cameraGoalPos = null;
      this.cameraGoalTarget = null;
    });

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createWorkshopMaterials(this.textures, this.isSoftwareGl);

    this.setupLighting();
    this.buildWorkshopEnvironment();
    this.buildVehicle();

    this.multimeter3d = new Multimeter3D(maxAniso);
    this.multimeter3d.bodyGroup.position.set(2.68, 1.09, 1.48);
    this.scene.add(this.multimeter3d.rootGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.clock.start();
    this.tick();
  }

  private setupLighting() {
    // Warm key directional light (single shadow caster)
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(5.5, 8.5, 5.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 25;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Cool sky / workshop floor fill
    const hemi = new THREE.HemisphereLight(0xbcd9ff, 0x1e293b, 0.85);
    this.scene.add(hemi);

    // Rim light separating silhouette from obsidian bay background
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.15);
    rimLight.position.set(-5.5, 4.5, -5.5);
    this.scene.add(rimLight);

    // Overhead workshop bay LED panels on GPU
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const bayPanel1 = new THREE.RectAreaLight(0xe0f2fe, 4.5, 4.5, 1.2);
      bayPanel1.position.set(0, 4.8, 0.8);
      bayPanel1.lookAt(0, 0.6, 0.8);
      this.scene.add(bayPanel1);

      const bayPanel2 = new THREE.RectAreaLight(0xfef3c7, 2.8, 3.8, 1.0);
      bayPanel2.position.set(0, 4.8, -1.6);
      bayPanel2.lookAt(0, 0.6, -1.2);
      this.scene.add(bayPanel2);
    }
  }

  private buildWorkshopEnvironment() {
    // Concrete epoxy bay floor (y = 0)
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorColor,
      roughness: 0.72,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Contact shadow plane directly under vehicle
    const contactShadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 6.2),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    contactShadowPlane.rotation.x = -Math.PI / 2;
    contactShadowPlane.position.y = 0.012;
    this.scene.add(contactShadowPlane);

    // 2-Post Hydraulic Lift Columns
    const liftGroup = new THREE.Group();
    [-1.62, 1.62].forEach((xPos) => {
      const basePlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.05, 0.56),
        this.materials.liftSteel
      );
      basePlate.position.set(xPos, 0.025, 0.15);
      basePlate.receiveShadow = true;
      liftGroup.add(basePlate);

      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 3.45, 0.24),
        this.materials.liftYellow
      );
      post.position.set(xPos, 1.725, 0.15);
      post.castShadow = true;
      liftGroup.add(post);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.08, 0.28),
        this.materials.liftSteel
      );
      cap.position.set(xPos, 3.46, 0.15);
      liftGroup.add(cap);
    });

    // Overhead lift crossbar
    const crossbar = new THREE.Mesh(
      new THREE.BoxGeometry(3.52, 0.12, 0.16),
      this.materials.liftSteel
    );
    crossbar.position.set(0, 3.42, 0.15);
    liftGroup.add(crossbar);

    // Lift arms carriage (moves vertically with car)
    [-1.45, 1.45].forEach((xSign) => {
      const sleeve = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.36, 0.3),
        this.materials.liftSteel
      );
      sleeve.position.set(xSign * 1.12, 0.22, 0.15);
      this.liftCarriageGroup.add(sleeve);

      [-0.78, 0.85].forEach((zOff) => {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.07, 0.12),
          this.materials.liftYellow
        );
        arm.position.set(xSign * 0.72, 0.14, zOff * 0.65);
        arm.rotation.y = xSign * (zOff > 0 ? -0.35 : 0.35);
        this.liftCarriageGroup.add(arm);

        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.05, 16),
          this.materials.rubber
        );
        pad.position.set(xSign * 0.76, 0.18, zOff);
        this.liftCarriageGroup.add(pad);
      });
    });

    this.scene.add(liftGroup);
    this.scene.add(this.liftCarriageGroup);

    // Red Rolling Tool Cabinet (workshop left-back corner)
    const cabinet = new THREE.Group();
    cabinet.position.set(-2.95, 0, -1.85);
    cabinet.rotation.y = 0.42;
    const cabBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.96, 0.56),
      this.materials.cabinetRed
    );
    cabBody.position.y = 0.54;
    cabBody.castShadow = true;
    cabinet.add(cabBody);
    const cabTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.05, 0.58),
      this.materials.darkTrim
    );
    cabTop.position.y = 1.04;
    cabinet.add(cabTop);
    for (let d = 0; d < 4; d++) {
      const drawer = new THREE.Mesh(
        new THREE.BoxGeometry(1.04, 0.16, 0.03),
        this.materials.chrome
      );
      drawer.position.set(0, 0.24 + d * 0.21, 0.285);
      cabinet.add(drawer);
    }
    [-0.48, 0.48].forEach((cx) =>
      [-0.2, 0.2].forEach((cz) => {
        const caster = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12),
          this.materials.rubber
        );
        caster.rotation.z = Math.PI / 2;
        caster.position.set(cx, 0.05, cz);
        cabinet.add(caster);
      })
    );
    this.scene.add(cabinet);

    // Diagnostic Cart (right front corner)
    const cart = new THREE.Group();
    cart.position.set(2.85, 0, 1.55);
    cart.rotation.y = -0.58;
    const cartStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.95, 0.46),
      this.materials.liftSteel
    );
    cartStand.position.y = 0.52;
    cartStand.castShadow = true;
    cart.add(cartStand);
    const screenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.36, 0.05),
      this.materials.darkTrim
    );
    screenFrame.position.set(0, 1.18, -0.05);
    screenFrame.rotation.x = -0.2;
    cart.add(screenFrame);
    const screenGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
    );
    screenGlow.position.set(0, 1.18, -0.02);
    screenGlow.rotation.x = -0.2;
    cart.add(screenGlow);
    this.scene.add(cart);

    // Mobile Oil Drain Pan (slides under oil pan when lift raised or draining)
    this.drainPanGroup.position.set(2.25, 0, 2.2);
    const panBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.26, 0.14, 20),
      this.materials.darkTrim
    );
    panBase.position.y = 0.09;
    this.drainPanGroup.add(panBase);
    const oilPool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.02, 20),
      this.materials.oilStream
    );
    oilPool.position.y = 0.16;
    this.drainPanGroup.add(oilPool);
    this.scene.add(this.drainPanGroup);

    // Engine Hoist A-Frame Crane (slides forward when hoisting engine)
    this.hoistCraneGroup.position.set(0, 0, 3.6);
    this.hoistCraneGroup.visible = false;
    const hoistBaseL = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.08, 1.75),
      this.materials.cabinetRed
    );
    hoistBaseL.position.set(-0.52, 0.06, -0.55);
    this.hoistCraneGroup.add(hoistBaseL);
    const hoistBaseR = hoistBaseL.clone();
    hoistBaseR.position.x = 0.52;
    this.hoistCraneGroup.add(hoistBaseR);
    const hoistMast = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.45, 0.14),
      this.materials.cabinetRed
    );
    hoistMast.position.set(0, 1.25, 0.25);
    this.hoistCraneGroup.add(hoistMast);
    const hoistBoom = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 2.15),
      this.materials.cabinetRed
    );
    hoistBoom.position.set(0, 2.45, -0.68);
    hoistBoom.rotation.x = 0.12;
    this.hoistCraneGroup.add(hoistBoom);
    const hoistChain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.72, 10),
      this.materials.chrome
    );
    hoistChain.position.set(0, 2.1, -1.68);
    this.hoistCraneGroup.add(hoistChain);
    this.scene.add(this.hoistCraneGroup);
  }

  private registerComponent(
    id: ComponentId,
    group: THREE.Group,
    removedOffset = new THREE.Vector3(0, 0.45, 0)
  ) {
    group.userData.componentId = id;
    const mats: THREE.MeshStandardMaterial[] = [];

    group.traverse((child) => {
      child.userData.componentId = id;
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = !this.isSoftwareGl;
        mesh.receiveShadow = true;
        this.raycastTargets.push(mesh);

        // Clone material per component so hover/selection emissive highlights stay isolated
        if (!Array.isArray(mesh.material) && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const cloned = mesh.material.clone() as THREE.MeshStandardMaterial;
          mesh.material = cloned;
          mats.push(cloned);
        }
      }
    });

    this.componentGroups.set(id, group);
    this.componentBasePos.set(id, group.position.clone());
    this.componentRemovedOffset.set(id, removedOffset);
    this.componentMaterials.set(id, mats);
    return group;
  }

  private buildVehicle() {
    this.vehicleGroup.position.set(0, 0, 0);
    this.liftCarriageGroup.add(this.vehicleGroup);

    // 1. Structural Chassis Floorpan, Frame Rails & Firewall Bulkhead
    const floorpan = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.1, 4.14),
      this.materials.darkTrim
    );
    floorpan.position.set(0, 0.31, 0.05);
    this.vehicleGroup.add(floorpan);

    // Twin longitudinal chassis rails & engine-bay strut towers
    [-0.58, 0.58].forEach((rx) => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.12, 3.85),
        this.materials.liftSteel
      );
      rail.position.set(rx, 0.34, 0.08);
      this.vehicleGroup.add(rail);

      const strutTower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.15, 0.38, 16),
        this.materials.darkTrim
      );
      strutTower.position.set(rx * 1.08, 0.72, 1.32);
      this.vehicleGroup.add(strutTower);
    });

    // Firewall separating cabin & engine bay
    const firewall = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.56, 0.08),
      this.materials.darkTrim
    );
    firewall.position.set(0, 0.64, 0.76);
    this.vehicleGroup.add(firewall);

    // 1b. Sculpted Exterior Body Shell, Fenders, Wheel Arches, Grille, Headlights & Taillights
    const sculptedExterior = buildSculptedExteriorTrim(
      this.vehicleGroup,
      this.materials,
      this.isSoftwareGl
    );
    this.bodyShellMeshes.push(...sculptedExterior.bodyMeshes);
    this.headlightMats.push(...sculptedExterior.headlightMats);
    this.drlMats.push(...sculptedExterior.drlMats);
    this.taillightMats.push(...sculptedExterior.taillightMats);

    // Front Windshield & Rear Fastback Glass with dark ceramic frit border & wiper blades
    const windshieldFrit = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.73, 0.025),
      this.materials.ceramicFrit
    );
    windshieldFrit.position.set(0, 1.15, 0.6);
    windshieldFrit.rotation.x = -0.86;
    this.vehicleGroup.add(windshieldFrit);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.64, 0.038),
      this.materials.windowGlass
    );
    windshield.position.set(0, 1.15, 0.61);
    windshield.rotation.x = -0.86;
    windshield.renderOrder = 3;
    this.vehicleGroup.add(windshield);

    [-0.3, 0.28].forEach((wx) => {
      const wiper = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.015, 0.018),
        this.materials.darkTrim
      );
      wiper.position.set(wx, 0.94, 0.85);
      wiper.rotation.y = 0.06;
      wiper.rotation.z = 0.08;
      this.vehicleGroup.add(wiper);
    });

    const rearFrit = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.72, 0.025),
      this.materials.ceramicFrit
    );
    rearFrit.position.set(0, 1.16, -1.03);
    rearFrit.rotation.x = 0.88;
    this.vehicleGroup.add(rearFrit);

    const rearGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.64, 0.038),
      this.materials.windowGlass
    );
    rearGlass.position.set(0, 1.16, -1.04);
    rearGlass.rotation.x = 0.88;
    rearGlass.renderOrder = 3;
    this.vehicleGroup.add(rearGlass);

    // High-mount 3rd LED brake bar inside rear window top edge
    const thirdBrake = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.02, 0.025),
      this.materials.taillightGlow
    );
    thirdBrake.position.set(0, 1.36, -0.84);
    this.vehicleGroup.add(thirdBrake);

    // Engine bay aluminum strut tower brace bar (behind engine, leaves top clear for tool clicks)
    const strutBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 1.24, 12),
      this.materials.brushedAluminum
    );
    strutBar.rotation.z = Math.PI / 2;
    strutBar.position.set(0, 0.91, 0.86);
    this.vehicleGroup.add(strutBar);

    // 2. Sculpted Articulated Hood (Bonnet) + Under-Hood Pad + Latch
    this.hoodPivot.position.set(0, 0.94, 0.72);
    const hoodGroup = new THREE.Group();
    const hoodMesh = new THREE.Mesh(
      createSculptedHoodGeometry(),
      this.materials.carPaint
    );
    hoodMesh.castShadow = !this.isSoftwareGl;
    this.bodyShellMeshes.push(hoodMesh);
    hoodGroup.add(hoodMesh);

    const hoodPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.018, 0.96),
      this.materials.darkTrim
    );
    hoodPad.position.set(0, -0.055, 0.62);
    hoodPad.rotation.x = 0.06;
    hoodGroup.add(hoodPad);

    const hoodLatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.03, 0.07),
      this.materials.chrome
    );
    hoodLatch.position.set(0, -0.18, 1.38);
    hoodGroup.add(hoodLatch);
    this.registerComponent('hood', hoodGroup);
    this.hoodPivot.add(hoodGroup);
    this.vehicleGroup.add(this.hoodPivot);

    // 3. Sculpted Articulated Doors (FL & FR) with Aero Side Mirrors & Door Cards
    const sculptedDoorGeo = createSculptedDoorGeometry();
    const buildDoor = (isLeft: boolean) => {
      const sign = isLeft ? -1 : 1;
      const pivot = isLeft ? this.doorFLPivot : this.doorFRPivot;
      pivot.position.set(sign * 0.84, 0.65, 0.62);

      const doorGroup = new THREE.Group();
      const lowerSkin = new THREE.Mesh(sculptedDoorGeo, this.materials.carPaint);
      if (!isLeft) {
        lowerSkin.scale.x = 1;
      } else {
        lowerSkin.rotation.y = Math.PI;
        lowerSkin.position.z = -1.18;
      }
      this.bodyShellMeshes.push(lowerSkin);
      doorGroup.add(lowerSkin);

      // Sculpted lower gloss belt molding + interior cabin door card
      const beltMolding = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.042, 1.18),
        this.materials.glossTrim
      );
      beltMolding.position.set(sign * 0.008, 0.285, -0.59);
      doorGroup.add(beltMolding);

      const innerCard = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.48, 1.08),
        this.materials.cabinLeather
      );
      innerCard.position.set(-sign * 0.04, 0, -0.59);
      doorGroup.add(innerCard);

      // Upper door window frame trim + glass pane
      const doorRearFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.46, 0.055),
        this.materials.glossTrim
      );
      doorRearFrame.position.set(-sign * 0.015, 0.5, -1.12);
      doorRearFrame.rotation.z = sign * 0.08;
      doorGroup.add(doorRearFrame);

      const windowPane = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 0.43, 0.98),
        this.materials.windowGlass
      );
      windowPane.position.set(-sign * 0.015, 0.49, -0.59);
      windowPane.rotation.z = sign * 0.08;
      windowPane.renderOrder = 3;
      doorGroup.add(windowPane);

      // Side mirror housing + mirror glass + amber indicator
      const mirrorStalk = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.03, 0.05),
        this.materials.glossTrim
      );
      mirrorStalk.position.set(sign * 0.075, 0.31, -0.18);
      doorGroup.add(mirrorStalk);

      const mirrorCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.08, 0.13),
        this.materials.carPaint
      );
      mirrorCap.position.set(sign * 0.13, 0.34, -0.2);
      this.bodyShellMeshes.push(mirrorCap);
      doorGroup.add(mirrorCap);

      const mirrorSignal = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.014, 0.02),
        this.materials.amberSignal
      );
      mirrorSignal.position.set(sign * 0.13, 0.34, -0.135);
      doorGroup.add(mirrorSignal);

      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.038, 0.17),
        this.materials.chrome
      );
      handle.position.set(sign * 0.055, 0.16, -0.96);
      doorGroup.add(handle);

      this.registerComponent(isLeft ? 'door_fl' : 'door_fr', doorGroup);
      pivot.add(doorGroup);
      this.vehicleGroup.add(pivot);
    };
    buildDoor(true);
    buildDoor(false);

    // 4. Articulated Trunk Lid + Sport Lip Spoiler
    this.trunkPivot.position.set(0, 0.96, -1.26);
    const trunkGroup = new THREE.Group();
    const trunkMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.065, 0.72),
      this.materials.carPaint
    );
    trunkMesh.position.set(0, 0.01, -0.35);
    trunkMesh.rotation.x = 0.09;
    this.bodyShellMeshes.push(trunkMesh);
    trunkGroup.add(trunkMesh);

    const lipSpoiler = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.045, 0.08),
      this.materials.glossTrim
    );
    lipSpoiler.position.set(0, 0.015, -0.71);
    trunkGroup.add(lipSpoiler);

    this.registerComponent('trunk', trunkGroup);
    this.trunkPivot.add(trunkGroup);
    this.vehicleGroup.add(this.trunkPivot);

    // 5. Interior Cabin (Dashboard, Instrument Cluster, Steering Wheel, Sport Seats, OBD-II Port)
    this.buildInterior();

    // 6. Transmission & Exhaust
    this.buildDrivetrainAndExhaust();

    // 7. Four Wheels, Brakes & Suspension (FL is fully interactive/serviceable)
    this.buildWheelsBrakesSuspension();

    // 8. Interactive 4-Cylinder DOHC Engine & Bay Components
    this.buildEngineBay();
  }

  private buildInterior() {
    // Sport Bucket Seats with Side Bolsters & Headrests
    [-0.38, 0.38].forEach((sx) => {
      const cushion = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.12, 0.48),
        this.materials.cabinLeather
      );
      cushion.position.set(sx, 0.48, -0.02);
      this.vehicleGroup.add(cushion);

      const backrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.56, 0.12),
        this.materials.cabinLeather
      );
      backrest.position.set(sx, 0.8, -0.25);
      backrest.rotation.x = -0.18;
      this.vehicleGroup.add(backrest);

      // Angled seat side bolsters
      [-0.2, 0.2].forEach((bx) => {
        const bolster = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.48, 0.15),
          this.materials.cabinLeather
        );
        bolster.position.set(sx + bx, 0.78, -0.21);
        bolster.rotation.x = -0.18;
        bolster.rotation.z = bx < 0 ? -0.16 : 0.16;
        this.vehicleGroup.add(bolster);
      });

      const headrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.18, 0.09),
        this.materials.cabinLeather
      );
      headrest.position.set(sx, 1.15, -0.32);
      this.vehicleGroup.add(headrest);
    });

    // Center Console & Gear Selector
    const consoleBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.88),
      this.materials.dashboardMatte
    );
    consoleBox.position.set(0, 0.48, -0.04);
    this.vehicleGroup.add(consoleBox);

    const shifterStalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10),
      this.materials.chrome
    );
    shifterStalk.position.set(0, 0.65, 0.14);
    const shifterKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 12),
      this.materials.cabinLeather
    );
    shifterKnob.position.set(0, 0.74, 0.14);
    this.vehicleGroup.add(shifterStalk, shifterKnob);

    // Rear bench
    const rearBench = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.2, 0.52),
      this.materials.cabinLeather
    );
    rearBench.position.set(0, 0.5, -0.78);
    this.vehicleGroup.add(rearBench);

    // Dashboard & Illuminated Digital/Analog Instrument Cluster + Infotainment Screen
    const dashGroup = new THREE.Group();
    dashGroup.position.set(0, 0.83, 0.52);
    const dashBeam = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.28, 0.36),
      this.materials.dashboardMatte
    );
    dashGroup.add(dashBeam);

    const centerScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.02),
      this.materials.dashClusterMat
    );
    centerScreen.position.set(0, 0.13, -0.15);
    dashGroup.add(centerScreen);

    const clusterScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.135),
      this.materials.dashClusterMat
    );
    clusterScreen.position.set(-0.38, 0.055, -0.184);
    clusterScreen.rotation.y = Math.PI;
    dashGroup.add(clusterScreen);

    // Steering Column, Hub & 3-Spoke Sport Wheel
    const steeringCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.04, 0.24, 14),
      this.materials.darkTrim
    );
    steeringCol.rotation.x = Math.PI / 2 - 0.32;
    steeringCol.position.set(-0.38, 0.01, -0.18);
    dashGroup.add(steeringCol);

    const steeringRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.019, 12, 28),
      this.materials.cabinLeather
    );
    steeringRim.position.set(-0.38, 0.03, -0.28);
    steeringRim.rotation.x = 0.32;
    dashGroup.add(steeringRim);

    // 3 metallic spokes inside steering wheel
    [0, Math.PI, -Math.PI / 2].forEach((spAngle) => {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.022, 0.016),
        this.materials.brushedAluminum
      );
      spoke.position.set(
        -0.38 + Math.cos(spAngle) * 0.08,
        0.03 + Math.sin(spAngle) * 0.08,
        -0.28
      );
      spoke.rotation.x = 0.32;
      spoke.rotation.z = spAngle;
      dashGroup.add(spoke);
    });

    const airbagHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.04, 16),
      this.materials.darkTrim
    );
    airbagHub.position.set(-0.38, 0.03, -0.28);
    airbagHub.rotation.x = Math.PI / 2 + 0.32;
    dashGroup.add(airbagHub);

    this.registerComponent('dashboard', dashGroup);
    this.vehicleGroup.add(dashGroup);

    // OBD-II 16-Pin Port under driver dash
    const obdGroup = new THREE.Group();
    obdGroup.position.set(-0.46, 0.64, 0.42);
    const obdSocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.06, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.55,
      })
    );
    obdGroup.add(obdSocket);
    this.registerComponent('obd_port', obdGroup);
    this.vehicleGroup.add(obdGroup);
    this.registerNodeAnchor('OBD_PIN16', obdGroup, 0, 0.03, 0);

    // Ignition Switch Cylinder & Key on Steering Column
    const ignGroup = new THREE.Group();
    ignGroup.position.set(-0.24, 0.81, 0.25);
    const ignHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 0.08, 16),
      this.materials.chrome
    );
    ignHousing.rotation.z = Math.PI / 2;
    ignGroup.add(ignHousing);

    this.ignitionKeyPivot.position.set(0.045, 0, 0);
    const keyBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.008, 0.022),
      this.materials.steel
    );
    keyBlade.position.x = 0.015;
    const keyHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.016, 0.038),
      this.materials.darkTrim
    );
    keyHead.position.x = 0.045;
    this.ignitionKeyPivot.add(keyBlade, keyHead);
    ignGroup.add(this.ignitionKeyPivot);
    this.registerComponent('ignition_switch', ignGroup, new THREE.Vector3(0.14, 0.14, -0.05));
    this.vehicleGroup.add(ignGroup);

    this.registerNodeAnchor('IGN_ACC', ignGroup, 0, 0.03, 0.02);
    this.registerNodeAnchor('IGN_RUN', ignGroup, 0, 0.03, 0);
    this.registerNodeAnchor('IGN_START', ignGroup, 0, 0.03, -0.02);

    // Cabin Accessory Fuse Bus near driver kick-panel
    const accAnchorHost = new THREE.Object3D();
    accAnchorHost.position.set(-0.56, 0.78, 0.48);
    this.vehicleGroup.add(accAnchorHost);
    this.circuitNodeAnchors.set('ACCESSORY_BUS', accAnchorHost);
  }

  private buildDrivetrainAndExhaust() {
    const transGroup = new THREE.Group();
    transGroup.position.set(0, 0.48, 0.72);
    const bellhousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.48, 16),
      this.materials.brushedAluminum
    );
    bellhousing.rotation.x = Math.PI / 2;
    transGroup.add(bellhousing);
    const gearboxTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.26, 0.36),
      this.materials.castIron
    );
    gearboxTail.position.set(0, -0.02, -0.32);
    transGroup.add(gearboxTail);
    this.registerComponent('transmission', transGroup);
    this.vehicleGroup.add(transGroup);

    // Exhaust manifold & pipe
    const exhaustGroup = new THREE.Group();
    exhaustGroup.position.set(0.24, 0.28, -0.25);
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 2.8, 12),
      this.materials.steel
    );
    pipe.rotation.x = Math.PI / 2;
    exhaustGroup.add(pipe);
    const cat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.42, 16),
      this.materials.steel
    );
    cat.rotation.x = Math.PI / 2;
    cat.position.z = 0.45;
    exhaustGroup.add(cat);
    const muffler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.48, 16),
      this.materials.chrome
    );
    muffler.rotation.x = Math.PI / 2;
    muffler.position.z = -1.35;
    exhaustGroup.add(muffler);
    this.registerComponent('exhaust', exhaustGroup);
    this.vehicleGroup.add(exhaustGroup);
  }

  private buildWheelsBrakesSuspension() {
    const corners: Array<{ x: number; z: number; interactive: boolean }> = [
      { x: -0.84, z: 1.32, interactive: true }, // Front Left (serviceable corner)
      { x: 0.84, z: 1.32, interactive: false },
      { x: -0.84, z: -1.32, interactive: false },
      { x: 0.84, z: -1.32, interactive: false },
    ];

    corners.forEach(({ x, z, interactive }) => {
      const sign = x < 0 ? -1 : 1;

      // Cross-drilled & slotted Ventilated Brake Rotor + Hub Hat
      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(x - sign * 0.08, 0.36, z);
      const rotorMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.205, 0.034, 28),
        this.materials.rotor
      );
      rotorMesh.rotation.z = Math.PI / 2;
      const rotorHat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.09, 0.052, 20),
        this.materials.darkTrim
      );
      rotorHat.rotation.z = Math.PI / 2;
      rotorGroup.add(rotorMesh, rotorHat);
      if (interactive) {
        this.registerComponent('brake_rotor', rotorGroup);
      }
      this.vehicleGroup.add(rotorGroup);

      // MacPherson Coilover Strut + Upper Camber Mount + Helical Coil Spring
      const strutGroup = new THREE.Group();
      strutGroup.position.set(x - sign * 0.22, 0.64, z);
      const damper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.034, 0.56, 14),
        this.materials.darkTrim
      );
      const pistonRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.24, 12),
        this.materials.chrome
      );
      pistonRod.position.y = 0.2;
      const topMount = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, 0.028, 16),
        this.materials.alloyWheel
      );
      topMount.position.y = 0.3;
      strutGroup.add(damper, pistonRod, topMount);

      // Helical coil spring via TubeGeometry
      const helixPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 54; i++) {
        const t = (i / 54) * Math.PI * 9;
        helixPts.push(new THREE.Vector3(Math.cos(t) * 0.072, -0.05 + (i / 54) * 0.31, Math.sin(t) * 0.072));
      }
      const springGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 54, 0.013, 8, false);
      const springMesh = new THREE.Mesh(springGeo, this.materials.coilSpringBlue);
      strutGroup.add(springMesh);

      if (interactive) {
        this.registerComponent('suspension_strut', strutGroup);
      }
      this.vehicleGroup.add(strutGroup);

      // Lower A-Arm Control Arm + Ball Joint
      const armGroup = new THREE.Group();
      armGroup.position.set(x - sign * 0.36, 0.3, z);
      const armBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.04, 0.16),
        this.materials.castIron
      );
      const ballJoint = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.06, 12),
        this.materials.steel
      );
      ballJoint.position.set(sign * 0.17, 0.02, 0);
      armGroup.add(armBar, ballJoint);
      if (interactive) {
        this.registerComponent('control_arm', armGroup);
      }
      this.vehicleGroup.add(armGroup);

      // Interactive 4-Piston Caliper + Pads on Front Left (and visual calipers on other corners)
      if (interactive) {
        const caliperGroup = new THREE.Group();
        caliperGroup.position.set(x - sign * 0.08, 0.44, z + 0.15);
        const calBody = new THREE.Mesh(
          new THREE.BoxGeometry(0.115, 0.17, 0.135),
          this.materials.caliperRed
        );
        const bleedNipple = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.008, 0.028, 8),
          this.materials.brass
        );
        bleedNipple.position.set(sign * 0.04, 0.09, 0);
        caliperGroup.add(calBody, bleedNipple);
        this.registerComponent('brake_caliper', caliperGroup, new THREE.Vector3(-0.32, 0.25, 0.18));
        this.vehicleGroup.add(caliperGroup);

        const padsGroup = new THREE.Group();
        padsGroup.position.set(x - sign * 0.08, 0.44, z + 0.14);
        const pad1 = new THREE.Mesh(
          new THREE.BoxGeometry(0.025, 0.115, 0.095),
          this.materials.padFriction
        );
        pad1.position.x = -0.028;
        const pad2 = pad1.clone();
        pad2.position.x = 0.028;
        padsGroup.add(pad1, pad2);
        this.registerComponent('brake_pads', padsGroup, new THREE.Vector3(-0.48, 0.05, 0.28));
        this.vehicleGroup.add(padsGroup);
      } else {
        const calVisual = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.15, 0.12),
          this.materials.caliperRed
        );
        calVisual.position.set(x - sign * 0.08, 0.44, z + 0.15);
        this.vehicleGroup.add(calVisual);
      }

      // Sculpted Tire & 5-Twin-Spoke Alloy Wheel Assembly
      const wheelBuilt = buildRealisticWheelAssembly(this.materials, sign);
      wheelBuilt.group.position.set(x, 0.36, z);
      this.wheelSpinGroups.push(wheelBuilt.spinGroup);

      if (interactive) {
        this.registerComponent('wheel_fl', wheelBuilt.group, new THREE.Vector3(-0.78, -0.02, 0.48));
      }
      this.vehicleGroup.add(wheelBuilt.group);
    });
  }

  private buildEngineBay() {
    this.engineAssemblyGroup.position.set(0, 0.56, 1.38);
    this.vehicleGroup.add(this.engineAssemblyGroup);

    // 1. Finned Engine Block & Ribbed Aluminum Sump Oil Pan
    const blockGroup = new THREE.Group();
    const blockCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.62),
      this.materials.castIron
    );
    blockCore.position.y = -0.01;
    blockGroup.add(blockCore);

    // Lower ribbed aluminum oil pan sump
    const oilPan = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.54),
      this.materials.brushedAluminum
    );
    oilPan.position.y = -0.19;
    blockGroup.add(oilPan);
    this.registerComponent('engine_block', blockGroup);
    this.engineAssemblyGroup.add(blockGroup);

    // 1b. Cutaway Honed Sleeves, Twin Camshafts + Sprockets, Crank/Water Pulleys, Belt, Intake/Exhaust Manifolds & Hoses
    const cutawayExtras = buildEngineCutawayAndPlumbing(this.engineAssemblyGroup, this.materials);
    this.camSprockets.push(...cutawayExtras.camSprockets);
    this.crankPulley = cutawayExtras.crankPulley;
    this.waterPumpPulley = cutawayExtras.waterPumpPulley;

    // 2. Pistons, Connecting Rods, Crankshaft, Valves & Spark Flashes
    const pistonsGroup = new THREE.Group();
    const zOffsets = [-0.21, -0.07, 0.07, 0.21];
    zOffsets.forEach((pz) => {
      const pWrap = new THREE.Group();
      pWrap.position.set(0, 0.12, pz);
      const pistonHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.065, 18),
        this.materials.chrome
      );
      pWrap.add(pistonHead);
      pistonsGroup.add(pWrap);
      this.pistons.push(pWrap);

      const rod = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.17, 0.024),
        this.materials.steel
      );
      rod.position.set(0, 0.03, pz);
      pistonsGroup.add(rod);
      this.conRods.push(rod);

      // Spark flash cone
      const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 10, 10),
        this.materials.sparkFlash.clone()
      );
      flash.position.set(0, 0.2, pz);
      pistonsGroup.add(flash);
      this.sparkFlashes.push(flash);
    });
    this.registerComponent('pistons', pistonsGroup);
    this.engineAssemblyGroup.add(pistonsGroup);

    // Crankshaft
    const crankParent = new THREE.Group();
    crankParent.position.set(0, -0.06, 0);
    const crankShaftBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.68, 16),
      this.materials.steel
    );
    crankShaftBar.rotation.x = Math.PI / 2;
    this.crankshaftGroup.add(crankShaftBar);
    zOffsets.forEach((cz, idx) => {
      const cw = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.038, 0.03),
        this.materials.castIron
      );
      cw.position.set(0, idx === 0 || idx === 3 ? 0.03 : -0.03, cz);
      this.crankshaftGroup.add(cw);
    });
    crankParent.add(this.crankshaftGroup);
    this.registerComponent('crankshaft', crankParent);
    this.engineAssemblyGroup.add(crankParent);

    // Intake & Exhaust Valves
    const valvesGroup = new THREE.Group();
    zOffsets.forEach((vz) => {
      const intake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.008, 0.08, 10),
        this.materials.chrome
      );
      intake.position.set(-0.045, 0.24, vz);
      valvesGroup.add(intake);
      this.intakeValves.push(intake);

      const exhaust = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.008, 0.08, 10),
        this.materials.brass
      );
      exhaust.position.set(0.045, 0.24, vz);
      valvesGroup.add(exhaust);
      this.exhaustValves.push(exhaust);
    });
    this.registerComponent('valves', valvesGroup);
    this.engineAssemblyGroup.add(valvesGroup);

    // 3. Removable DOHC Valve Cover
    const valveCoverGroup = new THREE.Group();
    valveCoverGroup.position.set(0, 0.26, 0);
    const coverShell = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.085, 0.58),
      this.materials.brushedAluminum
    );
    valveCoverGroup.add(coverShell);
    this.registerComponent('valve_cover', valveCoverGroup, new THREE.Vector3(0.58, 0.32, 0.1));
    this.engineAssemblyGroup.add(valveCoverGroup);

    // 4. Oil Filler Cap (atop valve cover)
    const oilCapGroup = new THREE.Group();
    oilCapGroup.position.set(0.08, 0.32, 0.19);
    const capMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.035, 16),
      this.materials.liftYellow
    );
    oilCapGroup.add(capMesh);
    this.registerComponent('oil_filler_cap', oilCapGroup, new THREE.Vector3(0.45, 0.22, 0.22));
    this.engineAssemblyGroup.add(oilCapGroup);

    // 5. Oil Dipstick
    const dipstickGroup = new THREE.Group();
    dipstickGroup.position.set(-0.22, 0.24, 0.14);
    const dipTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.26, 10),
      this.materials.steel
    );
    dipTube.rotation.z = 0.28;
    dipstickGroup.add(dipTube);
    const dipLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.025, 0.008, 8, 16),
      this.materials.liftYellow
    );
    dipLoop.position.set(-0.04, 0.13, 0);
    dipstickGroup.add(dipLoop);
    this.registerComponent('oil_dipstick', dipstickGroup, new THREE.Vector3(-0.18, 0.28, 0.12));
    this.engineAssemblyGroup.add(dipstickGroup);

    // 6. Spin-On Oil Filter (lower left side of block)
    const oilFilterGroup = new THREE.Group();
    oilFilterGroup.position.set(-0.31, -0.09, 0.1);
    const filterCan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.13, 18),
      this.materials.oilFilterOrange
    );
    filterCan.rotation.z = Math.PI / 2;
    oilFilterGroup.add(filterCan);
    this.registerComponent('oil_filter', oilFilterGroup, new THREE.Vector3(-0.32, -0.15, 0.15));
    this.engineAssemblyGroup.add(oilFilterGroup);

    // 7. Brass Oil Sump Drain Plug + Animated Drain Stream
    const drainPlugGroup = new THREE.Group();
    drainPlugGroup.position.set(0, -0.265, 0.08);
    const plugBolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.032, 6),
      this.materials.brass
    );
    drainPlugGroup.add(plugBolt);
    this.registerComponent('oil_drain_plug', drainPlugGroup, new THREE.Vector3(0.24, -0.18, 0.2));
    this.engineAssemblyGroup.add(drainPlugGroup);

    this.oilStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.022, 0.9, 10),
      this.materials.oilStream
    );
    this.oilStreamMesh.position.set(0, -0.72, 0.08);
    this.oilStreamMesh.visible = false;
    this.engineAssemblyGroup.add(this.oilStreamMesh);

    // 8. Ignition Coils & Spark Plugs (4x)
    const coilsGroup = new THREE.Group();
    coilsGroup.position.set(0, 0.325, 0);
    zOffsets.forEach((cz) => {
      const coil = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.045, 0.065),
        this.materials.darkTrim
      );
      coil.position.set(0, 0, cz);
      coilsGroup.add(coil);
    });
    this.registerComponent('ignition_coils', coilsGroup, new THREE.Vector3(0.42, 0.25, -0.12));
    this.engineAssemblyGroup.add(coilsGroup);

    const plugsGroup = new THREE.Group();
    plugsGroup.position.set(0, 0.29, 0);
    zOffsets.forEach((pz) => {
      const ceramic = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.06, 12),
        this.materials.ceramicWhite
      );
      ceramic.position.set(0, 0.01, pz);
      plugsGroup.add(ceramic);
      const hex = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.022, 6),
        this.materials.chrome
      );
      hex.position.set(0, -0.022, pz);
      plugsGroup.add(hex);
    });
    this.registerComponent('spark_plugs', plugsGroup, new THREE.Vector3(0.32, 0.34, 0.14));
    this.engineAssemblyGroup.add(plugsGroup);

    // 9. Air Filter Box & Pleated Air Filter Element
    const airBoxGroup = new THREE.Group();
    airBoxGroup.position.set(0.46, 0.21, 0.15);
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.32),
      this.materials.darkTrim
    );
    airBoxGroup.add(boxMesh);
    this.registerComponent('air_filter_box', airBoxGroup, new THREE.Vector3(0.35, 0.26, 0.25));
    this.engineAssemblyGroup.add(airBoxGroup);

    const airFilterGroup = new THREE.Group();
    airFilterGroup.position.set(0.46, 0.17, 0.15);
    const filterPleats = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.055, 0.27),
      this.materials.airFilterPaper
    );
    airFilterGroup.add(filterPleats);
    this.registerComponent('air_filter', airFilterGroup, new THREE.Vector3(0.46, 0.32, 0.28));
    this.engineAssemblyGroup.add(airFilterGroup);

    // 10. 12V AGM Battery + Technical Top Label + Negative & Positive Terminals
    const batteryGroup = new THREE.Group();
    batteryGroup.position.set(-0.5, 0.16, 0.06);
    const batBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.21, 0.32),
      this.materials.batteryCase
    );
    const batLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.26),
      this.materials.batteryLabelMat
    );
    batLabel.rotation.x = -Math.PI / 2;
    batLabel.position.y = 0.107;
    batteryGroup.add(batBody, batLabel);
    this.registerComponent('battery', batteryGroup, new THREE.Vector3(-0.36, 0.38, 0.22));
    this.engineAssemblyGroup.add(batteryGroup);

    const negGroup = new THREE.Group();
    negGroup.position.set(-0.56, 0.28, -0.02);
    const negClamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.04, 14),
      this.materials.batteryNegBlack
    );
    negGroup.add(negClamp);
    this.registerComponent('battery_neg', negGroup, new THREE.Vector3(-0.08, 0.14, -0.06));
    this.engineAssemblyGroup.add(negGroup);

    const posGroup = new THREE.Group();
    posGroup.position.set(-0.44, 0.28, 0.14);
    const posClamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.04, 14),
      this.materials.batteryPosRed
    );
    posGroup.add(posClamp);
    this.registerComponent('battery_pos', posGroup, new THREE.Vector3(0.08, 0.14, 0.06));
    this.engineAssemblyGroup.add(posGroup);

    // 11. Alternator with spinning pulley
    const altGroup = new THREE.Group();
    altGroup.position.set(-0.32, 0.12, 0.36);
    const altHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.14, 18),
      this.materials.brushedAluminum
    );
    altHousing.rotation.x = Math.PI / 2;
    altGroup.add(altHousing);
    this.alternatorPulley = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16),
      this.materials.chrome
    );
    this.alternatorPulley.rotation.x = Math.PI / 2;
    this.alternatorPulley.position.z = 0.09;
    altGroup.add(this.alternatorPulley);
    this.registerComponent('alternator', altGroup);
    this.engineAssemblyGroup.add(altGroup);

    // 12. Radiator & Spinning Cooling Fan
    const radGroup = new THREE.Group();
    radGroup.position.set(0, 0.1, 0.62);
    const radCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.38, 0.06),
      this.materials.brushedAluminum
    );
    radGroup.add(radCore);
    this.coolingFanGroup.position.set(0, 0, -0.05);
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.15, 0.015),
        this.materials.darkTrim
      );
      const ang = (b / 6) * Math.PI * 2;
      blade.position.set(Math.cos(ang) * 0.085, Math.sin(ang) * 0.085, 0);
      blade.rotation.z = ang + 0.35;
      this.coolingFanGroup.add(blade);
    }
    radGroup.add(this.coolingFanGroup);
    this.registerComponent('radiator', radGroup);
    this.engineAssemblyGroup.add(radGroup);

    // 13. Coolant Expansion Reservoir
    const coolantGroup = new THREE.Group();
    coolantGroup.position.set(0.44, 0.22, 0.44);
    const tankMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.16, 16),
      this.materials.coolantTankPlastic
    );
    tankMesh.renderOrder = 4;
    coolantGroup.add(tankMesh);
    const liquidMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.09, 16),
      this.materials.coolantLiquid
    );
    liquidMesh.position.y = -0.025;
    coolantGroup.add(liquidMesh);
    this.registerComponent('coolant_reservoir', coolantGroup);
    this.engineAssemblyGroup.add(coolantGroup);

    // 14. Thermostat Housing
    const thermoGroup = new THREE.Group();
    thermoGroup.position.set(0.18, 0.18, 0.36);
    const thermoBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.058, 0.08, 14),
      this.materials.brushedAluminum
    );
    thermoGroup.add(thermoBody);
    this.registerComponent('thermostat_housing', thermoGroup, new THREE.Vector3(0.16, 0.24, 0.2));
    this.engineAssemblyGroup.add(thermoGroup);

    // 15. Complete Battery, Starting & Charging Electrical Components + 3D Node Anchors & Wiring Harness
    this.buildElectricalSystemNodesAndHarness();
  }

  private registerNodeAnchor(id: CircuitNodeId, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const anchor = new THREE.Object3D();
    anchor.position.set(x, y, z);
    parent.add(anchor);
    this.circuitNodeAnchors.set(id, anchor);
  }

  private createHarnessWire(
    wireId: string,
    parent: THREE.Object3D,
    pts: THREE.Vector3[],
    baseColor: number,
    radius = 0.0085
  ) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 18, radius, 8, false);
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.55,
      metalness: 0.15,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !this.isSoftwareGl;
    parent.add(mesh);
    this.wireHarnessMeshes.set(wireId, { mesh, mat });

    // Make the visible harness loom selectable in the 3D bay: clicking a wire
    // selects the electrical component it feeds (same inspector & tool flow).
    const harnessComponent = HARNESS_WIRE_COMPONENTS[wireId];
    if (harnessComponent) {
      mesh.userData.componentId = harnessComponent;
      this.raycastTargets.push(mesh);
    }
  }

  private buildElectricalSystemNodesAndHarness() {
    // Battery terminal & coil node anchors
    const batPosGroup = this.componentGroups.get('battery_pos');
    const batNegGroup = this.componentGroups.get('battery_neg');
    const altGroup = this.componentGroups.get('alternator');
    const coilsGroup = this.componentGroups.get('ignition_coils');

    if (batPosGroup) this.registerNodeAnchor('BAT_POS', batPosGroup, 0, 0.028, 0);
    if (batNegGroup) this.registerNodeAnchor('BAT_NEG', batNegGroup, 0, 0.028, 0);
    if (altGroup) this.registerNodeAnchor('ALT_B_PLUS', altGroup, 0, 0.055, -0.06);
    if (coilsGroup) this.registerNodeAnchor('ECU_IGN_RAIL', coilsGroup, 0, 0.032, 0.06);

    // 1. Braided Chassis Ground Strap (Engine block -> left chassis rail)
    const groundGroup = new THREE.Group();
    groundGroup.position.set(-0.58, 0.08, -0.08);
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(0.14, -0.02, 0.04),
      new THREE.Vector3(0.28, -0.06, 0.1),
    ]);
    const strapMesh = new THREE.Mesh(
      new THREE.TubeGeometry(strapCurve, 12, 0.011, 8, false),
      this.materials.copper
    );
    const lugBolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.022, 6),
      this.materials.brass
    );
    lugBolt.position.set(0, 0.025, 0);
    groundGroup.add(strapMesh, lugBolt);
    this.registerComponent('ground_strap', groundGroup, new THREE.Vector3(-0.16, 0.18, -0.08));
    this.engineAssemblyGroup.add(groundGroup);
    this.registerNodeAnchor('CHASSIS_GND', groundGroup, 0, 0.038, 0);

    // 2. 80A Fusible Link Cartridge (Alternator B+ -> Battery+)
    const fusibleGroup = new THREE.Group();
    fusibleGroup.position.set(-0.44, 0.23, 0.24);
    const linkBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.036, 0.075),
      this.materials.ceramicWhite
    );
    const linkCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.016, 0.055),
      this.materials.brass
    );
    linkCap.position.y = 0.018;
    fusibleGroup.add(linkBody, linkCap);
    this.registerComponent('fusible_link', fusibleGroup, new THREE.Vector3(-0.12, 0.24, 0.12));
    this.engineAssemblyGroup.add(fusibleGroup);
    this.registerNodeAnchor('FUSIBLE_LINK_OUT', fusibleGroup, 0, 0.032, 0);

    // 3. 40A Main Fuse Box Module (Inner Left Fender)
    const fuseBoxGroup = new THREE.Group();
    fuseBoxGroup.position.set(-0.63, 0.22, 0.26);
    const fuseBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.065, 0.14),
      this.materials.darkTrim
    );
    const fuseCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.032, 0.065),
      this.materials.caliperRed
    );
    fuseCap.position.set(0, 0.038, -0.02);
    const indicatorMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.7,
    });
    this.mainFuseIndicatorMat = indicatorMat;
    const fuseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.02), indicatorMat);
    fuseBridge.position.set(0, 0.056, -0.02);
    fuseBoxGroup.add(fuseBase, fuseCap, fuseBridge);
    this.registerComponent('main_fuse', fuseBoxGroup, new THREE.Vector3(-0.18, 0.28, 0.08));
    this.engineAssemblyGroup.add(fuseBoxGroup);
    this.registerNodeAnchor('MAIN_FUSE_IN', fuseBoxGroup, 0.025, 0.05, -0.035);
    this.registerNodeAnchor('MAIN_FUSE_OUT', fuseBoxGroup, -0.025, 0.05, 0.035);

    // 4. Starter Relay (Cube Relay seated beside Main Fuse)
    const relayGroup = new THREE.Group();
    relayGroup.position.set(-0.63, 0.23, 0.42);
    const relayCube = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.072, 0.065),
      this.materials.batteryCase
    );
    const relayStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.067, 0.014, 0.067),
      this.materials.coilSpringBlue
    );
    relayStripe.position.y = 0.02;
    relayGroup.add(relayCube, relayStripe);
    this.registerComponent('starter_relay', relayGroup, new THREE.Vector3(-0.22, 0.28, 0.14));
    this.engineAssemblyGroup.add(relayGroup);
    this.registerNodeAnchor('STARTER_RELAY_OUT', relayGroup, 0, 0.044, 0);

    // 5. Voltage Regulator Module (Alternator Rear)
    const regGroup = new THREE.Group();
    regGroup.position.set(-0.32, 0.13, 0.26);
    const regBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.075, 0.042),
      this.materials.darkTrim
    );
    const regFins = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.055, 0.018),
      this.materials.brushedAluminum
    );
    regFins.position.z = -0.022;
    regGroup.add(regBody, regFins);
    this.registerComponent('voltage_regulator', regGroup, new THREE.Vector3(-0.14, 0.26, -0.14));
    this.engineAssemblyGroup.add(regGroup);

    // 6. Starter Motor & Solenoid Assembly (Bellhousing Right Side)
    const starterGroup = new THREE.Group();
    starterGroup.position.set(0.28, -0.08, -0.24);
    const motorCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.24, 18),
      this.materials.castIron
    );
    motorCyl.rotation.x = Math.PI / 2;
    const solenoidCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.15, 14),
      this.materials.darkTrim
    );
    solenoidCyl.rotation.x = Math.PI / 2;
    solenoidCyl.position.set(0.035, 0.068, 0.02);
    const starterStud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.035, 10),
      this.materials.copper
    );
    starterStud.position.set(0.04, 0.11, 0.05);
    starterGroup.add(motorCyl, solenoidCyl, starterStud);
    this.registerComponent('starter_motor', starterGroup, new THREE.Vector3(0.42, 0.24, -0.22));
    this.engineAssemblyGroup.add(starterGroup);
    this.registerNodeAnchor('STARTER_B', starterGroup, 0.04, 0.13, 0.05);

    // 7. 3D Wiring Harness Curves matching CircuitState.wires
    this.createHarnessWire(
      'w_neg_ground',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.56, 0.28, -0.02),
        new THREE.Vector3(-0.62, 0.18, -0.05),
        new THREE.Vector3(-0.58, 0.1, -0.08),
      ],
      0x1e293b,
      0.011
    );

    this.createHarnessWire(
      'w_pos_main',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.44, 0.28, 0.14),
        new THREE.Vector3(-0.52, 0.29, 0.2),
        new THREE.Vector3(-0.605, 0.27, 0.225),
      ],
      0xdc2626,
      0.01
    );

    this.createHarnessWire(
      'w_main_fuse',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.605, 0.275, 0.225),
        new THREE.Vector3(-0.63, 0.28, 0.26),
        new THREE.Vector3(-0.655, 0.275, 0.295),
      ],
      0xf59e0b,
      0.008
    );

    this.createHarnessWire(
      'w_alt_b_plus',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.32, 0.17, 0.3),
        new THREE.Vector3(-0.39, 0.24, 0.28),
        new THREE.Vector3(-0.44, 0.25, 0.24),
        new THREE.Vector3(-0.44, 0.28, 0.14),
      ],
      0xea580c,
      0.0095
    );

    // Cross-firewall harnesses (mounted on vehicleGroup so they link engine bay <-> steering column)
    this.createHarnessWire(
      'w_ign_switch',
      this.vehicleGroup,
      [
        new THREE.Vector3(-0.655, 0.835, 1.675),
        new THREE.Vector3(-0.58, 0.78, 1.05),
        new THREE.Vector3(-0.24, 0.81, 0.25),
      ],
      0x0284c7,
      0.0075
    );

    this.createHarnessWire(
      'w_starter_ctrl',
      this.vehicleGroup,
      [
        new THREE.Vector3(-0.24, 0.81, 0.23),
        new THREE.Vector3(-0.63, 0.79, 1.8),
        new THREE.Vector3(-0.18, 0.68, 1.55),
        new THREE.Vector3(0.32, 0.59, 1.19),
      ],
      0xfacc15,
      0.008
    );

    this.buildEngineManagementComponentsAndAnchors();
  }

  private buildEngineManagementComponentsAndAnchors() {
    // 1. Engine Control Module (ECM) + Technical Plate + 32-Pin Harness Connector
    const ecmGroup = new THREE.Group();
    ecmGroup.position.set(-0.62, 0.24, -0.18);
    const ecmCase = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.045, 0.17),
      this.materials.brushedAluminum
    );
    const ecmPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.13),
      this.materials.ecmLabelMat
    );
    ecmPlate.rotation.x = -Math.PI / 2;
    ecmPlate.position.y = 0.024;
    const ecmConnector = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.035, 0.04),
      this.materials.darkTrim
    );
    ecmConnector.position.set(0, 0.015, 0.095);
    ecmGroup.add(ecmCase, ecmPlate, ecmConnector);
    this.registerComponent('ecm_ecu', ecmGroup, new THREE.Vector3(-0.16, 0.24, -0.12));
    this.engineAssemblyGroup.add(ecmGroup);
    this.registerNodeAnchor('ECM_5V_REF', ecmGroup, 0, 0.04, 0.09);
    this.connectorPlugs.set('ecm_ecu', {
      obj: ecmConnector,
      basePos: ecmConnector.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.025, 0.055),
      wireIds: ['w_ecm_power', 'w_ecm_5v_trunk'],
    });

    // 2. Fuel Rail & 4x Solenoid Injectors (left/intake side of cylinder head)
    const injGroup = new THREE.Group();
    injGroup.position.set(-0.16, 0.27, 0);
    const fuelRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.48, 12),
      this.materials.chrome
    );
    fuelRail.rotation.x = Math.PI / 2;
    injGroup.add(fuelRail);
    const zInj = [-0.21, -0.07, 0.07, 0.21];
    let firstInjPlug: THREE.Mesh | null = null;
    zInj.forEach((iz, idx) => {
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.012, 0.065, 10),
        this.materials.coilSpringBlue
      );
      nozzle.position.set(0.02, -0.032, iz);
      nozzle.rotation.z = -0.35;
      injGroup.add(nozzle);

      const plugCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.022, 0.022),
        this.materials.darkTrim
      );
      plugCap.position.set(-0.008, -0.018, iz);
      injGroup.add(plugCap);
      if (idx === 0) firstInjPlug = plugCap;
    });
    const testPort = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.025, 10),
      this.materials.brass
    );
    testPort.position.set(0, 0.022, 0.16);
    injGroup.add(testPort);
    this.registerComponent('fuel_injectors', injGroup, new THREE.Vector3(-0.24, 0.22, 0.05));
    this.engineAssemblyGroup.add(injGroup);
    this.registerNodeAnchor('INJ_PULSE', injGroup, 0.01, 0.032, 0.12);
    if (firstInjPlug) {
      this.connectorPlugs.set('fuel_injectors', {
        obj: firstInjPlug,
        basePos: (firstInjPlug as THREE.Mesh).position.clone(),
        unplugOffset: new THREE.Vector3(-0.035, 0.03, 0),
        wireIds: ['w_inj_harness'],
      });
    }

    // 3. Electronic Throttle Body & TPS Sensor
    const tpsGroup = new THREE.Group();
    tpsGroup.position.set(0.26, 0.24, 0.14);
    const throttleHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.07, 16),
      this.materials.brushedAluminum
    );
    throttleHousing.rotation.z = Math.PI / 2;
    const tpsCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.045, 0.032),
      this.materials.darkTrim
    );
    tpsCap.position.set(0, 0.032, 0.035);
    tpsGroup.add(throttleHousing, tpsCap);
    this.registerComponent('tps_throttle', tpsGroup, new THREE.Vector3(0.2, 0.24, 0.12));
    this.engineAssemblyGroup.add(tpsGroup);
    this.registerNodeAnchor('TPS_SIG', tpsGroup, 0, 0.052, 0.035);
    this.connectorPlugs.set('tps_throttle', {
      obj: tpsCap,
      basePos: tpsCap.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.035, 0.04),
      wireIds: ['w_tps'],
    });

    // 4. Mass Airflow Sensor (MAF) inline between Air Filter Box and Throttle Body
    const mafGroup = new THREE.Group();
    mafGroup.position.set(0.36, 0.24, 0.15);
    const mafTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.09, 14),
      this.materials.darkTrim
    );
    mafTube.rotation.z = Math.PI / 2;
    const mafModule = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.036, 0.044),
      this.materials.batteryCase
    );
    mafModule.position.y = 0.034;
    mafGroup.add(mafTube, mafModule);
    this.registerComponent('maf_sensor', mafGroup, new THREE.Vector3(0.24, 0.26, 0.16));
    this.engineAssemblyGroup.add(mafGroup);
    this.registerNodeAnchor('MAF_SIG', mafGroup, 0, 0.055, 0);
    this.connectorPlugs.set('maf_sensor', {
      obj: mafModule,
      basePos: mafModule.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.045, 0),
      wireIds: ['w_maf'],
    });

    // 5. Camshaft Position Hall Sensor (CMP) on rear top of cylinder head
    const cmpGroup = new THREE.Group();
    cmpGroup.position.set(0.14, 0.29, -0.25);
    const cmpBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.055, 12),
      this.materials.darkTrim
    );
    const cmpPlug = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.025, 0.032),
      this.materials.coilSpringBlue
    );
    cmpPlug.position.y = 0.028;
    cmpGroup.add(cmpBody, cmpPlug);
    this.registerComponent('cmp_sensor', cmpGroup, new THREE.Vector3(0.16, 0.24, -0.14));
    this.engineAssemblyGroup.add(cmpGroup);
    this.registerNodeAnchor('CMP_SIG', cmpGroup, 0, 0.045, 0);
    this.connectorPlugs.set('cmp_sensor', {
      obj: cmpPlug,
      basePos: cmpPlug.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.04, -0.02),
      wireIds: ['w_cmp_hall'],
    });

    // 6. Crankshaft Position Sensor (CKP 60-2) near front crank pulley
    const ckpGroup = new THREE.Group();
    ckpGroup.position.set(0.14, -0.06, 0.34);
    const ckpBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.065, 12),
      this.materials.darkTrim
    );
    ckpBody.rotation.z = Math.PI / 3;
    const ckpTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.025, 10),
      this.materials.brass
    );
    ckpTip.rotation.z = Math.PI / 3;
    ckpTip.position.set(-0.025, -0.012, 0);
    ckpGroup.add(ckpBody, ckpTip);
    this.registerComponent('ckp_sensor', ckpGroup, new THREE.Vector3(0.24, 0.16, 0.22));
    this.engineAssemblyGroup.add(ckpGroup);
    this.registerNodeAnchor('CKP_SIG', ckpGroup, 0.02, 0.03, 0);
    this.connectorPlugs.set('ckp_sensor', {
      obj: ckpBody,
      basePos: ckpBody.position.clone(),
      unplugOffset: new THREE.Vector3(0.04, 0.03, 0),
      wireIds: ['w_ckp_shielded'],
    });

    // 7. Coolant Temperature Sensor (ECT NTC) threaded near Thermostat Housing
    const ectGroup = new THREE.Group();
    ectGroup.position.set(0.22, 0.22, 0.39);
    const ectHex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.032, 6),
      this.materials.brass
    );
    const ectPlug = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.03, 0.026),
      this.materials.coilSpringBlue
    );
    ectPlug.position.y = 0.026;
    ectGroup.add(ectHex, ectPlug);
    this.registerComponent('ect_sensor', ectGroup, new THREE.Vector3(0.18, 0.22, 0.18));
    this.engineAssemblyGroup.add(ectGroup);
    this.registerNodeAnchor('ECT_SIG', ectGroup, 0, 0.044, 0);
    this.connectorPlugs.set('ect_sensor', {
      obj: ectPlug,
      basePos: ectPlug.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.04, 0.02),
      wireIds: ['w_ect'],
    });

    // 8. Oxygen / Lambda Sensor (O2 B1S1) on Catalytic Converter Exhaust Pipe
    const o2Group = new THREE.Group();
    o2Group.position.set(0.24, 0.35, 0.22);
    const o2Stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.075, 12),
      this.materials.chrome
    );
    const o2Boot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.03, 12),
      this.materials.darkTrim
    );
    o2Boot.position.y = 0.042;
    o2Group.add(o2Stem, o2Boot);
    this.registerComponent('o2_sensor', o2Group, new THREE.Vector3(0.18, 0.18, 0.12));
    this.vehicleGroup.add(o2Group);
    this.registerNodeAnchor('O2_SIG', o2Group, 0, 0.06, 0);
    this.connectorPlugs.set('o2_sensor', {
      obj: o2Boot,
      basePos: o2Boot.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.045, 0),
      wireIds: ['w_o2_heated'],
    });

    // 9. In-Tank Electric Fuel Pump Module (rear underbody / tank bay)
    const pumpGroup = new THREE.Group();
    pumpGroup.position.set(-0.18, 0.31, -0.96);
    const pumpFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.032, 18),
      this.materials.brushedAluminum
    );
    const pumpCan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.12, 16),
      this.materials.steel
    );
    pumpCan.position.y = -0.06;
    const pumpCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.03, 0.05),
      this.materials.coilSpringBlue
    );
    pumpCap.position.y = 0.028;
    pumpGroup.add(pumpFlange, pumpCan, pumpCap);
    this.registerComponent('fuel_pump', pumpGroup, new THREE.Vector3(-0.24, -0.22, -0.24));
    this.vehicleGroup.add(pumpGroup);
    this.registerNodeAnchor('FUEL_PUMP_CTRL', pumpGroup, 0, 0.05, 0);
    this.connectorPlugs.set('fuel_pump', {
      obj: pumpCap,
      basePos: pumpCap.position.clone(),
      unplugOffset: new THREE.Vector3(0, 0.045, 0),
      wireIds: ['w_fuel_pump'],
    });

    // 10. Braided High-Pressure Fuel Supply Line (Rear Tank -> Engine Bay Fuel Rail)
    const fuelLineMesh = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.18, 0.32, -0.94),
          new THREE.Vector3(-0.34, 0.28, -0.25),
          new THREE.Vector3(-0.36, 0.29, 0.65),
          new THREE.Vector3(-0.22, 0.66, 1.05),
          new THREE.Vector3(-0.16, 0.83, 1.15),
        ]),
        36,
        0.009,
        8,
        false
      ),
      this.materials.fuelLineBraided
    );
    this.vehicleGroup.add(fuelLineMesh);

    // 11. Complete Color-Coded 3D EMS Sensor & Actuator Wire Looms
    this.createHarnessWire(
      'w_ecm_power',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.63, 0.25, 0.22),
        new THREE.Vector3(-0.66, 0.25, 0.05),
        new THREE.Vector3(-0.62, 0.25, -0.085),
      ],
      0xef4444,
      0.0075
    );

    this.createHarnessWire(
      'w_ecm_5v_trunk',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.62, 0.25, -0.085),
        new THREE.Vector3(-0.48, 0.28, -0.18),
        new THREE.Vector3(-0.18, 0.31, -0.22),
        new THREE.Vector3(0.14, 0.31, -0.24),
      ],
      0x1e293b,
      0.011
    );

    // 4-cylinder Injector Sub-Harness + drops
    this.createHarnessWire(
      'w_inj_harness',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.48, 0.28, -0.18),
        new THREE.Vector3(-0.22, 0.27, -0.18),
        new THREE.Vector3(-0.16, 0.26, 0.21),
      ],
      0x3b82f6,
      0.0065
    );
    [-0.21, -0.07, 0.07, 0.21].forEach((iz, idx) => {
      this.createHarnessWire(
        `w_inj_drop_${idx}`,
        this.engineAssemblyGroup,
        [
          new THREE.Vector3(-0.18, 0.26, iz),
          new THREE.Vector3(-0.165, 0.255, iz),
        ],
        0x38bdf8,
        0.0045
      );
    });

    // 4-cylinder Ignition Coil Sub-Harness
    this.createHarnessWire(
      'w_ign_coils',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(-0.48, 0.28, -0.18),
        new THREE.Vector3(-0.15, 0.34, -0.22),
        new THREE.Vector3(0, 0.33, 0.21),
      ],
      0xf59e0b,
      0.0065
    );

    // CMP Hall Sensor wire
    this.createHarnessWire(
      'w_cmp_hall',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(0.14, 0.31, -0.24),
        new THREE.Vector3(0.14, 0.32, -0.25),
      ],
      0x14b8a6,
      0.0055
    );

    // MAF & TPS intake harness branch
    this.createHarnessWire(
      'w_maf',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(0.14, 0.31, -0.24),
        new THREE.Vector3(0.32, 0.31, -0.05),
        new THREE.Vector3(0.36, 0.28, 0.15),
      ],
      0x38bdf8,
      0.006
    );
    this.createHarnessWire(
      'w_tps',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(0.32, 0.31, -0.05),
        new THREE.Vector3(0.28, 0.29, 0.08),
        new THREE.Vector3(0.26, 0.28, 0.175),
      ],
      0x22c55e,
      0.006
    );

    // ECT Coolant Sensor wire
    this.createHarnessWire(
      'w_ect',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(0.28, 0.29, 0.08),
        new THREE.Vector3(0.24, 0.27, 0.28),
        new THREE.Vector3(0.22, 0.255, 0.39),
      ],
      0xf97316,
      0.0055
    );

    // CKP 60-2 Crank Sensor shielded wire
    this.createHarnessWire(
      'w_ckp_shielded',
      this.engineAssemblyGroup,
      [
        new THREE.Vector3(0.24, 0.27, 0.28),
        new THREE.Vector3(0.22, 0.08, 0.33),
        new THREE.Vector3(0.14, -0.04, 0.34),
      ],
      0x94a3b8,
      0.006
    );

    // O2 Lambda Sensor heated pigtail (vehicleGroup coords)
    this.createHarnessWire(
      'w_o2_heated',
      this.vehicleGroup,
      [
        new THREE.Vector3(-0.48, 0.84, 1.2),
        new THREE.Vector3(0.18, 0.65, 0.72),
        new THREE.Vector3(0.24, 0.4, 0.22),
      ],
      0xa855f7,
      0.006
    );

    // Fuel Pump Power Harness (vehicleGroup coords from engine bay -> rear tank)
    this.createHarnessWire(
      'w_fuel_pump',
      this.vehicleGroup,
      [
        new THREE.Vector3(-0.62, 0.8, 1.3),
        new THREE.Vector3(-0.56, 0.36, 0.55),
        new THREE.Vector3(-0.52, 0.34, -0.45),
        new THREE.Vector3(-0.18, 0.34, -0.96),
      ],
      0x8b5cf6,
      0.0065
    );
  }

  public async loadBlenderModel(url: string): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    if (!gltf.scene) return;
    if (this.customBlenderGroup) {
      this.vehicleGroup.remove(this.customBlenderGroup);
    }
    const loadedScene = gltf.scene;
    loadedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = !this.isSoftwareGl;
        child.receiveShadow = true;
      }
    });
    this.customBlenderGroup = loadedScene;
    this.vehicleGroup.add(loadedScene);
  }

  public setState(next: Partial<SceneVisualState>) {
    this.state = { ...this.state, ...next };
    if (next.xrayMode !== undefined) {
      const targetMat = next.xrayMode ? this.materials.carPaintGhost : this.materials.carPaint;
      this.bodyShellMeshes.forEach((m) => {
        m.material = targetMat;
        m.renderOrder = next.xrayMode ? 5 : 0;
      });
    }

    // Update vehicle headlights, DRLs, taillights & instrument cluster brightness from Key State & Voltage
    const key = this.state.keyState ?? 'RUN';
    const batV = this.state.circuit?.batteryTerminalVoltageV ?? 12.6;
    const batRemoved = this.state.removedComponents.has('battery') || this.state.removedComponents.has('battery_neg');
    const powerFactor = batRemoved ? 0 : THREE.MathUtils.clamp((batV - 7) / 6.5, 0, 1.15);
    const headIntensity = key === 'RUN' || key === 'CRANK' ? 1.0 * powerFactor : 0;
    const drlIntensity = key === 'OFF' ? 0 : (key === 'ACC' ? 0.55 : 1.1) * powerFactor;
    const tailIntensity = key === 'OFF' ? 0 : (key === 'ACC' ? 0.45 : 0.95) * powerFactor;

    this.headlightMats.forEach((m) => (m.emissiveIntensity = headIntensity));
    this.drlMats.forEach((m) => (m.emissiveIntensity = drlIntensity));
    this.taillightMats.forEach((m) => (m.emissiveIntensity = tailIntensity));
    this.materials.dashClusterMat.emissiveIntensity = key === 'OFF' ? 0.04 : 0.95 * powerFactor;

    // Update 3D harness wire colors & main fuse visual state
    if (next.circuit) {
      const c = next.circuit;
      if (this.mainFuseIndicatorMat) {
        if (c.mainFuseIntact) {
          this.mainFuseIndicatorMat.color.setHex(0x22c55e);
          this.mainFuseIndicatorMat.emissive.setHex(0x16a34a);
          this.mainFuseIndicatorMat.emissiveIntensity = 0.7;
        } else {
          this.mainFuseIndicatorMat.color.setHex(0xef4444);
          this.mainFuseIndicatorMat.emissive.setHex(0xdc2626);
          this.mainFuseIndicatorMat.emissiveIntensity = 0.95;
        }
      }

      c.wires.forEach((w) => {
        const entry = this.wireHarnessMeshes.get(w.id);
        if (!entry) return;
        if (w.openCircuit || w.faulted) {
          entry.mat.emissive.setHex(w.openCircuit ? 0xdc2626 : 0xf59e0b);
          entry.mat.emissiveIntensity = 0.65;
        } else if (w.energized) {
          entry.mat.emissive.setHex(0x0ea5e9);
          entry.mat.emissiveIntensity = 0.35;
        } else {
          entry.mat.emissive.setHex(0x000000);
          entry.mat.emissiveIntensity = 0;
        }
      });
    }

    // Update EMS sensor wire looms based on live EMS state & disconnected connectors
    const ems = this.state.ems;
    const unplugged = this.state.disconnectedConnectors;
    const tintWire = (wireId: string, faulty: boolean, energized: boolean) => {
      const entry = this.wireHarnessMeshes.get(wireId);
      if (!entry) return;
      if (faulty) {
        entry.mat.emissive.setHex(0xef4444);
        entry.mat.emissiveIntensity = 0.75;
      } else if (energized) {
        entry.mat.emissive.setHex(0x0ea5e9);
        entry.mat.emissiveIntensity = 0.3;
      } else {
        entry.mat.emissive.setHex(0x000000);
        entry.mat.emissiveIntensity = 0;
      }
    };
    const ecmOn = Boolean(ems?.ecmPowered ?? (key !== 'OFF' && powerFactor > 0.2));
    tintWire('w_ecm_power', Boolean(unplugged?.has('ecm_ecu')), ecmOn);
    tintWire('w_ecm_5v_trunk', Boolean(unplugged?.has('ecm_ecu')), ecmOn);
    tintWire('w_fuel_pump', Boolean(ems?.fuelPumpFaulty || unplugged?.has('fuel_pump')), ecmOn);
    tintWire('w_inj_harness', Boolean(ems?.injectorFaulty || unplugged?.has('fuel_injectors')), ecmOn);
    tintWire('w_ign_coils', Boolean(this.state.faultedComponents?.has('ignition_coils')), ecmOn);
    tintWire('w_ckp_shielded', Boolean(ems?.ckpFaulty || unplugged?.has('ckp_sensor')), ecmOn);
    tintWire('w_cmp_hall', Boolean(ems?.cmpFaulty || unplugged?.has('cmp_sensor')), ecmOn);
    tintWire('w_maf', Boolean(unplugged?.has('maf_sensor')), ecmOn);
    tintWire('w_tps', Boolean(ems?.tpsFaulty || unplugged?.has('tps_throttle')), ecmOn);
    tintWire('w_ect', Boolean(ems?.ectFaulty || unplugged?.has('ect_sensor')), ecmOn);
    tintWire('w_o2_heated', Boolean(unplugged?.has('o2_sensor')), ecmOn);

    const isDmmActive = this.state.activeTool === 'multimeter';
    const hasReading = isDmmActive && Boolean(this.state.measurementValue);
    this.multimeter3d.updateDisplay({
      mode: this.state.multimeterMode || 'dc_volts',
      value: hasReading ? this.state.measurementValue! : '--.--',
      unit: hasReading ? this.state.measurementUnit || 'V DC' : 'STBY',
      componentName: isDmmActive
        ? this.state.probedComponentName || 'CLICK PART TO PROBE'
        : 'ON DIAGNOSTIC CART',
      status: hasReading ? this.state.measurementStatus || 'pass' : 'standby',
    });

    this.updateHighlights();
  }

  public setCameraPreset(preset: CameraPreset) {
    const spec = CAMERA_PRESETS[preset];
    if (!spec) return;
    this.cameraGoalPos = spec.position.clone();
    this.cameraGoalTarget = spec.target.clone();
    if (this.state.liftRaised && (preset === 'undercarriage' || preset === 'wheel_brake')) {
      this.cameraGoalTarget.y += 0.72;
      this.cameraGoalPos.y += 0.65;
    }
  }

  private updateHighlights() {
    this.componentMaterials.forEach((mats, id) => {
      const isSelected = this.state.selectedComponent === id;
      const isTarget = this.state.highlightedComponent === id;
      const isFaulted = this.state.faultedComponents?.has(id) ?? false;
      const isHover = this.hoveredComponent === id;

      mats.forEach((mat) => {
        if (isSelected) {
          mat.emissive.setHex(0x06b6d4);
          mat.emissiveIntensity = 0.52;
        } else if (isTarget) {
          mat.emissive.setHex(0xf59e0b);
          mat.emissiveIntensity = 0.48;
        } else if (isFaulted) {
          mat.emissive.setHex(0xef4444);
          mat.emissiveIntensity = 0.45;
        } else if (isHover) {
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = 0.28;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      });
    });

    // Overheating radiator subtle amber thermal tint
    const radMats = this.componentMaterials.get('radiator');
    if (radMats && this.state.overheating && this.state.selectedComponent !== 'radiator') {
      radMats.forEach((m) => {
        m.emissive.setHex(0xea580c);
        m.emissiveIntensity = 0.35;
      });
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickComponent(): ComponentId | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, false);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      const cid = hit.object.userData.componentId as ComponentId | undefined;
      if (cid) return cid;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 50) return;
    this.lastHoverCheck = now;

    this.updatePointerNdc(e);
    const hitId = this.pickComponent();
    if (hitId !== this.hoveredComponent) {
      this.hoveredComponent = hitId;
      this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      this.updateHighlights();
      this.callbacks.onComponentHover(hitId);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return; // Was an orbit drag, not a click

    this.updatePointerNdc(e);
    const hitId = this.pickComponent();
    this.callbacks.onComponentClick(hitId);
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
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
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.08);

    // 1. Smoothly damp articulated body panels, lift, and engine hoist
    this.currentHoodAngle = THREE.MathUtils.damp(
      this.currentHoodAngle,
      this.state.hoodOpen ? -1.06 : 0,
      7,
      delta
    );
    this.hoodPivot.rotation.x = this.currentHoodAngle;

    this.currentDoorFLAngle = THREE.MathUtils.damp(
      this.currentDoorFLAngle,
      this.state.doorFLOpen ? -1.05 : 0,
      7,
      delta
    );
    this.doorFLPivot.rotation.y = this.currentDoorFLAngle;

    this.currentDoorFRAngle = THREE.MathUtils.damp(
      this.currentDoorFRAngle,
      this.state.doorFROpen ? 1.05 : 0,
      7,
      delta
    );
    this.doorFRPivot.rotation.y = this.currentDoorFRAngle;

    this.currentTrunkAngle = THREE.MathUtils.damp(
      this.currentTrunkAngle,
      this.state.trunkOpen ? 0.92 : 0,
      7,
      delta
    );
    this.trunkPivot.rotation.x = this.currentTrunkAngle;

    this.currentLiftY = THREE.MathUtils.damp(
      this.currentLiftY,
      this.state.liftRaised ? 1.08 : 0,
      5.5,
      delta
    );
    this.liftCarriageGroup.position.y = this.currentLiftY;

    // Drain pan slides under oil sump when lift raised or oil draining
    const panGoalX = this.state.liftRaised || this.state.oilDraining ? 0 : 2.25;
    const panGoalZ = this.state.liftRaised || this.state.oilDraining ? 1.46 : 2.2;
    this.drainPanGroup.position.x = THREE.MathUtils.damp(this.drainPanGroup.position.x, panGoalX, 6, delta);
    this.drainPanGroup.position.z = THREE.MathUtils.damp(this.drainPanGroup.position.z, panGoalZ, 6, delta);

    this.oilStreamMesh.visible = this.state.oilDraining;

    // Engine hoist crane animation
    this.hoistCraneGroup.visible = this.state.engineHoisted || this.currentHoistProgress > 0.02;
    this.currentHoistProgress = THREE.MathUtils.damp(
      this.currentHoistProgress,
      this.state.engineHoisted ? 1 : 0,
      4.5,
      delta
    );
    this.engineAssemblyGroup.position.y = 0.56 + this.currentHoistProgress * 1.18;
    this.hoistCraneGroup.position.z = 3.6 - this.currentHoistProgress * 0.42;

    // 2. Smoothly damp removed components to exploded / tray offset
    this.componentGroups.forEach((group, id) => {
      const base = this.componentBasePos.get(id);
      const offset = this.componentRemovedOffset.get(id);
      if (!base || !offset) return;
      const isRemoved = this.state.removedComponents.has(id);
      _targetVec.copy(base);
      if (isRemoved) _targetVec.add(offset);
      group.position.x = THREE.MathUtils.damp(group.position.x, _targetVec.x, 8, delta);
      group.position.y = THREE.MathUtils.damp(group.position.y, _targetVec.y, 8, delta);
      group.position.z = THREE.MathUtils.damp(group.position.z, _targetVec.z, 8, delta);
    });

    // 2b. Smoothly damp unplugged EMS harness connector plugs
    this.connectorPlugs.forEach((plugInfo, cid) => {
      const isUnplugged = this.state.disconnectedConnectors?.has(cid) ?? false;
      _targetVec.copy(plugInfo.basePos);
      if (isUnplugged) _targetVec.add(plugInfo.unplugOffset);
      plugInfo.obj.position.x = THREE.MathUtils.damp(plugInfo.obj.position.x, _targetVec.x, 9, delta);
      plugInfo.obj.position.y = THREE.MathUtils.damp(plugInfo.obj.position.y, _targetVec.y, 9, delta);
      plugInfo.obj.position.z = THREE.MathUtils.damp(plugInfo.obj.position.z, _targetVec.z, 9, delta);
    });

    // Ignition key cylinder smooth angular damping (OFF / ACC / RUN / CRANK)
    const keyGoal =
      this.state.keyState === 'CRANK'
        ? -1.35
        : this.state.keyState === 'RUN'
          ? -0.92
          : this.state.keyState === 'ACC'
            ? -0.45
            : 0;
    this.currentKeyAngle = THREE.MathUtils.damp(this.currentKeyAngle, keyGoal, 11, delta);
    this.ignitionKeyPivot.rotation.x = this.currentKeyAngle;

    // 3. Animate 4-stroke engine internals (pistons, crank, cams, pulleys, valves, spark, fan, wheels)
    const isCrankingVisually =
      this.state.keyState === 'CRANK' &&
      this.state.circuit?.crankOutcome !== 'no_power' &&
      !this.state.removedComponents.has('battery_neg');
    if ((this.state.engineRunning || isCrankingVisually) && !this.state.removedComponents.has('battery_neg')) {
      const effectiveVisualRpm = this.state.engineRunning
        ? this.state.rpm
        : this.state.circuit?.crankOutcome === 'slow_crank'
          ? 240
          : 420;
      const visualSpeed = THREE.MathUtils.clamp((effectiveVisualRpm / 800) * 6.5, 1.8, 22);
      this.crankPhase += delta * visualSpeed;
      this.crankshaftGroup.rotation.z = this.crankPhase;
      this.alternatorPulley.rotation.z = this.crankPhase * 1.8;
      if (this.crankPulley) this.crankPulley.rotation.z = this.crankPhase;
      if (this.waterPumpPulley) this.waterPumpPulley.rotation.z = this.crankPhase * 1.3;
      this.camSprockets.forEach((s) => {
        s.rotation.z = this.crankPhase * 0.5;
      });
      const fanMult = this.state.overheating ? 2.4 : 1.4;
      this.coolingFanGroup.rotation.z = this.crankPhase * fanMult;

      // Subtle engine block idle harmonic vibration
      this.engineAssemblyGroup.position.x = Math.sin(this.crankPhase * 2) * 0.0016;

      // Spin lifted wheels smoothly when engine is revving on the 2-post lift
      if (this.state.engineRunning && this.state.liftRaised && this.state.rpm > 1200) {
        const wheelSpinDelta = delta * (this.state.rpm / 650);
        this.wheelSpinGroups.forEach((wg) => {
          wg.rotation.x += wheelSpinDelta;
        });
      }

      const cylOffsets = [0, Math.PI, Math.PI, 0];
      const strokePhaseShifts = [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5];

      for (let i = 0; i < 4; i++) {
        const angle = this.crankPhase + cylOffsets[i];
        const yOff = Math.sin(angle) * 0.042;
        if (this.pistons[i]) {
          this.pistons[i].position.y = 0.12 + yOff;
        }
        if (this.conRods[i]) {
          this.conRods[i].position.y = 0.03 + yOff * 0.5;
          this.conRods[i].rotation.z = Math.cos(angle) * 0.16;
        }

        // 4-stroke cycle = 2 crank revolutions (4*PI)
        const fourStrokeAngle = (this.crankPhase * 0.5 + strokePhaseShifts[i]) % (Math.PI * 2);
        const intakeOpen = fourStrokeAngle < Math.PI * 0.5 ? Math.sin(fourStrokeAngle * 2) * 0.018 : 0;
        const exhaustOpen =
          fourStrokeAngle > Math.PI * 1.5 ? Math.sin((fourStrokeAngle - Math.PI * 1.5) * 2) * 0.018 : 0;

        if (this.intakeValves[i]) this.intakeValves[i].position.y = 0.24 - intakeOpen;
        if (this.exhaustValves[i]) this.exhaustValves[i].position.y = 0.24 - exhaustOpen;

        // Ignition spark flash & injector drop pulse synchronized to 4-stroke firing order
        if (this.sparkFlashes[i]) {
          const distToSpark = Math.abs(fourStrokeAngle - Math.PI);
          const flashMat = this.sparkFlashes[i].material as THREE.MeshBasicMaterial;
          flashMat.opacity =
            this.state.engineRunning && distToSpark < 0.22 ? (1 - distToSpark / 0.22) * 0.95 : 0;
        }
        const injDrop = this.wireHarnessMeshes.get(`w_inj_drop_${i}`);
        if (injDrop && this.state.engineRunning && !this.state.ems?.injectorFaulty) {
          const distToInj = Math.abs(fourStrokeAngle - Math.PI * 0.35);
          injDrop.mat.emissive.setHex(0x22d3ee);
          injDrop.mat.emissiveIntensity = distToInj < 0.25 ? 0.9 : 0.15;
        }
      }
    } else {
      this.engineAssemblyGroup.position.x = THREE.MathUtils.damp(
        this.engineAssemblyGroup.position.x,
        0,
        10,
        delta
      );
      this.sparkFlashes.forEach((f) => {
        (f.material as THREE.MeshBasicMaterial).opacity = 0;
      });
    }

    // 4. Update 3D Digital Multimeter & Test Probes (anchored directly to CircuitNodeIds)
    const dmmActive = this.state.activeTool === 'multimeter';
    if (dmmActive) {
      const redAnchor = this.state.redProbeNode
        ? this.circuitNodeAnchors.get(this.state.redProbeNode)
        : undefined;
      const blackAnchor = this.state.blackProbeNode
        ? this.circuitNodeAnchors.get(this.state.blackProbeNode)
        : undefined;

      if (redAnchor) {
        redAnchor.getWorldPosition(_compWorldPos);
      } else {
        const targetCid: ComponentId =
          this.state.probedComponent || this.state.selectedComponent || 'battery';
        const targetGroup = this.componentGroups.get(targetCid);
        if (targetGroup) {
          targetGroup.getWorldPosition(_compWorldPos);
        } else {
          _compWorldPos.set(-0.5, 0.85, 1.44);
        }
      }

      if (blackAnchor) {
        blackAnchor.getWorldPosition(_negWorldPos);
      } else {
        const negGroup = this.componentGroups.get('battery_neg');
        if (negGroup) {
          negGroup.getWorldPosition(_negWorldPos);
        } else {
          _negWorldPos.set(-0.56, 0.84, 1.36);
        }
      }

      _redProbePos.copy(_compWorldPos);
      _redProbePos.y += 0.028;

      _blackProbePos.copy(_negWorldPos);
      _blackProbePos.y += 0.028;
      if (_blackProbePos.distanceToSquared(_redProbePos) < 0.001) {
        _blackProbePos.x -= 0.04;
      }

      _dmmBodyPos.set(
        Math.min(-1.02, _compWorldPos.x - 0.52),
        Math.max(1.28, _compWorldPos.y + 0.42),
        _compWorldPos.z + 0.14
      );
      this.multimeter3d.computeFacingQuaternion(_dmmBodyPos, this.camera.position, _dmmBodyQuat);
    } else {
      // Resting cleanly on the workshop Diagnostic Cart
      _dmmBodyPos.set(2.68, 1.09, 1.48);
      _dmmBodyQuat.setFromEuler(_dmmEuler);
      _redProbePos.set(2.84, 1.0, 1.54);
      _blackProbePos.set(2.9, 1.0, 1.46);
    }

    this.multimeter3d.updateAnimation(delta, {
      active: dmmActive,
      mode: this.state.multimeterMode || 'dc_volts',
      bodyTargetPos: _dmmBodyPos,
      bodyTargetQuat: _dmmBodyQuat,
      redProbeTargetPos: _redProbePos,
      blackProbeTargetPos: _blackProbePos,
    });

    // 5. Camera preset damping
    if (this.cameraGoalPos && this.cameraGoalTarget) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraGoalPos.x, 6.5, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraGoalPos.y, 6.5, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraGoalPos.z, 6.5, delta);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraGoalTarget.x, 6.5, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraGoalTarget.y, 6.5, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraGoalTarget.z, 6.5, delta);

      const dist = _vec3.copy(this.camera.position).distanceTo(this.cameraGoalPos);
      if (dist < 0.02) {
        this.cameraGoalPos = null;
        this.cameraGoalTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.wireHarnessMeshes.forEach(({ mesh, mat }) => {
      mesh.geometry.dispose();
      mat.dispose();
    });
    this.wireHarnessMeshes.clear();

    this.headlightMats.forEach((m) => m.dispose());
    this.drlMats.forEach((m) => m.dispose());
    this.taillightMats.forEach((m) => m.dispose());

    this.multimeter3d.dispose();
    this.textures.dispose();
    this.materials.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
