import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, simplify, quantize, textureCompress } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { statSync } from "node:fs";

await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const inputPath = "raw-assets/heart-segmented/tripo-out/segment-f6e8efc7/model.glb";
const outputPath = "public/models/heart-segmented.glb";

console.log("Reading segmented GLB...");
const doc = await io.read(inputPath);

// 1. Remove the white circular display stand (tripo_part_3)
let removed = 0;
for (const node of doc.getRoot().listNodes()) {
  if (node.getName() === "tripo_part_3") {
    const mesh = node.getMesh();
    node.dispose();
    if (mesh) mesh.dispose();
    removed++;
  }
}
console.log(`Removed stand nodes: ${removed}`);

// 2. Simplify + WebP + KHR_mesh_quantization (zero WebAssembly decoder required under strict CSP)
await doc.transform(
  prune(),
  dedup(),
  simplify({
    simplifier: MeshoptSimplifier,
    ratio: 0.14,
    error: 0.002,
  }),
  textureCompress({
    encoder: sharp,
    targetFormat: "webp",
    resize: [1024, 1024],
    quality: 86,
  }),
  quantize()
);

await io.write(outputPath, doc);

// Report resulting node count, triangle count, and file size
const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh());
let tris = 0;
for (const n of nodes) {
  for (const prim of n.getMesh().listPrimitives()) {
    const idx = prim.getIndices();
    tris += idx ? idx.getCount() / 3 : (prim.getAttribute("POSITION")?.getCount() ?? 0) / 3;
  }
}
const mb = (statSync(outputPath).size / 1024 / 1024).toFixed(2);
console.log(`DONE -> ${outputPath} | ${mb} MB | ${nodes.length} parts | ${Math.round(tris).toLocaleString()} triangles`);
