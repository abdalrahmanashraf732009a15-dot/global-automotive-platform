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

/**
 * What a mesh node IS, decided from its name (order 083, item 5).
 *
 * The first version matched `/^interior/`, so a node called `Int_`, `Seat_`, `COCKPIT_` or
 * `MI_Dashboard` fell through to `other`: the interior geometry was in the file and the
 * manifest said the model had none. That is how nine models were recorded as "no interior"
 * with the camera outside. A prefix is not a vocabulary; exporters name these nodes from
 * the modeller's own habit.
 *
 * The order matters: `interior_glass` is glass and `wheel_interior` is a wheel, because the
 * part wins over the place.
 */
export function roleOf(name) {
  const n = String(name ?? '');
  if (/^body/i.test(n)) return 'body';
  if (/^glass/i.test(n)) return 'glass';
  if (/^(wh_|wheel)/i.test(n)) return 'wheel';
  if (/^shadow/i.test(n)) return 'shadow';
  if (/^details/i.test(n)) return 'details';
  if (/^(interior|int[_.\-]|cockpit|dash|dashboard|seat|steering)/i.test(n)) return 'interior';
  if (/(^|[_.\-])(interior|cockpit|dashboard|seats?|steering_?wheel)([_.\-]|$)/i.test(n))
    return 'interior';
  return 'other';
}
