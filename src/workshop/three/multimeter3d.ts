import * as THREE from 'three';
import type { MultimeterMode } from '../trades/types';

export interface Multimeter3DDisplayState {
  mode: MultimeterMode;
  value: string;
  unit: string;
  componentName: string;
  status: 'pass' | 'warning' | 'fault' | 'standby';
}

export interface Multimeter3DAnimationParams {
  active: boolean;
  mode: MultimeterMode;
  bodyTargetPos: THREE.Vector3;
  bodyTargetQuat: THREE.Quaternion;
  redProbeTargetPos: THREE.Vector3;
  blackProbeTargetPos: THREE.Vector3;
}

const MODE_DIAL_ANGLES: Record<MultimeterMode, number> = {
  dc_volts: 0.72,
  voltage_drop: 0.58,
  ac_volts: 0.44,
  resistance: 0.15,
  continuity: -0.15,
  dc_amps: -0.44,
  charging_ripple: -0.74,
};

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _tmpCtrl = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _lookMat = new THREE.Matrix4();

export class Multimeter3D {
  public readonly rootGroup = new THREE.Group();
  public readonly bodyGroup = new THREE.Group();
  public readonly redProbeGroup = new THREE.Group();
  public readonly blackProbeGroup = new THREE.Group();

  private dialKnobGroup = new THREE.Group();
  private lcdCanvas: HTMLCanvasElement;
  private lcdCtx: CanvasRenderingContext2D;
  private lcdTexture: THREE.CanvasTexture;
  private dialCanvas: HTMLCanvasElement;
  private dialTexture: THREE.CanvasTexture;

  private redJackLocal = new THREE.Vector3(-0.048, -0.115, 0.036);
  private blackJackLocal = new THREE.Vector3(0.0, -0.115, 0.036);

  private redLeadMesh!: THREE.Mesh;
  private blackLeadMesh!: THREE.Mesh;
  private redLeadPoints = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private blackLeadPoints = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private lastRedJackWorld = new THREE.Vector3(999, 999, 999);
  private lastRedTipWorld = new THREE.Vector3(999, 999, 999);
  private lastBlackJackWorld = new THREE.Vector3(999, 999, 999);
  private lastBlackTipWorld = new THREE.Vector3(999, 999, 999);

  private currentDialAngle = MODE_DIAL_ANGLES.dc_volts;
  private lastDisplayKey = '';
  private localGeometries: THREE.BufferGeometry[] = [];
  private localMaterials: THREE.Material[] = [];

  constructor(maxAnisotropy: number) {
    // 1. Yellow rubberized holster (ExtrudeGeometry with rounded rectangle & bevel)
    const holsterShape = new THREE.Shape();
    const hw = 0.092;
    const hh = 0.162;
    const r = 0.018;
    holsterShape.moveTo(-hw + r, -hh);
    holsterShape.lineTo(hw - r, -hh);
    holsterShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    holsterShape.lineTo(hw, hh - r);
    holsterShape.quadraticCurveTo(hw, hh, hw - r, hh);
    holsterShape.lineTo(-hw + r, hh);
    holsterShape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    holsterShape.lineTo(-hw, -hh + r);
    holsterShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const holsterGeo = new THREE.ExtrudeGeometry(holsterShape, {
      depth: 0.046,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 3,
    });
    holsterGeo.center();
    this.localGeometries.push(holsterGeo);

    const holsterMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.78,
      metalness: 0.06,
    });
    this.localMaterials.push(holsterMat);
    const holsterMesh = new THREE.Mesh(holsterGeo, holsterMat);
    holsterMesh.castShadow = true;
    this.bodyGroup.add(holsterMesh);

    // 2. Matte charcoal faceplate inset
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x161d27,
      roughness: 0.48,
      metalness: 0.18,
    });
    this.localMaterials.push(bodyMat);
    const faceGeo = new THREE.BoxGeometry(0.156, 0.292, 0.018);
    this.localGeometries.push(faceGeo);
    const faceMesh = new THREE.Mesh(faceGeo, bodyMat);
    faceMesh.position.z = 0.025;
    this.bodyGroup.add(faceMesh);

    // 3. Rear fold-out kickstand
    const standGeo = new THREE.BoxGeometry(0.11, 0.17, 0.01);
    this.localGeometries.push(standGeo);
    const standMesh = new THREE.Mesh(standGeo, bodyMat);
    standMesh.position.set(0, -0.04, -0.052);
    standMesh.rotation.x = 0.34;
    this.bodyGroup.add(standMesh);

    // 4. Dynamic 3D LCD Screen (CanvasTexture 512x256, SRGBColorSpace)
    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = 512;
    this.lcdCanvas.height = 256;
    this.lcdCtx = this.lcdCanvas.getContext('2d')!;
    this.lcdTexture = new THREE.CanvasTexture(this.lcdCanvas);
    this.lcdTexture.colorSpace = THREE.SRGBColorSpace;
    this.lcdTexture.anisotropy = maxAnisotropy;

    const lcdGeo = new THREE.PlaneGeometry(0.132, 0.072);
    this.localGeometries.push(lcdGeo);
    const lcdMat = new THREE.MeshBasicMaterial({ map: this.lcdTexture });
    this.localMaterials.push(lcdMat);
    const lcdMesh = new THREE.Mesh(lcdGeo, lcdMat);
    lcdMesh.position.set(0, 0.088, 0.036);
    this.bodyGroup.add(lcdMesh);

    // 5. Clear protective lens over LCD
    const glassGeo = new THREE.BoxGeometry(0.138, 0.078, 0.004);
    this.localGeometries.push(glassGeo);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    this.localMaterials.push(glassMat);
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.set(0, 0.088, 0.039);
    glassMesh.renderOrder = 4;
    this.bodyGroup.add(glassMesh);

    // 6. Tactile function buttons below LCD (HOLD, RANGE, MODE)
    const btnColors = [0x38bdf8, 0x334155, 0xf59e0b];
    const btnGeo = new THREE.BoxGeometry(0.034, 0.016, 0.008);
    this.localGeometries.push(btnGeo);
    btnColors.forEach((col, idx) => {
      const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.15 });
      this.localMaterials.push(bMat);
      const bMesh = new THREE.Mesh(btnGeo, bMat);
      bMesh.position.set(-0.044 + idx * 0.044, 0.034, 0.036);
      this.bodyGroup.add(bMesh);
    });

    // 7. Rotary Dial Scale Ring (CanvasTexture)
    this.dialCanvas = document.createElement('canvas');
    this.dialCanvas.width = 256;
    this.dialCanvas.height = 256;
    const dctx = this.dialCanvas.getContext('2d')!;
    dctx.fillStyle = '#141a23';
    dctx.fillRect(0, 0, 256, 256);
    dctx.strokeStyle = '#64748b';
    dctx.lineWidth = 3;
    dctx.beginPath();
    dctx.arc(128, 128, 108, 0, Math.PI * 2);
    dctx.stroke();

    const labels = [
      { text: 'V⎓', ang: -Math.PI * 0.5 - 0.72, color: '#fbbf24' },
      { text: 'V~', ang: -Math.PI * 0.5 - 0.44, color: '#f97316' },
      { text: 'Ω', ang: -Math.PI * 0.5 - 0.15, color: '#38bdf8' },
      { text: '🔊', ang: -Math.PI * 0.5 + 0.15, color: '#34d399' },
      { text: 'A⎓', ang: -Math.PI * 0.5 + 0.44, color: '#a78bfa' },
      { text: 'mV~', ang: -Math.PI * 0.5 + 0.74, color: '#f472b6' },
    ];
    dctx.font = 'bold 21px sans-serif';
    dctx.textAlign = 'center';
    dctx.textBaseline = 'middle';
    labels.forEach((lbl) => {
      const lx = 128 + Math.cos(lbl.ang) * 86;
      const ly = 128 + Math.sin(lbl.ang) * 86;
      dctx.fillStyle = lbl.color;
      dctx.fillText(lbl.text, lx, ly);
    });

    this.dialTexture = new THREE.CanvasTexture(this.dialCanvas);
    this.dialTexture.colorSpace = THREE.SRGBColorSpace;
    this.dialTexture.anisotropy = maxAnisotropy;

    const dialPlateGeo = new THREE.CircleGeometry(0.056, 32);
    this.localGeometries.push(dialPlateGeo);
    const dialPlateMat = new THREE.MeshStandardMaterial({
      map: this.dialTexture,
      roughness: 0.5,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.localMaterials.push(dialPlateMat);
    const dialPlate = new THREE.Mesh(dialPlateGeo, dialPlateMat);
    dialPlate.position.set(0, -0.028, 0.036);
    this.bodyGroup.add(dialPlate);

    // 8. Rotating Selector Knob
    this.dialKnobGroup.position.set(0, -0.028, 0.041);
    const knobBaseGeo = new THREE.CylinderGeometry(0.029, 0.032, 0.016, 24);
    knobBaseGeo.rotateX(Math.PI / 2);
    this.localGeometries.push(knobBaseGeo);
    const knobMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.38, metalness: 0.35 });
    this.localMaterials.push(knobMat);
    const knobBase = new THREE.Mesh(knobBaseGeo, knobMat);
    this.dialKnobGroup.add(knobBase);

    const ridgeGeo = new THREE.BoxGeometry(0.009, 0.052, 0.012);
    this.localGeometries.push(ridgeGeo);
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
    this.localMaterials.push(ridgeMat);
    const ridge = new THREE.Mesh(ridgeGeo, ridgeMat);
    ridge.position.set(0, 0.006, 0.008);
    this.dialKnobGroup.add(ridge);
    this.bodyGroup.add(this.dialKnobGroup);

    // 9. Three Input Banana Jacks (VΩmA Red, COM Black, 10A Red)
    const jackGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.014, 16);
    jackGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.016, 12);
    coreGeo.rotateX(Math.PI / 2);
    this.localGeometries.push(jackGeo, coreGeo);

    const redPlastic = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.15 });
    const blackPlastic = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.1 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.2, metalness: 0.92 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.95 });
    this.localMaterials.push(redPlastic, blackPlastic, brassMat, chromeMat);

    [
      { pos: this.redJackLocal, mat: redPlastic },
      { pos: this.blackJackLocal, mat: blackPlastic },
      { pos: new THREE.Vector3(0.048, -0.115, 0.036), mat: redPlastic },
    ].forEach(({ pos, mat }) => {
      const ring = new THREE.Mesh(jackGeo, mat);
      ring.position.copy(pos);
      const hole = new THREE.Mesh(coreGeo, brassMat);
      hole.position.copy(pos);
      this.bodyGroup.add(ring, hole);
    });

    // 10. Red (+) and Black (-) Test Probes (pivot at tip = y: 0!)
    const buildProbe = (group: THREE.Group, bodyMatRef: THREE.MeshStandardMaterial) => {
      const tipGeo = new THREE.ConeGeometry(0.0045, 0.042, 12);
      tipGeo.rotateX(Math.PI); // Tip points down at y=0
      const collarGeo = new THREE.CylinderGeometry(0.013, 0.009, 0.016, 14);
      const handleGeo = new THREE.CylinderGeometry(0.009, 0.008, 0.12, 14);
      const tailGeo = new THREE.CylinderGeometry(0.005, 0.008, 0.022, 12);
      this.localGeometries.push(tipGeo, collarGeo, handleGeo, tailGeo);

      const tip = new THREE.Mesh(tipGeo, chromeMat);
      tip.position.y = 0.021;
      const collar = new THREE.Mesh(collarGeo, bodyMatRef);
      collar.position.y = 0.048;
      const handle = new THREE.Mesh(handleGeo, bodyMatRef);
      handle.position.y = 0.114;
      const tail = new THREE.Mesh(tailGeo, bodyMatRef);
      tail.position.y = 0.184;
      group.add(tip, collar, handle, tail);
    };

    buildProbe(this.redProbeGroup, redPlastic);
    buildProbe(this.blackProbeGroup, blackPlastic);

    // Dynamic Test Lead Cable Meshes
    const initialCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05, 0.05, 0),
      new THREE.Vector3(0.1, 0, 0),
    ]);
    const initialCurveB = initialCurveR.clone();
    this.redLeadMesh = new THREE.Mesh(new THREE.TubeGeometry(initialCurveR, 14, 0.0042, 6, false), redPlastic);
    this.blackLeadMesh = new THREE.Mesh(new THREE.TubeGeometry(initialCurveB, 14, 0.0042, 6, false), blackPlastic);

    this.rootGroup.add(this.bodyGroup, this.redProbeGroup, this.blackProbeGroup, this.redLeadMesh, this.blackLeadMesh);

    this.updateDisplay({
      mode: 'dc_volts',
      value: '12.60',
      unit: 'V DC',
      componentName: 'READY TO PROBE',
      status: 'standby',
    });
  }

  public updateDisplay(state: Multimeter3DDisplayState) {
    const key = `${state.mode}|${state.value}|${state.unit}|${state.componentName}|${state.status}`;
    if (key === this.lastDisplayKey) return;
    this.lastDisplayKey = key;

    const ctx = this.lcdCtx;
    const bg =
      state.status === 'pass'
        ? '#0d2b20'
        : state.status === 'warning'
          ? '#2e220a'
          : state.status === 'fault'
            ? '#331016'
            : '#0c2330';
    const fg =
      state.status === 'pass'
        ? '#4ade80'
        : state.status === 'warning'
          ? '#fbbf24'
          : state.status === 'fault'
            ? '#f87171'
            : '#38bdf8';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // LCD bezel frame
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 240);

    const modeTitle =
      state.mode === 'dc_volts'
        ? 'DC VOLTS 20V'
        : state.mode === 'ac_volts'
          ? 'AC VOLTS V~'
          : state.mode === 'resistance'
            ? 'RESISTANCE Ω'
            : state.mode === 'continuity'
              ? 'CONTINUITY 🔊'
              : state.mode === 'dc_amps'
                ? 'DC AMPS 10A'
                : 'AC RIPPLE mV';

    const isLiveLock = state.value === 'LIVE!';
    ctx.fillStyle = isLiveLock ? '#fecaca' : '#94a3b8';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(isLiveLock ? '⚠ LIVE LOCKOUT' : modeTitle, 24, 42);

    ctx.fillStyle = fg;
    ctx.textAlign = 'right';
    ctx.fillText(state.status.toUpperCase(), 488, 42);

    // Primary large digital value
    ctx.fillStyle = isLiveLock ? '#fca5a5' : '#f8fafc';
    ctx.font = 'bold 84px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(state.value, 368, 152);

    ctx.fillStyle = fg;
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(state.unit, 382, 152);

    // Probed component bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(18, 184, 476, 52);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(state.componentName.slice(0, 30), 28, 218);

    this.lcdTexture.needsUpdate = true;
  }

  private rebuildLead(
    mesh: THREE.Mesh,
    points: THREE.Vector3[],
    jackWorld: THREE.Vector3,
    probeTailWorld: THREE.Vector3,
    sagDirX: number
  ) {
    points[0].copy(jackWorld);
    _tmpMid.lerpVectors(jackWorld, probeTailWorld, 0.35);
    _tmpMid.y -= 0.08;
    _tmpMid.x += sagDirX * 0.06;
    _tmpMid.z += 0.05;
    points[1].copy(_tmpMid);

    _tmpCtrl.lerpVectors(jackWorld, probeTailWorld, 0.72);
    _tmpCtrl.y += 0.04;
    _tmpCtrl.x += sagDirX * 0.04;
    points[2].copy(_tmpCtrl);

    points[3].copy(probeTailWorld);

    const curve = new THREE.CatmullRomCurve3(points);
    const nextGeo = new THREE.TubeGeometry(curve, 14, 0.0042, 6, false);
    mesh.geometry.dispose();
    mesh.geometry = nextGeo;
  }

  public updateAnimation(delta: number, params: Multimeter3DAnimationParams) {
    // 1. Damp multimeter body position and orientation
    const lambda = params.active ? 8.5 : 6.0;
    this.bodyGroup.position.x = THREE.MathUtils.damp(
      this.bodyGroup.position.x,
      params.bodyTargetPos.x,
      lambda,
      delta
    );
    this.bodyGroup.position.y = THREE.MathUtils.damp(
      this.bodyGroup.position.y,
      params.bodyTargetPos.y,
      lambda,
      delta
    );
    this.bodyGroup.position.z = THREE.MathUtils.damp(
      this.bodyGroup.position.z,
      params.bodyTargetPos.z,
      lambda,
      delta
    );
    this.bodyGroup.quaternion.slerp(params.bodyTargetQuat, 1 - Math.exp(-lambda * delta));

    // 2. Damp rotary selector dial angle
    const goalDial = MODE_DIAL_ANGLES[params.mode] ?? 0.62;
    this.currentDialAngle = THREE.MathUtils.damp(this.currentDialAngle, goalDial, 12, delta);
    this.dialKnobGroup.rotation.z = this.currentDialAngle;

    // 3. Damp Red (+) and Black (-) probe tip positions
    const probeLambda = params.active ? 11 : 7;
    this.redProbeGroup.position.x = THREE.MathUtils.damp(
      this.redProbeGroup.position.x,
      params.redProbeTargetPos.x,
      probeLambda,
      delta
    );
    this.redProbeGroup.position.y = THREE.MathUtils.damp(
      this.redProbeGroup.position.y,
      params.redProbeTargetPos.y,
      probeLambda,
      delta
    );
    this.redProbeGroup.position.z = THREE.MathUtils.damp(
      this.redProbeGroup.position.z,
      params.redProbeTargetPos.z,
      probeLambda,
      delta
    );

    this.blackProbeGroup.position.x = THREE.MathUtils.damp(
      this.blackProbeGroup.position.x,
      params.blackProbeTargetPos.x,
      probeLambda,
      delta
    );
    this.blackProbeGroup.position.y = THREE.MathUtils.damp(
      this.blackProbeGroup.position.y,
      params.blackProbeTargetPos.y,
      probeLambda,
      delta
    );
    this.blackProbeGroup.position.z = THREE.MathUtils.damp(
      this.blackProbeGroup.position.z,
      params.blackProbeTargetPos.z,
      probeLambda,
      delta
    );

    // Slight ergonomic tilt on active probes so they look hand-held against test points
    const redTiltZ = params.active ? -0.26 : 0.1;
    const blackTiltZ = params.active ? 0.24 : 0.1;
    this.redProbeGroup.rotation.z = THREE.MathUtils.damp(this.redProbeGroup.rotation.z, redTiltZ, 9, delta);
    this.redProbeGroup.rotation.x = THREE.MathUtils.damp(
      this.redProbeGroup.rotation.x,
      params.active ? 0.22 : Math.PI * 0.48,
      9,
      delta
    );
    this.blackProbeGroup.rotation.z = THREE.MathUtils.damp(this.blackProbeGroup.rotation.z, blackTiltZ, 9, delta);
    this.blackProbeGroup.rotation.x = THREE.MathUtils.damp(
      this.blackProbeGroup.rotation.x,
      params.active ? 0.18 : Math.PI * 0.48,
      9,
      delta
    );

    // 4. Rebuild curved flexible leads only if endpoints moved > 2mm
    this.bodyGroup.updateMatrixWorld();
    this.redProbeGroup.updateMatrixWorld();
    this.blackProbeGroup.updateMatrixWorld();

    _tmpVecA.copy(this.redJackLocal).applyMatrix4(this.bodyGroup.matrixWorld);
    _tmpVecB.set(0, 0.19, 0).applyMatrix4(this.redProbeGroup.matrixWorld);
    if (
      _tmpVecA.distanceToSquared(this.lastRedJackWorld) > 0.00001 ||
      _tmpVecB.distanceToSquared(this.lastRedTipWorld) > 0.00001
    ) {
      this.lastRedJackWorld.copy(_tmpVecA);
      this.lastRedTipWorld.copy(_tmpVecB);
      this.rebuildLead(this.redLeadMesh, this.redLeadPoints, _tmpVecA, _tmpVecB, -1);
    }

    _tmpVecA.copy(this.blackJackLocal).applyMatrix4(this.bodyGroup.matrixWorld);
    _tmpVecB.set(0, 0.19, 0).applyMatrix4(this.blackProbeGroup.matrixWorld);
    if (
      _tmpVecA.distanceToSquared(this.lastBlackJackWorld) > 0.00001 ||
      _tmpVecB.distanceToSquared(this.lastBlackTipWorld) > 0.00001
    ) {
      this.lastBlackJackWorld.copy(_tmpVecA);
      this.lastBlackTipWorld.copy(_tmpVecB);
      this.rebuildLead(this.blackLeadMesh, this.blackLeadPoints, _tmpVecA, _tmpVecB, 1);
    }
  }

  public computeFacingQuaternion(
    bodyPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    outQuat: THREE.Quaternion
  ) {
    _lookMat.lookAt(cameraPos, bodyPos, _upVec);
    outQuat.setFromRotationMatrix(_lookMat);
  }

  public dispose() {
    this.redLeadMesh.geometry.dispose();
    this.blackLeadMesh.geometry.dispose();
    this.localGeometries.forEach((g) => g.dispose());
    this.localMaterials.forEach((m) => m.dispose());
    this.lcdTexture.dispose();
    this.dialTexture.dispose();
  }
}
