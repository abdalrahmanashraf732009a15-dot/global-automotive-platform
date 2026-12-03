import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'meshopt.decoder': MeshoptDecoder,
});

for (const [tag, path] of [
  ['coupe-lod0', 'apps/web/public/models/coupe.lod0.glb'],
  ['suv-lod0', 'apps/web/public/models/suv.lod0.glb'],
]) {
  const doc = await io.read(path);
  const root = doc.getRoot();
  console.log(`== ${tag} ==`);
  console.log(
    'materials:',
    root
      .listMaterials()
      .map((m) => m.getName())
      .join(', '),
  );
  console.log(
    'meshes:',
    root
      .listMeshes()
      .map((m) => m.getName())
      .join(', '),
  );
  console.log(
    'nodes:',
    root
      .listNodes()
      .map((n) => n.getName())
      .join(', '),
  );
  let i = 0;
  for (const tex of root.listTextures()) {
    const img = tex.getImage();
    const out = `/tmp/texcheck/${tag}-tex${i}.png`;
    await sharp(Buffer.from(img)).png().toFile(out);
    console.log(
      `wrote ${out} (${tex.getMimeType()}, slot-used-by ${tex.listParents().length} parents)`,
    );
    i++;
  }
}
