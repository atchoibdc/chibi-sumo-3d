// Build-time GLB size reduction. Meshopt-compresses geometry buffers WITHOUT quantizing,
// pruning nodes or merging meshes, so node names (used to bind the runtime rig) and vertex
// precision stay exactly as authored. Source files in public/models stay untouched; only the
// copies in the build output (dist/models) are compressed.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

export async function optimizeModelsInDir(dir, log = console.log) {
  if (!fs.existsSync(dir)) return { before: 0, after: 0 };

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;

  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

  let before = 0;
  let after = 0;

  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.glb'))) {
    const filePath = path.join(dir, file);
    const originalSize = fs.statSync(filePath).size;
    try {
      const doc = await io.read(filePath);
      const alreadyCompressed = doc.getRoot().listExtensionsUsed()
        .some((ext) => ext.extensionName === 'EXT_meshopt_compression');
      if (alreadyCompressed) continue;

      await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true);
      const bytes = await io.writeBinary(doc);

      // Only keep the compressed copy if it is actually smaller.
      if (bytes.byteLength < originalSize) {
        fs.writeFileSync(filePath, bytes);
        before += originalSize;
        after += bytes.byteLength;
        log(`[models] ${file}: ${(originalSize / 1024).toFixed(0)} KB -> ${(bytes.byteLength / 1024).toFixed(0)} KB`);
      }
    } catch (err) {
      // Never fail the build over an optimization: ship the original file instead.
      log(`[models] Skipped ${file}: ${err.message}`);
    }
  }
  return { before, after };
}
