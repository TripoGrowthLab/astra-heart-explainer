import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, simplify, quantize, textureCompress } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { statSync } from "node:fs";

await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const SIMPLE_PATH = "raw-assets/brain-segmented-simple/tripo-out/segment-3-ea21672d/model.glb";
const DETAILED_PATH = "raw-assets/brain-segmented/tripo-out/segment-2-12163552/model.glb";
const LIMBIC_PATH = "raw-assets/brain-limbic/tripo-out/museum-grade-3d-anatomical-medic-2248223b/model.glb";

const OUT_BRAIN = "public/models/brain-segmented.glb";
const OUT_LIMBIC = "public/models/brain-limbic.glb";

const keyOf = (x, y, z) => `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;

// Classify a cortical sulcal cluster into its anatomical lobe in Tripo raw coordinates:
// Raw coords: X = left(-)/right(+), Y = inferior(-)/superior(+), Z = anterior(-)/posterior(+)
function classifyCortexLobe(cx, cy, cz) {
  const absX = Math.abs(cx);
  // Temporal lobe sits laterally below the tilted Sylvian fissure
  const sylvianY = 0.04 + 0.30 * (cz + 0.05);
  if (absX > 0.14 && cy < sylvianY && cz > -0.25 && cz < 0.25) {
    return "temporal_lobe";
  }
  // Central sulcus tilts forward as it descends
  const centralSulcusZ = -0.02 - 0.36 * (cy - 0.18);
  if (cz < centralSulcusZ) {
    return "frontal_lobe";
  }
  // Parieto-occipital sulcus separates occipital pole from superior parietal crown
  const parietoOccipitalZ = 0.21 - 0.20 * (cy - 0.14);
  if (cz > parietoOccipitalZ) {
    return "occipital_lobe";
  }
  return "parietal_lobe";
}

console.log("1/3 Reading Tripo segment v2.0 (detailed) sulcal clusters to build vertex -> lobe lookup...");
const docDetailed = await io.read(DETAILED_PATH);
const cortexLobeByVert = new Map();

for (const node of docDetailed.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const t = node.getTranslation();
  const s = node.getScale();

  let minX = Infinity, maxX = -Infinity;
  let sumX = 0, sumY = 0, sumZ = 0, countV = 0;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    const step = Math.max(1, Math.floor(pos.getCount() / 250));
    for (let i = 0; i < pos.getCount(); i += step) {
      const v = pos.getElement(i, [0, 0, 0]);
      const wx = v[0] * s[0] + t[0];
      const wy = v[1] * s[1] + t[1];
      const wz = v[2] * s[2] + t[2];
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      sumX += wx; sumY += wy; sumZ += wz; countV++;
    }
  }
  if (countV === 0) continue;

  const cx = sumX / countV;
  const cy = sumY / countV;
  const cz = sumZ / countV;
  const lobe = classifyCortexLobe(cx, cy, cz);
  const crossesMidline = minX < -0.05 && maxX > 0.05;
  const fixedHemi = cx < 0 ? "L" : "R";

  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    for (let i = 0; i < pos.getCount(); i++) {
      const v = pos.getElement(i, [0, 0, 0]);
      const wx = v[0] * s[0] + t[0];
      const wy = v[1] * s[1] + t[1];
      const wz = v[2] * s[2] + t[2];
      const hemi = crossesMidline ? (wx < 0 ? "L" : "R") : fixedHemi;
      cortexLobeByVert.set(keyOf(wx, wy, wz), `${lobe}_${hemi}`);
    }
  }
}
console.log(`   Indexed ${cortexLobeByVert.size.toLocaleString()} sulcal vertices from detailed segmentation.`);

console.log("2/3 Splitting Tripo segment v2.0 (simple) cortex along sulcal seams while preserving pristine 2K PBR UVs...");
const docSimple = await io.read(SIMPLE_PATH);
const scene = docSimple.getRoot().listScenes()[0];
const buffer = docSimple.getRoot().listBuffers()[0];

const CORTEX_BUCKETS = [
  "frontal_lobe_L",
  "frontal_lobe_R",
  "parietal_lobe_L",
  "parietal_lobe_R",
  "temporal_lobe_L",
  "temporal_lobe_R",
  "occipital_lobe_L",
  "occipital_lobe_R",
];

const bucketData = Object.fromEntries(
  CORTEX_BUCKETS.map((name) => [
    name,
    { positions: [], normals: [], uvs: [], indices: [], vertMap: new Map() },
  ])
);

function addVert(bucket, key, px, py, pz, nx, ny, nz, u, v) {
  const existing = bucket.vertMap.get(key);
  if (existing !== undefined) return existing;
  const idx = bucket.positions.length / 3;
  bucket.positions.push(px, py, pz);
  bucket.normals.push(nx, ny, nz);
  bucket.uvs.push(u, v);
  bucket.vertMap.set(key, idx);
  return idx;
}

let cortexMaterial = null;
let cortexNodeToReplace = null;

for (const node of [...docSimple.getRoot().listNodes()]) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const name = node.getName();

  if (name === "tripo_part_3") {
    // Drop 1-triangle dust shard
    node.dispose();
    mesh.dispose();
    continue;
  }

  if (name === "tripo_part_1") {
    node.setName("cerebellum");
    mesh.setName("cerebellum");
    continue;
  }

  if (name === "tripo_part_2") {
    node.setName("brainstem");
    mesh.setName("brainstem");
    continue;
  }

  if (name === "tripo_part_0") {
    cortexNodeToReplace = node;
    const t = node.getTranslation();
    const s = node.getScale();

    for (let pIdx = 0; pIdx < mesh.listPrimitives().length; pIdx++) {
      const prim = mesh.listPrimitives()[pIdx];
      if (!cortexMaterial && prim.getMaterial()) cortexMaterial = prim.getMaterial();
      const pos = prim.getAttribute("POSITION");
      const norm = prim.getAttribute("NORMAL");
      const uv = prim.getAttribute("TEXCOORD_0");
      const idxAttr = prim.getIndices();
      const triCount = idxAttr ? idxAttr.getCount() / 3 : pos.getCount() / 3;

      const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0];
      const n0 = [0, 1, 0], n1 = [0, 1, 0], n2 = [0, 1, 0];
      const u0 = [0, 0], u1 = [0, 0], u2 = [0, 0];

      for (let ti = 0; ti < triCount; ti++) {
        const i0 = idxAttr ? idxAttr.getScalar(ti * 3) : ti * 3;
        const i1 = idxAttr ? idxAttr.getScalar(ti * 3 + 1) : ti * 3 + 1;
        const i2 = idxAttr ? idxAttr.getScalar(ti * 3 + 2) : ti * 3 + 2;

        pos.getElement(i0, p0); pos.getElement(i1, p1); pos.getElement(i2, p2);
        const wx0 = p0[0] * s[0] + t[0], wy0 = p0[1] * s[1] + t[1], wz0 = p0[2] * s[2] + t[2];
        const wx1 = p1[0] * s[0] + t[0], wy1 = p1[1] * s[1] + t[1], wz1 = p1[2] * s[2] + t[2];
        const wx2 = p2[0] * s[0] + t[0], wy2 = p2[1] * s[1] + t[1], wz2 = p2[2] * s[2] + t[2];

        // Majority vote of the 3 vertices against detailed sulcal segmentation labels
        const l0 = cortexLobeByVert.get(keyOf(wx0, wy0, wz0));
        const l1 = cortexLobeByVert.get(keyOf(wx1, wy1, wz1));
        const l2 = cortexLobeByVert.get(keyOf(wx2, wy2, wz2));
        let targetName;
        if (l0 && (l0 === l1 || l0 === l2)) targetName = l0;
        else if (l1 && l1 === l2) targetName = l1;
        else if (l0) targetName = l0;
        else {
          const cx = (wx0 + wx1 + wx2) / 3;
          const cy = (wy0 + wy1 + wy2) / 3;
          const cz = (wz0 + wz1 + wz2) / 3;
          targetName = `${classifyCortexLobe(cx, cy, cz)}_${cx < 0 ? "L" : "R"}`;
        }

        if (norm) { norm.getElement(i0, n0); norm.getElement(i1, n1); norm.getElement(i2, n2); }
        if (uv) { uv.getElement(i0, u0); uv.getElement(i1, u1); uv.getElement(i2, u2); }

        const bucket = bucketData[targetName];
        const prefix = `${pIdx}:`;
        const a = addVert(bucket, prefix + i0, wx0, wy0, wz0, n0[0], n0[1], n0[2], u0[0], u0[1]);
        const b = addVert(bucket, prefix + i1, wx1, wy1, wz1, n1[0], n1[1], n1[2], u1[0], u1[1]);
        const c = addVert(bucket, prefix + i2, wx2, wy2, wz2, n2[0], n2[1], n2[2], u2[0], u2[1]);
        bucket.indices.push(a, b, c);
      }
    }
  }
}

if (cortexNodeToReplace) {
  const m = cortexNodeToReplace.getMesh();
  cortexNodeToReplace.dispose();
  if (m) m.dispose();
}

for (const name of CORTEX_BUCKETS) {
  const b = bucketData[name];
  if (b.indices.length === 0) continue;
  const posAcc = docSimple.createAccessor().setType("VEC3").setArray(new Float32Array(b.positions)).setBuffer(buffer);
  const normAcc = docSimple.createAccessor().setType("VEC3").setArray(new Float32Array(b.normals)).setBuffer(buffer);
  const uvAcc = docSimple.createAccessor().setType("VEC2").setArray(new Float32Array(b.uvs)).setBuffer(buffer);
  const idxAcc = docSimple.createAccessor().setType("SCALAR").setArray(new Uint32Array(b.indices)).setBuffer(buffer);

  const prim = docSimple.createPrimitive()
    .setAttribute("POSITION", posAcc)
    .setAttribute("NORMAL", normAcc)
    .setAttribute("TEXCOORD_0", uvAcc)
    .setIndices(idxAcc)
    .setMaterial(cortexMaterial);

  const mesh = docSimple.createMesh(name).addPrimitive(prim);
  const node = docSimple.createNode(name).setMesh(mesh);
  scene.addChild(node);
}

await docSimple.transform(
  prune(),
  dedup(),
  simplify({
    simplifier: MeshoptSimplifier,
    ratio: 0.135,
    error: 0.002,
  }),
  textureCompress({
    encoder: sharp,
    targetFormat: "webp",
    resize: [1024, 1024],
    quality: 88,
  }),
  quantize()
);

await io.write(OUT_BRAIN, docSimple);

let totalBrainTris = 0;
console.log("\nBrain segmented parts summary (pristine PBR UVs preserved):");
for (const n of docSimple.getRoot().listNodes().filter((x) => x.getMesh())) {
  let tris = 0;
  for (const p of n.getMesh().listPrimitives()) {
    const idx = p.getIndices();
    tris += idx ? idx.getCount() / 3 : (p.getAttribute("POSITION")?.getCount() ?? 0) / 3;
  }
  totalBrainTris += tris;
  console.log(`  ${n.getName().padEnd(18)} | ${Math.round(tris).toLocaleString().padStart(7)} tris`);
}
const brainMb = (statSync(OUT_BRAIN).size / 1024 / 1024).toFixed(2);
console.log(`DONE -> ${OUT_BRAIN} | ${brainMb} MB | ${Math.round(totalBrainTris).toLocaleString()} tris`);

console.log("\n3/3 Optimizing Tripo deep limbic core GLB...");
const docLimbic = await io.read(LIMBIC_PATH);
await docLimbic.transform(
  prune(),
  dedup(),
  simplify({
    simplifier: MeshoptSimplifier,
    ratio: 0.032,
    error: 0.003,
  }),
  textureCompress({
    encoder: sharp,
    targetFormat: "webp",
    resize: [1024, 1024],
    quality: 86,
  }),
  quantize()
);
await io.write(OUT_LIMBIC, docLimbic);
let limbicTris = 0;
for (const n of docLimbic.getRoot().listNodes().filter((x) => x.getMesh())) {
  for (const p of n.getMesh().listPrimitives()) {
    const idx = p.getIndices();
    limbicTris += idx ? idx.getCount() / 3 : (p.getAttribute("POSITION")?.getCount() ?? 0) / 3;
  }
}
const limbicMb = (statSync(OUT_LIMBIC).size / 1024 / 1024).toFixed(2);
console.log(`DONE -> ${OUT_LIMBIC} | ${limbicMb} MB | ${Math.round(limbicTris).toLocaleString()} tris`);
