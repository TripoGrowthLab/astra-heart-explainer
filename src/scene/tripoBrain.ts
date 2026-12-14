import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { BrainPartHandle, BrainPartId, ProceduralBrainRig } from "./pureAstraBrain";

export interface TripoBrainRig extends ProceduralBrainRig {
  rawPartCount: number;
}

const PART_IDS: BrainPartId[] = [
  "frontal_lobe",
  "parietal_lobe",
  "temporal_lobe",
  "occipital_lobe",
  "cerebellum",
  "brainstem",
  "limbic_core",
];

// Curated explosion vectors in normalized display space (Y-up, height = 1.8, left hemisphere facing +Z, frontal = -X)
const GROUP_EXPLODE_VECTORS: Record<BrainPartId, [number, number, number]> = {
  frontal_lobe: [-0.34, 0.14, 0.0],
  parietal_lobe: [0.10, 0.28, 0.0],
  temporal_lobe: [-0.14, -0.22, 0.0],
  occipital_lobe: [0.36, 0.10, 0.0],
  cerebellum: [0.34, -0.20, 0.0],
  brainstem: [-0.04, -0.24, 0.0],
  limbic_core: [0.02, 0.02, 0.06],
};

interface MaterialBackup {
  mat: THREE.MeshStandardMaterial;
  origOpacity: number;
  origTransparent: boolean;
  origDepthWrite: boolean;
  origEmissive: THREE.Color;
  origEmissiveIntensity: number;
}

interface HemiMotion {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  lateralOffsetZ: number;
}

const TARGET_HEIGHT = 1.8;
// Raw brain-v1 has anterior=-Z, posterior=+Z, left=-X, right=+X.
// Rotating +PI/2 around Y maps anterior -> -X, posterior -> +X, left -> +Z (textbook left-lateral hero view).
const MODEL_YAW_RAD = Math.PI / 2;

function countMeshTriangles(obj: THREE.Object3D): number {
  let tris = 0;
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const geo = child.geometry;
      if (geo.index) tris += geo.index.count / 3;
      else if (geo.attributes.position) tris += geo.attributes.position.count / 3;
    }
  });
  return Math.round(tris);
}

function loadGltf(loader: GLTFLoader, url: string, onProgress?: (pct: number) => void): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (res) => resolve(res),
      (evt) => {
        if (evt.total > 0 && onProgress) {
          onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        }
      },
      (err) => reject(err)
    );
  });
}

function mapNodeToPartId(nodeName: string): { partId: BrainPartId; hemi: -1 | 0 | 1 } {
  if (nodeName.startsWith("frontal_lobe")) {
    return { partId: "frontal_lobe", hemi: nodeName.endsWith("_L") ? 1 : -1 };
  }
  if (nodeName.startsWith("parietal_lobe")) {
    return { partId: "parietal_lobe", hemi: nodeName.endsWith("_L") ? 1 : -1 };
  }
  if (nodeName.startsWith("temporal_lobe")) {
    return { partId: "temporal_lobe", hemi: nodeName.endsWith("_L") ? 1 : -1 };
  }
  if (nodeName.startsWith("occipital_lobe")) {
    return { partId: "occipital_lobe", hemi: nodeName.endsWith("_L") ? 1 : -1 };
  }
  if (nodeName === "cerebellum") return { partId: "cerebellum", hemi: 0 };
  if (nodeName === "brainstem") return { partId: "brainstem", hemi: 0 };
  return { partId: "frontal_lobe", hemi: 0 };
}

export async function loadTripoSegmentedBrain(
  brainUrl = "./models/brain-segmented.glb",
  limbicUrl = "./models/brain-limbic.glb",
  onProgress?: (pct: number) => void
): Promise<TripoBrainRig> {
  const loader = new GLTFLoader();
  let brainPct = 0;
  let limbicPct = 0;
  const emitPct = () => {
    onProgress?.(Math.min(100, Math.round(brainPct * 0.78 + limbicPct * 0.22)));
  };

  const [brainGltf, limbicGltf] = await Promise.all([
    loadGltf(loader, brainUrl, (p) => {
      brainPct = p;
      emitPct();
    }),
    loadGltf(loader, limbicUrl, (p) => {
      limbicPct = p;
      emitPct();
    }),
  ]);

  // 1. Orient segmented outer brain into canonical +Z left-lateral space
  const preRoot = new THREE.Group();
  preRoot.rotation.y = MODEL_YAW_RAD;
  preRoot.add(brainGltf.scene);
  preRoot.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(preRoot);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = TARGET_HEIGHT / Math.max(rawSize.y, 1e-4);
  const invShift = new THREE.Vector3(-rawCenter.x, -rawBox.min.y, -rawCenter.z);

  const root = new THREE.Group();
  root.name = "TripoSegmentedBrain";

  const groups = new Map<BrainPartId, THREE.Group>();
  const backupsByPart = new Map<BrainPartId, MaterialBackup[]>();
  const hemiMotionsByPart = new Map<BrainPartId, HemiMotion[]>();
  const partTriangles: Record<BrainPartId, number> = {
    frontal_lobe: 0,
    parietal_lobe: 0,
    temporal_lobe: 0,
    occipital_lobe: 0,
    cerebellum: 0,
    brainstem: 0,
    limbic_core: 0,
  };

  for (const id of PART_IDS) {
    const g = new THREE.Group();
    g.name = `brain_group_${id}`;
    g.userData.partId = id;
    root.add(g);
    groups.set(id, g);
    backupsByPart.set(id, []);
    hemiMotionsByPart.set(id, []);
  }

  const meshNodes: THREE.Mesh[] = [];
  brainGltf.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) meshNodes.push(child);
  });

  let rawPartCount = 0;
  let totalTriangles = 0;

  for (const meshObj of meshNodes) {
    const nodeName = meshObj.name || meshObj.parent?.name || "";
    const { partId, hemi } = mapNodeToPartId(nodeName);
    const group = groups.get(partId)!;

    meshObj.updateWorldMatrix(true, false);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    meshObj.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    const geo = meshObj.geometry.clone();
    const origMat = Array.isArray(meshObj.material) ? meshObj.material[0] : meshObj.material;
    const mat =
      origMat instanceof THREE.MeshStandardMaterial
        ? origMat.clone()
        : new THREE.MeshStandardMaterial({ color: 0xd9a7a0, roughness: 0.52 });

    // Organic wet anatomical sheen preserving deep sulcal shading
    mat.roughness = Math.min(mat.roughness ?? 0.56, 0.56);
    mat.envMapIntensity = 1.1;
    mat.side = THREE.DoubleSide;

    const clonedMesh = new THREE.Mesh(geo, mat);
    clonedMesh.name = nodeName;
    clonedMesh.castShadow = true;
    clonedMesh.receiveShadow = true;
    clonedMesh.userData.partId = partId;

    clonedMesh.position.copy(worldPos).add(invShift).multiplyScalar(scale);
    clonedMesh.quaternion.copy(worldQuat);
    clonedMesh.scale.copy(worldScale).multiplyScalar(scale);

    group.add(clonedMesh);

    if (hemi !== 0) {
      // Lateral hemisphere separation exposes the internal corpus callosum & hippocampus clearly
      const spread = partId === "temporal_lobe" ? 0.30 : 0.14;
      hemiMotionsByPart.get(partId)!.push({
        object: clonedMesh,
        basePos: clonedMesh.position.clone(),
        lateralOffsetZ: hemi * spread,
      });
    }

    backupsByPart.get(partId)!.push({
      mat,
      origOpacity: mat.opacity,
      origTransparent: mat.transparent,
      origDepthWrite: mat.depthWrite,
      origEmissive: mat.emissive.clone(),
      origEmissiveIntensity: mat.emissiveIntensity,
    });

    const tris = countMeshTriangles(clonedMesh);
    partTriangles[partId] += tris;
    totalTriangles += tris;
    rawPartCount++;
  }

  // 2. Mount the Tripo-sculpted Deep Limbic Core (Corpus Callosum + Thalamus + Hippocampus)
  // Nested cleanly inside the cranial vault at t=0, blooming cleanly into full view at t=1
  const limbicGroup = groups.get("limbic_core")!;
  const limbicHolder = new THREE.Group();
  limbicHolder.name = "tripo_limbic_holder";

  const limbicPre = new THREE.Group();
  limbicPre.add(limbicGltf.scene);
  limbicPre.updateMatrixWorld(true);
  const limbicBox = new THREE.Box3().setFromObject(limbicPre);
  const limbicSize = new THREE.Vector3();
  const limbicCenter = new THREE.Vector3();
  limbicBox.getSize(limbicSize);
  limbicBox.getCenter(limbicCenter);

  // Scale limbic core so at assembled t=0 it stays 100% hidden inside the cerebral vault (~0.62 tall),
  // then expands gently to ~0.76 tall as cortical lobes peel open
  const limbicBaseHeight = 0.64;
  const limbicScale = limbicBaseHeight / Math.max(limbicSize.y, 1e-4);

  limbicGltf.scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.updateWorldMatrix(true, false);
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    const ws = new THREE.Vector3();
    child.matrixWorld.decompose(wp, wq, ws);

    const geo = child.geometry.clone();
    const origMat = Array.isArray(child.material) ? child.material[0] : child.material;
    const mat =
      origMat instanceof THREE.MeshStandardMaterial
        ? origMat.clone()
        : new THREE.MeshStandardMaterial({ color: 0xe8d9cb, roughness: 0.45 });
    mat.roughness = Math.min(mat.roughness ?? 0.5, 0.5);
    mat.envMapIntensity = 1.18;
    mat.side = THREE.DoubleSide;

    const cloned = new THREE.Mesh(geo, mat);
    cloned.name = "tripo_limbic_core";
    cloned.castShadow = true;
    cloned.receiveShadow = true;
    cloned.userData.partId = "limbic_core";
    cloned.position.copy(wp).sub(limbicCenter).multiplyScalar(limbicScale);
    cloned.quaternion.copy(wq);
    cloned.scale.copy(ws).multiplyScalar(limbicScale);

    limbicHolder.add(cloned);
    backupsByPart.get("limbic_core")!.push({
      mat,
      origOpacity: mat.opacity,
      origTransparent: mat.transparent,
      origDepthWrite: mat.depthWrite,
      origEmissive: mat.emissive.clone(),
      origEmissiveIntensity: mat.emissiveIntensity,
    });

    const tris = countMeshTriangles(cloned);
    partTriangles.limbic_core += tris;
    totalTriangles += tris;
    rawPartCount++;
  });

  // Position inside the cerebral vault center (above brainstem, between hemispheres)
  // Raw brain-limbic front face (corpus callosum arch + paired thalami + coiled hippocampi) faces +X,
  // so rotating -PI/2 around Y turns the open anatomical front cleanly toward the +Z viewer
  limbicHolder.position.set(0.02, 1.04, 0.02);
  limbicHolder.rotation.y = -Math.PI / 2 + 0.12;
  limbicGroup.add(limbicHolder);

  root.updateMatrixWorld(true);

  // 3. Build BrainPartHandle descriptors with exact visible lateral anchor points
  const parts: BrainPartHandle[] = PART_IDS.map((id) => {
    const group = groups.get(id)!;
    const box = new THREE.Box3().setFromObject(group);
    const anchor = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(anchor);
      if (id === "limbic_core") {
        anchor.set(0.02, 1.08, 0.24);
      } else if (id === "cerebellum" || id === "brainstem") {
        anchor.z += (box.max.z - box.min.z) * 0.28;
      } else {
        // Place cortical callout anchor cleanly on the left-lateral (+Z) surface
        anchor.z = box.min.z + (box.max.z - box.min.z) * 0.82;
      }
    } else {
      anchor.set(0, 0.9, 0);
    }

    const [ex, ey, ez] = GROUP_EXPLODE_VECTORS[id];
    return {
      id,
      meshGroup: group,
      basePosition: new THREE.Vector3(0, 0, 0),
      explodeOffset: new THREE.Vector3(ex, ey, ez),
      anchorLocal: anchor,
    };
  });

  const restAnchorsZ = new Map<BrainPartId, number>(parts.map((p) => [p.id, p.anchorLocal.z]));

  let selectedIdState: string | null = null;

  const setExplode = (tRaw: number): void => {
    const t = THREE.MathUtils.clamp(tRaw, 0, 1);
    const eased = t * t * (3 - 2 * t);

    for (const part of parts) {
      part.meshGroup.position
        .copy(part.basePosition)
        .addScaledVector(part.explodeOffset, eased);

      const hemis = hemiMotionsByPart.get(part.id)!;
      for (const h of hemis) {
        h.object.position.copy(h.basePos);
        h.object.position.z += h.lateralOffsetZ * eased;
      }
      if (hemis.length > 0) {
        const spread = part.id === "temporal_lobe" ? 0.30 : 0.14;
        part.anchorLocal.z = (restAnchorsZ.get(part.id) ?? 0) + spread * eased;
      }
    }

    // Smoothly bloom the nested limbic core slightly larger as the outer cortex opens
    // and ensure zero bleed-through when fully assembled
    limbicHolder.scale.setScalar(0.84 + 0.32 * eased);
    limbicHolder.visible = eased > 0.03 || selectedIdState === "limbic_core";
  };

  const setPulse = (timeSec: number, enabled: boolean, explodeT: number): void => {
    if (!enabled) {
      root.scale.setScalar(1);
      return;
    }
    // Gentle physiological cerebral perfusion wave (~0.30 Hz), attenuated as parts separate
    const wave = Math.sin(timeSec * Math.PI * 2 * 0.30) * 0.5 + 0.5;
    const damp = 1 - THREE.MathUtils.clamp(explodeT, 0, 1) * 0.72;
    const amp = 0.014 * damp * wave;
    root.scale.set(1 + amp, 1 + amp * 0.8, 1 + amp);
  };

  const setHighlight = (selectedId: string | null): void => {
    selectedIdState = selectedId;
    if (selectedId === "limbic_core") {
      limbicHolder.visible = true;
    }
    for (const id of PART_IDS) {
      const isSelected = selectedId === id;
      const isDimmed = selectedId !== null && !isSelected;
      for (const b of backupsByPart.get(id)!) {
        if (isDimmed) {
          b.mat.transparent = true;
          b.mat.opacity = 0.16;
          b.mat.depthWrite = false;
          b.mat.emissive.copy(b.origEmissive);
          b.mat.emissiveIntensity = b.origEmissiveIntensity;
        } else if (isSelected) {
          b.mat.transparent = b.origTransparent;
          b.mat.opacity = 1;
          b.mat.depthWrite = true;
          b.mat.emissive.setHex(id === "limbic_core" ? 0x4c360b : 0x421828);
          b.mat.emissiveIntensity = 0.42;
        } else {
          b.mat.transparent = b.origTransparent;
          b.mat.opacity = b.origOpacity;
          b.mat.depthWrite = b.origDepthWrite;
          b.mat.emissive.copy(b.origEmissive);
          b.mat.emissiveIntensity = b.origEmissiveIntensity;
        }
        b.mat.needsUpdate = true;
      }
    }
  };

  // Start hidden inside closed cortex until explode > 3%
  limbicHolder.visible = false;

  return {
    root,
    parts,
    triangleCount: totalTriangles,
    rawPartCount,
    partTriangles,
    setExplode,
    setPulse,
    setHighlight,
  };
}
