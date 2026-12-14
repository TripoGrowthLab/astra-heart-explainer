import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { HeartPartHandle, ProceduralHeartRig } from "./pureAstraHeart";
import type { HeartPartId } from "../data/anatomy";

export interface TripoHeartRig extends ProceduralHeartRig {
  rawPartCount: number;
  partTriangles: Record<HeartPartId, number>;
}

// Explicit mapping of Tripo semantic segmentation v2.0 parts (24 anatomy parts; part_3 stand stripped)
const PART_TO_ANATOMY: Record<string, HeartPartId> = {
  // Aortic arch & superior branches
  tripo_part_2: "aortic_arch",
  tripo_part_16: "aortic_arch",

  // Pulmonary trunk & bifurcation
  tripo_part_6: "pulmonary_trunk",

  // Superior & inferior vena cava
  tripo_part_4: "vena_cava",
  tripo_part_9: "vena_cava",

  // Left & right atria + auricles / pulmonary vein roots
  tripo_part_5: "atria",
  tripo_part_7: "atria",
  tripo_part_8: "atria",
  tripo_part_10: "atria",
  tripo_part_12: "atria",
  tripo_part_21: "atria",

  // Left ventricle & cardiac apex
  tripo_part_1: "left_ventricle",
  tripo_part_11: "left_ventricle",
  tripo_part_14: "left_ventricle",
  tripo_part_22: "left_ventricle",

  // Right ventricle (anterior muscular wall)
  tripo_part_0: "right_ventricle",

  // Surface coronary arteries & cardiac veins
  tripo_part_13: "coronary_vessels",
  tripo_part_15: "coronary_vessels",
  tripo_part_17: "coronary_vessels",
  tripo_part_18: "coronary_vessels",
  tripo_part_19: "coronary_vessels",
  tripo_part_20: "coronary_vessels",
  tripo_part_23: "coronary_vessels",
  tripo_part_24: "coronary_vessels",
};

// Curated explosion vectors in normalized display space (Y-up, front facing +Z, height = 1.8)
// Tuned for clean radial separation while staying well inside the HUD viewport frame at 100% explode
const GROUP_EXPLODE_VECTORS: Record<HeartPartId, [number, number, number]> = {
  aortic_arch: [0.04, 0.34, -0.04],
  pulmonary_trunk: [0.36, 0.24, 0.24],
  vena_cava: [-0.48, 0.22, -0.04],
  atria: [-0.28, 0.14, -0.26],
  left_ventricle: [0.42, -0.1, -0.1],
  right_ventricle: [-0.32, -0.1, 0.26],
  coronary_vessels: [0.16, -0.02, 0.44],
};

interface MaterialBackup {
  mat: THREE.MeshStandardMaterial;
  origOpacity: number;
  origTransparent: boolean;
  origDepthWrite: boolean;
  origEmissive: THREE.Color;
  origEmissiveIntensity: number;
}

interface SubPartMotion {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  microOffset: THREE.Vector3;
}

const TARGET_HEIGHT = 1.8;
// Rotate model around Y so the anterior coronary face aligns with +Z (matches preview.png & pureAstraHeart)
const MODEL_YAW_RAD = -Math.PI / 2;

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

export async function loadTripoSegmentedHeart(
  url = "./models/heart-segmented.glb",
  onProgress?: (pct: number) => void
): Promise<TripoHeartRig> {
  const loader = new GLTFLoader();

  const gltf = await new Promise<import("three/examples/jsm/loaders/GLTFLoader.js").GLTF>(
    (resolve, reject) => {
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
    }
  );

  // Orient scene in normalized display frame first so bounding boxes and explosion vectors are in +Z-front space
  const preRoot = new THREE.Group();
  preRoot.rotation.y = MODEL_YAW_RAD;
  preRoot.add(gltf.scene);
  preRoot.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(preRoot);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = TARGET_HEIGHT / Math.max(rawSize.y, 1e-4);

  // Build final root normalized to height = 1.8, centered on X/Z, grounded at y_min = 0
  const root = new THREE.Group();
  root.name = "TripoSegmentedHeart";

  const partIds: HeartPartId[] = [
    "aortic_arch",
    "pulmonary_trunk",
    "vena_cava",
    "atria",
    "left_ventricle",
    "right_ventricle",
    "coronary_vessels",
  ];

  const groups = new Map<HeartPartId, THREE.Group>();
  const backupsByPart = new Map<HeartPartId, MaterialBackup[]>();
  const subMotionsByPart = new Map<HeartPartId, SubPartMotion[]>();
  const partTriangles: Record<HeartPartId, number> = {
    aortic_arch: 0,
    pulmonary_trunk: 0,
    vena_cava: 0,
    atria: 0,
    left_ventricle: 0,
    right_ventricle: 0,
    coronary_vessels: 0,
  };

  for (const id of partIds) {
    const g = new THREE.Group();
    g.name = `heart_group_${id}`;
    g.userData.partId = id;
    root.add(g);
    groups.set(id, g);
    backupsByPart.set(id, []);
    subMotionsByPart.set(id, []);
  }

  // Collect direct mesh nodes from gltf.scene
  const meshNodes: THREE.Object3D[] = [];
  gltf.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      meshNodes.push(child);
    }
  });

  // Transform each mesh into normalized root space (baked transform wrapper) and attach to its anatomy group
  const rotQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), MODEL_YAW_RAD);
  const invShift = new THREE.Vector3(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
  const heartCenterNorm = new THREE.Vector3(0, TARGET_HEIGHT * 0.5, 0);

  let rawPartCount = 0;
  let totalTriangles = 0;

  for (const meshObj of meshNodes) {
    if (!(meshObj instanceof THREE.Mesh)) continue;
    const nodeName = meshObj.name || meshObj.parent?.name || "";
    if (nodeName === "tripo_part_3") continue; // Extra safety guard against stand

    const partId: HeartPartId = PART_TO_ANATOMY[nodeName] ?? "coronary_vessels";
    const group = groups.get(partId)!;

    // Extract world matrix in preRoot space
    meshObj.updateWorldMatrix(true, false);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    meshObj.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    // Clone geometry & material so highlight mutations are isolated
    const geo = meshObj.geometry.clone();
    const origMat = Array.isArray(meshObj.material) ? meshObj.material[0] : meshObj.material;
    const mat =
      origMat instanceof THREE.MeshStandardMaterial
        ? origMat.clone()
        : new THREE.MeshStandardMaterial({ color: 0xb93838, roughness: 0.45 });

    // Subtle specular sheen for realistic wet anatomical sculpture feel
    mat.roughness = Math.min(mat.roughness ?? 0.55, 0.58);
    mat.envMapIntensity = 1.15;
    mat.side = THREE.DoubleSide;

    const clonedMesh = new THREE.Mesh(geo, mat);
    clonedMesh.name = nodeName;
    clonedMesh.castShadow = true;
    clonedMesh.receiveShadow = true;
    clonedMesh.userData.partId = partId;

    // Place in normalized root coordinates
    clonedMesh.position.copy(worldPos).add(invShift).multiplyScalar(scale);
    clonedMesh.quaternion.copy(worldQuat);
    clonedMesh.scale.copy(worldScale).multiplyScalar(scale);

    // Ensure orientation matches preRoot (worldPos/worldQuat already include preRoot's rotQuat)
    void rotQuat;

    // Compute subtle micro-radial offset relative to heart center for multi-piece depth during explosion
    const meshBox = new THREE.Box3().setFromObject(clonedMesh);
    const meshCenter = new THREE.Vector3();
    meshBox.getCenter(meshCenter);
    const radial = meshCenter.clone().sub(heartCenterNorm);
    if (radial.lengthSq() > 1e-5) radial.normalize();
    const microScale = partId === "coronary_vessels" ? 0.14 : 0.08;

    group.add(clonedMesh);
    subMotionsByPart.get(partId)!.push({
      object: clonedMesh,
      basePos: clonedMesh.position.clone(),
      microOffset: radial.multiplyScalar(microScale),
    });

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

  root.updateMatrixWorld(true);

  // Build HeartPartHandle array with exact per-group visual anchor points
  const parts: HeartPartHandle[] = partIds.map((id) => {
    const group = groups.get(id)!;
    const box = new THREE.Box3().setFromObject(group);
    const anchor = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(anchor);
      // Bias anchor slightly toward front (+Z) so callout leader line sits cleanly on visible face
      anchor.z += (box.max.z - box.min.z) * 0.25;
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

  const setExplode = (tRaw: number): void => {
    const t = THREE.MathUtils.clamp(tRaw, 0, 1);
    const eased = t * t * (3 - 2 * t); // smoothstep
    for (const part of parts) {
      part.meshGroup.position
        .copy(part.basePosition)
        .addScaledVector(part.explodeOffset, eased);
      const subs = subMotionsByPart.get(part.id)!;
      for (const s of subs) {
        s.object.position.copy(s.basePos).addScaledVector(s.microOffset, eased);
      }
    }
  };

  const setPulse = (timeSec: number, enabled: boolean, explodeT: number): void => {
    if (!enabled) {
      root.scale.setScalar(1);
      return;
    }
    // 72 BPM = 1.2 Hz lub-dub double cardiac peak, attenuated as parts explode apart
    const phase = (timeSec * 1.2) % 1;
    const lub = Math.exp(-Math.pow((phase - 0.14) / 0.055, 2));
    const dub = 0.55 * Math.exp(-Math.pow((phase - 0.32) / 0.065, 2));
    const damp = 1 - THREE.MathUtils.clamp(explodeT, 0, 1) * 0.72;
    const amp = 0.026 * damp * (lub + dub);
    root.scale.set(1 + amp * 1.08, 1 + amp * 0.75, 1 + amp * 1.08);
  };

  const setHighlight = (selectedId: string | null): void => {
    for (const id of partIds) {
      const isSelected = selectedId === id;
      const isDimmed = selectedId !== null && !isSelected;
      for (const b of backupsByPart.get(id)!) {
        if (isDimmed) {
          b.mat.transparent = true;
          b.mat.opacity = 0.18;
          b.mat.depthWrite = false;
          b.mat.emissive.copy(b.origEmissive);
          b.mat.emissiveIntensity = b.origEmissiveIntensity;
        } else if (isSelected) {
          b.mat.transparent = b.origTransparent;
          b.mat.opacity = 1;
          b.mat.depthWrite = true;
          b.mat.emissive.setHex(0x4a121f);
          b.mat.emissiveIntensity = 0.45;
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
