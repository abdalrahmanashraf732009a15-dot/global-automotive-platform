/**
 * Applying a design to a loaded model (WP7).
 *
 * The rule is by name, because the names are the contract the assets carry: the asset
 * manifest (apps/web/public/models/asset_manifest.json) is generated from the files, and
 * every model in the studio names its paint material *Body, its interior *Trim or
 * Interior_*, its wheels Tire/Rim/Alloy/Wheel_*.
 *
 * The material name decides before the mesh name does, and that order is the whole
 * point. The coupe's paint is the material "Azura_Body" on the mesh
 * "Body_Azura_Body_0", but the same car also has "Body_Azura_Textures_0", a texture
 * atlas that must not be repainted; matching the mesh name would paint the atlas. The
 * SUV is the mirror image: its body mesh is called "Wheel_E_Body_0", so matching the
 * mesh name would skip the paint. Classifying by material first gets both right.
 *
 * This module is deliberately free of three.js at runtime: it takes the objects the
 * renderer hands it and touches only colour and PBR numbers, so it can be unit-tested
 * against plain objects (scripts/studio-design.test.mjs).
 */
import type { DesignConfig, InteriorTrim, PaintFinish } from './config';

export type MeshRole = 'body' | 'interior' | 'glass' | 'wheel' | 'details' | 'shadow' | 'unknown';

/** The part of a three.js material this module uses. */
export interface MaterialLike {
  name?: string;
  color?: { set: (value: string) => unknown };
  metalness?: number;
  roughness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  needsUpdate?: boolean;
}

/** The part of a three.js mesh this module uses. */
export interface MeshLike {
  name?: string;
  material?: MaterialLike | MaterialLike[];
}

export interface PaintParams {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

/**
 * Physical numbers per finish. They are a look, not a measurement: gloss is a clearcoat
 * over a smooth base, metallic adds metalness, satin sits between gloss and matte, and
 * matte drops the clearcoat and raises roughness.
 */
export const PAINT_FINISH_PARAMS: Record<PaintFinish, PaintParams> = {
  gloss: { metalness: 0.1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 },
  metallic: { metalness: 0.85, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12 },
  satin: { metalness: 0.2, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3 },
  matte: { metalness: 0.05, roughness: 0.85, clearcoat: 0, clearcoatRoughness: 0.5 },
};

/** Interior trim colours. Ids are stable; the hex is what reaches the material. */
export const INTERIOR_TRIM_COLORS: Record<InteriorTrim, string> = {
  black: '#1b1b1d',
  tan: '#a8875f',
  red: '#7d1a20',
  grey: '#4a4d52',
};

const BODY_MATERIAL = /(^|_)body(_\d+)?$/i;
/* "rim" and "wheel" need a boundary: without one, "Trim" (the test vehicles' interior
   material) matches "rim" and the interior is classified as a wheel. */
const WHEEL_MATERIAL = /(tire|tyre|alloy)|(^|_)(wheel|rim)(_|$)/i;
const GLASS_MATERIAL = /glass/i;
const SHADOW_MATERIAL = /shadow/i;
const INTERIOR_MATERIAL = /(trim|interior)/i;
const INTERIOR_MESH = /^interior/i;
const DETAIL_MATERIAL = /(details|optics|light)/i;
const DETAIL_MESH = /(details|optics)/i;

/**
 * What one material is for, given the mesh it sits on. Order matters; see the file
 * comment for the two models that prove it.
 */
export function meshRole(meshName: string, materialName: string): MeshRole {
  if (BODY_MATERIAL.test(materialName)) return 'body';
  if (WHEEL_MATERIAL.test(materialName)) return 'wheel';
  if (GLASS_MATERIAL.test(materialName)) return 'glass';
  if (SHADOW_MATERIAL.test(materialName)) return 'shadow';
  if (INTERIOR_MATERIAL.test(materialName) || INTERIOR_MESH.test(meshName)) return 'interior';
  if (DETAIL_MESH.test(meshName) || DETAIL_MATERIAL.test(materialName)) return 'details';
  return 'unknown';
}

function materialsOf(mesh: MeshLike): MaterialLike[] {
  const m = mesh.material;
  if (!m) return [];
  return Array.isArray(m) ? m : [m];
}

/**
 * Paints the body materials of one mesh and trims its interior materials. Returns how
 * many materials of each kind it touched, so a caller (and a test) can tell "applied"
 * from "silently did nothing".
 */
export function applyMaterialsToMesh(
  mesh: MeshLike,
  config: DesignConfig,
): { body: number; interior: number } {
  let body = 0;
  let interior = 0;
  const params = PAINT_FINISH_PARAMS[config.paint.finish];
  for (const material of materialsOf(mesh)) {
    const role = meshRole(mesh.name ?? '', material.name ?? '');
    if (role === 'body') {
      material.color?.set(config.paint.color);
      material.metalness = params.metalness;
      material.roughness = params.roughness;
      /* clearcoat only exists on MeshPhysicalMaterial; setting the field on a standard
         material is harmless but a lie in the type, so it is set only when present. */
      if (material.clearcoat !== undefined) {
        material.clearcoat = params.clearcoat;
        material.clearcoatRoughness = params.clearcoatRoughness;
      }
      material.needsUpdate = true;
      body += 1;
    } else if (role === 'interior') {
      material.color?.set(INTERIOR_TRIM_COLORS[config.interior]);
      material.needsUpdate = true;
      interior += 1;
    }
  }
  return { body, interior };
}

export interface AppliedMaterials {
  body: number;
  interior: number;
}

/** Walks a loaded model and applies the design to every mesh in it. */
export function applyMaterials(
  root: { traverse: (visit: (object: unknown) => void) => void },
  config: DesignConfig,
): AppliedMaterials {
  const total: AppliedMaterials = { body: 0, interior: 0 };
  root.traverse((object) => {
    const mesh = object as MeshLike & { isMesh?: boolean };
    if (mesh.isMesh !== true) return;
    const applied = applyMaterialsToMesh(mesh, config);
    total.body += applied.body;
    total.interior += applied.interior;
  });
  return total;
}
