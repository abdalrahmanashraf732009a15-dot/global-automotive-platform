/* Phase 5 — the AVIF/WebP plan for the catalogue pictures, with no conversion.
 *
 * It reads every file in apps/web/public/cars, records the real byte size and the
 * real pixel size (read from the file's own header, not guessed), names the two
 * target files the pipeline would write, and estimates what each target would
 * save. Then it adds the totals up.
 *
 * It converts nothing, writes nothing into the picture directory, and deletes
 * nothing: the only output is docs/reports/avif-pipeline-plan.json.
 *
 * About the estimate. The saving figures are ratio estimates, not measurements:
 * this phase forbids converting a file, so no encoder was run on these pictures.
 * The bands below are the ranges published encoder comparisons report for the
 * same visual quality, and the JSON says so in its own fields
 * (estimate_kind: "ratio_estimate") so no one reads them as measured sizes. The
 * next phase can replace them with measured numbers by encoding into a scratch
 * directory, and that is the only thing this plan is missing.
 *
 *   pnpm plan:avif
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';

const SOURCE_DIR = resolve(process.env.AVIF_SOURCE_DIR ?? 'apps/web/public/cars');
const OUT = resolve(process.env.AVIF_PLAN_OUT ?? 'docs/reports/avif-pipeline-plan.json');

/**
 * Share of the source JPEG's bytes each encoder is expected to need at matched
 * visual quality. Low is the optimistic end, high the pessimistic end; the mid
 * figure is what the totals use for the headline saving.
 */
const BANDS = {
  avif: { low: 0.22, mid: 0.32, high: 0.45 },
  webp: { low: 0.42, mid: 0.55, high: 0.7 },
} as const;

type Size = { width: number | null; height: number | null };

/** Pixel size from the file's own header. JPEG SOF, PNG IHDR, WebP VP8X/VP8/VP8L. */
function readSize(path: string): Size {
  let buf: Buffer;
  try {
    buf = readFileSync(path);
  } catch {
    return { width: null, height: null };
  }
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (
    buf.length > 30 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X')
      return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (chunk === 'VP8 ')
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
    }
  }
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return { width: null, height: null };
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    /* SOF0..SOF15, skipping DHT (0xc4), JPG (0xc8) and DAC (0xcc). */
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return { width: null, height: null };
}

type Estimate = { low: number; mid: number; high: number };

function estimate(sourceBytes: number, band: { low: number; mid: number; high: number }): Estimate {
  return {
    low: Math.round(sourceBytes * band.low),
    mid: Math.round(sourceBytes * band.mid),
    high: Math.round(sourceBytes * band.high),
  };
}

function savings(sourceBytes: number, est: Estimate): Estimate {
  return {
    low: sourceBytes - est.high,
    mid: sourceBytes - est.mid,
    high: sourceBytes - est.low,
  };
}

function pct(part: number, whole: number): number {
  if (whole === 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

const IMAGE = /\.(jpe?g|png|webp|avif)$/i;

function main(): void {
  const names = readdirSync(SOURCE_DIR)
    .filter((name) => IMAGE.test(name))
    .sort();
  if (names.length === 0) {
    console.error(`no image file in ${SOURCE_DIR}`);
    process.exit(1);
  }

  const files = names.map((name) => {
    const source = join(SOURCE_DIR, name);
    const bytes = statSync(source).size;
    const size = readSize(source);
    const stem = basename(name, extname(name));
    const avif = estimate(bytes, BANDS.avif);
    const webp = estimate(bytes, BANDS.webp);
    return {
      source: `apps/web/public/cars/${name}`,
      source_bytes: bytes,
      source_format: extname(name).replace('.', '').toLowerCase(),
      width: size.width,
      height: size.height,
      targets: {
        avif: `apps/web/public/cars/${stem}.avif`,
        webp: `apps/web/public/cars/${stem}.webp`,
      },
      estimate: {
        avif_bytes: avif,
        webp_bytes: webp,
        saving_avif_bytes: savings(bytes, avif),
        saving_webp_bytes: savings(bytes, webp),
        saving_avif_vs_webp_bytes: webp.mid - avif.mid,
      },
    };
  });

  const sum = (pick: (f: (typeof files)[number]) => number): number =>
    files.reduce((total, file) => total + pick(file), 0);

  const sourceBytes = sum((f) => f.source_bytes);
  const avifMid = sum((f) => f.estimate.avif_bytes.mid);
  const avifLow = sum((f) => f.estimate.avif_bytes.low);
  const avifHigh = sum((f) => f.estimate.avif_bytes.high);
  const webpMid = sum((f) => f.estimate.webp_bytes.mid);
  const webpLow = sum((f) => f.estimate.webp_bytes.low);
  const webpHigh = sum((f) => f.estimate.webp_bytes.high);
  const avifSaving = sum((f) => f.estimate.saving_avif_bytes.mid);
  const webpSaving = sum((f) => f.estimate.saving_webp_bytes.mid);
  const dimensioned = files.filter((f) => f.width !== null && f.height !== null).length;

  const plan = {
    generated_at: new Date().toISOString(),
    phase: '5 — AVIF/WebP plan, no conversion',
    source_dir: 'apps/web/public/cars',
    policy: {
      files_converted: 0,
      files_deleted: 0,
      files_moved: 0,
      originals_kept: true,
      note: 'This run only read the directory. No picture was converted, deleted, moved or rewritten; the originals stay the only files on disk.',
    },
    estimate_kind: 'ratio_estimate',
    estimate_basis: {
      avif: BANDS.avif,
      webp: BANDS.webp,
      what_these_numbers_are:
        'Expected share of the source JPEG bytes at matched visual quality, taken from published encoder comparisons. They are planning estimates, not measurements: this phase forbids converting a file, so no encoder ran on these pictures.',
      how_to_replace_with_measurements:
        'Encode each file into a scratch directory (never over the original), then record the real output size per target. sharp with libaom/svt-avif and libwebp is already available in the repository (root devDependency).',
      caveat:
        'AVIF saves more bytes but costs more to decode; a <picture> with AVIF, then WebP, then the original JPEG keeps older browsers working. Serving one format only would drop browsers below the project baseline.',
    },
    totals: {
      files: files.length,
      files_with_dimensions_read: dimensioned,
      source_bytes: sourceBytes,
      source_megabytes: Math.round((sourceBytes / 1024 / 1024) * 10) / 10,
      avif_bytes: { low: avifLow, mid: avifMid, high: avifHigh },
      webp_bytes: { low: webpLow, mid: webpMid, high: webpHigh },
      saving_avif_bytes: {
        low: sourceBytes - avifHigh,
        mid: avifSaving,
        high: sourceBytes - avifLow,
      },
      saving_webp_bytes: {
        low: sourceBytes - webpHigh,
        mid: webpSaving,
        high: sourceBytes - webpLow,
      },
      saving_avif_percent: pct(avifSaving, sourceBytes),
      saving_webp_percent: pct(webpSaving, sourceBytes),
      extra_saving_if_avif_replaces_webp_bytes: webpMid - avifMid,
      note: 'Saving figures compare each target against the source file it was derived from; they are not additive.',
    },
    files,
  };

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(plan, null, 2)}\n`);
  console.log(
    `${files.length} files, ${(sourceBytes / 1024 / 1024).toFixed(1)} MB total; ` +
      `AVIF ≈ ${(avifMid / 1024 / 1024).toFixed(1)} MB (−${plan.totals.saving_avif_percent}%), ` +
      `WebP ≈ ${(webpMid / 1024 / 1024).toFixed(1)} MB (−${plan.totals.saving_webp_percent}%)`,
  );
  console.log(`plan written to ${OUT}`);
}

main();
