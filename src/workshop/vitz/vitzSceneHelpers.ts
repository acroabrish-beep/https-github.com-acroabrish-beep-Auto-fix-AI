import * as THREE from 'three';
import type { VitzPartId } from './vitzCatalog';

export interface ExplodableEntry {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
}

export interface MaterialIsolationState {
  originalOpacity: number;
  originalTransparent: boolean;
  originalDepthWrite: boolean;
  originalColor: THREE.Color | null;
}

export interface SharedVitzMaterials {
  sageSilverPaint: THREE.MeshPhysicalMaterial;
  darkTrim: THREE.MeshStandardMaterial;
  mattePlastic: THREE.MeshStandardMaterial;
  metalBay: THREE.MeshStandardMaterial;
  rubberSeal: THREE.MeshStandardMaterial;
  alloy: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  tire: THREE.MeshStandardMaterial;
  rotor: THREE.MeshStandardMaterial;
  caliper: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  hose: THREE.MeshStandardMaterial;
  interior: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  drl: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
  clearLens: THREE.MeshPhysicalMaterial;
}

export interface SceneBuildContext {
  isSoftwareGl: boolean;
  maxAniso: number;
  mats: SharedVitzMaterials;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  registerClickable: (mesh: THREE.Mesh, partId: VitzPartId) => void;
  registerPartObject: (obj: THREE.Object3D, partId: VitzPartId) => void;
  registerExplodable: (obj: THREE.Object3D, offset: THREE.Vector3) => void;
  registerAnchor: (partId: VitzPartId, obj: THREE.Object3D) => void;
  cloneHighlightMat: (base: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial) => THREE.MeshStandardMaterial;
}

export function makeCanvasTexture(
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

export function createSharedVitzMaterials(
  isSoftwareGl: boolean,
  trackMat: <T extends THREE.Material>(m: T) => T
): SharedVitzMaterials {
  // XP130 sage-silver metallic matching attached reference photo (image_d0c5d2c1.png)
  return {
    sageSilverPaint: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xb7c5c0,
        metalness: 0.42,
        roughness: 0.24,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
      })
    ),
    darkTrim: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161b23,
        metalness: 0.16,
        roughness: 0.58,
      })
    ),
    mattePlastic: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e232b,
        metalness: 0.08,
        roughness: 0.78,
      })
    ),
    metalBay: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8e9ba4,
        metalness: 0.52,
        roughness: 0.42,
      })
    ),
    rubberSeal: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x12151a,
        metalness: 0.04,
        roughness: 0.9,
      })
    ),
    alloy: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc8d2db,
        metalness: 0.86,
        roughness: 0.22,
      })
    ),
    chrome: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6ecf2,
        metalness: 0.96,
        roughness: 0.1,
      })
    ),
    glass: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x142632,
        metalness: 0.12,
        roughness: 0.06,
        transparent: true,
        opacity: isSoftwareGl ? 0.56 : 0.74,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
      })
    ),
    tire: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x12151b,
        roughness: 0.9,
        metalness: 0.04,
      })
    ),
    rotor: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x909aa8,
        metalness: 0.88,
        roughness: 0.34,
      })
    ),
    caliper: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb9382e,
        metalness: 0.35,
        roughness: 0.38,
      })
    ),
    copper: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb87333,
        metalness: 0.86,
        roughness: 0.3,
      })
    ),
    hose: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x171b21,
        roughness: 0.84,
        metalness: 0.06,
      })
    ),
    interior: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e2530,
        roughness: 0.86,
        metalness: 0.05,
      })
    ),
    headlight: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xfff3d6,
        emissiveIntensity: 0.25,
        roughness: 0.16,
      })
    ),
    drl: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.3,
        roughness: 0.2,
      })
    ),
    amber: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.15,
        roughness: 0.25,
      })
    ),
    taillight: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xef4444,
        emissiveIntensity: 0.3,
        roughness: 0.2,
      })
    ),
    clearLens: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe8f1f8,
        transparent: true,
        opacity: 0.34,
        roughness: 0.06,
        metalness: 0.1,
        clearcoat: 1.0,
        depthWrite: false,
      })
    ),
  };
}

export function makeTube(
  points: THREE.Vector3[],
  radius: number,
  mat: THREE.Material,
  ctx: SceneBuildContext,
  tubularSegments = 20,
  radialSegments = 10
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = ctx.trackGeo(new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}
