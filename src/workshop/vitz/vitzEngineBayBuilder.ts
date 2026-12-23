import * as THREE from 'three';
import { makeCanvasTexture, makeTube, type SceneBuildContext } from './vitzSceneHelpers';

export interface EngineBayBuildResult {
  engineGroup: THREE.Group;
  fanGroup: THREE.Group;
  crankPulley: THREE.Mesh;
  altPulley: THREE.Mesh;
  wpPulley: THREE.Mesh;
  coil2Mat: THREE.MeshStandardMaterial;
  coolantMat: THREE.MeshPhysicalMaterial;
}

export function buildVitzEngineBay(car: THREE.Group, ctx: SceneBuildContext): EngineBayBuildResult {
  const {
    mats,
    trackGeo,
    trackMat,
    trackTex,
    registerClickable,
    registerExplodable,
    registerAnchor,
    cloneHighlightMat,
    maxAniso,
  } = ctx;

  // === 1. Engine Bay Structural Shell (Firewall, Wiper Cowl, Strut Towers, Core Support, Washer Neck) ===
  const bayShellMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3f4c59, metalness: 0.45, roughness: 0.56 })
  );
  const firewall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.44, 0.62, 0.06)), bayShellMat);
  firewall.position.set(0, 0.58, 0.85);
  car.add(firewall);

  // Black plastic wiper cowl grille matching photo image_8786be44.png
  const cowl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.065, 0.22)), mats.mattePlastic);
  cowl.position.set(0, 0.88, 0.78);
  car.add(cowl);

  // Strut tower domes
  [-0.58, 0.58].forEach((tx) => {
    const tower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.115, 0.145, 0.18, 16)),
      mats.metalBay
    );
    tower.position.set(tx, 0.70, 0.96);
    car.add(tower);
    const strutCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10)),
      mats.darkTrim
    );
    strutCap.position.set(tx, 0.79, 0.96);
    car.add(strutCap);
  });

  // Silver radiator core support bar across front + hood latch housing
  const coreSupport = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.48, 0.055, 0.125)),
    mats.metalBay
  );
  coreSupport.position.set(0, 0.78, 1.72);
  coreSupport.castShadow = true;
  car.add(coreSupport);

  const latchBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.09, 0.09)), mats.darkTrim);
  latchBox.position.set(0, 0.75, 1.73);
  car.add(latchBox);

  // Washer fluid filler neck (white pipe + cap on left side matching photo)
  const washerPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe5e9ee, roughness: 0.45 }))
  );
  washerPipe.position.set(-0.62, 0.67, 1.54);
  car.add(washerPipe);
  const washerCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.022, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2f3742, roughness: 0.5 }))
  );
  washerCap.position.set(-0.62, 0.79, 1.54);
  car.add(washerCap);

  // Transaxle housing attached on right side of block
  const transMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7e8a96, metalness: 0.68, roughness: 0.42 })
  );
  const transaxle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.30, 0.38)), transMat);
  transaxle.position.set(0.24, 0.46, 1.24);
  car.add(transaxle);

  // === 2. Engine Core Assembly (vibrates together when running!) ===
  const engineGroup = new THREE.Group();
  engineGroup.position.set(-0.10, 0.60, 1.24);
  car.add(engineGroup);

  const blockTex = trackTex(
    makeCanvasTexture(
      256,
      256,
      (c, w, h) => {
        c.fillStyle = '#8994a0';
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(20,25,35,0.16)';
        for (let y = 16; y < h; y += 28) c.fillRect(0, y, w, 6);
        for (let x = 24; x < w; x += 36) c.fillRect(x, 0, 5, h);
      },
      maxAniso,
      true
    )
  );
  const blockMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: blockTex,
      color: 0xaab4bf,
      metalness: 0.78,
      roughness: 0.42,
    })
  );
  const engineBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.28, 0.32)), blockMat);
  engineBlock.position.set(0, -0.02, 0);
  engineBlock.castShadow = true;
  registerClickable(engineBlock, 'engine_block');
  registerAnchor('engine_block', engineBlock);
  engineGroup.add(engineBlock);

  // Cylinder Head (explodes +0.16 Y)
  const headMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xbec8d3, metalness: 0.84, roughness: 0.32 }))
  );
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.145, 0);
  const headMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.11, 0.31)), headMat);
  headMesh.castShadow = true;
  registerClickable(headMesh, 'cylinder_head');
  registerAnchor('cylinder_head', headMesh);
  headGroup.add(headMesh);
  // Cam sprocket timing end housing
  const timingCover = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.065, 0.36, 0.26)),
    headMat
  );
  timingCover.position.set(-0.30, -0.10, 0.01);
  registerClickable(timingCover, 'cylinder_head');
  headGroup.add(timingCover);
  engineGroup.add(headGroup);
  registerExplodable(headGroup, new THREE.Vector3(0, 0.18, 0));

  // Valve Cover (matte black ribbed Toyota 1NR-FE style, explodes +0.42 Y!)
  const vcTex = trackTex(
    makeCanvasTexture(
      512,
      256,
      (c, w, h) => {
        c.fillStyle = '#20262e';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#2d3642';
        for (let y = 26; y < h; y += 36) c.fillRect(16, y, w - 32, 12);
        c.fillStyle = '#cbd5e1';
        c.font = 'bold 34px sans-serif';
        c.textAlign = 'center';
        c.fillText('1NR-FE • DUAL VVT-i', w / 2, h / 2 + 12);
      },
      maxAniso,
      true
    )
  );
  const vcMat = trackMat(
    new THREE.MeshStandardMaterial({ map: vcTex, color: 0xffffff, metalness: 0.22, roughness: 0.52 })
  );
  const vcGroup = new THREE.Group();
  vcGroup.position.set(0, 0.235, 0);
  const vcMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.085, 0.27)), vcMat);
  vcMesh.castShadow = true;
  registerClickable(vcMesh, 'valve_cover');
  registerAnchor('valve_cover', vcMesh);
  vcGroup.add(vcMesh);

  // Oil Filler Neck (left side of valve cover)
  const oilNeckMat = cloneHighlightMat(mats.mattePlastic);
  const oilNeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.055, 16)),
    oilNeckMat
  );
  oilNeck.position.set(-0.22, 0.062, 0.04);
  registerClickable(oilNeck, 'oil_filler_neck');
  registerAnchor('oil_filler_neck', oilNeck);
  vcGroup.add(oilNeck);

  // Oil Filler Cap
  const oilCapMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.45, metalness: 0.2 }))
  );
  const oilCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.042, 0.026, 16)),
    oilCapMat
  );
  oilCap.position.set(-0.22, 0.098, 0.04);
  registerClickable(oilCap, 'oil_cap');
  registerAnchor('oil_cap', oilCap);
  vcGroup.add(oilCap);
  const oilCapGrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.068, 0.016, 0.018)),
    oilCapMat
  );
  oilCapGrip.position.set(-0.22, 0.114, 0.04);
  registerClickable(oilCapGrip, 'oil_cap');
  vcGroup.add(oilCapGrip);

  engineGroup.add(vcGroup);
  registerExplodable(vcGroup, new THREE.Vector3(0, 0.42, 0));

  // 4 Coil-on-Plug Ignition Packs (explode +0.72 Y!)
  const coilsGroup = new THREE.Group();
  coilsGroup.position.set(0, 0.295, -0.02);
  const coilGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.022, 0.09, 12));
  const coilHeadGeo = trackGeo(new THREE.BoxGeometry(0.052, 0.028, 0.068));
  const coilMatShared = cloneHighlightMat(mats.mattePlastic);
  const coil2Mat = cloneHighlightMat(mats.mattePlastic);

  [-0.145, -0.04, 0.065, 0.17].forEach((cx, idx) => {
    const cMat = idx === 1 ? coil2Mat : coilMatShared;
    const stalk = new THREE.Mesh(coilGeo, cMat);
    stalk.position.set(cx, -0.02, 0);
    registerClickable(stalk, 'ignition_coils');
    coilsGroup.add(stalk);

    const head = new THREE.Mesh(coilHeadGeo, cMat);
    head.position.set(cx, 0.022, 0.015);
    registerClickable(head, 'ignition_coils');
    if (idx === 1) registerAnchor('ignition_coils', head);
    coilsGroup.add(head);
  });
  engineGroup.add(coilsGroup);
  registerExplodable(coilsGroup, new THREE.Vector3(0, 0.72, 0));

  // Oil Dipstick (yellow pull ring at front-left of block)
  const dipstickMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.1 }))
  );
  const dipstickTube = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.30, 8)),
    mats.darkTrim
  );
  dipstickTube.position.set(-0.16, 0.02, 0.21);
  dipstickTube.rotation.x = 0.14;
  engineGroup.add(dipstickTube);
  const dipstickRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.022, 0.006, 8, 16)),
    dipstickMat
  );
  dipstickRing.position.set(-0.16, 0.18, 0.232);
  registerClickable(dipstickRing, 'oil_dipstick');
  registerAnchor('oil_dipstick', dipstickRing);
  engineGroup.add(dipstickRing);

  // Exhaust Manifold Heat Shield (front stamped silver sheet, explodes +0.28 Z!)
  const shieldMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd2da, metalness: 0.86, roughness: 0.28 }))
  );
  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0.02, 0.02, 0.205);
  const shieldPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.38, 0.20, 0.055)),
    shieldMat
  );
  shieldPlate.castShadow = true;
  registerClickable(shieldPlate, 'exhaust_heat_shield');
  registerAnchor('exhaust_heat_shield', shieldPlate);
  shieldGroup.add(shieldPlate);
  for (let r = -1; r <= 1; r++) {
    const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.018, 0.02)), shieldMat);
    rib.position.set(0, r * 0.055, 0.03);
    shieldGroup.add(rib);
  }
  // 4 exhaust runners tucked behind shield
  [-0.12, -0.04, 0.04, 0.12].forEach((rx) => {
    const runner = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 10)),
      mats.copper
    );
    runner.position.set(rx, 0, -0.035);
    shieldGroup.add(runner);
  });
  engineGroup.add(shieldGroup);
  registerExplodable(shieldGroup, new THREE.Vector3(0, 0.04, 0.28));

  // Composite Intake Manifold (4 curved runners behind valve cover, explodes -0.28 Z + 0.16 Y)
  const intakeMat = cloneHighlightMat(mats.mattePlastic);
  const intakeGroup = new THREE.Group();
  intakeGroup.position.set(0, 0.14, -0.21);
  const plenum = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.12)), intakeMat);
  registerClickable(plenum, 'intake_manifold');
  registerAnchor('intake_manifold', plenum);
  intakeGroup.add(plenum);
  [-0.15, -0.05, 0.05, 0.15].forEach((rx) => {
    const runner = makeTube(
      [
        new THREE.Vector3(rx, -0.01, 0.06),
        new THREE.Vector3(rx, 0.05, 0.0),
        new THREE.Vector3(rx, 0.02, -0.05),
      ],
      0.026,
      intakeMat,
      ctx,
      10,
      8
    );
    registerClickable(runner, 'intake_manifold');
    intakeGroup.add(runner);
  });
  engineGroup.add(intakeGroup);
  registerExplodable(intakeGroup, new THREE.Vector3(0, 0.18, -0.28));

  // Throttle Body (aluminum flange on right side of intake manifold)
  const tbMat = cloneHighlightMat(mats.alloy);
  const tbGroup = new THREE.Group();
  tbGroup.position.set(0.25, 0.18, -0.18);
  const tbBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.09, 16)),
    tbMat
  );
  tbBody.rotation.z = Math.PI / 2;
  registerClickable(tbBody, 'throttle_body');
  registerAnchor('throttle_body', tbBody);
  tbGroup.add(tbBody);
  const tbMotor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.075, 0.055)), mats.darkTrim);
  tbMotor.position.set(0.01, 0.025, 0.05);
  registerClickable(tbMotor, 'throttle_body');
  tbGroup.add(tbMotor);
  engineGroup.add(tbGroup);
  registerExplodable(tbGroup, new THREE.Vector3(0.22, 0.18, -0.24));

  // Serpentine Pulleys & Belt (left end of engine block, explode -0.28 X)
  const pulleysGroup = new THREE.Group();
  pulleysGroup.position.set(-0.34, 0, 0);
  const crankPulley = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.032, 20)),
    mats.darkTrim
  );
  crankPulley.rotation.z = Math.PI / 2;
  crankPulley.position.set(0, -0.10, 0.02);
  pulleysGroup.add(crankPulley);

  const wpPulley = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 18)),
    mats.alloy
  );
  wpPulley.rotation.z = Math.PI / 2;
  wpPulley.position.set(0, 0.02, 0.02);
  pulleysGroup.add(wpPulley);

  const altPulley = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 16)),
    mats.alloy
  );
  altPulley.rotation.z = Math.PI / 2;
  altPulley.position.set(0, -0.02, 0.15);
  pulleysGroup.add(altPulley);

  // Serpentine belt loop
  const belt = makeTube(
    [
      new THREE.Vector3(0, -0.16, 0.02),
      new THREE.Vector3(0, -0.09, 0.17),
      new THREE.Vector3(0, 0.02, 0.17),
      new THREE.Vector3(0, 0.07, 0.02),
      new THREE.Vector3(0, -0.16, 0.02),
    ],
    0.011,
    mats.rubberSeal,
    ctx,
    24,
    6
  );
  pulleysGroup.add(belt);
  engineGroup.add(pulleysGroup);
  registerExplodable(pulleysGroup, new THREE.Vector3(-0.30, 0.02, 0));

  // Alternator body (attached near front-left pulley)
  const altMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xbac4ce, metalness: 0.85, roughness: 0.3 }))
  );
  const alternator = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.135, 18)),
    altMat
  );
  alternator.rotation.z = Math.PI / 2;
  alternator.position.set(-0.29, -0.03, 0.15);
  registerClickable(alternator, 'alternator');
  registerAnchor('alternator', alternator);
  engineGroup.add(alternator);

  // Starter Motor (lower front-right mounted to transaxle bellhousing)
  const starterMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4450, metalness: 0.72, roughness: 0.42 }))
  );
  const starterGroup = new THREE.Group();
  starterGroup.position.set(0.26, -0.12, 0.14);
  const starterMain = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.17, 14)),
    starterMat
  );
  starterMain.rotation.z = Math.PI / 2;
  registerClickable(starterMain, 'starter_motor');
  registerAnchor('starter_motor', starterMain);
  starterGroup.add(starterMain);
  const solenoid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.10, 12)),
    starterMat
  );
  solenoid.rotation.z = Math.PI / 2;
  solenoid.position.set(0.01, 0.058, 0.01);
  registerClickable(solenoid, 'starter_motor');
  starterGroup.add(solenoid);
  engineGroup.add(starterGroup);

  // Thermostat Housing (right side where lower hose connects)
  const thermoMat = cloneHighlightMat(mats.alloy);
  const thermostat = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.052, 0.085, 14)),
    thermoMat
  );
  thermostat.rotation.z = Math.PI / 2;
  thermostat.position.set(0.30, -0.04, 0.13);
  registerClickable(thermostat, 'thermostat_housing');
  registerAnchor('thermostat_housing', thermostat);
  engineGroup.add(thermostat);

  // === 3. Lubrication Underbody (Oil Pan/Sump, Drain Plug, Spin-On Oil Filter) ===
  const panMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0x262d36, metalness: 0.65, roughness: 0.46 }))
  );
  const oilPan = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.14, 0.28)), panMat);
  oilPan.position.set(0, -0.24, 0);
  oilPan.castShadow = true;
  registerClickable(oilPan, 'oil_pan');
  registerAnchor('oil_pan', oilPan);
  engineGroup.add(oilPan);

  const plugMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.78, roughness: 0.3 }))
  );
  const drainPlug = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.036, 6)),
    plugMat
  );
  drainPlug.rotation.x = Math.PI / 2;
  drainPlug.position.set(0.02, -0.275, -0.155);
  registerClickable(drainPlug, 'oil_drain_plug');
  registerAnchor('oil_drain_plug', drainPlug);
  engineGroup.add(drainPlug);

  const filterMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.45, roughness: 0.35 }))
  );
  const oilFilter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.105, 16)),
    filterMat
  );
  oilFilter.position.set(-0.16, -0.21, 0.16);
  registerClickable(oilFilter, 'oil_filter');
  registerAnchor('oil_filter', oilFilter);
  engineGroup.add(oilFilter);

  // === 4. Air Filter Housing & Corrugated Intake Hose ===
  const airBoxMat = cloneHighlightMat(mats.mattePlastic);
  const airBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.30, 0.22, 0.26)), airBoxMat);
  airBox.position.set(-0.56, 0.73, 1.02);
  airBox.castShadow = true;
  registerClickable(airBox, 'air_box');
  registerAnchor('air_box', airBox);
  car.add(airBox);

  const hoseMatClone = cloneHighlightMat(mats.hose);
  const intakeHose = makeTube(
    [
      new THREE.Vector3(-0.44, 0.78, 1.04),
      new THREE.Vector3(-0.36, 0.80, 1.06),
      new THREE.Vector3(-0.16, 0.80, 1.02),
      new THREE.Vector3(0.11, 0.78, 1.06),
    ],
    0.042,
    hoseMatClone,
    ctx,
    22,
    10
  );
  registerClickable(intakeHose, 'air_intake_hose');
  registerAnchor('air_intake_hose', intakeHose);
  car.add(intakeHose);

  // === 5. 12V Battery (Viewer Right), Terminals, Hold-Down & Fuse Box ===
  const batTex = trackTex(
    makeCanvasTexture(
      256,
      128,
      (c, w, h) => {
        c.fillStyle = '#dde3ea';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#111827';
        c.fillRect(0, 0, w, 34);
        c.fillStyle = '#facc15';
        c.fillRect(10, 6, 94, 22);
        c.fillStyle = '#0f172a';
        c.font = 'bold 14px sans-serif';
        c.fillText('12V • FB', 18, 22);
        c.fillStyle = '#1e293b';
        c.font = 'bold 26px sans-serif';
        c.fillText('FB', 24, 78);
        c.font = '12px sans-serif';
        c.fillText('MAINTENANCE FREE', 24, 102);
      },
      maxAniso,
      true
    )
  );
  const batBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ map: batTex, color: 0xe6ecf2, roughness: 0.48, metalness: 0.1 })
  );
  const batBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.28)), batBodyMat);
  batBody.position.set(0.45, 0.69, 1.32);
  batBody.castShadow = true;
  registerClickable(batBody, 'battery');
  registerAnchor('battery', batBody);
  car.add(batBody);

  // Red Positive (+) Terminal Cover
  const posMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.42, metalness: 0.12 }))
  );
  const batPos = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.088, 0.055, 0.095)), posMat);
  batPos.position.set(0.41, 0.825, 1.24);
  registerClickable(batPos, 'battery_pos');
  registerAnchor('battery_pos', batPos);
  car.add(batPos);

  // Negative (-) Terminal Clamp
  const negMat = cloneHighlightMat(mats.alloy);
  const batNeg = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.048, 12)),
    negMat
  );
  batNeg.position.set(0.42, 0.825, 1.39);
  registerClickable(batNeg, 'battery_neg');
  registerAnchor('battery_neg', batNeg);
  car.add(batNeg);

  // Hold-down bracket cross-bar
  const holdMat = cloneHighlightMat(mats.darkTrim);
  const holdBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.27, 0.018, 0.036)), holdMat);
  holdBar.position.set(0.45, 0.812, 1.32);
  registerClickable(holdBar, 'battery_hold_down');
  registerAnchor('battery_hold_down', holdBar);
  car.add(holdBar);

  // Engine Bay Fuse & Relay Box right beside battery
  const fuseMat = cloneHighlightMat(mats.mattePlastic);
  const fuseBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.16, 0.28)), fuseMat);
  fuseBox.position.set(0.65, 0.72, 1.18);
  fuseBox.castShadow = true;
  registerClickable(fuseBox, 'fuse_box');
  registerAnchor('fuse_box', fuseBox);
  car.add(fuseBox);

  // Main Wiring Harness Loom (TubeGeometry routing across engine bay!)
  const loomMat = cloneHighlightMat(mats.rubberSeal);
  const mainLoom = makeTube(
    [
      new THREE.Vector3(0.56, 0.77, 1.12),
      new THREE.Vector3(0.32, 0.81, 1.06),
      new THREE.Vector3(0.12, 0.82, 1.16),
      new THREE.Vector3(-0.14, 0.82, 1.14),
      new THREE.Vector3(-0.46, 0.78, 1.08),
    ],
    0.018,
    loomMat,
    ctx,
    24,
    8
  );
  registerClickable(mainLoom, 'wiring_harness');
  registerAnchor('wiring_harness', mainLoom);
  car.add(mainLoom);

  // Ground strap from battery negative to right strut apron
  const gndStrap = makeTube(
    [
      new THREE.Vector3(0.42, 0.82, 1.39),
      new THREE.Vector3(0.56, 0.76, 1.44),
      new THREE.Vector3(0.68, 0.68, 1.44),
    ],
    0.008,
    loomMat,
    ctx,
    10,
    6
  );
  registerClickable(gndStrap, 'battery_neg');
  car.add(gndStrap);

  // === 6. Cooling System (Radiator, Yellow Cap, Electric Fan, Upper/Lower Hoses, Pink SLLC Reservoir) ===
  const radMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa5b1, metalness: 0.76, roughness: 0.36 }))
  );
  const radiator = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.42, 0.068)), radMat);
  radiator.position.set(0, 0.54, 1.65);
  registerClickable(radiator, 'radiator');
  registerAnchor('radiator', radiator);
  car.add(radiator);

  // Radiator Cap with yellow warning sticker matching photo image_8786be44.png
  const radCapTex = trackTex(
    makeCanvasTexture(
      128,
      128,
      (c, w, h) => {
        c.fillStyle = '#eab308';
        c.beginPath();
        c.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#111827';
        c.font = 'bold 20px sans-serif';
        c.textAlign = 'center';
        c.fillText('CAUTION', w / 2, 56);
        c.font = 'bold 16px sans-serif';
        c.fillText('HOT', w / 2, 82);
      },
      maxAniso,
      true
    )
  );
  const radCapMat = trackMat(
    new THREE.MeshStandardMaterial({ map: radCapTex, roughness: 0.4, metalness: 0.25 })
  );
  const radCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 16)),
    radCapMat
  );
  radCap.position.set(0.22, 0.79, 1.65);
  registerClickable(radCap, 'radiator_cap');
  registerAnchor('radiator_cap', radCap);
  car.add(radCap);

  // Electric Cooling Fan & Shroud behind radiator
  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 0.54, 1.595);
  const fanMat = cloneHighlightMat(mats.darkTrim);
  const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.036, 14)), fanMat);
  hub.rotation.x = Math.PI / 2;
  registerClickable(hub, 'cooling_fan');
  registerAnchor('cooling_fan', hub);
  fanGroup.add(hub);
  for (let b = 0; b < 7; b++) {
    const ba = (b / 7) * Math.PI * 2;
    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.16, 0.012)), fanMat);
    blade.position.set(Math.cos(ba) * 0.105, Math.sin(ba) * 0.105, 0);
    blade.rotation.z = ba + Math.PI / 2;
    blade.rotation.y = 0.28;
    registerClickable(blade, 'cooling_fan');
    fanGroup.add(blade);
  }
  car.add(fanGroup);

  // Upper & Lower Curved Radiator Hoses (TubeGeometry)
  const upperHoseMat = cloneHighlightMat(mats.hose);
  const upperHose = makeTube(
    [
      new THREE.Vector3(0.20, 0.73, 1.32),
      new THREE.Vector3(0.25, 0.75, 1.48),
      new THREE.Vector3(0.22, 0.72, 1.63),
    ],
    0.024,
    upperHoseMat,
    ctx,
    18,
    8
  );
  registerClickable(upperHose, 'upper_rad_hose');
  registerAnchor('upper_rad_hose', upperHose);
  car.add(upperHose);

  const lowerHoseMat = cloneHighlightMat(mats.hose);
  const lowerHose = makeTube(
    [
      new THREE.Vector3(0.20, 0.56, 1.36),
      new THREE.Vector3(0.28, 0.45, 1.50),
      new THREE.Vector3(0.24, 0.42, 1.63),
    ],
    0.023,
    lowerHoseMat,
    ctx,
    18,
    8
  );
  registerClickable(lowerHose, 'lower_rad_hose');
  registerAnchor('lower_rad_hose', lowerHose);
  car.add(lowerHose);

  // Translucent Pink Toyota SLLC Coolant Expansion Reservoir
  const coolantMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.76,
      roughness: 0.18,
    })
  );
  const resTank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.115, 0.19, 0.125)), coolantMat);
  resTank.position.set(0.46, 0.59, 1.56);
  registerClickable(resTank, 'coolant_reservoir');
  registerAnchor('coolant_reservoir', resTank);
  car.add(resTank);
  const resCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 12)),
    mats.darkTrim
  );
  resCap.position.set(0.46, 0.695, 1.56);
  car.add(resCap);

  // === 7. Brake Fluid Master Cylinder Reservoir ===
  const brakeMat = cloneHighlightMat(
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e1c8, roughness: 0.35, metalness: 0.05 }))
  );
  const brakeRes = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.095, 0.09, 0.11)), brakeMat);
  brakeRes.position.set(-0.46, 0.85, 0.90);
  registerClickable(brakeRes, 'brake_reservoir');
  registerAnchor('brake_reservoir', brakeRes);
  car.add(brakeRes);

  return {
    engineGroup,
    fanGroup,
    crankPulley,
    altPulley,
    wpPulley,
    coil2Mat,
    coolantMat,
  };
}
