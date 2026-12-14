import "./style.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ANATOMY_BY_ID, ANATOMY_PARTS, type HeartPartId } from "./data/anatomy";
import { VoiceNarrator, type NarrationLang } from "./audio/narrator";
import { createPureAstraHeart, type ProceduralHeartRig } from "./scene/pureAstraHeart";
import { loadTripoSegmentedHeart, type TripoHeartRig } from "./scene/tripoHeart";

type ViewMode = "tripo" | "astra";

// ---------- DOM References ----------
const canvas = document.getElementById("viewport") as HTMLCanvasElement;
const calloutSvg = document.getElementById("callout-svg") as unknown as SVGSVGElement;
const calloutLayer = document.getElementById("callout-layer") as HTMLDivElement;

const btnModeTripo = document.getElementById("btn-mode-tripo") as HTMLButtonElement;
const btnModeAstra = document.getElementById("btn-mode-astra") as HTMLButtonElement;
const btnLang = document.getElementById("btn-lang") as HTMLButtonElement;
const btnCopySkill = document.getElementById("btn-copy-skill") as HTMLButtonElement;

const telemetryModeTag = document.getElementById("telemetry-mode-tag") as HTMLSpanElement;
const statTris = document.getElementById("stat-tris") as HTMLElement;
const statParts = document.getElementById("stat-parts") as HTMLElement;
const statTex = document.getElementById("stat-tex") as HTMLElement;
const statPipe = document.getElementById("stat-pipe") as HTMLElement;
const telemetryVerdict = document.getElementById("telemetry-verdict") as HTMLParagraphElement;

const partTagEl = document.getElementById("part-tag") as HTMLSpanElement;
const partTitleEl = document.getElementById("part-title") as HTMLHeadingElement;
const partDescEl = document.getElementById("part-desc") as HTMLParagraphElement;
const partMetricLabelEl = document.getElementById("part-metric-label") as HTMLSpanElement;
const partMetricValEl = document.getElementById("part-metric-val") as HTMLElement;
const partTrisValEl = document.getElementById("part-tris-val") as HTMLElement;
const btnCloseFocus = document.getElementById("btn-close-focus") as HTMLButtonElement;
const btnSpeak = document.getElementById("btn-speak") as HTMLButtonElement;
const btnSpeakLabel = document.getElementById("btn-speak-label") as HTMLSpanElement;
const btnMute = document.getElementById("btn-mute") as HTMLButtonElement;
const voiceWave = document.getElementById("voice-wave") as HTMLDivElement;
const partChipsContainer = document.getElementById("part-chips") as HTMLDivElement;

const btnExplodeToggle = document.getElementById("btn-explode-toggle") as HTMLButtonElement;
const explodeSlider = document.getElementById("explode-slider") as HTMLInputElement;
const explodePctEl = document.getElementById("explode-pct") as HTMLSpanElement;
const btnTour = document.getElementById("btn-tour") as HTMLButtonElement;
const btnPulse = document.getElementById("btn-pulse") as HTMLButtonElement;
const btnLabels = document.getElementById("btn-labels") as HTMLButtonElement;

const loadingOverlay = document.getElementById("loading-overlay") as HTMLDivElement;
const loaderSub = document.getElementById("loader-sub") as HTMLDivElement;

// ---------- App State ----------
let viewMode: ViewMode = "tripo";
let lang: NarrationLang = "en";
let explodeTarget = 0;
let explodeCurrent = 0;
let selectedPartId: HeartPartId | null = null;
let pulseEnabled = true;
let labelsVisible = true;
let autoTourActive = false;
let autoTourIndex = 0;

let tripoRig: TripoHeartRig | null = null;
let astraRig: ProceduralHeartRig | null = null;

// Camera smooth lerp target
const DEFAULT_CAM_POS = new THREE.Vector3(0.18, 1.14, 3.45);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.94, 0);
let camGoalPos: THREE.Vector3 | null = null;
let camGoalTarget: THREE.Vector3 | null = null;

// ---------- Three.js Stage Setup ----------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 40);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 1.35;
controls.maxDistance = 6.2;
controls.maxPolarAngle = Math.PI * 0.62;
controls.target.copy(DEFAULT_TARGET);
controls.addEventListener("start", () => {
  // User grabbed camera -> cancel automatic camera fly-to
  camGoalPos = null;
  camGoalTarget = null;
});

// Museum Studio 3-Point Lighting
const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x111525, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff4ea, 2.1);
keyLight.position.set(2.6, 4.2, 3.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 12;
keyLight.shadow.camera.left = -2.2;
keyLight.shadow.camera.right = 2.2;
keyLight.shadow.camera.top = 2.6;
keyLight.shadow.camera.bottom = -1.2;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x52a8ff, 1.35);
rimLight.position.set(-3.2, 2.4, -2.6);
scene.add(rimLight);

const warmFill = new THREE.PointLight(0xff4d6d, 1.1, 8);
warmFill.position.set(1.8, 0.55, 1.8);
scene.add(warmFill);

// Subtle Exhibit Pedestal Disc & Polar Grid
const pedestalGroup = new THREE.Group();
const discGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.04, 64);
const discMat = new THREE.MeshStandardMaterial({
  color: 0x050811,
  metalness: 0.25,
  roughness: 0.78,
});
const discMesh = new THREE.Mesh(discGeo, discMat);
discMesh.position.y = -0.03;
discMesh.receiveShadow = true;
pedestalGroup.add(discMesh);

const ringGeo = new THREE.RingGeometry(1.16, 1.19, 80);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0x38e2a6,
  transparent: true,
  opacity: 0.32,
  side: THREE.DoubleSide,
});
const ringMesh = new THREE.Mesh(ringGeo, ringMat);
ringMesh.rotation.x = -Math.PI / 2;
ringMesh.position.y = -0.008;
pedestalGroup.add(ringMesh);

const grid = new THREE.PolarGridHelper(3.4, 12, 6, 64, 0x1b2640, 0x11192d);
grid.position.y = -0.05;
pedestalGroup.add(grid);
scene.add(pedestalGroup);

// ---------- Voice Narrator ----------
const narrator = new VoiceNarrator({
  onStateChange(speaking) {
    voiceWave.classList.toggle("speaking", speaking);
    updateSpeakButtonLabel(speaking);
  },
});

function updateSpeakButtonLabel(speaking: boolean): void {
  if (speaking) {
    btnSpeakLabel.textContent = lang === "en" ? "Stop Narration" : "停止讲解";
  } else if (selectedPartId) {
    btnSpeakLabel.textContent = lang === "en" ? "Narrate Part" : "语音讲解此部件";
  } else {
    btnSpeakLabel.textContent = lang === "en" ? "Narrate Overview" : "语音导览总览";
  }
}

// ---------- Dynamic Callout DOM & SVG ----------
interface CalloutUiItem {
  id: HeartPartId;
  pill: HTMLButtonElement;
  labelSpan: HTMLSpanElement;
}

const calloutItems = new Map<HeartPartId, CalloutUiItem>();
const chipButtons = new Map<HeartPartId, HTMLButtonElement>();

function buildPartControls(): void {
  calloutLayer.innerHTML = "";
  partChipsContainer.innerHTML = "";

  for (const spec of ANATOMY_PARTS) {
    // 3D Callout pill
    const pill = document.createElement("button");
    pill.className = "callout-pill";
    pill.style.setProperty("--accent", spec.accentHex);
    pill.dataset.partId = spec.id;

    const dot = document.createElement("span");
    dot.className = "callout-dot";
    const idx = document.createElement("span");
    idx.className = "callout-idx";
    idx.textContent = `0${spec.order}`;
    const labelSpan = document.createElement("span");
    labelSpan.textContent = spec.labelEn;

    pill.append(dot, idx, labelSpan);
    pill.addEventListener("click", (e) => {
      e.stopPropagation();
      stopAutoTour();
      selectPart(spec.id, true);
    });
    calloutLayer.appendChild(pill);
    calloutItems.set(spec.id, { id: spec.id, pill, labelSpan });

    // Right-panel chip
    const chip = document.createElement("button");
    chip.className = "part-chip";
    chip.textContent = spec.labelEn;
    chip.addEventListener("click", () => {
      stopAutoTour();
      selectPart(spec.id, true);
    });
    partChipsContainer.appendChild(chip);
    chipButtons.set(spec.id, chip);
  }
}

function activeRig(): ProceduralHeartRig | null {
  return viewMode === "tripo" ? tripoRig : astraRig;
}

function getPartTriangles(partId: HeartPartId): number {
  if (viewMode === "tripo" && tripoRig) {
    return tripoRig.partTriangles[partId] ?? 0;
  }
  if (viewMode === "astra" && astraRig) {
    const handle = astraRig.parts.find((p) => p.id === partId);
    if (!handle) return 0;
    let tris = 0;
    handle.meshGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const g = child.geometry;
        tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
      }
    });
    return Math.round(tris);
  }
  return 0;
}

function updateTelemetryPanel(): void {
  const isTripo = viewMode === "tripo";
  btnModeTripo.classList.toggle("active", isTripo);
  btnModeTripo.setAttribute("aria-selected", String(isTripo));
  btnModeAstra.classList.toggle("active", !isTripo);
  btnModeAstra.setAttribute("aria-selected", String(!isTripo));

  ringMat.color.setHex(isTripo ? 0x38e2a6 : 0xf59e0b);

  if (isTripo && tripoRig) {
    telemetryModeTag.textContent = "TRIPO SEGMENTED";
    telemetryModeTag.className = "telemetry-tag tag-tripo";
    statTris.textContent = tripoRig.triangleCount.toLocaleString();
    statParts.textContent = `${tripoRig.rawPartCount} → 7 groups`;
    statTex.textContent = "PBR WebP (5.0 MB)";
    statPipe.textContent = "Astra + Tripo v2";
    telemetryVerdict.textContent =
      lang === "en"
        ? "GPT-6.3 Astra built the interactive exploded-view app, dynamic 3D callouts & voice tour. Tripo generated and semantically segmented the museum-grade anatomy."
        : "GPT-6.3 Astra 编写整套爆炸图交互、动态 3D 引线与语音导览；Tripo 生成并语义分件出真实高精度解剖心脏。";
  } else if (astraRig) {
    telemetryModeTag.textContent = "PURE CODE BASELINE";
    telemetryModeTag.className = "telemetry-tag tag-astra";
    statTris.textContent = astraRig.triangleCount.toLocaleString();
    statParts.textContent = "7 procedural";
    statTex.textContent = "Vertex + Canvas";
    statPipe.textContent = "GPT-6.3 Astra only";
    telemetryVerdict.textContent =
      lang === "en"
        ? "Zero strawman: genuinely authored by GPT-6.3 Astra in pure Three.js code (111k procedural triangles). Great engineering—yet organic muscle fibers & vessel anatomy still show procedural limits."
        : "零稻草人对照：由 GPT-6.3 Astra 本尊纯 Three.js 代码手写（11.1 万面）。代码工程力极强，但有机肌理与精细解剖细节仍受程序化几何上限约束。";
  }
}

function updateExplainerPanel(): void {
  for (const spec of ANATOMY_PARTS) {
    const label = lang === "en" ? spec.labelEn : spec.labelZh;
    calloutItems.get(spec.id)!.labelSpan.textContent = label;
    const chip = chipButtons.get(spec.id)!;
    chip.textContent = label;
    chip.classList.toggle("active", selectedPartId === spec.id);
  }

  if (!selectedPartId) {
    partTagEl.textContent = "00 · OVERVIEW";
    partTagEl.style.color = "#ff4d6d";
    partTitleEl.textContent = lang === "en" ? "Anatomical Human Heart" : "高精度人体心脏解剖";
    partDescEl.innerHTML =
      lang === "en"
        ? "Drag the explosion slider to inspect separated chambers and great vessels, or click any structure for guided voice narration. Press <strong>Space</strong> to hot-swap against Pure GPT-6.3 Astra code."
        : "拖动下方爆炸图滑块展开心脏腔室与大血管，或点击任意解剖部位触发 AI 语音讲解。按 <strong>空格键</strong> 实时切换对比纯 GPT-6.3 Astra 代码版。";
    partMetricLabelEl.textContent = lang === "en" ? "Resting Heart Rate" : "静息心率";
    partMetricValEl.textContent = "72 BPM";
    partTrisValEl.textContent =
      viewMode === "tripo" && tripoRig
        ? `${tripoRig.triangleCount.toLocaleString()} tris`
        : astraRig
          ? `${astraRig.triangleCount.toLocaleString()} tris`
          : "—";
    btnCloseFocus.classList.add("hidden");
  } else {
    const spec = ANATOMY_BY_ID[selectedPartId];
    partTagEl.textContent = spec.shortTag;
    partTagEl.style.color = spec.accentHex;
    partTitleEl.textContent = lang === "en" ? spec.labelEn : spec.labelZh;
    partDescEl.textContent = lang === "en" ? spec.roleEn : spec.roleZh;
    partMetricLabelEl.textContent = spec.metricLabel;
    partMetricValEl.textContent = spec.metricValue;
    partTrisValEl.textContent = `${getPartTriangles(selectedPartId).toLocaleString()} tris`;
    btnCloseFocus.classList.remove("hidden");
  }
  updateSpeakButtonLabel(voiceWave.classList.contains("speaking"));
}

function setMode(next: ViewMode): void {
  if (viewMode === next) return;
  viewMode = next;
  if (tripoRig) tripoRig.root.visible = viewMode === "tripo";
  if (astraRig) astraRig.root.visible = viewMode === "astra";
  activeRig()?.setHighlight(selectedPartId);
  updateTelemetryPanel();
  updateExplainerPanel();
}

function setExplodeTarget(t: number): void {
  explodeTarget = THREE.MathUtils.clamp(t, 0, 1);
  const pct = Math.round(explodeTarget * 100);
  explodeSlider.value = String(pct);
  explodePctEl.textContent = `${pct}%`;
  btnExplodeToggle.textContent =
    explodeTarget >= 0.5
      ? lang === "en"
        ? "Assemble View"
        : "复原组装"
      : lang === "en"
        ? "Explode View"
        : "一键爆炸拆解";
}

function focusCameraOnPart(partId: HeartPartId): void {
  const rig = activeRig();
  if (!rig) return;
  const handle = rig.parts.find((p) => p.id === partId);
  if (!handle) return;

  const worldAnchor = handle.anchorLocal
    .clone()
    .add(handle.meshGroup.position)
    .applyMatrix4(rig.root.matrixWorld);
  const [ox, oy, oz] = ANATOMY_BY_ID[partId].focusOffset;
  camGoalTarget = worldAnchor.clone();
  camGoalPos = worldAnchor.clone().add(new THREE.Vector3(ox, oy, oz));
}

function selectPart(partId: HeartPartId | null, speakNow: boolean, onNarrationDone?: () => void): void {
  selectedPartId = partId;
  tripoRig?.setHighlight(selectedPartId);
  astraRig?.setHighlight(selectedPartId);
  updateExplainerPanel();

  if (partId) {
    // Gently explode to at least 55% so separated anatomy is unmistakable when inspecting a part
    if (explodeTarget < 0.55) {
      setExplodeTarget(0.68);
    }
    focusCameraOnPart(partId);
    if (speakNow) {
      const spec = ANATOMY_BY_ID[partId];
      narrator.speak(partId, spec.narrationEn, spec.narrationZh, onNarrationDone);
    }
  } else {
    narrator.stop();
    camGoalPos = DEFAULT_CAM_POS.clone();
    camGoalTarget = DEFAULT_TARGET.clone();
  }
}

function startAutoTour(): void {
  autoTourActive = true;
  autoTourIndex = 0;
  btnTour.classList.add("active");
  setExplodeTarget(0.82);

  const stepTour = () => {
    if (!autoTourActive) return;
    if (autoTourIndex >= ANATOMY_PARTS.length) {
      stopAutoTour();
      selectPart(null, false);
      return;
    }
    const spec = ANATOMY_PARTS[autoTourIndex++]!;
    selectPart(spec.id, true, () => {
      if (autoTourActive) stepTour();
    });
  };
  stepTour();
}

function stopAutoTour(): void {
  if (!autoTourActive) return;
  autoTourActive = false;
  btnTour.classList.remove("active");
  narrator.stop();
}

// ---------- Dynamic 3D-to-2D SVG Leader Callouts with Overlap Avoidance ----------
const projVec = new THREE.Vector3();

function updateCallouts(): void {
  const rig = activeRig();
  if (!rig || !labelsVisible) {
    calloutSvg.innerHTML = "";
    calloutLayer.style.display = "none";
    return;
  }
  calloutLayer.style.display = "block";

  const w = window.innerWidth;
  const h = window.innerHeight;
  const cx = w * 0.5;

  interface Projected {
    id: HeartPartId;
    ax: number;
    ay: number;
    lx: number;
    ly: number;
    side: "left" | "right";
    accent: string;
  }

  const leftList: Projected[] = [];
  const rightList: Projected[] = [];

  for (const handle of rig.parts) {
    const spec = ANATOMY_BY_ID[handle.id];
    projVec.copy(handle.anchorLocal);
    handle.meshGroup.localToWorld(projVec);
    projVec.project(camera);

    const ax = (projVec.x * 0.5 + 0.5) * w;
    const ay = (-projVec.y * 0.5 + 0.5) * h;

    const side: "left" | "right" = ax < cx ? "left" : "right";
    const spreadX = Math.min(245, w * 0.21);
    const lx = side === "left" ? Math.max(118, cx - spreadX) : Math.min(w - 390, cx + spreadX);
    const item: Projected = {
      id: handle.id,
      ax,
      ay,
      lx: w < 980 ? (side === "left" ? 96 : w - 96) : lx,
      ly: THREE.MathUtils.clamp(ay, 106, h - 132),
      side,
      accent: spec.accentHex,
    };
    if (side === "left") leftList.push(item);
    else rightList.push(item);
  }

  const resolveVerticalOverlap = (list: Projected[]): void => {
    list.sort((a, b) => a.ly - b.ly);
    const minGap = 38;
    for (let i = 1; i < list.length; i++) {
      if (list[i]!.ly - list[i - 1]!.ly < minGap) {
        list[i]!.ly = list[i - 1]!.ly + minGap;
      }
    }
    const maxY = h - 122;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i]!.ly > maxY) list[i]!.ly = maxY;
      if (i > 0 && list[i]!.ly - list[i - 1]!.ly < minGap) {
        list[i - 1]!.ly = list[i]!.ly - minGap;
      }
    }
  };

  resolveVerticalOverlap(leftList);
  resolveVerticalOverlap(rightList);

  const all = [...leftList, ...rightList];
  const svgParts: string[] = [];

  for (const p of all) {
    const ui = calloutItems.get(p.id)!;
    const isActive = selectedPartId === p.id;
    const isDimmed = selectedPartId !== null && !isActive;

    ui.pill.style.left = `${p.lx}px`;
    ui.pill.style.top = `${p.ly}px`;
    ui.pill.classList.toggle("active", isActive);
    ui.pill.classList.toggle("dimmed", isDimmed);

    const elbowX = p.side === "left" ? p.lx + 64 : p.lx - 64;
    const lineOpacity = isDimmed ? 0.16 : isActive ? 0.95 : 0.48;
    const strokeW = isActive ? 2 : 1.25;
    svgParts.push(
      `<polyline points="${p.ax.toFixed(1)},${p.ay.toFixed(1)} ${elbowX.toFixed(1)},${p.ly.toFixed(1)} ${p.lx.toFixed(1)},${p.ly.toFixed(1)}" fill="none" stroke="${p.accent}" stroke-opacity="${lineOpacity}" stroke-width="${strokeW}" />` +
        `<circle cx="${p.ax.toFixed(1)}" cy="${p.ay.toFixed(1)}" r="${isActive ? 4.5 : 3}" fill="${p.accent}" fill-opacity="${isDimmed ? 0.25 : 0.95}" />`
    );
  }
  calloutSvg.innerHTML = svgParts.join("");
}

// ---------- Raycasting Click-to-Select 3D Parts ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

canvas.addEventListener("pointerdown", (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener("pointerup", (e) => {
  const dx = e.clientX - pointerDownPos.x;
  const dy = e.clientY - pointerDownPos.y;
  if (dx * dx + dy * dy > 25) return; // Ignore orbit drags

  const rig = activeRig();
  if (!rig) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(rig.root.children, true);
  if (hits.length > 0) {
    let curr: THREE.Object3D | null = hits[0]!.object;
    while (curr && !curr.userData.partId) {
      curr = curr.parent;
    }
    const foundId = curr?.userData.partId as HeartPartId | undefined;
    if (foundId) {
      stopAutoTour();
      selectPart(foundId, true);
    }
  }
});

// ---------- UI Event Bindings ----------
btnModeTripo.addEventListener("click", () => setMode("tripo"));
btnModeAstra.addEventListener("click", () => setMode("astra"));

btnLang.addEventListener("click", () => {
  lang = lang === "en" ? "zh" : "en";
  narrator.setLang(lang);
  narrator.stop();
  updateTelemetryPanel();
  updateExplainerPanel();
  setExplodeTarget(explodeTarget);
});

btnCopySkill.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText("npx skills add TripoGrowthLab/vibe-3d-router");
    btnCopySkill.textContent = "Copied!";
    window.setTimeout(() => {
      btnCopySkill.textContent = "Copy";
    }, 1600);
  } catch {
    btnCopySkill.textContent = "npx skills...";
  }
});

explodeSlider.addEventListener("input", () => {
  stopAutoTour();
  setExplodeTarget(Number(explodeSlider.value) / 100);
});

btnExplodeToggle.addEventListener("click", () => {
  stopAutoTour();
  setExplodeTarget(explodeTarget >= 0.5 ? 0 : 1);
});

btnTour.addEventListener("click", () => {
  if (autoTourActive) stopAutoTour();
  else startAutoTour();
});

btnPulse.addEventListener("click", () => {
  pulseEnabled = !pulseEnabled;
  btnPulse.classList.toggle("active", pulseEnabled);
});

btnLabels.addEventListener("click", () => {
  labelsVisible = !labelsVisible;
  btnLabels.classList.toggle("active", labelsVisible);
});

btnCloseFocus.addEventListener("click", () => {
  stopAutoTour();
  selectPart(null, false);
});

btnSpeak.addEventListener("click", () => {
  if (voiceWave.classList.contains("speaking")) {
    narrator.stop();
    return;
  }
  if (selectedPartId) {
    const spec = ANATOMY_BY_ID[selectedPartId];
    narrator.speak(selectedPartId, spec.narrationEn, spec.narrationZh);
  } else {
    narrator.speak(
      "overview",
      "This interactive exhibit compares a purely procedural Three.js human heart authored by GPT-6.3 Astra against a semantically segmented anatomical mesh created with Tripo. Drag the explosion slider or click any vessel to explore.",
      "本互动展厅实时对比由 GPT-6.3 Astra 纯 Three.js 代码手写的人体心脏，与 Tripo 生成并语义分件的高精度解剖模型。拖动底部滑块展开爆炸图，或点击任意大血管听取拆解讲解。"
    );
  }
});

btnMute.addEventListener("click", () => {
  const next = !narrator.isMuted();
  narrator.setMuted(next);
  btnMute.textContent = next ? "🔇" : "🔊";
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && document.activeElement?.tagName !== "INPUT") {
    e.preventDefault();
    setMode(viewMode === "tripo" ? "astra" : "tripo");
  } else if (e.code === "Escape") {
    stopAutoTour();
    selectPart(null, false);
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose deterministic QA hooks for automated visual verification
declare global {
  interface Window {
    __HEART_APP__?: {
      setMode: (m: ViewMode) => void;
      setExplodeImmediate: (t: number) => void;
      selectPart: (id: HeartPartId | null) => void;
      setCamera: (pos: [number, number, number], target: [number, number, number]) => void;
      isReady: () => boolean;
    };
  }
}

window.__HEART_APP__ = {
  setMode: (m) => setMode(m),
  setExplodeImmediate: (t) => {
    setExplodeTarget(t);
    explodeCurrent = explodeTarget;
    tripoRig?.setExplode(explodeCurrent);
    astraRig?.setExplode(explodeCurrent * 0.72);
  },
  selectPart: (id) => selectPart(id, false),
  setCamera: (pos, target) => {
    camGoalPos = null;
    camGoalTarget = null;
    camera.position.set(...pos);
    controls.target.set(...target);
    controls.update();
  },
  isReady: () => Boolean(tripoRig && astraRig),
};

// ---------- Animation Loop ----------
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  explodeCurrent = THREE.MathUtils.lerp(explodeCurrent, explodeTarget, 1 - Math.exp(-8 * dt));
  if (Math.abs(explodeCurrent - explodeTarget) < 0.001) explodeCurrent = explodeTarget;

  tripoRig?.setExplode(explodeCurrent);
  // Keep procedural heart explosion neatly framed inside HUD bounds
  astraRig?.setExplode(explodeCurrent * 0.72);

  tripoRig?.setPulse(elapsed, pulseEnabled, explodeCurrent);
  astraRig?.setPulse(elapsed, pulseEnabled, explodeCurrent);

  if (camGoalPos && camGoalTarget) {
    const alpha = 1 - Math.exp(-5.5 * dt);
    camera.position.lerp(camGoalPos, alpha);
    controls.target.lerp(camGoalTarget, alpha);
    if (camera.position.distanceTo(camGoalPos) < 0.015) {
      camGoalPos = null;
      camGoalTarget = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
  updateCallouts();
}

// ---------- Bootstrap ----------
async function init(): Promise<void> {
  buildPartControls();
  animate();

  loaderSub.textContent = "Building Pure GPT-6.3 Astra procedural baseline…";
  astraRig = createPureAstraHeart();
  astraRig.root.visible = false;
  scene.add(astraRig.root);

  loaderSub.textContent = "Downloading Tripo segmented heart (5.0 MB)…";
  tripoRig = await loadTripoSegmentedHeart("./models/heart-segmented.glb", (pct) => {
    loaderSub.textContent = `Loading Tripo segmented heart… ${pct}%`;
  });
  tripoRig.root.visible = true;
  scene.add(tripoRig.root);

  updateTelemetryPanel();
  updateExplainerPanel();

  loadingOverlay.classList.add("hidden");
  window.setTimeout(() => loadingOverlay.remove(), 400);
}

init().catch((err) => {
  console.error("Failed to initialize heart explainer:", err);
  loaderSub.textContent = `Load error: ${err instanceof Error ? err.message : String(err)}`;
});
