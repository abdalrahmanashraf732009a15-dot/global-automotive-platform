// The comparison behind `gen-asset-manifest.mjs --check`, kept in its own module so a test can
// drive it in both directions without needing real GLB files.

/** One key per file the manifest is supposed to describe: `id@level` for a vehicle LOD,
 *  `id@part` for a part. */
export function assetKey(asset, lod) {
  return `${asset.id}@${lod ? lod.level : 'part'}`;
}

function index(assets) {
  const out = new Map();
  for (const asset of assets ?? []) {
    if (asset.lods) for (const lod of asset.lods) out.set(assetKey(asset, lod), lod);
    else out.set(assetKey(asset), asset);
  }
  return out;
}

/** Every way the committed manifest disagrees with the files on disk. Empty means in sync.
 *
 *  Both directions are failures: a GLB on disk that no entry describes (it would ship
 *  unverified), and an entry that describes a GLB that is not there (the runtime would 404). */
export function manifestDrift(onDisk, committed) {
  const disk = index(onDisk);
  const registered = index(committed);
  const problems = [];
  for (const key of disk.keys()) {
    if (!registered.has(key)) {
      problems.push(`unregistered file: ${key} is on disk but no manifest entry describes it`);
    }
  }
  for (const key of registered.keys()) {
    if (!disk.has(key)) {
      problems.push(`missing file: the manifest registers ${key} but no such GLB is on disk`);
    }
  }
  for (const [key, entry] of disk) {
    const was = registered.get(key);
    if (!was) continue;
    if (was.bytes !== entry.bytes) {
      problems.push(
        `stale entry: ${key} is ${entry.bytes} bytes on disk, ${was.bytes} in the manifest`,
      );
    }
    if (was.triangles !== entry.triangles) {
      problems.push(
        `stale entry: ${key} has ${entry.triangles} triangles on disk, ${was.triangles} in the manifest`,
      );
    }
  }
  return problems;
}
