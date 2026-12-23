import * as THREE from 'three';
import type { VitzPartId } from './vitzCatalog';
import { makeCanvasTexture, type SceneBuildContext } from './vitzSceneHelpers';

export interface ExteriorBuildResult {
  hoodPivot: THREE.Group;
  wheels: THREE.Group[];
}

export function buildVitzExterior(car: THREE.Group, ctx: SceneBuildContext): ExteriorBuildResult {
  const { mats, trackGeo, trackMat, trackTex, registerClickable, registerAnchor, maxAniso } = ctx;
  const paint = mats.sageSilverPaint;

  // Front/Rear Plate canvas texture
  const plateTex = trackTex(
    makeCanvasTexture(
      256,
      96,
      (c, w, h) => {
        c.fillStyle = '#e8edf2';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#334155';
        c.lineWidth = 6;
        c.strokeRect(3, 3, w - 6, h - 6);
        c.fillStyle = '#0f172a';
        c.font = 'bold italic 44px Georgia, serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('Vitz', w / 2, h / 2 + 2);
      },
      maxAniso,
      true
    )
  );
  const plateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.38,
      metalness: 0.1,
    })
  );

  // Subtle floor pan / chassis underbody
  const underPan = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.11, 3.68)), mats.darkTrim);
  underPan.position.set(0, 0.23, -0.02);
  underPan.castShadow = true;
  underPan.receiveShadow = true;
  car.add(underPan);

  // 1. Sculpted XP130 side-body profile with wheel arch cutouts (leaves open front engine bay z: 0.84 -> 1.84)
  // Shape X maps along Z after rotateY(+PI/2) + scale(1,1,-1) so X=+0.84 is cowl, X=-1.86 is rear bumper.
  const bodySideShape = new THREE.Shape();
  bodySideShape.moveTo(-1.86, 0.29);
  // Rear wheel arch cutout centered at x=-1.24, y=0.33, r=0.34
  bodySideShape.lineTo(-1.58, 0.29);
  bodySideShape.absarc(-1.24, 0.33, 0.345, Math.PI, 0, true);
  bodySideShape.lineTo(0.84, 0.29);
  bodySideShape.lineTo(0.84, 0.84);
  bodySideShape.lineTo(0.68, 0.90);
  // Steeply raked XP130 windshield / A-pillar
  bodySideShape.quadraticCurveTo(0.46, 1.24, 0.26, 1.44);
  // Gently domed hatchback roof line
  bodySideShape.quadraticCurveTo(-0.46, 1.56, -1.26, 1.49);
  // Hatch curve descending to rear deck & bumper
  bodySideShape.quadraticCurveTo(-1.56, 1.42, -1.78, 0.94);
  bodySideShape.quadraticCurveTo(-1.89, 0.68, -1.86, 0.29);

  const cabinWidth = 1.56;
  const cabinGeo = trackGeo(
    new THREE.ExtrudeGeometry(bodySideShape, {
      depth: cabinWidth,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.038,
      bevelSegments: 4,
      curveSegments: 16,
    })
  );
  cabinGeo.translate(0, 0, -cabinWidth / 2);
  cabinGeo.rotateY(Math.PI / 2);
  cabinGeo.scale(1, 1, -1);
  cabinGeo.computeVertexNormals();
  const cabinMesh = new THREE.Mesh(cabinGeo, paint);
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  car.add(cabinMesh);

  // Dark inner wheel well liners for realistic recessed arches
  const linerGeo = trackGeo(new THREE.CylinderGeometry(0.355, 0.355, 0.30, 20, 1, true, 0, Math.PI));
  linerGeo.rotateZ(Math.PI / 2);
  [
    [-0.71, 0.33, 1.22],
    [0.71, 0.33, 1.22],
    [-0.71, 0.33, -1.24],
    [0.71, 0.33, -1.24],
  ].forEach(([x, y, z]) => {
    const liner = new THREE.Mesh(linerGeo, mats.rubberSeal);
    liner.position.set(x, y, z);
    liner.rotation.x = Math.PI / 2;
    car.add(liner);
  });

  // Sculpted front fenders (side walls with wheel arch cutout leaving open engine bay!)
  const fenderShape = new THREE.Shape();
  fenderShape.moveTo(0.84, 0.29);
  fenderShape.lineTo(0.88, 0.29);
  fenderShape.absarc(1.22, 0.33, 0.345, Math.PI, 0, true);
  fenderShape.lineTo(1.78, 0.29);
  fenderShape.quadraticCurveTo(1.88, 0.44, 1.82, 0.66);
  fenderShape.quadraticCurveTo(1.42, 0.80, 0.84, 0.86);
  fenderShape.closePath();

  const fenderGeo = trackGeo(
    new THREE.ExtrudeGeometry(fenderShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 14,
    })
  );
  fenderGeo.translate(0, 0, -0.07);
  fenderGeo.rotateY(Math.PI / 2);
  fenderGeo.scale(1, 1, -1);
  fenderGeo.computeVertexNormals();

  [-0.75, 0.75].forEach((fx) => {
    const fender = new THREE.Mesh(fenderGeo, paint);
    fender.position.set(fx, 0, 0);
    fender.castShadow = true;
    fender.receiveShadow = true;
    car.add(fender);

    // Flared arch lip trim
    const archLip = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.355, 0.018, 8, 22, Math.PI)),
      paint
    );
    archLip.rotation.y = Math.PI / 2;
    archLip.position.set(fx + (fx > 0 ? 0.085 : -0.085), 0.33, 1.22);
    car.add(archLip);

    const rearArchLip = archLip.clone();
    rearArchLip.position.z = -1.24;
    car.add(rearArchLip);
  });

  // 2. Sculpted XP130 Front Bumper, V-Upper Grille, Emblem, Lower Grille & Fog Lights
  const bumperMain = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.66, 0.34, 0.24)),
    paint
  );
  bumperMain.position.set(0, 0.42, 1.84);
  bumperMain.castShadow = true;
  car.add(bumperMain);

  // Tapered front bumper corner cheeks
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.34, 12)),
      paint
    );
    cheek.position.set(side * 0.72, 0.42, 1.81);
    cheek.scale.set(0.85, 1, 1.15);
    cheek.castShadow = true;
    car.add(cheek);

    // Lower front lip spoiler flare
    const fogRecess = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.06, 14)),
      mats.darkTrim
    );
    fogRecess.rotation.x = Math.PI / 2;
    fogRecess.position.set(side * 0.62, 0.34, 1.945);
    car.add(fogRecess);

    const fogRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.044, 0.008, 8, 16)),
      mats.chrome
    );
    fogRing.position.set(side * 0.62, 0.34, 1.972);
    car.add(fogRing);

    const fogLens = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.038, 14)),
      mats.headlight
    );
    fogLens.position.set(side * 0.62, 0.34, 1.971);
    car.add(fogLens);
  });

  // XP130 V-shaped black upper grille + emblem housing
  const upperGrilleBg = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.125, 0.06)),
    mats.darkTrim
  );
  upperGrilleBg.position.set(0, 0.64, 1.93);
  car.add(upperGrilleBg);

  [-1, 1].forEach((side) => {
    const vBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.032, 0.04)), mats.chrome);
    vBar.position.set(side * 0.24, 0.64, 1.958);
    vBar.rotation.z = side * 0.14;
    car.add(vBar);
  });

  // Emblem ring (generic geometric badge inspired by XP130 oval front badge)
  const emblemBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 20)),
    mats.darkTrim
  );
  emblemBase.rotation.x = Math.PI / 2;
  emblemBase.scale.set(1.12, 1, 0.85);
  emblemBase.position.set(0, 0.665, 1.958);
  car.add(emblemBase);

  const emblemRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.056, 0.009, 8, 20)),
    mats.chrome
  );
  emblemRing.scale.set(1.12, 0.85, 1);
  emblemRing.position.set(0, 0.665, 1.971);
  car.add(emblemRing);

  const emblemAccent = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.022, 0.072, 0.01)),
    mats.chrome
  );
  emblemAccent.rotation.z = -0.35;
  emblemAccent.position.set(0, 0.662, 1.972);
  car.add(emblemAccent);

  // Trapezoidal lower grille with horizontal slats
  const lowerGrilleShape = new THREE.Shape();
  lowerGrilleShape.moveTo(-0.54, -0.09);
  lowerGrilleShape.lineTo(0.54, -0.09);
  lowerGrilleShape.lineTo(0.44, 0.09);
  lowerGrilleShape.lineTo(-0.44, 0.09);
  lowerGrilleShape.closePath();
  const lowerGrilleGeo = trackGeo(
    new THREE.ExtrudeGeometry(lowerGrilleShape, { depth: 0.04, bevelEnabled: false })
  );
  const lowerGrille = new THREE.Mesh(lowerGrilleGeo, mats.darkTrim);
  lowerGrille.position.set(0, 0.36, 1.935);
  car.add(lowerGrille);

  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88 - Math.abs(i) * 0.05, 0.014, 0.02)), mats.mattePlastic);
    slat.position.set(0, 0.36 + i * 0.042, 1.975);
    car.add(slat);
  }

  // Front & rear number plate holders
  const frontPlateHolder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.14, 0.03)), mats.darkTrim);
  frontPlateHolder.position.set(0, 0.45, 1.97);
  car.add(frontPlateHolder);
  const frontPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.33, 0.115)), plateMat);
  frontPlate.position.set(0, 0.45, 1.988);
  car.add(frontPlate);

  // 3. Swept-back almond headlights with amber corners & DRL bar
  [-1, 1].forEach((side) => {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.59, 0.67, 1.84);
    hlGroup.rotation.y = side * 0.28;
    hlGroup.rotation.x = 0.12;

    const bezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.15, 0.16)), mats.darkTrim);
    hlGroup.add(bezel);

    const reflector = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.11, 0.04)), mats.chrome);
    reflector.position.set(0, 0, 0.062);
    hlGroup.add(reflector);

    const mainLens = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.052, 14, 10)),
      mats.headlight
    );
    mainLens.position.set(-side * 0.05, 0.0, 0.066);
    mainLens.scale.set(1.1, 0.9, 0.55);
    hlGroup.add(mainLens);

    const amberTurn = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.075, 0.062, 0.03)),
      mats.amber
    );
    amberTurn.position.set(side * 0.145, 0.015, 0.068);
    hlGroup.add(amberTurn);

    const drlStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.018, 0.02)),
      mats.drl
    );
    drlStrip.position.set(-side * 0.03, -0.046, 0.078);
    hlGroup.add(drlStrip);

    const outerLens = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.425, 0.152, 0.025)),
      mats.clearLens
    );
    outerLens.position.set(0, 0, 0.088);
    hlGroup.add(outerLens);

    car.add(hlGroup);
  });

  // 4. Hinged Contoured Hood with washer nozzles & under-hood insulation pad
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, 0.875, 0.85);
  car.add(hoodPivot);

  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-0.75, 0);
  hoodShape.lineTo(0.75, 0);
  hoodShape.quadraticCurveTo(0.70, 0.82, 0.58, 1.04);
  hoodShape.quadraticCurveTo(0, 1.12, -0.58, 1.04);
  hoodShape.quadraticCurveTo(-0.70, 0.82, -0.75, 0);

  const hoodGeo = trackGeo(
    new THREE.ExtrudeGeometry(hoodShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 14,
    })
  );
  hoodGeo.rotateX(Math.PI / 2);
  hoodGeo.computeVertexNormals();
  const hoodPanel = new THREE.Mesh(hoodGeo, paint);
  hoodPanel.position.set(0, 0.02, 0);
  hoodPanel.rotation.x = 0.125;
  hoodPanel.castShadow = true;
  hoodPanel.receiveShadow = true;
  hoodPivot.add(hoodPanel);

  // Under-hood dark sound insulation liner
  const hoodLiner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.014, 0.78)),
    mats.rubberSeal
  );
  hoodLiner.position.set(0, -0.048, 0.46);
  hoodLiner.rotation.x = 0.125;
  hoodPivot.add(hoodLiner);

  // Hood striker latch hook
  const striker = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.022, 0.005, 6, 12)), mats.chrome);
  striker.position.set(0, -0.115, 0.99);
  hoodPivot.add(striker);

  // Twin washer nozzles on hood
  [-0.28, 0.28].forEach((nx) => {
    const nozzle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.016, 0.034)), mats.darkTrim);
    nozzle.position.set(nx, 0.025, 0.24);
    hoodPivot.add(nozzle);
  });

  // 5. Rear Bumper, Hatch Handle, Combination Taillights, Spoiler, Antenna & Rear Wiper
  const rearBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.28, 0.22)), paint);
  rearBumper.position.set(0, 0.39, -1.89);
  rearBumper.castShadow = true;
  car.add(rearBumper);

  const rearDiffuser = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.095, 0.07)), mats.darkTrim);
  rearDiffuser.position.set(0, 0.275, -1.97);
  car.add(rearDiffuser);

  const rearPlateHolder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.145, 0.03)), mats.darkTrim);
  rearPlateHolder.position.set(0, 0.76, -1.845);
  car.add(rearPlateHolder);
  const rearPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.34, 0.12)), plateMat);
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, 0.76, -1.862);
  car.add(rearPlate);

  // Rear hatch chrome garnish / handle strip
  const hatchHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.042, 0.04)), mats.chrome);
  hatchHandle.position.set(0, 0.88, -1.82);
  car.add(hatchHandle);

  // Rear combination taillights + bumper reflectors
  [-1, 1].forEach((side) => {
    const tlGroup = new THREE.Group();
    tlGroup.position.set(side * 0.68, 0.96, -1.78);
    tlGroup.rotation.y = -side * 0.18;

    const redBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.28, 0.12)), mats.taillight);
    tlGroup.add(redBody);
    const reversePatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.065, 0.025)), mats.clearLens);
    reversePatch.position.set(-side * 0.02, -0.05, -0.058);
    tlGroup.add(reversePatch);
    const amberPatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.05, 0.025)), mats.amber);
    amberPatch.position.set(-side * 0.02, 0.02, -0.058);
    tlGroup.add(amberPatch);
    car.add(tlGroup);

    const reflector = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.036, 0.02)), mats.taillight);
    reflector.position.set(side * 0.62, 0.34, -2.005);
    car.add(reflector);
  });

  // High-mount stop light & roof spoiler & tilted antenna
  const spoiler = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.32, 0.052, 0.24)), paint);
  spoiler.position.set(0, 1.495, -1.46);
  spoiler.castShadow = true;
  car.add(spoiler);

  const chmsl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.022, 0.025)), mats.taillight);
  chmsl.position.set(0, 1.49, -1.585);
  car.add(chmsl);

  const antennaBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.032, 0.08)), mats.darkTrim);
  antennaBase.position.set(0, 1.52, -1.16);
  car.add(antennaBase);
  const antenna = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.011, 0.28, 8)), mats.darkTrim);
  antenna.position.set(0, 1.64, -1.22);
  antenna.rotation.x = -0.46;
  car.add(antenna);

  // Rear wiper arm & blade
  const rearWiper = new THREE.Group();
  rearWiper.position.set(0, 0.99, -1.78);
  const rwArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.018, 0.018)), mats.darkTrim);
  rwArm.position.set(-0.15, 0.02, -0.02);
  rwArm.rotation.z = -0.14;
  rearWiper.add(rwArm);
  car.add(rearWiper);

  // 6. Side Doors, Seam Lines, Chrome-Accented Handles, Side Mirrors, Quarter Glass, Mud Flaps & Fuel Door
  const seamMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0b0f15 }));
  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.095, 1.98));

  [-1, 1].forEach((side) => {
    const sx = side * 0.825;
    // Rocker skirt
    const skirt = new THREE.Mesh(skirtGeo, paint);
    skirt.position.set(side * 0.80, 0.275, -0.01);
    skirt.castShadow = true;
    car.add(skirt);

    // Side sculpted door crease highlight
    const crease = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.03, 1.92)), paint);
    crease.position.set(side * 0.828, 0.72, -0.12);
    crease.rotation.x = -0.04;
    car.add(crease);

    // Vertical door seam lines (front A-edge, B-pillar split, rear door rear edge)
    [0.72, -0.18, -1.06].forEach((sz) => {
      const seam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.62, 0.008)), seamMat);
      seam.position.set(sx + side * 0.004, 0.62, sz);
      car.add(seam);
    });

    // Chrome-accented front & rear door handles
    [0.02, -0.78].forEach((hz) => {
      const handleCup = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.048, 0.14)), mats.darkTrim);
      handleCup.position.set(sx + side * 0.005, 0.81, hz);
      car.add(handleCup);
      const handleBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.024, 0.155)), mats.chrome);
      handleBar.position.set(sx + side * 0.018, 0.81, hz);
      car.add(handleBar);
    });

    // Wing mirrors with turn signal LED strip
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.88, 0.99, 0.56);
    const mStalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.045, 0.06)), mats.darkTrim);
    mirrorGroup.add(mStalk);
    const mCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.088, 12, 10)), paint);
    mCap.scale.set(1.2, 0.76, 0.95);
    mCap.position.set(side * 0.085, 0.02, -0.01);
    mCap.castShadow = true;
    mirrorGroup.add(mCap);
    const mSignal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.10, 0.014, 0.018)), mats.amber);
    mSignal.position.set(side * 0.10, 0.015, 0.068);
    mirrorGroup.add(mSignal);
    const mGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.14, 0.085)), mats.chrome);
    mGlass.position.set(side * 0.085, 0.02, -0.085);
    mGlass.rotation.y = Math.PI;
    mirrorGroup.add(mGlass);
    car.add(mirrorGroup);

    // Side fender turn indicator
    const sideInd = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.026, 0.062)), mats.amber);
    sideInd.position.set(sx + side * 0.014, 0.67, 0.94);
    car.add(sideInd);

    // Front & rear mud flaps
    [0.86, -1.60].forEach((mz) => {
      const flap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.025)), mats.rubberSeal);
      flap.position.set(side * 0.76, 0.21, mz);
      car.add(flap);
    });

    // Side window glass + dark rubber frame seals + blacked-out B-pillar
    const sideFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.43, 1.76)), mats.rubberSeal);
    sideFrame.position.set(side * 0.818, 1.15, -0.44);
    car.add(sideFrame);

    const sideGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.66, 0.36)), mats.glass);
    sideGlass.position.set(side * 0.832, 1.15, -0.44);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    car.add(sideGlass);

    const bPillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.42, 0.10)), mats.darkTrim);
    bPillar.position.set(side * 0.834, 1.15, -0.22);
    car.add(bPillar);
  });

  // Fuel filler door on car's left rear quarter panel (viewer right rear)
  const fuelDoorRing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.01, 0.14, 0.16)), seamMat);
  fuelDoorRing.position.set(0.83, 0.76, -1.26);
  car.add(fuelDoorRing);
  const fuelDoorInner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.125, 0.145)), paint);
  fuelDoorInner.position.set(0.832, 0.76, -1.26);
  car.add(fuelDoorInner);

  // 7. Windshield, Rear Window, Rubber Seals & Twin Front Wipers
  const wsSeal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.50, 0.76)), mats.rubberSeal);
  wsSeal.position.set(0, 1.16, 0.50);
  wsSeal.rotation.x = -0.66;
  car.add(wsSeal);

  const windshield = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.42, 0.69)), mats.glass);
  windshield.position.set(0, 1.165, 0.508);
  windshield.rotation.x = -0.66;
  car.add(windshield);

  const rwSeal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.36, 0.54)), mats.rubberSeal);
  rwSeal.position.set(0, 1.17, -1.59);
  rwSeal.rotation.y = Math.PI;
  rwSeal.rotation.x = -0.45;
  car.add(rwSeal);

  const rearGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.28, 0.47)), mats.glass);
  rearGlass.position.set(0, 1.175, -1.598);
  rearGlass.rotation.y = Math.PI;
  rearGlass.rotation.x = -0.45;
  car.add(rearGlass);

  // Twin front windshield wipers at cowl base
  [-0.22, 0.28].forEach((wx) => {
    const wiperArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.018, 0.022)), mats.darkTrim);
    wiperArm.position.set(wx - 0.14, 0.915, 0.75);
    wiperArm.rotation.z = -0.09;
    car.add(wiperArm);
  });

  // 8. Minimal Cabin Interior (dashboard, steering wheel, seats) visible through windows
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.28, 0.42)), mats.interior);
  dash.position.set(0, 0.86, 0.36);
  car.add(dash);

  const steeringWheel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.145, 0.02, 8, 20)),
    mats.darkTrim
  );
  steeringWheel.position.set(0.34, 0.95, 0.12);
  steeringWheel.rotation.x = -0.42;
  car.add(steeringWheel);

  [-0.36, 0.36].forEach((sx) => {
    const seatBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.56, 0.11)), mats.interior);
    seatBack.position.set(sx, 0.86, -0.18);
    seatBack.rotation.x = -0.18;
    car.add(seatBack);
    const headrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.20, 0.16, 0.09)), mats.interior);
    headrest.position.set(sx, 1.21, -0.26);
    car.add(headrest);
  });

  const rearBench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.48, 0.14)), mats.interior);
  rearBench.position.set(0, 0.82, -1.04);
  rearBench.rotation.x = -0.16;
  car.add(rearBench);

  // 9. Four Detailed 8-Spoke Alloy Wheels + Disc Rotors + Red Calipers + Lug Nuts
  const tireGeo = trackGeo(new THREE.CylinderGeometry(0.315, 0.315, 0.195, 28));
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = trackGeo(new THREE.CylinderGeometry(0.215, 0.215, 0.175, 24));
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.18, 0.038));
  const rotorGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.155, 0.026, 22));
  rotorGeo.rotateZ(Math.PI / 2);
  const lugGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.028, 6));
  lugGeo.rotateZ(Math.PI / 2);

  const wheelDefs: Array<{ id: VitzPartId; x: number; z: number; isFront: boolean }> = [
    { id: 'wheel_fl', x: 0.78, z: 1.22, isFront: true },
    { id: 'wheel_fr', x: -0.78, z: 1.22, isFront: true },
    { id: 'wheel_rl', x: 0.78, z: -1.24, isFront: false },
    { id: 'wheel_rr', x: -0.78, z: -1.24, isFront: false },
  ];

  const wheels: THREE.Group[] = [];
  wheelDefs.forEach(({ id, x, z, isFront }) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(x, 0.315, z);
    const outSign = x > 0 ? 1 : -1;

    const tireMatClone = ctx.cloneHighlightMat(mats.tire);
    const tireMesh = new THREE.Mesh(tireGeo, tireMatClone);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    registerClickable(tireMesh, id);
    wGroup.add(tireMesh);

    const rimMatClone = ctx.cloneHighlightMat(mats.alloy);
    const rimBarrel = new THREE.Mesh(rimBarrelGeo, rimMatClone);
    registerClickable(rimBarrel, id);
    wGroup.add(rimBarrel);

    // 8 sculpted spokes matching XP130 alloy photo
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMatClone);
      spoke.position.set(outSign * 0.088, Math.sin(ang) * 0.115, Math.cos(ang) * 0.115);
      spoke.rotation.x = -ang;
      registerClickable(spoke, id);
      wGroup.add(spoke);
    }

    // Center cap + 4 lug nuts
    const cap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 14)),
      mats.chrome
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.set(outSign * 0.095, 0, 0);
    wGroup.add(cap);

    for (let l = 0; l < 4; l++) {
      const la = (l / 4) * Math.PI * 2 + Math.PI / 4;
      const lug = new THREE.Mesh(lugGeo, mats.chrome);
      lug.position.set(outSign * 0.094, Math.sin(la) * 0.06, Math.cos(la) * 0.06);
      wGroup.add(lug);
    }

    // Brake disc rotor + caliper on front wheels (drum backing on rear)
    const rotor = new THREE.Mesh(rotorGeo, isFront ? mats.rotor : mats.darkTrim);
    rotor.position.set(outSign * 0.015, 0, 0);
    wGroup.add(rotor);

    if (isFront) {
      const caliper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.12, 0.085)), mats.caliper);
      caliper.position.set(outSign * 0.022, 0.06, -0.10);
      wGroup.add(caliper);
    }

    registerAnchor(id, wGroup);
    car.add(wGroup);
    wheels.push(wGroup);
  });

  return { hoodPivot, wheels };
}
