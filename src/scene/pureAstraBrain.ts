import * as THREE from 'three';

export type BrainPartId =
  | 'frontal_lobe'
  | 'parietal_lobe'
  | 'temporal_lobe'
  | 'occipital_lobe'
  | 'cerebellum'
  | 'brainstem'
  | 'limbic_core';

export interface BrainPartHandle {
  id: BrainPartId;
  meshGroup: THREE.Group;
  basePosition: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  anchorLocal: THREE.Vector3;
}

export interface ProceduralBrainRig {
  root: THREE.Group;
  parts: BrainPartHandle[];
  triangleCount: number;
  partTriangles: Record<BrainPartId, number>;
  setExplode: (t: number) => void;
  setPulse: (timeSec: number, enabled: boolean, explodeT: number) => void;
  setHighlight: (selectedId: string | null) => void;
}

type Point = [number, number, number];
type Lobe = Extract<BrainPartId, `${string}_lobe`>;
const V = THREE.Vector3;
const { sin, cos, PI, exp, abs, sqrt } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const tau = PI * 2;
const bell = (t: number) => exp(-t * t);

// Rings close by index, including across the texture projection. Adjacent
// rings can have different densities so both poles end in small triangle fans.
class Tissue {
  positions: number[] = [];
  colors: number[] = [];
  indices: number[] = [];
  uv: number[] = [];

  vertex(p: THREE.Vector3, color: THREE.Color) {
    this.positions.push(p.x, p.y, p.z);
    this.colors.push(color.r, color.g, color.b);
    this.uv.push(1.8 * p.x + 0.91 * p.z, 1.8 * p.y + 0.54 * p.z);
  }

  loft(rows: number, count: (t: number) => number, sample: (angle: number, t: number) => void, flip = false) {
    let last = 0;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const size = j && j < rows ? count(t) : 1;
      const start = this.positions.length / 3;
      for (let i = 0; i < size; i++) sample(tau * i / size, t);
      let a = 0;
      let b = 0;
      while (last && (a < last || b < size)) {
        const left = start - last + a % last;
        const right = start + b % size;
        const advance = (a + 1) * size <= (b + 1) * last;
        const next = advance ? start - last + ++a % last : start + ++b % size;
        if (next === left || next === right) continue;
        this.indices.push(left, flip ? right : next, flip ? next : right);
      }
      last = size;
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

// A landmark records x, y and lateral depth. The outside rim turns around
// the hemisphere. Internal landmarks turn down into the named fissures.
type Landmark = [number, number, number, number?];
const central: Landmark[] = [
  [-0.174, 1.028, 0.69], [-0.153, 1.124, 0.725], [-0.068, 1.21, 0.715],
  [-0.086, 1.315, 0.663], [0.001, 1.403, 0.616], [0.018, 1.506, 0.527],
  [0.087, 1.655, 0.394, 0.28], [0.084, 1.771, 0.174, 1],
];
const sylvian: Landmark[] = [
  central[0], [0.012, 1.055, 0.743], [0.144, 1.085, 0.756],
  [0.268, 1.105, 0.753], [0.369, 1.181, 0.717], [0.486, 1.183, 0.684],
];
const posterior: Landmark[] = [
  sylvian[5], [0.579, 1.286, 0.604], [0.565, 1.386, 0.53],
  [0.634, 1.484, 0.393, 0.32], [0.649, 1.567, 0.165, 1],
];
const inferior: Landmark[] = [
  [0.524, 0.67, 0.277, 1], [0.526, 0.747, 0.492, 0.32],
  [0.47, 0.877, 0.65], [0.535, 0.994, 0.67], [0.505, 1.073, 0.693], sylvian[5],
];
const operculum: Landmark[] = [
  [-0.58, 0.825, 0.277, 1], [-0.521, 0.925, 0.511, 0.38],
  [-0.406, 0.998, 0.62], [-0.295, 1.032, 0.661], central[0],
];

type Atlas = { outline: Landmark[]; crown: Point; tone: number; rows: number; columns: number };
const atlas: Record<Lobe, Atlas> = {
  frontal_lobe: {
    outline: [...central, [-0.127, 1.772, 0.18, 1], [-0.36, 1.743, 0.19, 1],
      [-0.57, 1.675, 0.204, 1], [-0.785, 1.559, 0.197, 1], [-0.948, 1.386, 0.21, 1],
      [-1.04, 1.199, 0.223, 1], [-1.057, 1.059, 0.233, 1], [-0.997, 0.91, 0.256, 1],
      [-0.878, 0.838, 0.264, 1], [-0.736, 0.807, 0.248, 1], ...operculum.slice(0, -1)],
    crown: [-0.445, 1.229, 0.695], tone: 0xe28c82, rows: 83, columns: 185,
  },
  parietal_lobe: {
    outline: [...posterior, [0.506, 1.662, 0.17, 1], [0.307, 1.741, 0.18, 1],
      ...central.slice().reverse(), ...sylvian.slice(1, -1)],
    crown: [0.288, 1.373, 0.675], tone: 0xe6a18e, rows: 70, columns: 146,
  },
  temporal_lobe: {
    outline: [...operculum.slice().reverse(), [-0.604, 0.714, 0.324, 1], [-0.557, 0.599, 0.359, 1],
      [-0.413, 0.527, 0.373, 1], [-0.235, 0.51, 0.383, 1], [-0.071, 0.546, 0.377, 1],
      [0.123, 0.603, 0.37, 1], [0.32, 0.628, 0.35, 1], ...inferior, ...sylvian.slice(1, -1).reverse()],
    crown: [-0.008, 0.834, 0.758], tone: 0xd97e79, rows: 66, columns: 158,
  },
  occipital_lobe: {
    outline: [inferior[0], [0.729, 0.687, 0.24, 1], [0.893, 0.726, 0.227, 1],
      [1.016, 0.827, 0.217, 1], [1.061, 0.974, 0.199, 1], [1.018, 1.162, 0.208, 1],
      [0.934, 1.324, 0.207, 1], [0.804, 1.456, 0.18, 1], ...posterior.slice().reverse(),
      ...inferior.slice(1, -1).reverse()],
    crown: [0.745, 1.048, 0.554], tone: 0xcf807d, rows: 62, columns: 124,
  },
};

// Interpolate a closed sequence of meridians around each cortical patch.
// The inward return follows the medial wall and leaves a vault for the nuclei.
function meridian(mark: Landmark, crown: THREE.Vector3, temporal: boolean) {
  const [x, y, z, rim = 0] = mark;
  const edge = new V(x, y, z);
  const inside = crown.clone().sub(edge).setZ(0).normalize();
  function wall(px: number, py: number) {
    const cavity = 1 - (px / 0.436) ** 2 - ((py - 0.949) / 0.395) ** 2;
    const floor = temporal ? 0.138 * smoothstep(0.885 - py, 0, 0.265) : 0;
    return 0.014 + floor + 0.296 * sqrt(Math.max(0, cavity));
  }
  function medial(t: number, inset: number) {
    const p = edge.clone().lerp(crown, t).addScaledVector(inside, inset);
    return p.setZ(wall(p.x, p.y));
  }
  const foot = medial(0, 0.002 + rim * 0.111);
  const inner = edge.clone().lerp(foot, 0.56).addScaledVector(inside, -0.022 - 0.005 * rim);
  const outer = edge.clone().addScaledVector(inside, rim * 0.015 + 0.06);
  outer.z += 0.017 + 0.166 * rim;
  const arc = edge.clone().lerp(crown, 0.48);
  arc.z += 0.046 + 0.095 * rim;
  arc.z = Math.min(arc.z, Math.max(crown.z, z) + 0.012);
  const points = [
    medial(1, 0), medial(0.46, 0.035 * rim), foot, inner, edge.clone().addScaledVector(inside, -0.005 * (1 - rim)).setZ(z - 0.05 * (1 - rim)),
    outer, arc, crown,
  ];
  // Uniform cubic B-splines stay inside the control hull, including at
  // the abrupt turn from the deep fissure wall onto the lateral surface.
  return (t: number) => {
    const u = 7 * t;
    const i = Math.min(6, Math.floor(u));
    const f = u - i;
    const before = points[i - 1] ?? points[0].clone().multiplyScalar(2).sub(points[1]);
    const after = points[i + 2] ?? points[7].clone().multiplyScalar(2).sub(points[6]);
    return before.clone().multiplyScalar((1 - f) ** 3 / 6)
      .addScaledVector(points[i], (4 - 6 * f * f + 3 * f ** 3) / 6)
      .addScaledVector(points[i + 1], (1 + 3 * f + 3 * f * f - 3 * f ** 3) / 6)
      .addScaledVector(after, f ** 3 / 6);
  };
}

// Bend the folding field in anatomical space before adding the small
// transverse sulci. Temporal gyri run along the lateral fissure, the
// pre/postcentral gyri follow its ascending neighbour.
function folding(p: THREE.Vector3, id: Lobe, side: number) {
  const frequency = id === 'occipital_lobe' ? 1.54 : id === 'temporal_lobe' ? 1.31 : 1.32;
  const x = p.x * frequency;
  const y = (p.y - 1) * frequency + 1;
  const z = (p.z - 0.5) * frequency + 0.5;
  const u = x + 0.046 * sin(13 * y + 5 * x - 6 * z) + 0.022 * cos(21 * z + 14 * y + side) + 0.009 * sin(36 * x + 16 * y);
  const v = y + 0.041 * sin(12 * x - 7 * z + 5 * y) + 0.019 * sin(23 * x + 8 * y + 9 * z + side) + 0.008 * cos(32 * y - 23 * z);
  const w = z + 0.038 * sin(14 * y + 9 * x + side) + 0.019 * sin(20 * z - 17 * x + 5 * y);
  const along = id === 'temporal_lobe' ? v - 0.16 * u : u - 0.31 * v;
  const f = sin(20 * along + 9 * w + 0.6 * side)
    + 0.73 * sin(19 * v - 15 * w + 4 * u) + 0.69 * cos(20 * w + 13 * u + 7 * v)
    + 0.49 * cos(16 * v - 18 * u - 4 * w + side) + 0.21 * sin(32 * u + 27 * v - 13 * w);
  const broad = cos(10 * u - 6 * w) * sin(12 * v + 4 * u + side);
  const small = sin(39 * v + 18 * w) * cos(32 * u - 28 * w + side);
  const furrow = bell(f / 0.46);
  const roll = 1 - exp(-1.44 * abs(f));
  return {
    height: 0.054 * roll - 0.032 * furrow + 0.012 * broad + 0.004 * small - 0.016,
    shade: (0.31 + 0.71 * roll - 0.275 * furrow) * (1 + 0.066 * broad + 0.046 * small),
  };
}

// Relax the loft before folding, so a radially sampled contour has no
// preferred diagonal and a sharp turn at a landmark cannot form a cusp.
function relax(geometry: THREE.BufferGeometry, passes: number, attribute = 'position') {
  const index = geometry.getIndex()!.array;
  const points = geometry.getAttribute(attribute).array;
  const sum = new Float32Array(points.length);
  const degree = new Uint16Array(points.length / 3);
  for (const i of index) degree[i]++;
  for (let pass = 0; pass < passes; pass++) {
    sum.fill(0);
    for (let i = 0; i < index.length; i++) {
      const a = index[i] * 3;
      const b = index[i % 3 === 2 ? i - 2 : i + 1] * 3;
      sum[a] += points[b];
      sum[a + 1] += points[b + 1];
      sum[a + 2] += points[b + 2];
    }
    for (let i = 0; i < points.length; i++) points[i] = lerp(points[i], sum[i] / degree[Math.floor(i / 3)], 0.52);
  }
  if (attribute === 'position') geometry.computeVertexNormals();
}

function cortex(id: Lobe, side: number) {
  const { outline, crown, tone, rows, columns } = atlas[id];
  const curves = outline.map(point => meridian(point, new V(...crown), id === 'temporal_lobe'));
  const tissue = new Tissue();
  const color = new THREE.Color(tone);
  const blush = new THREE.Color(0xffc3a0);
  const latitudes: number[] = [];
  let contour: THREE.CatmullRomCurve3;
  tissue.loft(rows, t => Math.max(6, Math.round(columns * Math.min(1, 3.1 * t, 2.83 * (1 - t)))), (a, t) => {
    // Concentrate samples on the exposed convexity and the lips of the sulci.
    const latitude = t < 0.25 ? t * 1.6 : 0.4 + 0.8 * (t - 0.25);
    if (!a) contour = new THREE.CatmullRomCurve3(curves.map(c => c(latitude)), true, 'catmullrom', 0.46);
    const p = contour.getPointAt(a / tau);
    latitudes.push(latitude);
    tissue.vertex(p, color);
  });
  const geometry = tissue.geometry();
  relax(geometry, 8);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const pigment = geometry.getAttribute('color');
  const p = new V();
  const n = new V();
  const tint = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    const fold = folding(p, id, side);
    const exposure = smoothstep(latitudes[i], 0.28, 0.608);
    const fissure = smoothstep(p.z, 0.014, 0.115);
    const lip = smoothstep(latitudes[i], 0.53, 0.718);
    const lateral = smoothstep(p.z, 0.35, 0.625);
    const thickness = (0.18 + 0.82 * exposure) * fissure * lerp(1, 0.28 + 0.72 * lip, lateral);
    const wash = 0.075 + 0.072 * sin(13 * p.y + 7 * p.x + side) + 0.045 * cos(23 * p.z - 12 * p.x);
    const shade = lerp(0.27, 0.67, exposure) * lerp(1, 0.36 + 0.64 * lip, lateral) * lerp(0.56, 1, fissure) * lerp(0.84, fold.shade, thickness);
    tint.copy(color).lerp(blush, wash).multiplyScalar(shade);
    pigment.setXYZ(i, tint.r, tint.g, tint.b);
    p.addScaledVector(n, thickness * fold.height);
    position.setXYZ(i, p.x, p.y, side * p.z);
  }
  if (side < 0) {
    const index = geometry.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const first = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, first);
    }
  }
  relax(geometry, 3);
  relax(geometry, 2, 'color');
  return geometry;
}

function ovoid(tissue: Tissue, center: Point, radii: Point, tone: number, tilt = 0) {
  const tint = new THREE.Color(tone);
  tissue.loft(14, () => 22, (a, t) => {
    const r = sin(PI * t);
    const x = radii[0] * r * sin(a);
    const p = new V(x, -radii[1] * cos(PI * t) + tilt * x, radii[2] * r * cos(a));
    tissue.vertex(p.add(new V(...center)), tint.clone().multiplyScalar(0.78 + 0.25 * t + 0.055 * sin(5 * a + 3 * t)));
  });
}

// Fibre bundles have an elliptical cross-section, variable calibre and
// closed rounded ends. The binormal follows the width of the commissure.
function bundle(tissue: Tissue, path: Point[], radii: number[], width: number, tone: number, steps: number) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new V(...p)));
  const tint = new THREE.Color(tone);
  const axis = new V(0, 0, 1);
  const across = new V();
  const depth = new V();
  tissue.loft(steps, () => 16, (a, t) => {
    const index = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(index));
    const end = Math.max(0, 1 - 9 * Math.min(t, 1 - t));
    const radius = lerp(radii[i], radii[i + 1], index - i) * sqrt(1 - end ** 2);
    const tangent = curve.getTangent(t);
    across.crossVectors(axis, tangent).normalize();
    depth.crossVectors(tangent, across);
    const p = curve.getPoint(t).addScaledVector(across, radius * cos(a)).addScaledVector(depth, width * radius * sin(a));
    tissue.vertex(p, tint.clone().multiplyScalar(0.94 + 0.045 * sin(8 * a + 4 * t) + 0.034 * cos(61 * t)));
  });
}

function limbicCore() {
  const tissue = new Tissue();
  // Rostrum, genu, body and splenium of the corpus callosum.
  bundle(tissue, [[-0.124, 1.057, 0], [-0.232, 1.092, 0], [-0.237, 1.185, 0],
    [-0.114, 1.246, 0], [0.079, 1.248, 0], [0.236, 1.222, 0], [0.293, 1.16, 0], [0.27, 1.079, 0]],
    [0.018, 0.042, 0.057, 0.041, 0.037, 0.05, 0.063, 0.047], 1.95, 0xffdca4, 42);
  for (const s of [-1, 1]) {
    ovoid(tissue, [0.048, 1.006, 0.091 * s], [0.147, 0.094, 0.086], 0xd58463, 0.12);
    // Paired fornix columns, body, crura and fimbriae.
    bundle(tissue, [[-0.062, 0.91, 0.048 * s], [-0.125, 1.048, 0.046 * s], [-0.084, 1.136, 0.029 * s],
      [0.081, 1.159, 0.028 * s], [0.194, 1.119, 0.103 * s], [0.239, 1.013, 0.169 * s], [0.174, 0.923, 0.185 * s]],
      [0.016, 0.02, 0.022, 0.018, 0.016, 0.019, 0.014], 1.14, 0xf3bd76, 32);
    bundle(tissue, [[0.179, 1.067, 0.174 * s], [0.254, 0.995, 0.186 * s], [0.214, 0.899, 0.204 * s],
      [0.095, 0.846, 0.222 * s], [-0.019, 0.81, 0.215 * s], [-0.104, 0.823, 0.183 * s], [-0.113, 0.884, 0.16 * s]],
      [0.021, 0.032, 0.038, 0.042, 0.053, 0.056, 0.032], 0.92, 0xde8352, 36);
    // The fimbria runs along the concave margin of the hippocampal body.
    bundle(tissue, [[0.237, 0.984, 0.209 * s], [0.194, 0.925, 0.223 * s], [0.093, 0.881, 0.242 * s],
      [0.005, 0.86, 0.232 * s], [-0.055, 0.864, 0.216 * s]], [0.011, 0.015, 0.018, 0.014, 0.009], 1, 0xffcd87, 24);
    for (let j = 0; j < 3; j++) {
      ovoid(tissue, [-0.106 + j * 0.034, 0.819 - j * 0.008, (0.221 + 0.01 * j) * s],
        [0.023, 0.043, 0.023], 0xe99660, -0.34);
    }
    ovoid(tissue, [-0.196, 0.865, 0.183 * s], [0.065, 0.062, 0.054], 0xc15448, -0.38);
    ovoid(tissue, [-0.042, 0.908, 0.053 * s], [0.071, 0.058, 0.057], 0xca754e);
  }
  const geometry = tissue.geometry();
  relax(geometry, 2);
  return geometry;
}

function cerebellum() {
  const tissue = new Tissue();
  const salmon = new THREE.Color(0xc67566);
  const lip = new THREE.Color(0xf2ac84);
  for (const side of [-1, 0, 1]) {
    const vermis = !side;
    const rows = vermis ? 60 : 88;
    tissue.loft(rows, t => Math.round((vermis ? 24 : 72) * (0.32 + 0.68 * sin(PI * t))), (a, t) => {
      const h = -cos(PI * t);
      const r = sin(PI * t);
      const x = r * sin(a);
      const z = r * cos(a);
      const layer = t * (vermis ? 13 : 18) + r * (0.43 * sin(3 * a + 5 * t) + 0.27 * cos(5 * a - 6 * t));
      const crease = bell(sin(PI * layer) * 1.85);
      const cleft = bell((h + 0.13 + 0.13 * x) * 16) + bell((h - 0.53 + 0.12 * z) * 17);
      const ridge = 1 + 0.046 * cos(4 * a + 4 * t) * r - 0.044 * crease - 0.078 * cleft;
      const p = new V(
        (vermis ? 0.56 : 0.551) + (vermis ? 0.321 : 0.406) * x * ridge + 0.033 * h,
        (vermis ? 0.489 : 0.455) + (vermis ? 0.228 : 0.25) * h * ridge + 0.047 * x + 0.026 * z * z,
        0.252 * side + (vermis ? 0.15 : 0.313) * z * ridge * (1 - 0.13 * x),
      );
      const tint = salmon.clone().lerp(lip, 0.27 + 0.18 * h + 0.08 * sin(7 * a + 11 * t));
      tissue.vertex(p, tint.multiplyScalar((1 - 0.73 * crease) * (1 - 0.63 * cleft)));
    });
  }
  return tissue.geometry();
}

function brainstem() {
  const tissue = new Tissue();
  // Medulla rises obliquely from a flat cord section through the pontine
  // sulcus and the ventral bulge of the pons to the cerebral peduncles.
  const profile = new THREE.CatmullRomCurve3([
    new V(0.208, 0.009, 0.072), new V(0.198, 0.064, 0.077), new V(0.158, 0.19, 0.096),
    new V(0.102, 0.31, 0.127), new V(0.09, 0.352, 0.117), new V(0.053, 0.408, 0.181),
    new V(0.04, 0.507, 0.197), new V(0.053, 0.602, 0.169), new V(0.072, 0.644, 0.136),
    new V(0.089, 0.749, 0.149), new V(0.069, 0.897, 0.163),
  ]);
  const base = new THREE.Color(0xc98766);
  const light = new THREE.Color(0xffd699);
  tissue.loft(61, () => 38, (a, t) => {
    const row = Math.round(61 * t);
    const end = Math.min(row, 61 - row);
    const { x, y, z } = profile.getPointAt(THREE.MathUtils.clamp((row - 3) / 55, 0, 1));
    const pons = bell((y - 0.493) / 0.127);
    const fibres = sin(8 * a + y * 4) * (1 - pons) + pons * sin(173 * y + 3 * sin(a));
    const groove = bell(8 * cos(a)) * (1 - sin(a)) * 0.5;
    const lip = end === 0 ? 0 : end === 1 ? 0.76 : end === 2 ? 0.946 : 1;
    const r = lip * z * (1 + 0.025 * fibres - 0.093 * groove);
    const cut = (row < 3 ? -1 : 1) * (end < 2 ? 0.009 : end === 2 ? 0.007 : 0);
    const p = new V(x + r * sin(a), y + cut, r * cos(a) * (1.08 + 0.15 * pons));
    const tone = base.clone().lerp(light, 0.38 + 0.22 * fibres);
    tissue.vertex(p, tone.multiplyScalar((1 - 0.29 * groove) * (end < 2 ? 0.7 : 1)));
  });
  for (const s of [-1, 1]) {
    ovoid(tissue, [0.052, 0.29, s * 0.097], [0.052, 0.081, 0.038], 0xe7a97d, -0.42);
    bundle(tissue, [[-0.017, 0.584, s * 0.07], [-0.026, 0.717, s * 0.074], [0.008, 0.884, s * 0.115]],
      [0.062, 0.081, 0.095], 0.88, 0xf2bb88, 16);
  }
  return tissue.geometry();
}

// A deterministic, tileable pial microtexture. The branching vessels share
// their footprint with the raised normal and the wet roughness variation.
function piaMaps() {
  if (typeof document === 'undefined') return {};
  const size = 512;
  function canvas() {
    const surface = document.createElement('canvas');
    surface.width = surface.height = size;
    return surface.getContext('2d')!;
  }
  function texture(ctx: CanvasRenderingContext2D) {
    const map = new THREE.CanvasTexture(ctx.canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return map;
  }
  let seed = 513;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pigment = canvas();
  const normals = canvas();
  const roughness = canvas();
  const height = new Float32Array(size * size);
  function branch(x: number, y: number, angle: number, width: number, length: number) {
    for (let i = 0; i < 12; i++) {
      angle += (random() - 0.5) * 0.59;
      const dx = length * cos(angle) / 12;
      const dy = length * sin(angle) / 12;
      pigment.lineWidth = width * (1 - i * 0.065);
      pigment.beginPath();
      for (const sx of [-size, 0, size]) {
        for (const sy of [-size, 0, size]) {
          pigment.moveTo(x + sx, y + sy);
          pigment.lineTo(x + sx + dx, y + sy + dy);
        }
      }
      pigment.stroke();
      x += dx;
      y += dy;
      if (width > 0.72 && i % 4 === 2) branch(x, y, angle + (random() > 0.5 ? 0.8 : -0.8), width * 0.54, length * 0.49);
    }
  }
  pigment.strokeStyle = 'rgba(139,35,37,0.58)';
  pigment.lineCap = 'round';
  for (let i = 0; i < 11; i++) branch(random() * size, random() * size, random() * tau, 1.5 + random(), 140 + 150 * random());
  const color = pigment.getImageData(0, 0, size, size);
  const normal = normals.createImageData(size, size);
  const rough = roughness.createImageData(size, size);
  for (let i = 0; i < height.length; i++) {
    const x = tau * (i % size) / size;
    const y = tau * Math.floor(i / size) / size;
    const vein = color.data[4 * i + 3] / 255;
    const grain = random() - 0.5;
    const mottling = sin(7 * x + 3 * sin(6 * y)) * cos(5 * y - 3 * x) + 0.4 * sin(13 * y + 17 * x);
    const fibres = sin(43 * x + 13 * y + 6 * mottling) * cos(39 * y + 3 * sin(13 * x));
    height[i] = 38 * vein + 14 * grain + 12 * fibres + 12 * mottling;
    const tint = 242 + 8 * mottling + 8 * grain;
    color.data.set([tint - 52 * vein, tint - 179 * vein, tint - 153 * vein, 255], 4 * i);
    rough.data.set([255, 210 - 60 * vein + 23 * mottling + 17 * grain, 255, 255], 4 * i);
  }
  const at = (x: number, y: number) => height[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      normal.data.set([128 + at(x - 1, y) - at(x + 1, y), 128 + at(x, y + 1) - at(x, y - 1), 255, 255], 4 * (y * size + x));
    }
  }
  pigment.putImageData(color, 0, 0);
  normals.putImageData(normal, 0, 0);
  roughness.putImageData(rough, 0, 0);
  return { map: texture(pigment), roughnessMap: texture(roughness), normalMap: texture(normals) };
}

// Choose a vertex on the lateral surface, even when a sulcus runs through
// the requested landmark. This keeps callouts attached under magnification.
function landmark(geometry: THREE.BufferGeometry, target: Point) {
  const position = geometry.getAttribute('position');
  const anchor = new V();
  const point = new V();
  const guide = new V(...target);
  let best = Infinity;
  for (let i = 0; i < position.count; i++) {
    const distance = point.fromBufferAttribute(position, i).distanceToSquared(guide);
    if (distance < best) {
      best = distance;
      anchor.copy(point);
    }
  }
  return anchor;
}

export function createPureAstraBrain(): ProceduralBrainRig {
  const root = new THREE.Group();
  root.name = 'Procedural brain';
  const parts: BrainPartHandle[] = [];
  const partTriangles: Record<BrainPartId, number> = {
    frontal_lobe: 0, parietal_lobe: 0, temporal_lobe: 0, occipital_lobe: 0,
    cerebellum: 0, brainstem: 0, limbic_core: 0,
  };
  let triangleCount = 0;
  const maps = piaMaps();
  const surfaces = new Map<BrainPartId, THREE.MeshPhysicalMaterial>();
  function add(id: BrainPartId, geometries: THREE.BufferGeometry[], offset: Point, target: Point) {
    const meshGroup = new THREE.Group();
    meshGroup.name = meshGroup.userData.partId = id;
    const material = new THREE.MeshPhysicalMaterial({
      color: id.endsWith('_lobe') ? 0xffffff : 0xcab7b6,
      ...maps, vertexColors: true, envMapIntensity: 0.27, roughness: 0.55, clearcoat: 0.11, clearcoatRoughness: 0.39,
      normalScale: new THREE.Vector2(0.37, 0.37),
    });
    surfaces.set(id, material);
    for (const geometry of geometries) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = id;
      mesh.userData.partId = id;
      mesh.castShadow = mesh.receiveShadow = true;
      meshGroup.add(mesh);
      partTriangles[id] += geometry.getIndex()!.count / 3;
    }
    triangleCount += partTriangles[id];
    root.add(meshGroup);
    parts.push({ id, meshGroup, basePosition: new V(), explodeOffset: new V(...offset), anchorLocal: landmark(geometries[0], target) });
  }
  function lobes(id: Lobe, offset: Point) {
    const [x, y, z] = atlas[id].crown;
    add(id, [cortex(id, 1), cortex(id, -1)], offset, [x, y, z + 0.08]);
  }
  lobes('frontal_lobe', [-0.315, 0.175, 0]);
  lobes('parietal_lobe', [0.21, 0.318, -0.214]);
  lobes('temporal_lobe', [-0.764, -0.435, -0.075]);
  lobes('occipital_lobe', [0.317, 0.016, 0]);
  add('cerebellum', [cerebellum()], [0.366, -0.241, 0], [0.585, 0.438, 0.593]);
  add('brainstem', [brainstem()], [0.091, -0.25, -0.086], [0.012, 0.433, 0.268]);
  add('limbic_core', [limbicCore()], [0.137, -0.013, -0.027], [0.069, 1.007, 0.195]);

  const bounds = new THREE.Box3().setFromObject(root, true);
  const origin = bounds.getCenter(new V());
  origin.y = bounds.min.y;
  const scale = 1.8 / (bounds.max.y - bounds.min.y);
  const pivot = new V(0, 0.966, 0);
  const transform = new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(pivot.clone().multiplyScalar(-scale));
  root.traverse(node => {
    if (node instanceof THREE.Mesh) node.geometry.applyMatrix4(transform);
  });
  for (const part of parts) {
    part.basePosition.copy(pivot).sub(origin).multiplyScalar(scale);
    part.meshGroup.position.copy(part.basePosition);
    part.anchorLocal.sub(pivot).multiplyScalar(scale);
  }
  // Store the original lateral anchor next to its hemisphere. The host
  // may add other children to a part group after the rig is constructed.
  const pairs = parts.filter(part => part.id.endsWith('_lobe')).map(part => ({
    left: part.meshGroup.children[0], right: part.meshGroup.children[1],
    anchor: part.anchorLocal, restZ: part.anchorLocal.z,
  }));

  function setExplode(t: number) {
    const eased = smoothstep(t, 0, 1);
    for (const part of parts) {
      part.meshGroup.position.copy(part.basePosition).addScaledVector(part.explodeOffset, eased);
    }
    const spread = 0.092 * eased;
    for (const pair of pairs) {
      pair.left.position.z = spread;
      pair.right.position.z = -spread;
      pair.anchor.z = pair.restZ + spread;
    }
  }

  let selected: BrainPartId | undefined;
  let shimmer = 0;
  function emissive(id: BrainPartId, material: THREE.MeshPhysicalMaterial) {
    const glow = id === 'limbic_core' ? shimmer : 0;
    const active = id === selected;
    material.emissive.setHex(active || glow ? 0xff8048 : 0);
    material.emissiveIntensity = active || glow ? (active ? 0.235 : 0) + glow : 1;
  }

  function setPulse(timeSec: number, enabled: boolean, explodeT: number) {
    const phase = tau * 0.29 * timeSec;
    const gain = enabled ? 1 - smoothstep(explodeT, 0, 1) : 0;
    shimmer = gain * (0.048 + 0.035 * sin(phase * 2 - 0.4) + 0.011 * sin(phase * 5));
    emissive('limbic_core', surfaces.get('limbic_core')!);
    for (const part of parts) {
      const wave = gain * (sin(phase - part.anchorLocal.x * 0.62) + 0.19 * sin(phase * 2.0));
      const amount = part.id === 'brainstem' ? 0 : part.id === 'limbic_core' ? 0.013 : 0.005;
      part.meshGroup.scale.set(1 + amount * wave, 1 + 0.76 * amount * wave, 1 + 1.21 * amount * wave);
    }
  }

  function setHighlight(selectedId: string | null) {
    selected = parts.find(part => part.id === selectedId)?.id;
    for (const [id, material] of surfaces) {
      const ghost = selected !== undefined && id !== selected;
      if (material.transparent !== ghost) material.needsUpdate = true;
      material.transparent = ghost;
      material.opacity = ghost ? 0.16 : 1;
      material.depthWrite = !ghost;
      emissive(id, material);
    }
  }

  root.updateMatrixWorld(true);
  return { root, parts, triangleCount, partTriangles, setExplode, setPulse, setHighlight };
}
