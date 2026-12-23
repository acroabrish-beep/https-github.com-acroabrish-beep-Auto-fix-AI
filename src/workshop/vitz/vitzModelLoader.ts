import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type * as THREE from 'three';

export interface ExternalAssetAuditEntry {
  id: string;
  candidateName: string;
  sourceStatus: 'excluded' | 'procedural_active';
  licenseStatus: 'unverified' | 'commercial_safe_internal';
  notes: string;
}

/**
 * Records the licensing investigation for external Toyota Vitz XP130 3D models.
 * No third-party Yaris/Vitz GLB or CAD mesh is fetched or bundled because no
 * verified commercially safe, redistributable XP130 asset is available locally.
 */
export const EXTERNAL_ASSET_AUDIT: ExternalAssetAuditEntry[] = [
  {
    id: 'xp130-procedural',
    candidateName: 'Procedural Toyota Vitz XP130 (1NR-FE) Assembly',
    sourceStatus: 'procedural_active',
    licenseStatus: 'commercial_safe_internal',
    notes:
      'Active default geometry built in-house with Three.js primitives, extruded silhouettes, TubeGeometry hoses/harnesses, and procedural CanvasTexture maps. Inspired by XP130 reference photos; not OEM CAD data.',
  },
  {
    id: 'yaris-glb-external',
    candidateName: 'Third-party Yaris / Vitz GLB downloads',
    sourceStatus: 'excluded',
    licenseStatus: 'unverified',
    notes:
      'Excluded. Third-party hatchback meshes often depict a different model year/trim (Yaris vs XP130 Vitz) or lack explicit commercial/educational redistribution rights. Use loadOptionalVitzAsset() when supplying a licensed GLB.',
  },
];

export interface VitzAssetLoadResult {
  source: 'gltf' | 'procedural_fallback';
  model: THREE.Group | null;
  assetUrl: string | null;
  reason: string;
}

/**
 * Optional replaceable GLTF/GLB loader interface.
 * When `assetUrl` is omitted or fails to load, callers cleanly keep the
 * procedural XP130 builders without broken requests or 404 console errors.
 */
export async function loadOptionalVitzAsset(
  assetUrl?: string | null,
  loaderFactory: () => Pick<GLTFLoader, 'loadAsync'> = () => new GLTFLoader()
): Promise<VitzAssetLoadResult> {
  const cleaned = assetUrl?.trim();
  if (!cleaned) {
    return {
      source: 'procedural_fallback',
      model: null,
      assetUrl: null,
      reason: 'No licensed external GLB URL configured; using procedural XP130 assembly.',
    };
  }

  try {
    const loader = loaderFactory();
    const gltf = await loader.loadAsync(cleaned);
    return {
      source: 'gltf',
      model: gltf.scene,
      assetUrl: cleaned,
      reason: 'Loaded configured external GLTF/GLB asset.',
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Asset load error';
    return {
      source: 'procedural_fallback',
      model: null,
      assetUrl: cleaned,
      reason: `External asset unavailable (${detail}); fell back to procedural XP130 assembly.`,
    };
  }
}
