import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface WorkshopMaterials {
  carPaint: THREE.MeshPhysicalMaterial;
  carPaintGhost: THREE.MeshPhysicalMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  ceramicFrit: THREE.MeshStandardMaterial;
  darkTrim: THREE.MeshStandardMaterial;
  glossTrim: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshStandardMaterial;
  alloyWheel: THREE.MeshPhysicalMaterial;
  brushedAluminum: THREE.MeshPhysicalMaterial;
  castIron: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  exhaustStainless: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  tire: THREE.MeshStandardMaterial;
  tireSidewall: THREE.MeshStandardMaterial;
  rotor: THREE.MeshStandardMaterial;
  caliperRed: THREE.MeshPhysicalMaterial;
  padFriction: THREE.MeshStandardMaterial;
  coilSpringBlue: THREE.MeshStandardMaterial;
  oilFilterOrange: THREE.MeshStandardMaterial;
  airFilterPaper: THREE.MeshStandardMaterial;
  coolantTankPlastic: THREE.MeshPhysicalMaterial;
  coolantLiquid: THREE.MeshStandardMaterial;
  coolantHoseRubber: THREE.MeshStandardMaterial;
  fuelLineBraided: THREE.MeshStandardMaterial;
  intakeSilicone: THREE.MeshStandardMaterial;
  grilleMeshMat: THREE.MeshStandardMaterial;
  dashClusterMat: THREE.MeshStandardMaterial;
  batteryLabelMat: THREE.MeshStandardMaterial;
  ecmLabelMat: THREE.MeshStandardMaterial;
  batteryCase: THREE.MeshStandardMaterial;
  batteryPosRed: THREE.MeshStandardMaterial;
  batteryNegBlack: THREE.MeshStandardMaterial;
  ceramicWhite: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  cabinLeather: THREE.MeshStandardMaterial;
  dashboardMatte: THREE.MeshStandardMaterial;
  liftYellow: THREE.MeshStandardMaterial;
  liftSteel: THREE.MeshStandardMaterial;
  cabinetRed: THREE.MeshStandardMaterial;
  headlightGlow: THREE.MeshStandardMaterial;
  drlGlow: THREE.MeshStandardMaterial;
  taillightGlow: THREE.MeshStandardMaterial;
  amberSignal: THREE.MeshStandardMaterial;
  sparkFlash: THREE.MeshBasicMaterial;
  oilStream: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createWorkshopMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): WorkshopMaterials {
  const carPaint = new THREE.MeshPhysicalMaterial({
    color: 0x164c7d,
    metalness: 0.82,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    envMapIntensity: 1.38,
    bumpMap: textures.paintFlakeBump,
    bumpScale: 0.0008,
  });

  const carPaintGhost = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.2,
    roughness: 0.3,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const windowGlass = new THREE.MeshPhysicalMaterial({
    color: 0x6ea8c7,
    metalness: 0.06,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.45,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 0.88,
    ior: 1.5,
    thickness: 0.14,
    depthWrite: false,
  });

  const ceramicFrit = new THREE.MeshStandardMaterial({
    color: 0x0b0f16,
    metalness: 0.12,
    roughness: 0.32,
  });

  const darkTrim = new THREE.MeshStandardMaterial({
    color: 0x181e28,
    metalness: 0.15,
    roughness: 0.76,
  });

  const glossTrim = new THREE.MeshPhysicalMaterial({
    color: 0x0f141c,
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 0.85,
  });

  const chrome = new THREE.MeshStandardMaterial({
    color: 0xe6ecf3,
    metalness: 0.96,
    roughness: 0.11,
  });

  const alloyWheel = new THREE.MeshPhysicalMaterial({
    color: 0xd9e1eb,
    metalness: 0.92,
    roughness: 0.17,
    clearcoat: 0.75,
    clearcoatRoughness: 0.08,
  });

  const brushedAluminum = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    map: textures.metalGrain,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0025,
    metalness: 0.88,
    roughness: 0.27,
    anisotropy: 0.7,
  });

  const castIron = new THREE.MeshStandardMaterial({
    color: 0x414a57,
    map: textures.metalGrain,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.005,
    metalness: 0.68,
    roughness: 0.54,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8e99aa,
    metalness: 0.9,
    roughness: 0.23,
  });

  const exhaustStainless = new THREE.MeshStandardMaterial({
    color: 0xb7a996,
    metalness: 0.88,
    roughness: 0.28,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd9a13b,
    metalness: 0.92,
    roughness: 0.22,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    metalness: 0.04,
    roughness: 0.9,
  });

  const tire = new THREE.MeshStandardMaterial({
    color: 0x191d24,
    map: textures.tireTread,
    bumpMap: textures.tireBump,
    bumpScale: 0.009,
    metalness: 0.04,
    roughness: 0.86,
  });

  const tireSidewall = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.002,
    metalness: 0.04,
    roughness: 0.82,
  });

  const rotor = new THREE.MeshStandardMaterial({
    color: 0xaab4c0,
    map: textures.rotorBrush,
    metalness: 0.88,
    roughness: 0.25,
  });

  const caliperRed = new THREE.MeshPhysicalMaterial({
    color: 0xd12627,
    metalness: 0.45,
    roughness: 0.26,
    clearcoat: 0.65,
  });

  const padFriction = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    metalness: 0.1,
    roughness: 0.85,
  });

  const coilSpringBlue = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    metalness: 0.55,
    roughness: 0.3,
  });

  const oilFilterOrange = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    metalness: 0.3,
    roughness: 0.42,
  });

  const airFilterPaper = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.0,
    roughness: 0.92,
  });

  const coolantTankPlastic = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.0,
    roughness: 0.35,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });

  const coolantLiquid = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x047857,
    emissiveIntensity: 0.25,
    roughness: 0.15,
    metalness: 0.1,
  });

  const coolantHoseRubber = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    metalness: 0.06,
    roughness: 0.88,
  });

  const fuelLineBraided = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: textures.metalGrain,
    metalness: 0.82,
    roughness: 0.32,
  });

  const intakeSilicone = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    metalness: 0.12,
    roughness: 0.42,
  });

  const grilleMeshMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    map: textures.grilleMesh,
    metalness: 0.55,
    roughness: 0.42,
  });

  const dashClusterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dashCluster,
    emissiveMap: textures.dashCluster,
    emissive: 0xffffff,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  const batteryLabelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.batteryLabel,
    roughness: 0.45,
    metalness: 0.1,
  });

  const ecmLabelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ecmLabel,
    roughness: 0.3,
    metalness: 0.65,
  });

  const batteryCase = new THREE.MeshStandardMaterial({
    color: 0x141820,
    metalness: 0.08,
    roughness: 0.72,
  });

  const batteryPosRed = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.2,
    roughness: 0.5,
  });

  const batteryNegBlack = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    metalness: 0.35,
    roughness: 0.48,
  });

  const ceramicWhite = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.05,
    roughness: 0.2,
  });

  const copper = new THREE.MeshStandardMaterial({
    color: 0xc87533,
    metalness: 0.9,
    roughness: 0.26,
  });

  const cabinLeather = new THREE.MeshStandardMaterial({
    color: 0x1f2633,
    metalness: 0.05,
    roughness: 0.76,
  });

  const dashboardMatte = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.1,
    roughness: 0.75,
  });

  const liftYellow = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.45,
    roughness: 0.38,
  });

  const liftSteel = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.75,
    roughness: 0.36,
  });

  const cabinetRed = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    metalness: 0.4,
    roughness: 0.4,
  });

  const headlightGlow = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 0.95,
    roughness: 0.12,
  });

  const drlGlow = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 1.1,
    roughness: 0.1,
  });

  const taillightGlow = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });

  const amberSignal = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  const sparkFlash = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.0,
  });

  const oilStream = new THREE.MeshStandardMaterial({
    color: 0x1c140d,
    roughness: 0.15,
    metalness: 0.2,
  });

  const allMaterials = [
    carPaint,
    carPaintGhost,
    windowGlass,
    ceramicFrit,
    darkTrim,
    glossTrim,
    chrome,
    alloyWheel,
    brushedAluminum,
    castIron,
    steel,
    exhaustStainless,
    brass,
    rubber,
    tire,
    tireSidewall,
    rotor,
    caliperRed,
    padFriction,
    coilSpringBlue,
    oilFilterOrange,
    airFilterPaper,
    coolantTankPlastic,
    coolantLiquid,
    coolantHoseRubber,
    fuelLineBraided,
    intakeSilicone,
    grilleMeshMat,
    dashClusterMat,
    batteryLabelMat,
    ecmLabelMat,
    batteryCase,
    batteryPosRed,
    batteryNegBlack,
    ceramicWhite,
    copper,
    cabinLeather,
    dashboardMatte,
    liftYellow,
    liftSteel,
    cabinetRed,
    headlightGlow,
    drlGlow,
    taillightGlow,
    amberSignal,
    sparkFlash,
    oilStream,
  ];

  return {
    carPaint,
    carPaintGhost,
    windowGlass,
    ceramicFrit,
    darkTrim,
    glossTrim,
    chrome,
    alloyWheel,
    brushedAluminum,
    castIron,
    steel,
    exhaustStainless,
    brass,
    rubber,
    tire,
    tireSidewall,
    rotor,
    caliperRed,
    padFriction,
    coilSpringBlue,
    oilFilterOrange,
    airFilterPaper,
    coolantTankPlastic,
    coolantLiquid,
    coolantHoseRubber,
    fuelLineBraided,
    intakeSilicone,
    grilleMeshMat,
    dashClusterMat,
    batteryLabelMat,
    ecmLabelMat,
    batteryCase,
    batteryPosRed,
    batteryNegBlack,
    ceramicWhite,
    copper,
    cabinLeather,
    dashboardMatte,
    liftYellow,
    liftSteel,
    cabinetRed,
    headlightGlow,
    drlGlow,
    taillightGlow,
    amberSignal,
    sparkFlash,
    oilStream,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
