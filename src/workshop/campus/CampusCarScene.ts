import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AutomotiveSystemId } from '../../core/types';
import { AUTOMOTIVE_PARTS } from '../../modules/automotive/parts';

export type CampusCameraPreset = 'exterior' | 'interior' | 'engine' | 'under' | 'wheel' | 'rear';

export interface CampusCarSceneCallbacks {
  onPartClick: (partId: string) => void;
  onPartHover: (partId: string | null) => void;
}

export interface CampusCarState {
  hoodOpen: boolean;
  doorsOpen: boolean;
  trunkOpen: boolean;
  jackedUp: boolean;
  drainPanPlaced: boolean;
  oilDraining: boolean;
  oilDrained: boolean;
  funnelPlaced: boolean;
  selectedPartId: string | null;
  activeSystemId: AutomotiveSystemId | null;
  highlightPartId: string | null;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _colorZero = new THREE.Color(0x000000);
const _colorSelected = new THREE.Color(0x38bdf8);
const _colorTarget = new THREE.Color(0x10b981);
const _colorSystem = new THREE.Color(0x0ea5e9);

function isSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CampusCarScene {
  private container: HTMLElement;
  private callbacks: CampusCarSceneCallbacks;
  private softGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget;
  private resizeObserver: ResizeObserver;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDown = { x: 0, y: 0 };
  private lastHoverAt = 0;
  private camTransition = false;

  private carGroup = new THREE.Group();
  private hoodPivot = new THREE.Group();
  private doorLPivot = new THREE.Group();
  private doorRPivot = new THREE.Group();
  private trunkPivot = new THREE.Group();
  private standGroup = new THREE.Group();
  private drainPanGroup = new THREE.Group();
  private oilStreamMesh!: THREE.Mesh;
  private drainPoolMat!: THREE.MeshStandardMaterial;
  private funnelGroup = new THREE.Group();
  private pistons: THREE.Mesh[] = [];
  private radFan = new THREE.Group();

  private clickables: THREE.Mesh[] = [];
  private partMats = new Map<string, THREE.MeshStandardMaterial[]>();
  private partSystems = new Map<string, AutomotiveSystemId>();
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  private state: CampusCarState = {
    hoodOpen: true,
    doorsOpen: false,
    trunkOpen: false,
    jackedUp: false,
    drainPanPlaced: false,
    oilDraining: false,
    oilDrained: false,
    funnelPlaced: false,
    selectedPartId: null,
    activeSystemId: null,
    highlightPartId: null,
  };
  private hoveredPartId: string | null = null;

  constructor(container: HTMLElement, callbacks: CampusCarSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.softGl = isSoftwareGl();

    for (const p of AUTOMOTIVE_PARTS) {
      this.partSystems.set(p.id, p.systemId);
    }

    const w = Math.max(container.clientWidth, 300);
    const h = Math.max(container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1019);
    this.scene.fog = new THREE.Fog(0x0b1019, 9, 24);

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.08, 50);
    this.camera.position.set(3.2, 2.2, 3.8);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.softGl,
        powerPreference: 'high-performance',
      });
    } catch {
      throw new Error('WEBGL_UNAVAILABLE');
    }
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.softGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.softGl;
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.softGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 10;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.target.set(0, 0.65, 0.15);
    this.controls.addEventListener('start', () => {
      this.camTransition = false;
    });

    this.setupLights();
    this.buildFloorAndStands();
    this.buildFullCar();

    if (!this.softGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.startLoop();
  }

  private g<T extends THREE.BufferGeometry>(geo: T): T {
    this.geos.push(geo);
    return geo;
  }

  private m<T extends THREE.Material>(mat: T): T {
    this.mats.push(mat);
    return mat;
  }

  private reg(mesh: THREE.Mesh, partId: string) {
    mesh.userData.partId = partId;
    this.clickables.push(mesh);
    if (mesh.material instanceof THREE.MeshStandardMaterial) {
      const arr = this.partMats.get(partId) || [];
      if (!arr.includes(mesh.material)) arr.push(mesh.material);
      this.partMats.set(partId, arr);
    }
  }

  private makeStdMat(color: number, metalness = 0.4, roughness = 0.45) {
    return this.m(new THREE.MeshStandardMaterial({ color, metalness, roughness }));
  }

  private setupLights() {
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9));
    const key = new THREE.DirectionalLight(0xfff4e0, 1.9);
    key.position.set(4, 7, 5);
    key.castShadow = !this.softGl;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.8);
    rim.position.set(-4, 4, -5);
    this.scene.add(rim);
    const under = new THREE.PointLight(0xe2e8f0, 1.1, 4.5);
    under.position.set(0, 0.35, 1.2);
    this.scene.add(under);
  }

  private buildFloorAndStands() {
    const floor = new THREE.Mesh(
      this.g(new THREE.PlaneGeometry(20, 20)),
      this.makeStdMat(0x161d29, 0.08, 0.86)
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(18, 24, 0x334155, 0x1e293b);
    grid.position.y = 0.01;
    this.scene.add(grid);

    // Jack stands positioned under frame rails (visible when lifted!)
    const standMat = this.makeStdMat(0xf59e0b, 0.4, 0.4);
    const positions: [number, number][] = [
      [-0.68, 1.05],
      [0.68, 1.05],
      [-0.68, -1.05],
      [0.68, -1.05],
    ];
    for (const [x, z] of positions) {
      const stand = new THREE.Mesh(
        this.g(new THREE.CylinderGeometry(0.05, 0.11, 0.42, 8)),
        standMat
      );
      stand.position.set(x, 0.21, z);
      this.standGroup.add(stand);
    }
    this.standGroup.visible = false;
    this.scene.add(this.standGroup);
  }

  private buildFullCar() {
    this.scene.add(this.carGroup);

    const bodyPaint = this.m(
      new THREE.MeshPhysicalMaterial({
        color: 0xcbd5e1,
        metalness: 0.32,
        roughness: 0.28,
        clearcoat: 0.9,
      })
    );
    const trimDark = this.makeStdMat(0x1e293b, 0.25, 0.65);
    const tireMat = this.makeStdMat(0x0f131a, 0.05, 0.88);
    const alloyMat = this.makeStdMat(0x94a3b8, 0.82, 0.28);

    // Chassis Floor & Frame Rails
    const chassis = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.56, 0.12, 3.65)),
      trimDark
    );
    chassis.position.set(0, 0.30, 0);
    this.carGroup.add(chassis);

    // Reinforced Jack Point Rails (clickable for safety step!)
    const jackRailL = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.14, 0.08, 0.42)),
      this.makeStdMat(0xf59e0b, 0.3, 0.4)
    );
    jackRailL.position.set(-0.74, 0.25, 1.05);
    this.reg(jackRailL, 'jack_point');
    this.carGroup.add(jackRailL);

    const jackRailR = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.14, 0.08, 0.42)),
      this.makeStdMat(0xf59e0b, 0.3, 0.4)
    );
    jackRailR.position.set(0.74, 0.25, 1.05);
    this.reg(jackRailR, 'jack_point');
    this.carGroup.add(jackRailR);

    // Rear lower quarters + Roof + Bumpers
    const roof = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.48, 0.08, 1.78)),
      bodyPaint
    );
    roof.position.set(0, 1.46, -0.35);
    this.carGroup.add(roof);

    const frontBumper = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.66, 0.34, 0.22)),
      bodyPaint
    );
    frontBumper.position.set(0, 0.42, 1.84);
    this.carGroup.add(frontBumper);

    const rearBumper = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.66, 0.30, 0.22)),
      bodyPaint
    );
    rearBumper.position.set(0, 0.42, -1.84);
    this.carGroup.add(rearBumper);

    // Openable Hood Pivot
    this.hoodPivot.position.set(0, 0.84, 0.84);
    const hoodMesh = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.56, 0.05, 0.98)),
      this.makeStdMat(0xdbeafe, 0.3, 0.3)
    );
    hoodMesh.position.set(0, 0, 0.49);
    this.reg(hoodMesh, 'hood');
    this.hoodPivot.add(hoodMesh);
    this.hoodPivot.rotation.x = -Math.PI / 3.0;
    this.carGroup.add(this.hoodPivot);

    // Openable Left & Right Doors
    this.doorLPivot.position.set(-0.78, 0.72, 0.62);
    const doorL = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.08, 0.66, 0.96)),
      this.makeStdMat(0xcbd5e1, 0.3, 0.32)
    );
    doorL.position.set(0, 0, -0.48);
    this.reg(doorL, 'door_fl');
    this.doorLPivot.add(doorL);
    this.carGroup.add(this.doorLPivot);

    this.doorRPivot.position.set(0.78, 0.72, 0.62);
    const doorR = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.08, 0.66, 0.96)),
      this.makeStdMat(0xcbd5e1, 0.3, 0.32)
    );
    doorR.position.set(0, 0, -0.48);
    this.reg(doorR, 'door_fr');
    this.doorRPivot.add(doorR);
    this.carGroup.add(this.doorRPivot);

    // Openable Trunk / Rear Hatch
    this.trunkPivot.position.set(0, 1.42, -1.24);
    const trunkMesh = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.44, 0.66, 0.08)),
      this.makeStdMat(0xcbd5e1, 0.3, 0.32)
    );
    trunkMesh.position.set(0, -0.32, -0.28);
    trunkMesh.rotation.x = 0.55;
    this.reg(trunkMesh, 'trunk');
    this.trunkPivot.add(trunkMesh);
    this.carGroup.add(this.trunkPivot);

    // --- INTERIOR (Dash, Steering Wheel, OBD-II Port, Seats) ---
    const dash = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.38, 0.28, 0.34)),
      trimDark
    );
    dash.position.set(0, 0.80, 0.58);
    this.carGroup.add(dash);

    const steering = new THREE.Mesh(
      this.g(new THREE.TorusGeometry(0.16, 0.025, 8, 20)),
      this.makeStdMat(0x334155, 0.25, 0.6)
    );
    steering.position.set(-0.36, 0.94, 0.36);
    steering.rotation.x = 0.45;
    this.reg(steering, 'steering_wheel');
    this.carGroup.add(steering);

    const obdPort = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.11, 0.06, 0.07)),
      this.makeStdMat(0x22d3ee, 0.3, 0.35)
    );
    obdPort.position.set(-0.42, 0.62, 0.50);
    this.reg(obdPort, 'obd_port');
    this.carGroup.add(obdPort);

    [-0.36, 0.36].forEach((x) => {
      const seat = new THREE.Mesh(
        this.g(new THREE.BoxGeometry(0.42, 0.52, 0.42)),
        this.makeStdMat(0x1f2937, 0.05, 0.9)
      );
      seat.position.set(x, 0.58, -0.10);
      this.carGroup.add(seat);
    });

    // --- ENGINE BAY (Block, Pistons, Spark Plugs, Air Filter, Belt, Fuel Rail, Oil Cap) ---
    const engineBlock = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.62, 0.34, 0.42)),
      this.makeStdMat(0x94a3b8, 0.72, 0.34)
    );
    engineBlock.position.set(-0.08, 0.58, 1.32);
    this.reg(engineBlock, 'engine_block');
    this.carGroup.add(engineBlock);

    // Animated pistons visible above block
    const pistonMat = this.makeStdMat(0xe2e8f0, 0.88, 0.22);
    for (let i = 0; i < 4; i++) {
      const piston = new THREE.Mesh(
        this.g(new THREE.CylinderGeometry(0.042, 0.042, 0.08, 12)),
        pistonMat
      );
      piston.position.set(-0.24 + i * 0.11, 0.78, 1.32);
      this.reg(piston, 'pistons');
      this.pistons.push(piston);
      this.carGroup.add(piston);
    }

    // Spark plugs rail
    const sparkRail = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.44, 0.07, 0.09)),
      this.makeStdMat(0xeab308, 0.3, 0.35)
    );
    sparkRail.position.set(-0.08, 0.85, 1.24);
    this.reg(sparkRail, 'spark_plugs');
    this.carGroup.add(sparkRail);

    // Oil filler cap
    const oilCap = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 12)),
      this.makeStdMat(0xf59e0b, 0.2, 0.38)
    );
    oilCap.position.set(-0.28, 0.84, 1.40);
    this.reg(oilCap, 'oil_cap');
    this.carGroup.add(oilCap);

    // Oil Funnel Prop (visible when Step 7 refill funnel is placed!)
    this.funnelGroup.position.set(-0.28, 0.96, 1.40);
    const funnelCone = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.095, 0.024, 0.14, 18, 1, true)),
      this.m(
        new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          roughness: 0.28,
          metalness: 0.15,
          side: THREE.DoubleSide,
        })
      )
    );
    const funnelSpout = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.022, 0.018, 0.08, 12)),
      this.makeStdMat(0x0284c7, 0.15, 0.35)
    );
    funnelSpout.position.y = -0.10;
    this.funnelGroup.add(funnelCone, funnelSpout);
    this.funnelGroup.visible = false;
    this.carGroup.add(this.funnelGroup);

    // Oil Level Dipstick (yellow ring handle on front of block)
    const dipTube = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.011, 0.011, 0.30, 8)),
      this.makeStdMat(0x94a3b8, 0.78, 0.3)
    );
    dipTube.position.set(0.14, 0.73, 1.53);
    const dipRing = new THREE.Mesh(
      this.g(new THREE.TorusGeometry(0.036, 0.011, 8, 16)),
      this.makeStdMat(0xfacc15, 0.2, 0.35)
    );
    dipRing.position.set(0.14, 0.89, 1.53);
    this.reg(dipTube, 'oil_dipstick');
    this.reg(dipRing, 'oil_dipstick');
    this.carGroup.add(dipTube, dipRing);

    // Air Filter Box & MAF
    const airBox = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.28, 0.19, 0.26)),
      this.makeStdMat(0x334155, 0.2, 0.65)
    );
    airBox.position.set(0.46, 0.60, 1.48);
    this.reg(airBox, 'air_filter');
    this.carGroup.add(airBox);

    // Serpentine belt
    const belt = new THREE.Mesh(
      this.g(new THREE.TorusGeometry(0.11, 0.018, 6, 18)),
      this.makeStdMat(0x0f172a, 0.1, 0.88)
    );
    belt.rotation.y = Math.PI / 2;
    belt.position.set(-0.42, 0.56, 1.32);
    this.reg(belt, 'serpentine_belt');
    this.carGroup.add(belt);

    // Fuel Rail & Injectors
    const fuelRail = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.48, 0.055, 0.07)),
      this.makeStdMat(0xef4444, 0.4, 0.35)
    );
    fuelRail.position.set(-0.08, 0.78, 1.49);
    this.reg(fuelRail, 'fuel_rail');
    this.carGroup.add(fuelRail);

    // --- COOLING (Radiator + Fan + Upper/Lower Hoses) ---
    const radiator = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(1.06, 0.34, 0.07)),
      this.makeStdMat(0x64748b, 0.82, 0.3)
    );
    radiator.position.set(0, 0.56, 1.72);
    this.reg(radiator, 'radiator');
    this.carGroup.add(radiator);

    const hoseMat = this.makeStdMat(0x111827, 0.08, 0.78);
    const upperHoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.68, 1.69),
      new THREE.Vector3(-0.30, 0.72, 1.56),
      new THREE.Vector3(-0.24, 0.68, 1.44),
    ]);
    const upperHose = new THREE.Mesh(
      this.g(new THREE.TubeGeometry(upperHoseCurve, 12, 0.024, 8, false)),
      hoseMat
    );
    const lowerHoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.30, 0.44, 1.69),
      new THREE.Vector3(0.24, 0.41, 1.56),
      new THREE.Vector3(0.14, 0.45, 1.44),
    ]);
    const lowerHose = new THREE.Mesh(
      this.g(new THREE.TubeGeometry(lowerHoseCurve, 12, 0.024, 8, false)),
      hoseMat
    );
    this.carGroup.add(upperHose, lowerHose);

    this.radFan.position.set(0, 0.56, 1.66);
    const b1 = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.28, 0.04, 0.015)),
      this.makeStdMat(0x38bdf8, 0.2, 0.4)
    );
    const b2 = b1.clone();
    b2.rotation.z = Math.PI / 2;
    this.radFan.add(b1, b2);
    this.carGroup.add(this.radFan);

    // --- LUBRICATION (Under-car Oil Pan + Drain Plug + Oil Filter + Drain Pan & Oil Stream) ---
    const oilPan = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.50, 0.14, 0.36)),
      this.makeStdMat(0x475569, 0.65, 0.42)
    );
    oilPan.position.set(-0.08, 0.24, 1.32);
    this.reg(oilPan, 'oil_pan');
    this.carGroup.add(oilPan);

    // Visible drain plug hex bolt beneath oil sump
    const drainPlug = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 6)),
      this.makeStdMat(0xeab308, 0.85, 0.25)
    );
    drainPlug.position.set(-0.08, 0.16, 1.32);
    this.reg(drainPlug, 'oil_pan');
    this.carGroup.add(drainPlug);

    // Drain pan positioned on bay floor directly underneath sump when Step 2 completes
    this.drainPanGroup.position.set(-0.08, 0.045, 1.32);
    const panTray = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.28, 0.24, 0.09, 20)),
      this.makeStdMat(0x1f2937, 0.25, 0.65)
    );
    this.drainPoolMat = this.makeStdMat(0x3b2314, 0.12, 0.2);
    const pool = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.23, 0.23, 0.015, 20)),
      this.drainPoolMat
    );
    pool.position.y = 0.042;
    pool.visible = true;
    this.drainPanGroup.add(panTray, pool);
    this.drainPanGroup.visible = false;
    this.scene.add(this.drainPanGroup);

    // Simulated draining oil stream connecting sump plug to floor pan
    this.oilStreamMesh = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.014, 0.020, 0.44, 10)),
      this.makeStdMat(0x78350f, 0.1, 0.18)
    );
    this.oilStreamMesh.position.set(-0.08, 0.28, 1.32);
    this.oilStreamMesh.visible = false;
    this.scene.add(this.oilStreamMesh);

    const oilFilter = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12)),
      this.makeStdMat(0xf97316, 0.2, 0.42)
    );
    oilFilter.position.set(0.18, 0.30, 1.46);
    this.reg(oilFilter, 'oil_filter');
    this.carGroup.add(oilFilter);

    // --- TRANSMISSION & STEERING RACK ---
    const transmission = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.36, 0.24, 0.58)),
      this.makeStdMat(0x64748b, 0.72, 0.38)
    );
    transmission.position.set(0.08, 0.34, 0.90);
    this.reg(transmission, 'transmission');
    this.carGroup.add(transmission);

    const rack = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.032, 0.032, 1.24, 10)),
      this.makeStdMat(0x475569, 0.75, 0.35)
    );
    rack.rotation.z = Math.PI / 2;
    rack.position.set(0, 0.32, 1.08);
    this.reg(rack, 'steering_rack');
    this.carGroup.add(rack);

    // --- ELECTRICAL (Battery, Neg/Pos Terminals, Fuse Box, Starter, Alternator) ---
    const battery = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.24, 0.20, 0.18)),
      this.makeStdMat(0x0284c7, 0.2, 0.45)
    );
    battery.position.set(0.48, 0.55, 1.14);
    this.reg(battery, 'battery');
    this.carGroup.add(battery);

    const batNeg = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.075, 0.06, 0.075)),
      this.makeStdMat(0x111827, 0.5, 0.35)
    );
    batNeg.position.set(0.54, 0.68, 1.08);
    this.reg(batNeg, 'battery_neg');
    this.carGroup.add(batNeg);

    const batPos = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.075, 0.06, 0.075)),
      this.makeStdMat(0xdc2626, 0.4, 0.35)
    );
    batPos.position.set(0.41, 0.68, 1.19);
    this.reg(batPos, 'battery_pos');
    this.carGroup.add(batPos);

    const fuseBox = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.20, 0.14, 0.22)),
      this.makeStdMat(0x1f2937, 0.2, 0.6)
    );
    fuseBox.position.set(-0.54, 0.62, 1.24);
    this.reg(fuseBox, 'fuse_box');
    this.carGroup.add(fuseBox);

    const starter = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.06, 0.06, 0.19, 12)),
      this.makeStdMat(0x475569, 0.8, 0.32)
    );
    starter.rotation.z = Math.PI / 2;
    starter.position.set(0.18, 0.40, 1.08);
    this.reg(starter, 'starter');
    this.carGroup.add(starter);

    const alternator = new THREE.Mesh(
      this.g(new THREE.CylinderGeometry(0.08, 0.08, 0.13, 12)),
      this.makeStdMat(0x94a3b8, 0.85, 0.28)
    );
    alternator.rotation.z = Math.PI / 2;
    alternator.position.set(-0.36, 0.60, 1.48);
    this.reg(alternator, 'alternator');
    this.carGroup.add(alternator);

    // --- WHEELS, SUSPENSION & BRAKE CALIPER ---
    const wheelCoords: Array<[number, number, number]> = [
      [-0.82, 0.31, 1.22],
      [0.82, 0.31, 1.22],
      [-0.82, 0.31, -1.22],
      [0.82, 0.31, -1.22],
    ];
    wheelCoords.forEach(([x, y, z], idx) => {
      const tire = new THREE.Mesh(
        this.g(new THREE.CylinderGeometry(0.31, 0.31, 0.20, 18)),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.position.set(x, y, z);
      if (idx === 0) this.reg(tire, 'wheel_fl');
      this.carGroup.add(tire);

      const rim = new THREE.Mesh(
        this.g(new THREE.CylinderGeometry(0.18, 0.18, 0.21, 12)),
        alloyMat
      );
      rim.rotation.z = Math.PI / 2;
      rim.position.set(x, y, z);
      if (idx === 0) this.reg(rim, 'wheel_fl');
      this.carGroup.add(rim);
    });

    const caliper = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(0.10, 0.16, 0.13)),
      this.makeStdMat(0xef4444, 0.3, 0.35)
    );
    caliper.position.set(-0.75, 0.34, 1.32);
    this.reg(caliper, 'brake_caliper');
    this.carGroup.add(caliper);
  }

  public setState(next: Partial<CampusCarState>) {
    this.state = { ...this.state, ...next };
    this.standGroup.visible = this.state.jackedUp;
    this.drainPanGroup.visible = this.state.drainPanPlaced;
    this.oilStreamMesh.visible = this.state.oilDraining;
    this.drainPoolMat.color.setHex(this.state.oilDrained ? 0x2c1a0e : 0x111827);
    this.funnelGroup.visible = this.state.funnelPlaced;
    this.applyHighlights();
  }

  public resetCamera() {
    this.setCameraPreset('exterior');
  }

  public setCameraPreset(preset: CampusCameraPreset) {
    if (preset === 'exterior') {
      _camPos.set(3.2, 2.2, 3.8);
      _camTarget.set(0, 0.65, 0.15);
    } else if (preset === 'engine') {
      _camPos.set(0.9, 1.9, 2.5);
      _camTarget.set(0, 0.62, 1.35);
    } else if (preset === 'interior') {
      _camPos.set(-1.9, 1.35, 0.45);
      _camTarget.set(-0.1, 0.78, 0.35);
    } else if (preset === 'under') {
      _camPos.set(-1.6, 0.55, 2.25);
      _camTarget.set(0, 0.38, 1.15);
    } else if (preset === 'wheel') {
      _camPos.set(-2.1, 0.75, 1.95);
      _camTarget.set(-0.78, 0.35, 1.24);
    } else {
      _camPos.set(2.2, 1.9, -3.5);
      _camTarget.set(0, 0.75, -0.5);
    }
    this.camTransition = true;
  }

  private applyHighlights() {
    this.partMats.forEach((mats, partId) => {
      const sys = this.partSystems.get(partId);
      const isSelected = partId === this.state.selectedPartId;
      const isHovered = partId === this.hoveredPartId;
      const isTarget = partId === this.state.highlightPartId;
      const isSystemMatch = this.state.activeSystemId && sys === this.state.activeSystemId;

      let c = _colorZero;
      let intensity = 0;
      if (isSelected) {
        c = _colorSelected;
        intensity = 0.5;
      } else if (isTarget) {
        c = _colorTarget;
        intensity = 0.38;
      } else if (isHovered) {
        c = _colorSelected;
        intensity = 0.25;
      } else if (isSystemMatch) {
        c = _colorSystem;
        intensity = 0.22;
      }
      for (const mat of mats) {
        mat.emissive.copy(c);
        mat.emissiveIntensity = intensity;
      }
    });
  }

  private updatePointer(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / Math.max(r.width, 1)) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / Math.max(r.height, 1)) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverAt < 65) return;
    this.lastHoverAt = now;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.clickables, false)[0];
    const next = (hit?.object?.userData?.partId as string | undefined) || null;
    if (next !== this.hoveredPartId) {
      this.hoveredPartId = next;
      this.renderer.domElement.style.cursor = next ? 'pointer' : 'grab';
      this.applyHighlights();
      this.callbacks.onPartHover(next);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDown.x;
    const dy = e.clientY - this.pointerDown.y;
    if (dx * dx + dy * dy > 36) return;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.clickables, false)[0];
    const partId = (hit?.object?.userData?.partId as string | undefined) || null;
    if (partId) {
      this.state.selectedPartId = partId;
      this.applyHighlights();
      this.callbacks.onPartClick(partId);
    }
  };

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 300);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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
      if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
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
      const t = this.clock.getElapsedTime();

      this.hoodPivot.rotation.x = THREE.MathUtils.damp(
        this.hoodPivot.rotation.x,
        this.state.hoodOpen ? -Math.PI / 3.0 : 0,
        7,
        delta
      );
      this.doorLPivot.rotation.y = THREE.MathUtils.damp(
        this.doorLPivot.rotation.y,
        this.state.doorsOpen ? -0.95 : 0,
        7,
        delta
      );
      this.doorRPivot.rotation.y = THREE.MathUtils.damp(
        this.doorRPivot.rotation.y,
        this.state.doorsOpen ? 0.95 : 0,
        7,
        delta
      );
      this.trunkPivot.rotation.x = THREE.MathUtils.damp(
        this.trunkPivot.rotation.x,
        this.state.trunkOpen ? 0.9 : 0,
        7,
        delta
      );
      this.carGroup.position.y = THREE.MathUtils.damp(
        this.carGroup.position.y,
        this.state.jackedUp ? 0.36 : 0,
        5,
        delta
      );

      this.pistons.forEach((p, idx) => {
        const phase = idx === 1 || idx === 2 ? Math.PI : 0;
        p.position.y = 0.77 + Math.sin(t * 7 + phase) * 0.028;
      });
      this.radFan.rotation.z += delta * 6;

      if (this.camTransition) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPos.x, 6, delta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPos.y, 6, delta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPos.z, 6, delta);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camTarget.x, 6, delta);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camTarget.y, 6, delta);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camTarget.z, 6, delta);
        if (this.camera.position.distanceToSquared(_camPos) < 0.0004) {
          this.camTransition = false;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      if (this.softGl) this.afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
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
    this.envRT.dispose();
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.renderer.dispose();
    if (dom.parentNode === this.container) this.container.removeChild(dom);
  }
}
