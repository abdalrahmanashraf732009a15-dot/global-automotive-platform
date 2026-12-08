// Halves a Radiance .hdr (RGBE) equirect map with a 2x2 box average, in linear light.
//
// Why: the studio's environment map is only ever seen blurred behind a tone-mapped body, and
// the 1k file is 1.6 MB against 0.5 MB for the same image at 512. On a constrained
// connection that difference is the biggest single item in the wait for the first frame.
//
// The format is read and written exactly as three's RGBELoader reads it: per scanline a
// 2,2,width header, then four RLE-compressed planes (red, green, blue, exponent).
//
// Usage: node tools/3d/downscale-hdri.mjs <in.hdr> <out.hdr>
import { readFileSync, writeFileSync } from 'node:fs';

function decode(buf) {
  let pos = 0;
  const line = () => {
    const end = buf.indexOf(0x0a, pos);
    const s = buf.subarray(pos, end).toString('latin1');
    pos = end + 1;
    return s;
  };
  if (!/^#\?/.test(line())) throw new Error('not a Radiance file');
  /* Header fields, then a blank line, then the resolution line. */
  for (;;) {
    if (line() === '') break;
  }
  const m = /^-Y\s+(\d+)\s+\+X\s+(\d+)$/.exec(line());
  if (!m) throw new Error('no resolution line');
  const dims = { h: Number(m[1]), w: Number(m[2]) };
  const { w, h } = dims;
  const rgbe = new Uint8Array(w * h * 4);
  const plane = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (buf[pos] !== 2 || buf[pos + 1] !== 2 || buf[pos + 2] & 0x80)
      throw new Error(`scanline ${y} is not RLE`);
    const width = (buf[pos + 2] << 8) | buf[pos + 3];
    pos += 4;
    if (width !== w) throw new Error(`scanline ${y} width ${width} != ${w}`);
    let ptr = 0;
    while (ptr < w * 4) {
      const count = buf[pos++];
      const run = count > 128;
      const n = run ? count - 128 : count;
      if (n === 0 || ptr + n > w * 4) throw new Error('bad scanline data');
      if (run) {
        plane.fill(buf[pos++], ptr, ptr + n);
        ptr += n;
      } else {
        plane.set(buf.subarray(pos, pos + n), ptr);
        pos += n;
        ptr += n;
      }
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      rgbe[o] = plane[x];
      rgbe[o + 1] = plane[w + x];
      rgbe[o + 2] = plane[2 * w + x];
      rgbe[o + 3] = plane[3 * w + x];
    }
  }
  return { w, h, rgbe };
}

const toLinear = (r, g, b, e) => {
  if (e === 0) return [0, 0, 0];
  const s = Math.pow(2, e - 128) / 255;
  return [r * s, g * s, b * s];
};

function half({ w, h, rgbe }) {
  const nw = w / 2;
  const nh = h / 2;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = ((y * 2 + dy) * w + (x * 2 + dx)) * 4;
          const [cr, cg, cb] = toLinear(rgbe[i], rgbe[i + 1], rgbe[i + 2], rgbe[i + 3]);
          r += cr;
          g += cg;
          b += cb;
        }
      }
      r /= 4;
      g /= 4;
      b /= 4;
      const v = Math.max(r, g, b);
      const o = (y * nw + x) * 4;
      if (v < 1e-32) continue;
      // v = m * 2^e with m in [0.5,1); the stored exponent is e + 128 and the mantissa is
      // scaled so the largest channel uses the full byte range.
      const m = v / Math.pow(2, Math.floor(Math.log2(v)));
      const e = Math.floor(Math.log2(v)) + 1;
      const scale = (m * 256) / v;
      out[o] = Math.min(255, Math.round(r * scale));
      out[o + 1] = Math.min(255, Math.round(g * scale));
      out[o + 2] = Math.min(255, Math.round(b * scale));
      out[o + 3] = e + 128;
    }
  }
  return { w: nw, h: nh, rgbe: out };
}

function encode({ w, h, rgbe }) {
  const chunks = [
    Buffer.from(
      `#?RADIANCE\n# halved 2x2 box average of the 1k source\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`,
      'latin1',
    ),
  ];
  const plane = new Uint8Array(w * 4);
  const bytes = [];
  for (let y = 0; y < h; y++) {
    bytes.push(2, 2, (w >> 8) & 0xff, w & 0xff);
    for (let c = 0; c < 4; c++) {
      for (let x = 0; x < w; x++) plane[c * w + x] = rgbe[(y * w + x) * 4 + c];
    }
    for (let c = 0; c < 4; c++) {
      let x = 0;
      while (x < w) {
        let run = 1;
        while (x + run < w && run < 127 && plane[c * w + x + run] === plane[c * w + x]) run++;
        if (run >= 4) {
          bytes.push(128 + run, plane[c * w + x]);
          x += run;
        } else {
          const start = x;
          x++;
          while (x < w && x - start < 127) {
            if (
              x + 3 < w &&
              plane[c * w + x] === plane[c * w + x + 1] &&
              plane[c * w + x] === plane[c * w + x + 2] &&
              plane[c * w + x] === plane[c * w + x + 3]
            )
              break;
            x++;
          }
          bytes.push(x - start);
          for (let i = start; i < x; i++) bytes.push(plane[c * w + i]);
        }
      }
    }
  }
  chunks.push(Buffer.from(bytes));
  return Buffer.concat(chunks);
}

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node tools/3d/downscale-hdri.mjs <in.hdr> <out.hdr>');
  process.exit(1);
}
const src = decode(readFileSync(input));
const dst = half(src);
const encoded = encode(dst);
// The output must read back at the size it claims, or the viewer gets a corrupt texture.
const check = decode(encoded);
if (check.w !== dst.w || check.h !== dst.h) throw new Error('round-trip mismatch');
writeFileSync(output, encoded);
console.log(`${input} ${src.w}x${src.h} -> ${output} ${dst.w}x${dst.h} (${encoded.length} bytes)`);
