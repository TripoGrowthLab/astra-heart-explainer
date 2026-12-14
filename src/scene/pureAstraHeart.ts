import * as THREE from 'three';

export interface HeartPartHandle {
  id: 'aortic_arch' | 'pulmonary_trunk' | 'vena_cava' | 'left_ventricle' | 'right_ventricle' | 'atria' | 'coronary_vessels';
  meshGroup: THREE.Group;
  basePosition: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  anchorLocal: THREE.Vector3;
}

export interface ProceduralHeartRig {
  root: THREE.Group;
  parts: HeartPartHandle[];
  triangleCount: number;
  setExplode: (t: number) => void;
  setPulse: (timeSec: number, enabled: boolean, explodeT: number) => void;
  setHighlight: (selectedId: string | null) => void;
}

type Point = [number, number, number];
type PartId = HeartPartHandle['id'];
const V = THREE.Vector3;
const tau = Math.PI * 2;
const { sin, cos, exp, PI } = Math;
const { lerp, smoothstep } = THREE.MathUtils;
const bell = (x: number) => exp(-x * x);

// Each part is one indexed mesh. UVs follow the local fibres or vessel axis.
class Tissue {
  positions: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  indices: number[] = [];

  vertex(p: THREE.Vector3, color: THREE.Color, u: number, v: number) {
    this.positions.push(p.x, p.y, p.z);
    this.colors.push(color.r, color.g, color.b);
    this.uv.push(u, v);
  }

  private seams: [number, number][] = [];

  private coincident(a: number, b: number) {
    const p = this.positions;
    return Math.abs(p[3 * a]! - p[3 * b]!) + Math.abs(p[3 * a + 1]! - p[3 * b + 1]!)
      + Math.abs(p[3 * a + 2]! - p[3 * b + 2]!) < 1e-8;
  }

  // A grid progresses around the perimeter, then from inferior to superior.
  grid(cols: number, rows: number, sample: (u: number, v: number) => void, reverse = false) {
    let previous: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const row: number[] = [];
      for (let i = 0; i <= cols; i++) {
        const index = this.positions.length / 3;
        sample(i / cols, j / rows);
        // Collapse poles into fans instead of emitting zero-area triangles.
        if (i && this.coincident(row[i - 1]!, index)) {
          this.positions.length -= 3;
          this.colors.length -= 3;
          this.uv.length -= 2;
          row.push(row[i - 1]!);
        } else {
          row.push(index);
          if (i === cols && this.coincident(row[0]!, index)) this.seams.push([row[0]!, index]);
        }
        if (!i || !j) continue;
        const a = previous[i - 1]!;
        const b = previous[i]!;
        const c = row[i - 1]!;
        const d = row[i]!;
        if (a !== b) this.indices.push(a, reverse ? c : b, reverse ? b : c);
        if (c !== d) this.indices.push(b, reverse ? c : d, reverse ? d : c);
      }
      previous = row;
    }
  }

  geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const normals = geo.getAttribute('normal');
    for (const [a, b] of this.seams) {
      const n = new V().fromBufferAttribute(normals, a).add(new V().fromBufferAttribute(normals, b)).normalize();
      normals.setXYZ(a, n.x, n.y, n.z);
      normals.setXYZ(b, n.x, n.y, n.z);
    }
    return geo;
  }
}

// Periodic striations under a thin wet epicardial coat. No DOM or random seed.
function fibreMap() {
  const size = 256;
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) * tau / size;
    const y = Math.floor(i / size) * tau / size;
    const f = x + 0.13 * sin(y + 2 * x) + 0.04 * sin(4 * y - 3 * x);
    const grain = sin(i * 127.1 + sin(i) * 83);
    const fibres = sin(21 * f + sin(6 * y)) + 0.58 * sin(53 * f - 3 * y);
    const mottling = sin(7 * x + 2 * y + 2 * sin(5 * y));
    const shade = 199 + 16 * fibres + 17 * mottling + 10 * grain;
    bytes[4 * i] = shade;
    bytes[4 * i + 1] = shade - 6 + 8 * mottling;
    bytes[4 * i + 2] = shade - 8 + 8 * grain;
    bytes[4 * i + 3] = 255;
  }
  const map = new THREE.DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function materialFor(id: PartId, bumpMap: THREE.Texture) {
  const muscle = id.endsWith('ventricle') || id === 'atria';
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: muscle ? 0.49 : 0.39, clearcoat: 0.2,
    clearcoatRoughness: 0.34, map: muscle ? bumpMap : null, bumpMap, bumpScale: muscle ? 0.008 : 0.002,
  });
  // Use the view-space normal so the selection follows the orbit camera.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
       totalEmissiveRadiance *= 0.09 + 1.65 * edge * edge;`,
    );
  };
  return material;
}

// The two free walls share the same oblique rings, sulci and septal boundary.
// Longitude zero faces the observer. Only LV muscle reaches the true apex.
const apex = 0.126;
const base = 0.662;
const avLatitude = (a: number) => base + 0.024 * sin(3 * a) + 0.013 * cos(6 * a);

function meridians(v: number) {
  const join = Math.sqrt(smoothstep(v, apex, 0.27));
  return {
    front: lerp(-1.35, 0.65 - 1.02 * v + 0.07 * sin(9 * v), join),
    back: lerp(-1.35, -3.76 + 0.59 * v, join),
  };
}

function wall(angle: number, v: number, lift = 0) {
  const h = 0.5 - 0.5 * cos(PI * v);
  const s = sin(PI * v);
  const { front, back } = meridians(v);
  const groove = bell(16 * sin((angle - front) / 2)) + bell(15 * sin((angle - back) / 2));
  const av = bell(32 * (v - avLatitude(angle)));
  const twist = angle + v * 1.9;
  const fold = 0.009 * sin(8 * twist + sin(13 * v)) + 0.005 * cos(17 * twist - 5 * v) + 0.002 * sin(34 * twist + sin(27 * v));
  const relief = fold - 0.032 * groove * smoothstep(v, apex, 0.32) - 0.039 * av;
  const rx = s * (0.486 + 0.118 * h + relief + 0.025 * cos(3 * angle + v));
  const rz = s * (0.386 + 0.07 * h + relief - 0.025 * sin(2 * angle + v));
  return new V(
    0.397 * (1 - h) ** 2.8 - 0.048 + (rx + lift * s) * sin(angle),
    1.076 * h + 0.068 * s * sin(angle - 0.46) - lift * cos(PI * v),
    0.148 * (1 - h) - 0.026 + (rz + lift * s) * cos(angle),
  );
}

function ventricle(right: boolean) {
  const tissue = new Tissue();
  const crimson = new THREE.Color(right ? 0xb14345 : 0xb5393e);
  const blush = new THREE.Color(0xeb7861);
  const septum = new THREE.Color(0x762831);
  const rows = 72;
  tissue.grid(right ? 72 : 82, rows, (u, t) => {
    const v = lerp(apex, 1, t);
    const { front, back } = meridians(v);
    const a = right ? lerp(back, front, u) : lerp(front, back + tau, u);
    const phase = a + 1.9 * v;
    const tone = 0.132 + 0.09 * sin(8 * phase + sin(v * 13)) + 0.05 * cos(20 * phase)
      + 0.06 * sin(37 * phase + 3 * sin(9 * v)) + 0.034 * cos(91 * v + 14 * a);
    const shade = 1 - 0.45 * bell(31 * (v - avLatitude(a))) - 0.39 * bell(32 * Math.min(u, 1 - u))
      - 0.26 * smoothstep(v, 0.64, 0.81);
    tissue.vertex(wall(a, v), crimson.clone().lerp(blush, tone).multiplyScalar(shade), phase * 0.54, v * 2);
  });
  if (!right) {
    tissue.grid(82, 15, (u, t) => {
      const v = t * apex;
      const a = -1.35 + tau * u;
      tissue.vertex(wall(a, v), crimson, (a + 1.9 * v) * 0.54, v * 2);
    });
  }
  tissue.grid(18, rows, (u, t) => {
    const v = lerp(apex, 1, t);
    const { front, back } = meridians(v);
    const p = wall(front, v).lerp(wall(back, v), u);
    const arc = sin(PI * u) * sin(t * PI);
    p.x -= arc * (0.094 + (right ? 0.004 : 0));
    tissue.vertex(p, septum.clone().lerp(crimson, 0.43 * arc + 0.08 * sin(44 * u + 13 * v)), u, t);
  }, !right);
  return tissue;
}

// Sweep an artery along a rotation-minimizing frame. Large cut ends turn
// through a rounded annulus into a shaded lumen, small twigs taper to a point.
function vessel(tissue: Tissue, points: THREE.Vector3[], radius: number, color: number,
                endScale = 1, cut = true) {
  const curve = new THREE.CatmullRomCurve3(points);
  const length = curve.getLength();
  const steps = Math.max(12, Math.ceil(length * (cut ? 44 : 64)));
  const sides = cut ? 32 : radius > 0.012 ? 12 : 7;
  const frame = curve.computeFrenetFrames(steps, false);
  const tint = new THREE.Color(color);
  const lip = new THREE.Color(0xffb394);
  const ring = (u: number, i: number, scale: number, shift: number, c: THREE.Color) => {
    const t = i / steps;
    const phi = tau * u;
    const ripple = !cut && radius > 0.025
      ? 0.18 * sin(34 * t + phi) + 0.12 * cos(56 * t - 3 * phi) + 0.1 * sin(91 * t + 2 * phi)
      : 0.025 * sin(phi * 3 + 5 * t);
    const r = radius * lerp(1, endScale, t) * scale * (1 + ripple);
    const pos = curve.getPointAt(t)
      .addScaledVector(frame.normals[i]!, r * cos(phi))
      .addScaledVector(frame.binormals[i]!, r * sin(phi) * 0.96)
      .addScaledVector(frame.tangents[i]!, shift * radius);
    tissue.vertex(pos, c, u, (length * t + shift * radius) * 2);
  };
  tissue.grid(sides, steps, (u, t) => {
    const tintAt = tint.clone().multiplyScalar(0.94 + 0.062 * sin(t * 17 + tau * 4 * u) + 0.04 * cos(t * 28));
    ring(u, Math.round(t * steps), 1, 0, tintAt);
  });
  if (cut) {
    const profile: [number, number, THREE.Color][] = [
      [1, 0, tint], [0.975, 0.042, tint.clone().lerp(lip, 0.25)],
      [0.845, 0.046, tint.clone().lerp(lip, 0.55)], [0.786, 0.01, tint],
      [0.78, -0.23, tint.clone().multiplyScalar(0.26)],
      [0.76, -0.97, tint.clone().multiplyScalar(0.04)], [0, -0.99, new THREE.Color(0x190a12)],
    ];
    // Both ostia are visible when detached. Reverse winding at the root.
    for (const root of [false, true]) {
      tissue.grid(sides, profile.length - 1, (u, t) => {
        const [r, shift, shade] = profile[Math.round(t * (profile.length - 1))]!;
        ring(u, root ? 0 : steps, r, root ? -shift : shift, shade);
      }, root);
    }
  } else {
    const cap = tint.clone().multiplyScalar(0.52);
    tissue.grid(sides, 1, (u, t) => ring(u, 0, t, 0, cap));
    tissue.grid(sides, 1, (u, t) => ring(u, steps, 1 - t, 0, cap));
  }
}

function greatVessels(aorta: Tissue, pulmonary: Tissue, cava: Tissue, atria: Tissue) {
  function pipe(target: Tissue, color: number, r: number, path: Point[], taper = 1) {
    vessel(target, path.map(p => new V(...p)), r, color, taper);
  }
  const red = 0xd94736;
  const blue = 0x547eb1;
  const purple = 0x495e94;
  // Ascending root, transverse arch and proximal descending thoracic aorta.
  pipe(aorta, red, 0.129, [[-0.044, 0.85, 0.015], [-0.105, 1.09, 0.094],
    [-0.133, 1.335, 0.07], [-0.061, 1.478, 0.018], [0.104, 1.508, -0.095],
    [0.238, 1.416, -0.216], [0.264, 1.21, -0.289], [0.221, 0.83, -0.372]], 0.86);
  pipe(aorta, red, 0.064, [[-0.085, 1.451, 0.035], [-0.122, 1.607, 0.05], [-0.202, 1.755, 0.12]], 0.85);
  pipe(aorta, red, 0.049, [[0.035, 1.485, -0.038], [0.034, 1.636, -0.028], [0.061, 1.817, 0.022]], 0.87);
  pipe(aorta, red, 0.053, [[0.147, 1.465, -0.155], [0.199, 1.609, -0.156], [0.289, 1.733, -0.13]], 0.88);

  // The pulmonary trunk crosses in front of the aorta. Its right branch
  // passes behind both the ascending aorta and superior vena cava.
  pipe(pulmonary, blue, 0.131, [[-0.139, 0.76, 0.239], [-0.068, 0.956, 0.295],
    [0.081, 1.119, 0.248], [0.168, 1.232, 0.098], [0.338, 1.266, -0.024],
    [0.498, 1.282, -0.076], [0.606, 1.308, -0.039]], 0.68);
  pipe(pulmonary, blue, 0.094, [[0.164, 1.222, 0.092], [0.063, 1.252, -0.097],
    [-0.187, 1.235, -0.206], [-0.425, 1.218, -0.281], [-0.638, 1.225, -0.299]], 0.84);
  pipe(cava, purple, 0.108, [[-0.358, 1.025, -0.095], [-0.419, 1.183, -0.101],
    [-0.424, 1.414, -0.084], [-0.451, 1.558, -0.051]], 0.91);
  pipe(cava, purple, 0.112, [[-0.354, 0.872, -0.142], [-0.384, 0.735, -0.229],
    [-0.326, 0.518, -0.317], [-0.306, 0.38, -0.361]], 0.88);
  for (const side of [-1, 1]) {
    for (const upper of [0, 1]) {
      const y = 0.891 + upper * 0.162;
      pipe(atria, 0xb8464c, 0.069, [[0.076 + side * 0.113, y, -0.266],
        [side * 0.371, y + 0.017, -0.345], [side * (0.566 + 0.045 * upper), y + 0.046, -0.395 + 0.035 * upper]], 0.86);
    }
  }
}

function atrialMuscle() {
  const tissue = new Tissue();
  function lobe(center: Point, radii: Point, color: number, ear: number) {
    const warm = new THREE.Color(0xeb8775);
    tissue.grid(52, 30, (u, v) => {
      const a = tau * u;
      const b = PI * (v - 0.5);
      const x = cos(b) * sin(a);
      const y = sin(b);
      const z = cos(b) * cos(a);
      const wrinkle = sin(13 * x + 3 * y) * cos(8 * z - 2 * x) + 0.4 * cos(25 * x - 7 * y);
      const r = 1 + (ear ? 0.054 : 0.032) * wrinkle + 0.04 * sin(5 * y + 3 * x);
      const p = new V(
        x * radii[0] * r,
        y * radii[1] * r * (1 + ear * 0.43 * x) - ear * 0.04 * x - 0.022 * x * x,
        z * radii[2] * r - ear * 0.115 * x + 0.035 * y,
      );
      p.add(new V(...center));
      const tint = new THREE.Color(color).lerp(warm, 0.105 + 0.067 * wrinkle);
      tissue.vertex(p, tint.multiplyScalar(0.89 + 0.17 * y), u * 2, v);
    });
  }
  lobe([-0.349, 0.972, -0.036], [0.236, 0.252, 0.274], 0x893c58, 0);
  lobe([0.095, 0.964, -0.206], [0.349, 0.231, 0.246], 0xa63d49, 0);
  lobe([-0.344, 1.045, 0.193], [0.199, 0.14, 0.126], 0xa24151, -1);
  lobe([0.327, 1.029, 0.13], [0.163, 0.142, 0.148], 0xb94b4a, 1);
  return tissue;
}

// Paths are in epicardial coordinates so even fine diagonal branches stay
// attached when the heart twists. Arteries and accompanying veins diverge.
function coronaryTree() {
  const tissue = new Tissue();
  const artery = 0xd63220;
  const vein = 0x4a598b;
  const fat = 0xd98950;
  type Track = (t: number) => [longitude: number, latitude: number];
  function trace(track: Track, color: number, r: number, taper: number, height = 0.6) {
    const samples = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      const [a, v] = track(t);
      return wall(a, v, r * lerp(1, taper, t) * height);
    });
    vessel(tissue, samples, r, color, taper, false);
  }
  function descendants(track: Track, count: number, side: number, color: number, radius: number) {
    for (let i = 0; i < count; i++) {
      const start = 0.09 + (i + 0.08 * sin(11 * i)) * 0.72 / count;
      const [a, v] = track(start);
      const span = (0.48 + 0.19 * cos(i * 5 + side)) * side;
      const drop = (0.15 + 0.043 * sin(i * 7 + side)) * (1 - start * 0.62);
      const diagonal: Track = t => [
        a + span * t + 0.037 * sin(10 * t + i) * t,
        v - drop * t + 0.012 * sin(7 * t) * t,
      ];
      trace(diagonal, color, radius * (1 - 0.42 * start), 0.065);
      const [ax, vx] = diagonal(0.43);
      trace(t => [ax + span * 0.21 * t, vx - drop * 0.62 * t], color, radius * 0.48, 0.045);
    }
  }

  const lad: Track = t => {
    const v = base - 0.492 * t;
    return [meridians(Math.max(v, 0.27)).front + 0.035 * sin(16 * t) - 0.19 * smoothstep(t, 0.74, 1), v];
  };
  const posterior: Track = t => {
    const v = base - 0.478 * t;
    return [meridians(Math.max(v, 0.27)).back + 0.032 * sin(19 * t), v];
  };
  const right: Track = t => {
    const a = -0.152 - t * 3.255;
    return [a, avLatitude(a) + 0.063 * bell(t / 0.149)];
  };
  const circumflex: Track = t => {
    const a = meridians(base).front + t * 2.98;
    return [a, avLatitude(a) + 0.006 * sin(17 * t)];
  };
  // Short stems leave the two aortic sinuses behind the pulmonary root.
  vessel(tissue, [new V(-0.15, 0.991, 0.133), new V(-0.195, 0.956, 0.212),
    wall(...right(0), 0.028)], 0.022, artery, 0.83, false);
  vessel(tissue, [new V(0.006, 1.003, 0.107), new V(0.052, 0.941, 0.212),
    wall(...lad(0), 0.028)], 0.021, artery, 0.89, false);
  for (const track of [lad, posterior, right, circumflex]) {
    const av = track === right || track === circumflex;
    const companion: Track = t => {
      const [a, v] = track(t);
      return av ? [a + 0.029 * sin(9 * t), v - 0.02 - 0.008 * sin(13 * t)] : [a + 0.081 + 0.028 * sin(t * 18), v];
    };
    trace(track, fat, av ? 0.033 : 0.029, av ? 0.52 : 0.09, 0.01);
    trace(companion, vein, 0.0135, av ? 0.54 : 0.1, 0.78);
    trace(track, artery, 0.018, av ? 0.59 : 0.12, 1.55);
    if (av) {
      for (let i = 0; i < 5; i++) {
        const [a, v] = track(0.215 + i * 0.148);
        const drift = track === right ? 0.39 : -0.24;
        const margin: Track = t => [a + drift * t + 0.036 * sin(12 * t), v - (0.236 + 0.075 * cos(i * 3)) * t];
        trace(margin, i % 2 ? vein : artery, 0.0095, 0.08);
        const [ax, vx] = margin(0.39);
        trace(t => [ax - drift * t * 0.53, vx - 0.143 * t], i % 2 ? vein : artery, 0.0048, 0.06);
      }
    } else {
      descendants(track, 5, 1, artery, 0.011);
      descendants(companion, 4, -1, vein, 0.009);
    }
  }
  return tissue;
}

export function createPureAstraHeart(): ProceduralHeartRig {
  const root = new THREE.Group();
  root.name = 'Procedural heart';
  const aorta = new Tissue();
  const pulmonary = new Tissue();
  const cava = new Tissue();
  const atria = atrialMuscle();
  greatVessels(aorta, pulmonary, cava, atria);
  const bump = fibreMap();
  const parts: HeartPartHandle[] = [];
  const surfaces = new Map<PartId, THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>>();
  let triangleCount = 0;

  function add(id: PartId, tissue: Tissue, offset: Point, anchor: Point) {
    const meshGroup = new THREE.Group();
    meshGroup.name = id;
    meshGroup.userData.partId = id;
    const material = materialFor(id, bump);
    const geo = tissue.geometry();
    const mesh = new THREE.Mesh(geo, material);
    surfaces.set(id, mesh);
    mesh.name = id;
    mesh.userData.partId = id;
    mesh.castShadow = mesh.receiveShadow = true;
    triangleCount += (geo.index?.count ?? geo.getAttribute('position').count) / 3;
    meshGroup.add(mesh);
    root.add(meshGroup);
    parts.push({ id, meshGroup, basePosition: new V(), explodeOffset: new V(...offset), anchorLocal: new V(...anchor) });
  }

  add('aortic_arch', aorta, [-0.27, 0.765, -0.09], [-0.046, 1.547, 0.119]);
  add('pulmonary_trunk', pulmonary, [0.844, 0.483, 0.33], [0.146, 1.19, 0.277]);
  add('vena_cava', cava, [-0.807, 0.825, -0.22], [-0.416, 1.358, 0.017]);
  add('left_ventricle', ventricle(false), [0.788, 0.015, -0.07], wall(1.01, 0.421).toArray());
  add('right_ventricle', ventricle(true), [-0.856, 0.009, -0.042], wall(-0.812, 0.482).toArray());
  add('atria', atria, [0.016, 0.273, -0.835], [-0.363, 1.05, 0.318]);
  add('coronary_vessels', coronaryTree(), [0.025, 0.033, 0.977], wall(meridians(0.47).front, 0.47, 0.023).toArray());

  // Normalize once in geometry space. The root remains free for the host
  // and every handle's position, offset and anchor use display units.
  const bounds = new THREE.Box3().setFromObject(root, true);
  const origin = bounds.getCenter(new V());
  origin.y = bounds.min.y;
  const scale = 1.8 / (bounds.max.y - bounds.min.y);
  const pivot = new V(0, 0.82, 0);
  const geometryTransform = new THREE.Matrix4().makeScale(scale, scale, scale)
    .setPosition(pivot.clone().multiplyScalar(-scale));
  for (const mesh of surfaces.values()) mesh.geometry.applyMatrix4(geometryTransform);
  for (const part of parts) {
    part.basePosition.copy(pivot).sub(origin).multiplyScalar(scale);
    part.meshGroup.position.copy(part.basePosition);
    part.anchorLocal.sub(pivot).multiplyScalar(scale);
  }

  function setExplode(t: number) {
    const eased = smoothstep(t, 0, 1);
    for (const part of parts) part.meshGroup.position.copy(part.basePosition).addScaledVector(part.explodeOffset, eased);
  }

  function setPulse(timeSec: number, enabled: boolean, explodeT: number) {
    // Periodic pulses at 72 bpm. Atrial contraction precedes systole.
    const phase = timeSec * 1.2;
    const gain = enabled ? 1 - smoothstep(explodeT, 0, 0.8) : 0;
    const beat = gain * (bell(sin(PI * (phase - 0.26)) / 0.4) + 0.21 * bell(sin(PI * (phase - 0.49)) / 0.22));
    const atrialKick = gain * bell(sin(PI * (phase - 0.055)) / 0.27);
    for (const { id, meshGroup } of parts) {
      const moving = id.endsWith('ventricle') || id === 'coronary_vessels';
      const squeeze = moving ? beat : id === 'atria' ? 0.53 * atrialKick - 0.21 * beat : -0.34 * beat;
      meshGroup.scale.set(1 - 0.052 * squeeze, 1 - 0.033 * squeeze, 1 - 0.061 * squeeze);
      meshGroup.rotation.y = moving ? beat * 0.036 : 0;
    }
  }

  function setHighlight(selectedId: string | null) {
    const active = parts.some(part => part.id === selectedId);
    for (const [id, mesh] of surfaces) {
      const { material } = mesh;
      const selected = selectedId === id;
      const dim = active && !selected;
      if (material.transparent !== dim) material.needsUpdate = true;
      material.transparent = dim;
      material.opacity = dim ? 0.22 : 1;
      material.depthWrite = !dim;
      material.emissive.setHex(selected ? 0xff8844 : 0);
      material.emissiveIntensity = selected ? 0.44 : 1;
    }
  }

  root.updateMatrixWorld(true);
  return { root, parts, triangleCount, setExplode, setPulse, setHighlight };
}
