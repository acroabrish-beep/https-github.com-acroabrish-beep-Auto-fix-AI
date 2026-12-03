import * as THREE from 'three';
import type { WorkshopMaterials } from './materials';

export interface SculptedBodyOutput {
  bodyMeshes: THREE.Mesh[];
  headlightMats: THREE.MeshStandardMaterial[];
  drlMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
}

export interface RealisticWheelOutput {
  group: THREE.Group;
  spinGroup: THREE.Group;
}

export interface EngineCutawayExtras {
  camSprockets: THREE.Mesh[];
  crankPulley: THREE.Mesh;
  waterPumpPulley: THREE.Mesh;
  injectorPlugs: THREE.Mesh[];
  coilCaps: THREE.Mesh[];
}

/**
 * Extruded sculpted front fender with circular front wheel arch cutout.
 * Coordinates: local X = world Z, local Y = world Y, extrude thickness = 0.11m.
 */
export function createFrontFenderGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.62, 0.25);
  s.lineTo(0.915, 0.25);
  s.lineTo(0.915, 0.36);
  // Front wheel arch centered at z=1.32, y=0.36, r=0.405
  s.absarc(1.32, 0.36, 0.405, Math.PI, 0, true);
  s.lineTo(1.725, 0.29);
  s.lineTo(2.1, 0.29);
  s.quadraticCurveTo(2.18, 0.46, 2.13, 0.72);
  s.quadraticCurveTo(1.78, 0.87, 1.32, 0.92);
  s.lineTo(0.62, 0.94);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Extruded sculpted rear quarter panel with circular rear wheel arch cutout + C-pillar shoulder.
 */
export function createRearQuarterGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-2.0, 0.33);
  s.lineTo(-1.725, 0.33);
  s.lineTo(-1.725, 0.36);
  // Rear wheel arch centered at z=-1.32, y=0.36, r=0.405
  s.absarc(-1.32, 0.36, 0.405, Math.PI, 0, true);
  s.lineTo(-0.915, 0.25);
  s.lineTo(-0.56, 0.25);
  s.lineTo(-0.56, 0.94);
  s.lineTo(-1.26, 0.97);
  s.quadraticCurveTo(-1.76, 0.93, -2.02, 0.84);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Sculpted aerodynamic hood with central power bulge & beveled nose.
 */
export function createSculptedHoodGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Cross section in (Z, Y) extruded across X (-0.75..+0.75)
  s.moveTo(0.0, 0.0);
  s.lineTo(0.75, -0.025);
  s.quadraticCurveTo(1.22, -0.06, 1.41, -0.17);
  s.lineTo(1.4, -0.21);
  s.quadraticCurveTo(1.18, -0.1, 0.72, -0.07);
  s.lineTo(0.0, -0.05);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.5,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 16,
  });
  // Rotate so profile X->Z, profile Y->Y, extrude Z->X centered
  geo.translate(0, 0, -0.75);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Sculpted beveled roof cap matching front & rear glass slope.
 */
export function createSculptedRoofGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.94, 1.37);
  s.quadraticCurveTo(-0.4, 1.455, 0.15, 1.45);
  s.lineTo(0.56, 1.38);
  s.lineTo(0.54, 1.33);
  s.lineTo(-0.92, 1.32);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.44,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.72);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Sculpted contoured door skin with shoulder beltline crease and lower aero sill chamfer.
 */
export function createSculptedDoorGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Cross section in (X thickness, Y height) extruded along door length Z (-1.18..0)
  s.moveTo(-0.04, -0.3);
  s.lineTo(0.035, -0.3);
  s.quadraticCurveTo(0.068, -0.14, 0.058, 0.06);
  s.lineTo(0.048, 0.22);
  s.lineTo(0.025, 0.3);
  s.lineTo(-0.04, 0.3);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.15,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -1.165);
  return geo;
}

/**
 * Contoured wraparound front or rear bumper fascia cross-section.
 */
function createContouredFasciaGeometry(isFront: boolean): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Plan-view profile in (X width, Z depth) extruded vertically across bumper height
  if (isFront) {
    s.moveTo(-0.88, -0.12);
    s.quadraticCurveTo(-0.86, 0.08, -0.64, 0.14);
    s.quadraticCurveTo(0.0, 0.2, 0.64, 0.14);
    s.quadraticCurveTo(0.86, 0.08, 0.88, -0.12);
    s.lineTo(0.76, -0.12);
    s.quadraticCurveTo(0.0, 0.04, -0.76, -0.12);
    s.closePath();
  } else {
    s.moveTo(-0.88, 0.12);
    s.quadraticCurveTo(-0.85, -0.07, -0.62, -0.14);
    s.quadraticCurveTo(0.0, -0.19, 0.62, -0.14);
    s.quadraticCurveTo(0.85, -0.07, 0.88, 0.12);
    s.lineTo(0.76, 0.12);
    s.quadraticCurveTo(0.0, -0.03, -0.76, 0.12);
    s.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.25,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Builds front/rear contoured fascias, projector headlights + LED DRL blades, honeycomb grille,
 * wheel arch flares, inner wheel liners, rocker skirts, and full-width LED tail light assembly.
 */
export function buildSculptedExteriorTrim(
  vehicleGroup: THREE.Group,
  materials: WorkshopMaterials,
  isSoftwareGl: boolean
): SculptedBodyOutput {
  const bodyMeshes: THREE.Mesh[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const drlMats: THREE.MeshStandardMaterial[] = [];
  const taillightMats: THREE.MeshStandardMaterial[] = [];

  const registerPainted = (mesh: THREE.Mesh) => {
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    bodyMeshes.push(mesh);
    vehicleGroup.add(mesh);
  };

  // Left & right front fenders + rear quarter panels
  const fenderGeo = createFrontFenderGeometry();
  const quarterGeo = createRearQuarterGeometry();

  // Left side (x = -0.79 extrudes outward to -0.89)
  const fenderL = new THREE.Mesh(fenderGeo, materials.carPaint);
  fenderL.position.x = -0.78;
  registerPainted(fenderL);

  const quarterL = new THREE.Mesh(quarterGeo, materials.carPaint);
  quarterL.position.x = -0.78;
  registerPainted(quarterL);

  // Right side (x = +0.89 extrudes inward to +0.78)
  const fenderR = new THREE.Mesh(fenderGeo, materials.carPaint);
  fenderR.position.x = 0.88;
  registerPainted(fenderR);

  const quarterR = new THREE.Mesh(quarterGeo, materials.carPaint);
  quarterR.position.x = 0.89;
  registerPainted(quarterR);

  // Sculpted side rocker skirts + painted aero sill flare below doorways
  [-0.84, 0.84].forEach((rx) => {
    const sign = rx < 0 ? -1 : 1;
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 1.24), materials.glossTrim);
    rocker.position.set(rx, 0.23, 0.03);
    rocker.castShadow = !isSoftwareGl;
    vehicleGroup.add(rocker);

    const rockerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 1.2), materials.carPaint);
    rockerTrim.position.set(rx + sign * 0.015, 0.31, 0.03);
    registerPainted(rockerTrim);
  });

  // Flared black wheel-arch lips & inner wheel-well liners (4 corners)
  const archCoords = [
    { x: -0.86, z: 1.32, sign: -1 },
    { x: 0.86, z: 1.32, sign: 1 },
    { x: -0.86, z: -1.32, sign: -1 },
    { x: 0.86, z: -1.32, sign: 1 },
  ];
  archCoords.forEach(({ x, z, sign }) => {
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(0.415, 0.024, 10, 24, Math.PI),
      materials.glossTrim
    );
    lip.rotation.y = Math.PI / 2;
    lip.position.set(x + sign * 0.035, 0.36, z);
    vehicleGroup.add(lip);

    // Dark inner wheel well arch liner
    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.3, 20, 1, true, 0, Math.PI),
      materials.darkTrim
    );
    liner.rotation.z = Math.PI / 2;
    liner.rotation.x = Math.PI / 2;
    liner.position.set(x - sign * 0.14, 0.36, z);
    vehicleGroup.add(liner);
  });

  // Sculpted Roof + Roof Ditch Trim + Sloped A/B/C Pillars
  const roof = new THREE.Mesh(createSculptedRoofGeometry(), materials.carPaint);
  registerPainted(roof);

  [-0.66, 0.66].forEach((rtx) => {
    const roofChannel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 1.35), materials.glossTrim);
    roofChannel.position.set(rtx, 1.42, -0.2);
    roofChannel.rotation.x = -0.02;
    vehicleGroup.add(roofChannel);
  });

  // Shark-fin roof antenna
  const antenna = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.08, 4), materials.glossTrim);
  antenna.rotation.x = -0.35;
  antenna.position.set(0, 1.46, -0.78);
  vehicleGroup.add(antenna);

  [-0.73, 0.73].forEach((px) => {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.66, 0.095), materials.carPaint);
    aPillar.position.set(px, 1.15, 0.56);
    aPillar.rotation.x = 0.62;
    registerPainted(aPillar);

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.54, 0.1), materials.glossTrim);
    bPillar.position.set(px, 1.16, -0.18);
    vehicleGroup.add(bPillar);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.65, 0.13), materials.carPaint);
    cPillar.position.set(px, 1.15, -1.0);
    cPillar.rotation.x = -0.66;
    registerPainted(cPillar);
  });

  // Contoured Wraparound Front Bumper + Aerodynamic Splitter + Honeycomb Grille + Projector Headlights
  const frontBumperCore = new THREE.Mesh(
    createContouredFasciaGeometry(true),
    materials.carPaint
  );
  frontBumperCore.position.set(0, 0.36, 2.09);
  registerPainted(frontBumperCore);

  const frontSplitter = new THREE.Mesh(
    createContouredFasciaGeometry(true),
    materials.glossTrim
  );
  frontSplitter.scale.set(1.02, 0.24, 1.08);
  frontSplitter.position.set(0, 0.25, 2.1);
  vehicleGroup.add(frontSplitter);

  // Upper honeycomb radiator grille + chrome surround frame
  const grilleCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.22, 0.05),
    materials.grilleMeshMat
  );
  grilleCore.position.set(0, 0.62, 2.22);
  vehicleGroup.add(grilleCore);

  const grilleFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.26, 0.03),
    materials.chrome
  );
  grilleFrame.position.set(0, 0.62, 2.2);
  vehicleGroup.add(grilleFrame);

  // Lower bumper cooling intake grille
  const lowerGrille = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.11, 0.05),
    materials.grilleMeshMat
  );
  lowerGrille.position.set(0, 0.36, 2.24);
  vehicleGroup.add(lowerGrille);

  // Front emblem badge
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 16), materials.chrome);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 0.66, 2.25);
  vehicleGroup.add(emblem);

  // Multi-element Projector Headlights + Chrome Shrouds + Clear Polycarbonate Lenses + LED DRLs
  [-0.66, 0.66].forEach((hx) => {
    const sign = hx < 0 ? -1 : 1;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.145, 0.16), materials.glossTrim);
    housing.position.set(hx, 0.675, 2.12);
    housing.rotation.y = sign * 0.18;
    vehicleGroup.add(housing);

    // Chrome inner projector bezel rings
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 8, 18), materials.chrome);
    bezel.position.set(hx - sign * 0.05, 0.68, 2.205);
    bezel.rotation.y = sign * 0.18;
    vehicleGroup.add(bezel);

    const lensMat = materials.headlightGlow.clone();
    headlightMats.push(lensMat);
    const projector = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 16), lensMat);
    projector.rotation.x = Math.PI / 2;
    projector.position.set(hx - sign * 0.05, 0.68, 2.19);
    vehicleGroup.add(projector);

    const highBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.05, 16), lensMat);
    highBeam.rotation.x = Math.PI / 2;
    highBeam.position.set(hx + sign * 0.055, 0.68, 2.17);
    vehicleGroup.add(highBeam);

    // Amber corner indicator pod
    const cornerAmber = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.04), materials.amberSignal);
    cornerAmber.position.set(hx + sign * 0.14, 0.66, 2.11);
    cornerAmber.rotation.y = sign * 0.25;
    vehicleGroup.add(cornerAmber);

    const drlMat = materials.drlGlow.clone();
    drlMats.push(drlMat);
    const drlBlade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.04), drlMat);
    drlBlade.position.set(hx, 0.618, 2.2);
    drlBlade.rotation.y = sign * 0.18;
    vehicleGroup.add(drlBlade);

    // Outer clear headlight cover lens
    const outerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.15, 0.025), materials.windowGlass);
    outerGlass.position.set(hx, 0.675, 2.2);
    outerGlass.rotation.y = sign * 0.18;
    outerGlass.renderOrder = 4;
    vehicleGroup.add(outerGlass);

    // Lower fog light pod
    const fogPod = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.04, 14), lensMat);
    fogPod.rotation.x = Math.PI / 2;
    fogPod.position.set(hx + sign * 0.04, 0.37, 2.23);
    vehicleGroup.add(fogPod);
  });

  // Contoured Wraparound Rear Fascia, Diffuser Fins, Full-Width LED Tail Lights & Dual Chrome Exhaust Tips
  const rearBumper = new THREE.Mesh(
    createContouredFasciaGeometry(false),
    materials.carPaint
  );
  rearBumper.position.set(0, 0.36, -1.98);
  registerPainted(rearBumper);

  const rearDiffuser = new THREE.Mesh(
    createContouredFasciaGeometry(false),
    materials.glossTrim
  );
  rearDiffuser.scale.set(0.88, 0.45, 1.04);
  rearDiffuser.position.set(0, 0.25, -2.01);
  vehicleGroup.add(rearDiffuser);

  // Vertical diffuser strakes
  [-0.36, -0.12, 0.12, 0.36].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.15), materials.glossTrim);
    fin.position.set(fx, 0.31, -2.11);
    vehicleGroup.add(fin);
  });

  // Tail lights + smoked housings + center LED lightbar
  const tailMat = materials.taillightGlow.clone();
  taillightMats.push(tailMat);
  const centerBarHousing = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.055, 0.045), materials.glossTrim);
  centerBarHousing.position.set(0, 0.79, -2.04);
  vehicleGroup.add(centerBarHousing);

  const centerBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.026, 0.05), tailMat);
  centerBar.position.set(0, 0.79, -2.055);
  vehicleGroup.add(centerBar);

  [-0.66, 0.66].forEach((tx) => {
    const sign = tx < 0 ? -1 : 1;
    const tailFrame = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.15, 0.09), materials.glossTrim);
    tailFrame.position.set(tx, 0.79, -2.02);
    tailFrame.rotation.y = -sign * 0.12;
    vehicleGroup.add(tailFrame);

    const tailCluster = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.095), tailMat);
    tailCluster.position.set(tx, 0.79, -2.035);
    tailCluster.rotation.y = -sign * 0.12;
    vehicleGroup.add(tailCluster);

    const tailAmber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.1), materials.amberSignal);
    tailAmber.position.set(tx + sign * 0.07, 0.75, -2.035);
    tailAmber.rotation.y = -sign * 0.12;
    vehicleGroup.add(tailAmber);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.15, 18), materials.chrome);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(tx * 0.82, 0.31, -2.14);
    vehicleGroup.add(tip);
  });

  return { bodyMeshes, headlightMats, drlMats, taillightMats };
}

/**
 * Builds a realistic sculpted tire + 5-twin-spoke machined alloy wheel + lug bolts + valve stem.
 */
export function buildRealisticWheelAssembly(
  materials: WorkshopMaterials,
  sign: number
): RealisticWheelOutput {
  const group = new THREE.Group();
  const spinGroup = new THREE.Group();
  group.add(spinGroup);

  // 1. Contoured tire carcass (sidewalls + shoulder profile via LatheGeometry)
  const tirePts = [
    new THREE.Vector2(0.222, -0.095),
    new THREE.Vector2(0.275, -0.108),
    new THREE.Vector2(0.335, -0.104),
    new THREE.Vector2(0.354, -0.082),
    new THREE.Vector2(0.354, 0.082),
    new THREE.Vector2(0.335, 0.104),
    new THREE.Vector2(0.275, 0.108),
    new THREE.Vector2(0.222, 0.095),
  ];
  const sidewallGeo = new THREE.LatheGeometry(tirePts, 36);
  const sidewallMesh = new THREE.Mesh(sidewallGeo, materials.tireSidewall);
  sidewallMesh.rotation.z = Math.PI / 2;
  spinGroup.add(sidewallMesh);

  // 2. Grooved performance tread crown cylinder
  const treadMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.356, 0.356, 0.18, 36, 1, true),
    materials.tire
  );
  treadMesh.rotation.z = Math.PI / 2;
  spinGroup.add(treadMesh);

  // 3. Recessed dark wheel barrel + outer machined alloy lip
  const innerBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.224, 0.224, 0.19, 28, 1, true),
    materials.darkTrim
  );
  innerBarrel.rotation.z = Math.PI / 2;
  spinGroup.add(innerBarrel);

  const outerRimLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.224, 0.013, 10, 32),
    materials.alloyWheel
  );
  outerRimLip.rotation.y = Math.PI / 2;
  outerRimLip.position.x = sign * 0.092;
  spinGroup.add(outerRimLip);

  // 4. Center hub + 5 twin Y-spokes + 5 chrome lug nuts + brass valve stem
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.062, 0.08, 20),
    materials.alloyWheel
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = sign * 0.065;
  spinGroup.add(hub);

  const centerCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.016, 16),
    materials.glossTrim
  );
  centerCap.rotation.z = Math.PI / 2;
  centerCap.position.x = sign * 0.102;
  spinGroup.add(centerCap);

  for (let s = 0; s < 5; s++) {
    const baseAngle = (s / 5) * Math.PI * 2;
    [-0.14, 0.14].forEach((offsetAng) => {
      const a = baseAngle + offsetAng;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.175, 0.022),
        materials.alloyWheel
      );
      spoke.position.set(sign * 0.082, Math.cos(a) * 0.132, Math.sin(a) * 0.132);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    });

    // Chrome lug bolt
    const lug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0085, 0.02, 6),
      materials.chrome
    );
    lug.rotation.z = Math.PI / 2;
    lug.position.set(sign * 0.098, Math.cos(baseAngle) * 0.042, Math.sin(baseAngle) * 0.042);
    spinGroup.add(lug);
  }

  // Brass tire valve stem
  const valveStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.026, 8),
    materials.brass
  );
  valveStem.rotation.z = Math.PI / 3;
  valveStem.position.set(sign * 0.096, 0.205, 0);
  spinGroup.add(valveStem);

  return { group, spinGroup };
}

/**
 * Adds cutaway DOHC cylinder sleeves, dual camshafts + cam sprockets, serpentine belt,
 * 4-runner intake manifold plenum, and 4-into-1 tubular exhaust header onto the engine assembly.
 */
export function buildEngineCutawayAndPlumbing(
  engineGroup: THREE.Group,
  materials: WorkshopMaterials
): EngineCutawayExtras {
  const zOffsets = [-0.21, -0.07, 0.07, 0.21];
  const camSprockets: THREE.Mesh[] = [];

  // 1. Cylinder sleeves & upper deck cutaway (visible on block top)
  zOffsets.forEach((pz) => {
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.16, 20, 1, true),
      materials.steel
    );
    sleeve.position.set(0, 0.11, pz);
    engineGroup.add(sleeve);
  });

  // 2. Dual Overhead Camshafts + 2 Front Cam Gears
  [-0.065, 0.065].forEach((cx) => {
    const camBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.6, 12),
      materials.steel
    );
    camBar.rotation.x = Math.PI / 2;
    camBar.position.set(cx, 0.26, 0);
    engineGroup.add(camBar);

    zOffsets.forEach((cz) => {
      const lobe = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.036, 0.018),
        materials.chrome
      );
      lobe.position.set(cx, 0.26, cz);
      lobe.rotation.z = cz * 4;
      engineGroup.add(lobe);
    });

    const sprocket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.022, 18),
      materials.alloyWheel
    );
    sprocket.rotation.x = Math.PI / 2;
    sprocket.position.set(cx, 0.26, 0.325);
    engineGroup.add(sprocket);
    camSprockets.push(sprocket);
  });

  // 3. Crankshaft Front Harmonic Damper Pulley + Water Pump Pulley + Serpentine Belt
  const crankPulley = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.062, 0.03, 20),
    materials.darkTrim
  );
  crankPulley.rotation.x = Math.PI / 2;
  crankPulley.position.set(0, -0.06, 0.34);
  engineGroup.add(crankPulley);

  const waterPumpPulley = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.025, 16),
    materials.steel
  );
  waterPumpPulley.rotation.x = Math.PI / 2;
  waterPumpPulley.position.set(0.14, 0.06, 0.34);
  engineGroup.add(waterPumpPulley);

  // Serpentine belt loop connecting crank (0, -0.06), alternator (-0.32, 0.12), cam idler (-0.065, 0.26), water pump (0.14, 0.06)
  const beltCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, -0.118, 0.34),
      new THREE.Vector3(-0.34, 0.075, 0.35),
      new THREE.Vector3(-0.36, 0.175, 0.35),
      new THREE.Vector3(-0.065, 0.305, 0.33),
      new THREE.Vector3(0.065, 0.305, 0.33),
      new THREE.Vector3(0.18, 0.07, 0.34),
      new THREE.Vector3(0.055, -0.095, 0.34),
    ],
    true
  );
  const beltMesh = new THREE.Mesh(
    new THREE.TubeGeometry(beltCurve, 48, 0.011, 8, true),
    materials.rubber
  );
  engineGroup.add(beltMesh);

  // 4. Sculpted 4-Runner Intake Manifold Plenum (left side, arched above injector rail)
  const plenum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.48, 16),
    materials.castIron
  );
  plenum.rotation.x = Math.PI / 2;
  plenum.position.set(-0.27, 0.18, 0);
  engineGroup.add(plenum);

  zOffsets.forEach((rz) => {
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.26, 0.18, rz),
      new THREE.Vector3(-0.21, 0.27, rz),
      new THREE.Vector3(-0.11, 0.23, rz),
    ]);
    const runner = new THREE.Mesh(
      new THREE.TubeGeometry(runnerCurve, 14, 0.022, 10, false),
      materials.brushedAluminum
    );
    engineGroup.add(runner);
  });

  // Silicone air induction hose from Throttle Body (0.26, 0.24, 0.14) across front of engine to Intake Plenum (-0.27, 0.18, 0.22)
  const inductionCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 0.24, 0.15),
    new THREE.Vector3(0.14, 0.27, 0.28),
    new THREE.Vector3(-0.16, 0.25, 0.27),
    new THREE.Vector3(-0.27, 0.19, 0.22),
  ]);
  const inductionHose = new THREE.Mesh(
    new THREE.TubeGeometry(inductionCurve, 24, 0.032, 12, false),
    materials.intakeSilicone
  );
  engineGroup.add(inductionHose);

  // 5. 4-into-1 Tubular Exhaust Header (right side of head -> collector)
  zOffsets.forEach((ez) => {
    const headerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.13, 0.2, ez),
      new THREE.Vector3(0.25, 0.17, ez * 0.8),
      new THREE.Vector3(0.26, -0.02, ez * 0.25),
      new THREE.Vector3(0.24, -0.22, -0.08),
    ]);
    const headerPipe = new THREE.Mesh(
      new THREE.TubeGeometry(headerCurve, 16, 0.02, 10, false),
      materials.exhaustStainless
    );
    engineGroup.add(headerPipe);
  });

  // 6. Upper & Lower Radiator Coolant Hoses + Reservoir Overflow Hose
  const upperRadHose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.18, 0.21, 0.38),
        new THREE.Vector3(0.22, 0.26, 0.5),
        new THREE.Vector3(0.28, 0.24, 0.6),
      ]),
      14,
      0.019,
      10,
      false
    ),
    materials.coolantHoseRubber
  );
  engineGroup.add(upperRadHose);

  const lowerRadHose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.28, -0.04, 0.6),
        new THREE.Vector3(-0.12, -0.06, 0.45),
        new THREE.Vector3(0.14, 0.05, 0.35),
      ]),
      14,
      0.019,
      10,
      false
    ),
    materials.coolantHoseRubber
  );
  engineGroup.add(lowerRadHose);

  const overflowHose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.32, 0.27, 0.6),
        new THREE.Vector3(0.41, 0.29, 0.52),
        new THREE.Vector3(0.44, 0.28, 0.44),
      ]),
      12,
      0.008,
      8,
      false
    ),
    materials.coolantHoseRubber
  );
  engineGroup.add(overflowHose);

  return {
    camSprockets,
    crankPulley,
    waterPumpPulley,
    injectorPlugs: [],
    coilCaps: [],
  };
}
