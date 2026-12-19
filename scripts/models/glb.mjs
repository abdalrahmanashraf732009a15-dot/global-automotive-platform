/**
 * What a GLB file actually contains (order 056, WP46).
 *
 * The order's checks are about the mesh, not the listing: no watermark, no mesh defects,
 * interior verified. A provider's metadata cannot answer any of those, so the gate reads
 * the file. This is a small GLB reader — the header, the JSON chunk, and the accessor
 * counts the JSON points at — rather than a glTF library, because the gate runs in CI and
 * must not need a browser, a GPU or a dependency.
 *
 * It reports facts. It does not decide whether a model is good: gate.mjs and score.mjs
 * do that, and they are the files a reviewer should read to see the thresholds.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
/* One dictionary for what a mesh node IS. The manifest and this reader both answer the same
   question about the same file, so a second list here would let them disagree — the manifest
   saying a model has an interior and the gate saying it does not (order 083). */
import { roleOf } from '../../apps/web/scripts/asset-manifest-lib.mjs';

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a;

/** Names that suggest a mark laid over the model rather than part of it.
 *
 * A marque's badge is part of the car: chevlogo, Display_VW_Logo_AR, MACANMI_Logo1, logoenjin,
 * Carro_logos and INT_Seat_Logo are emblems on real models, and reading them as watermarks
 * refused those models for having a logo. `logo`, `badge` and `emblem` are therefore not hints.
 * A watermark is the owner's or a site's mark on the render. */
const WATERMARK_HINT = /watermark|stamp|overlay|signature|(^|[_.\-])credits?([_.\-]|$)/i;

/** The nodes that make a model an interior a camera can look into. */
export function interiorNodesOf(nodeNames) {
  return (nodeNames ?? []).filter((name) => roleOf(name) === 'interior');
}

/** Whether a material paints its surface from a texture instead of a flat colour.
 *
 * The catalogue's "flat body" rule counts materials whose *base colour* is a texture
 * (order 084). A material that carries only a normal map, an occlusion map or an
 * emissive map still renders as one flat colour, so those do not count: they are
 * surface detail on a flat paint, not a texture on the body. Both the core glTF
 * pbrMetallicRoughness.baseColorTexture and the pre-1.0 specular-glossiness extension's
 * diffuseTexture qualify. */
export function hasBaseColorTexture(material) {
  const pbr = material?.pbrMetallicRoughness;
  if (pbr && pbr.baseColorTexture) return true;
  const sg = material?.extensions?.KHR_materials_pbrSpecularGlossiness;
  return Boolean(sg && sg.diffuseTexture);
}

/**
 * The share of a file's materials that paint their base colour from a texture.
 *
 * Measured from the file, not from a listing: the number the catalogue orders models by
 * has to be the one inside the GLB, or a rebuilt export silently keeps the old verdict.
 * A file with no materials has no share to report, so it returns null rather than 0 —
 * "nothing to texture" and "nothing textured" are different facts.
 *
 * @param {object} json the GLB's JSON chunk
 * @returns {{materials: number, textured: number, share: number|null}}
 */
export function textureShareOf(json) {
  const materials = json?.materials ?? [];
  if (materials.length === 0) return { materials: 0, textured: 0, share: null };
  const textured = materials.filter((m) => hasBaseColorTexture(m)).length;
  return {
    materials: materials.length,
    textured,
    share: Math.round((textured / materials.length) * 10000) / 10000,
  };
}

/** The names that suggest a mark laid over the model rather than part of it. */
export function watermarkHintsOf(names) {
  return (names ?? []).filter((name) => WATERMARK_HINT.test(name));
}

function trianglesOf(json) {
  let triangles = 0;
  const accessors = json.accessors ?? [];
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const mode = primitive.mode ?? 4;
      if (mode !== 4) continue;
      const count = primitive.indices
        ? (accessors[primitive.indices]?.count ?? 0)
        : (accessors[primitive.attributes?.POSITION]?.count ?? 0);
      triangles += Math.floor(count / 3);
    }
  }
  return triangles;
}

/**
 * Read a GLB from disk.
 *
 * @param {string} path
 * @returns {{ok: boolean, error?: string, bytes: number, version?: number, json?: object,
 *   triangles: number, meshCount: number, materialCount: number, imageCount: number,
 *   texturedMaterials: number, textureShare: number|null,
 *   nodeNames: string[], materialNames: string[], imageNames: string[],
 *   hasInterior: boolean, interiorNodes: string[], watermarkHints: string[],
 *   emptyPrimitives: number, animations: number}}
 */
export function inspectGlb(path) {
  const buffer = readFileSync(path);
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const base = {
    sha256,
    ok: false,
    bytes: buffer.byteLength,
    triangles: 0,
    meshCount: 0,
    materialCount: 0,
    imageCount: 0,
    texturedMaterials: 0,
    textureShare: null,
    nodeNames: [],
    materialNames: [],
    imageNames: [],
    hasInterior: false,
    interiorNodes: [],
    watermarkHints: [],
    emptyPrimitives: 0,
    animations: 0,
  };

  if (buffer.byteLength < 20) return { ...base, error: 'file too small to be a GLB' };
  const magic = buffer.readUInt32LE(0);
  const version = buffer.readUInt32LE(4);
  const length = buffer.readUInt32LE(8);
  if (magic !== GLB_MAGIC) return { ...base, error: 'not a GLB (bad magic)' };
  if (length !== buffer.byteLength)
    return { ...base, error: 'declared length does not match file' };

  let offset = 12;
  let json = null;
  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + chunkLength > buffer.byteLength) {
      return { ...base, error: 'chunk runs past the end of the file' };
    }
    if (chunkType === CHUNK_JSON) {
      try {
        json = JSON.parse(buffer.subarray(offset, offset + chunkLength).toString('utf8'));
      } catch (e) {
        return { ...base, error: `JSON chunk did not parse: ${e.message}` };
      }
    }
    offset += chunkLength;
  }
  if (!json) return { ...base, error: 'no JSON chunk' };

  /* Counts are the length of the arrays, not the length of the names inside them.
     An exported GLB usually stores its images in a bufferView with no `name` and no `uri`,
     so counting names reported imageCount 0 for every published model — a file with 26
     embedded textures measured as a file with none (order 097, section 6). The name lists
     stay for the watermark scan, which is the only reader that wants names. */
  const nodes = json.nodes ?? [];
  const materials = json.materials ?? [];
  const images = json.images ?? [];
  const nodeNames = nodes.map((n) => n.name ?? '').filter(Boolean);
  const materialNames = materials.map((m) => m.name ?? '').filter(Boolean);
  const imageNames = images.map((i) => i.name ?? i.uri ?? '').filter(Boolean);
  const allNames = [...nodeNames, ...materialNames, ...imageNames];
  const texture = textureShareOf(json);

  const interiorNodes = interiorNodesOf(nodeNames);
  const watermarkHints = watermarkHintsOf(allNames);

  let emptyPrimitives = 0;
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const accessors = json.accessors ?? [];
      const position = primitive.attributes?.POSITION;
      if (position === undefined || (accessors[position]?.count ?? 0) === 0) emptyPrimitives += 1;
    }
  }

  return {
    ok: true,
    sha256,
    bytes: buffer.byteLength,
    version,
    json,
    triangles: trianglesOf(json),
    meshCount: (json.meshes ?? []).length,
    materialCount: materials.length,
    imageCount: images.length,
    texturedMaterials: texture.textured,
    textureShare: texture.share,
    nodeNames,
    materialNames,
    imageNames,
    hasInterior: interiorNodes.length > 0,
    interiorNodes,
    watermarkHints,
    emptyPrimitives,
    animations: (json.animations ?? []).length,
  };
}
