// Keeps only the "SUV Body" and its 4 wheels from the CC-BY pack and writes a single-car glTF. Usage: node extract-suv.mjs in.gltf out.glb
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, prune } from '@gltf-transform/functions';
const [inp, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
const doc = await io.read(inp);
const root = doc
  .getRoot()
  .listNodes()
  .find((n) => n.getName() === 'RootNode');
const kids = root.listChildren();
const body = kids.find((n) => n.getName() === 'SUV Body');
const bb = getBounds(body);
const bc = [(bb.min[0] + bb.max[0]) / 2, (bb.min[2] + bb.max[2]) / 2];
const ext = [(bb.max[0] - bb.min[0]) / 2 + 0.4, (bb.max[2] - bb.min[2]) / 2 + 0.4];
const keep = new Set([body]);
for (const n of kids) {
  if (!n.getName().startsWith('Wheel')) continue;
  const b = getBounds(n);
  const c = [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2];
  if (Math.abs(c[0] - bc[0]) <= ext[0] && Math.abs(c[1] - bc[1]) <= ext[1]) keep.add(n);
}
for (const n of kids) if (!keep.has(n)) n.dispose();
await doc.transform(prune());
console.log(
  'kept',
  [...keep].map((n) => n.getName()).join(', '),
  'body bbox',
  bb.min.map((x) => x.toFixed(2)),
  bb.max.map((x) => x.toFixed(2)),
);
await io.write(out, doc);
