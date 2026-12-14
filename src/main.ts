import "./style.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ANATOMY_BY_ID,
  ORGAN_META,
  PARTS_BY_ORGAN,
  type AnatomyPartId,
  type OrganId,
} from "./data/anatomy";
import { VoiceNarrator, type NarrationLang } from "./audio/narrator";
import { createPureAstraBrain } from "./scene/pureAstraBrain";
import { loadTripoSegmentedBrain } from "./scene/tripoBrain";
import { createPureAstraHeart } from "./scene/pureAstraHeart";
import { loadTripoSegmentedHeart } from "./scene/tripoHeart";

type ViewMode = "tripo" | "astra";

interface GenericPartHandle {
  id: AnatomyPartId;
  meshGroup: THREE.Group;
  basePosition: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  anchorLocal: THREE.Vector3;
}

interface GenericOrganRig {
  root: THREE.Group;
  parts: GenericPartHandle[];
  triangleCount: number;
  rawPartCount?: number;
  partTriangles?: Partial<Record<AnatomyPartId, number>>;
  setExplode: (t: number) => void;
  setPulse: (timeSec: number, enabled: boolean, explodeT: number) => void;
  setHighlight: (selectedId: string | null) => void;
}

interface OrganRigPair {
  tripo: GenericOrganRig;
  astra: GenericOrganRig;
  tripoTextureLabel: string;
  tripoPipelineLabel: string;
  astraExplodeScale: number;
}

// ---------- DOM References ----------
const canvas = document.getElementById("viewport") as HTMLCanvasElement;
const calloutSvg = document.getElementById("callout-svg") as unknown as SVGSVGElement;
const calloutLayer = document.getElementById("callout-layer") as HTMLDivElement;

const brandOrganEl = document.getElementById("brand-organ") as HTMLSpanElement;
const btnOrganBrain = document.getElementById("btn-organ-brain") as HTMLButtonElement;
const btnOrganHeart = document.getElementById("btn-organ-heart") as HTMLButtonElement;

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
let activeOrgan: OrganId = "brain";
let viewMode: ViewMode = "tripo";
let lang: NarrationLang = "en";
let explodeTarget = 0;
let explodeCurrent = 0;
let selectedPartId: AnatomyPartId | null = null;
let pulseEnabled = true;
let labelsVisible = true;
let autoTourActive = false;
let autoTourIndex = 0;

const organPairs: Partial<Record<OrganId, OrganRigPair>> = {};
const organLoadPromises: Partial<Record<OrganId, Promise<OrganRigPair>>> = {};

// Camera smooth lerp target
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
camera.position.set(...ORGAN_META.brain.defaultCamPos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 1.35;
controls.maxDistance = 6.4;
controls.maxPolarAngle = Math.PI * 0.62;
controls.target.set(...ORGAN_META.brain.defaultCamTarget);
controls.addEventListener("start", () => {
  camGoalPos = null;
  camGoalTarget = null;
});

// Museum Studio 3-Point Lighting
const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x111525, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff4ea, 2.15);
keyLight.position.set(2.6, 4.2, 3.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 12;
keyLight.shadow.camera.left = -2.4;
keyLight.shadow.camera.right = 2.4;
keyLight.shadow.camera.top = 2.6;
keyLight.shadow.camera.bottom = -1.2;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x52a8ff, 1.35);
rimLight.position.set(-3.2, 2.4, -2.6);
scene.add(rimLight);

const warmFill = new THREE.PointLight(0xff4d6d, 1.05, 8);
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

// ---------- Organ Rig Helpers ----------
function currentPair(): OrganRigPair | null {
  return organPairs[activeOrgan] ?? null;
}

function activeRig(): GenericOrganRig | null {
  const pair = currentPair();
  if (!pair) return null;
  return viewMode === "tripo" ? pair.tripo : pair.astra;
}

function syncRigVisibility(): void {
  (["brain", "heart"] as OrganId[]).forEach((org) => {
    const pair = organPairs[org];
    if (!pair) return;
    const isActiveOrg = org === activeOrgan;
    pair.tripo.root.visible = isActiveOrg && viewMode === "tripo";
    pair.astra.root.visible = isActiveOrg && viewMode === "astra";
  });
}

async function ensureOrganLoaded(organ: OrganId, onStatus?: (msg: string) => void): Promise<OrganRigPair> {
  if (organPairs[organ]) return organPairs[organ]!;
  if (organLoadPromises[organ]) return organLoadPromises[organ]!;

  const promise = (async (): Promise<OrganRigPair> => {
    if (organ === "brain") {
      onStatus?.("Building Pure GPT-6.3 Astra procedural brain (157k tris)…");
      const astra = createPureAstraBrain();
      astra.root.visible = false;
      scene.add(astra.root);

      onStatus?.("Downloading Tripo segmented brain & limbic core (6.3 MB)…");
      const tripo = await loadTripoSegmentedBrain(
        "./models/brain-segmented.glb",
        "./models/brain-limbic.glb",
        (pct) => onStatus?.(`Loading Tripo segmented brain… ${pct}%`)
      );
      tripo.root.visible = false;
      scene.add(tripo.root);

      const pair: OrganRigPair = {
        tripo,
        astra,
        tripoTextureLabel: "PBR WebP (6.6 MB)",
        tripoPipelineLabel: "Astra + Tripo v2",
        astraExplodeScale: 0.92,
      };
      organPairs.brain = pair;
      return pair;
    } else {
      onStatus?.("Building Pure GPT-6.3 Astra procedural heart (111k tris)…");
      const astra = createPureAstraHeart();
      astra.root.visible = false;
      scene.add(astra.root);

      onStatus?.("Downloading Tripo segmented heart (5.0 MB)…");
      const tripo = await loadTripoSegmentedHeart("./models/heart-segmented.glb", (pct) =>
        onStatus?.(`Loading Tripo segmented heart… ${pct}%`)
      );
      tripo.root.visible = false;
      scene.add(tripo.root);

      const pair: OrganRigPair = {
        tripo,
        astra,
        tripoTextureLabel: "PBR WebP (5.0 MB)",
        tripoPipelineLabel: "Astra + Tripo v2",
        astraExplodeScale: 0.72,
      };
      organPairs.heart = pair;
      return pair;
    }
  })();

  organLoadPromises[organ] = promise;
  return promise;
}

// ---------- Dynamic Callout DOM & SVG ----------
interface CalloutUiItem {
  id: AnatomyPartId;
  pill: HTMLButtonElement;
  labelSpan: HTMLSpanElement;
}

const calloutItems = new Map<AnatomyPartId, CalloutUiItem>();
const chipButtons = new Map<AnatomyPartId, HTMLButtonElement>();

function buildPartControls(): void {
  calloutLayer.innerHTML = "";
  partChipsContainer.innerHTML = "";
  calloutItems.clear();
  chipButtons.clear();

  const specs = PARTS_BY_ORGAN[activeOrgan];
  for (const spec of specs) {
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
    labelSpan.textContent = lang === "en" ? spec.labelEn : spec.labelZh;

    pill.append(dot, idx, labelSpan);
    pill.addEventListener("click", (e) => {
      e.stopPropagation();
      stopAutoTour();
      selectPart(spec.id, true);
    });
    calloutLayer.appendChild(pill);
    calloutItems.set(spec.id, { id: spec.id, pill, labelSpan });

    const chip = document.createElement("button");
    chip.className = "part-chip";
    chip.textContent = lang === "en" ? spec.labelEn : spec.labelZh;
    chip.addEventListener("click", () => {
      stopAutoTour();
      selectPart(spec.id, true);
    });
    partChipsContainer.appendChild(chip);
    chipButtons.set(spec.id, chip);
  }
}

function getPartTriangles(partId: AnatomyPartId): number {
  const rig = activeRig();
  if (!rig) return 0;
  const cached = rig.partTriangles?.[partId];
  if (cached !== undefined) return cached;

  const handle = rig.parts.find((p) => p.id === partId);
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

function updateOrganChrome(): void {
  const meta = ORGAN_META[activeOrgan];
  brandOrganEl.textContent = lang === "en" ? meta.titleEn : meta.titleZh;
  btnOrganBrain.classList.toggle("active", activeOrgan === "brain");
  btnOrganBrain.setAttribute("aria-selected", String(activeOrgan === "brain"));
  btnOrganHeart.classList.toggle("active", activeOrgan === "heart");
  btnOrganHeart.setAttribute("aria-selected", String(activeOrgan === "heart"));
  btnPulse.textContent = meta.pulseButtonLabel;
  btnPulse.title = meta.pulseTitle;
}

function updateTelemetryPanel(): void {
  const isTripo = viewMode === "tripo";
  const meta = ORGAN_META[activeOrgan];
  const pair = currentPair();

  btnModeTripo.classList.toggle("active", isTripo);
  btnModeTripo.setAttribute("aria-selected", String(isTripo));
  btnModeAstra.classList.toggle("active", !isTripo);
  btnModeAstra.setAttribute("aria-selected", String(!isTripo));

  ringMat.color.setHex(isTripo ? 0x38e2a6 : 0xf59e0b);

  if (isTripo && pair) {
    telemetryModeTag.textContent = "TRIPO SEGMENTED";
    telemetryModeTag.className = "telemetry-tag tag-tripo";
    statTris.textContent = pair.tripo.triangleCount.toLocaleString();
    statParts.textContent = `${pair.tripo.rawPartCount ?? 7} → 7 groups`;
    statTex.textContent = pair.tripoTextureLabel;
    statPipe.textContent = pair.tripoPipelineLabel;
    telemetryVerdict.textContent = lang === "en" ? meta.tripoVerdictEn : meta.tripoVerdictZh;
  } else if (pair) {
    telemetryModeTag.textContent = "PURE CODE BASELINE";
    telemetryModeTag.className = "telemetry-tag tag-astra";
    statTris.textContent = pair.astra.triangleCount.toLocaleString();
    statParts.textContent = "7 procedural";
    statTex.textContent = "Vertex + Canvas";
    statPipe.textContent = "GPT-6.3 Astra only";
    telemetryVerdict.textContent = lang === "en" ? meta.astraVerdictEn : meta.astraVerdictZh;
  }
}

function updateExplainerPanel(): void {
  const meta = ORGAN_META[activeOrgan];
  const specs = PARTS_BY_ORGAN[activeOrgan];
  const rig = activeRig();

  for (const spec of specs) {
    const label = lang === "en" ? spec.labelEn : spec.labelZh;
    const item = calloutItems.get(spec.id);
    if (item) item.labelSpan.textContent = label;
    const chip = chipButtons.get(spec.id);
    if (chip) {
      chip.textContent = label;
      chip.classList.toggle("active", selectedPartId === spec.id);
    }
  }

  if (!selectedPartId) {
    partTagEl.textContent = "00 · OVERVIEW";
    partTagEl.style.color = meta.accentHex;
    partTitleEl.textContent = lang === "en" ? meta.overviewTitleEn : meta.overviewTitleZh;
    partDescEl.innerHTML = lang === "en" ? meta.overviewDescEn : meta.overviewDescZh;
    partMetricLabelEl.textContent = lang === "en" ? meta.overviewMetricLabelEn : meta.overviewMetricLabelZh;
    partMetricValEl.textContent = meta.overviewMetricVal;
    partTrisValEl.textContent = rig ? `${rig.triangleCount.toLocaleString()} tris` : "—";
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

async function setOrgan(next: OrganId, immediate = false): Promise<void> {
  if (activeOrgan === next && organPairs[next]) return;
  stopAutoTour();
  narrator.stop();

  const needsLoad = !organPairs[next];
  if (needsLoad) {
    loadingOverlay.classList.remove("hidden");
    loaderSub.textContent = `Loading ${ORGAN_META[next].titleEn}…`;
  }

  await ensureOrganLoaded(next, (msg) => {
    loaderSub.textContent = msg;
  });

  activeOrgan = next;
  selectedPartId = null;
  buildPartControls();
  syncRigVisibility();

  const pair = currentPair()!;
  pair.tripo.setHighlight(null);
  pair.astra.setHighlight(null);
  pair.tripo.setExplode(explodeCurrent);
  pair.astra.setExplode(explodeCurrent * pair.astraExplodeScale);

  const meta = ORGAN_META[activeOrgan];
  if (immediate) {
    camGoalPos = null;
    camGoalTarget = null;
    camera.position.set(...meta.defaultCamPos);
    controls.target.set(...meta.defaultCamTarget);
    controls.update();
  } else {
    camGoalPos = new THREE.Vector3(...meta.defaultCamPos);
    camGoalTarget = new THREE.Vector3(...meta.defaultCamTarget);
  }

  updateOrganChrome();
  updateTelemetryPanel();
  updateExplainerPanel();

  if (needsLoad) {
    loadingOverlay.classList.add("hidden");
  }
}

function setMode(next: ViewMode): void {
  if (viewMode === next) return;
  viewMode = next;
  syncRigVisibility();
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

function focusCameraOnPart(partId: AnatomyPartId): void {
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

function selectPart(partId: AnatomyPartId | null, speakNow: boolean, onNarrationDone?: () => void): void {
  selectedPartId = partId;
  const pair = currentPair();
  pair?.tripo.setHighlight(selectedPartId);
  pair?.astra.setHighlight(selectedPartId);
  updateExplainerPanel();

  if (partId) {
    const minExplode = partId === "limbic_core" ? 0.85 : 0.65;
    if (explodeTarget < minExplode) {
      setExplodeTarget(minExplode);
    }
    focusCameraOnPart(partId);
    if (speakNow) {
      const spec = ANATOMY_BY_ID[partId];
      narrator.speak(partId, spec.narrationEn, spec.narrationZh, onNarrationDone);
    }
  } else {
    narrator.stop();
    const meta = ORGAN_META[activeOrgan];
    camGoalPos = new THREE.Vector3(...meta.defaultCamPos);
    camGoalTarget = new THREE.Vector3(...meta.defaultCamTarget);
  }
}

function startAutoTour(): void {
  autoTourActive = true;
  autoTourIndex = 0;
  btnTour.classList.add("active");
  setExplodeTarget(0.86);

  const specs = PARTS_BY_ORGAN[activeOrgan];
  const stepTour = () => {
    if (!autoTourActive) return;
    if (autoTourIndex >= specs.length) {
      stopAutoTour();
      selectPart(null, false);
      return;
    }
    const spec = specs[autoTourIndex++]!;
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
    id: AnatomyPartId;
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
    if (!spec || !calloutItems.has(handle.id)) continue;

    projVec.copy(handle.anchorLocal);
    handle.meshGroup.localToWorld(projVec);
    projVec.project(camera);

    const ax = (projVec.x * 0.5 + 0.5) * w;
    const ay = (-projVec.y * 0.5 + 0.5) * h;

    const side: "left" | "right" = ax < cx ? "left" : "right";
    const leftEdge = w < 980 ? 14 : Math.max(342, cx - Math.min(310, w * 0.25));
    const rightEdge = w < 980 ? w - 14 : Math.min(w - 364, cx + Math.min(310, w * 0.25));
    const item: Projected = {
      id: handle.id,
      ax,
      ay,
      lx: side === "left" ? leftEdge : rightEdge,
      ly: THREE.MathUtils.clamp(ay, 102, h - 126),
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
    ui.pill.classList.toggle("side-left", p.side === "left");
    ui.pill.classList.toggle("side-right", p.side === "right");
    ui.pill.classList.toggle("active", isActive);
    ui.pill.classList.toggle("dimmed", isDimmed);

    const pillW = ui.pill.offsetWidth || 130;
    const innerEdgeX = p.side === "left" ? p.lx + pillW : p.lx - pillW;
    const elbowX = p.side === "left" ? innerEdgeX + 18 : innerEdgeX - 18;
    const lineOpacity = isDimmed ? 0.16 : isActive ? 0.95 : 0.48;
    const strokeW = isActive ? 2 : 1.25;
    svgParts.push(
      `<polyline points="${p.ax.toFixed(1)},${p.ay.toFixed(1)} ${elbowX.toFixed(1)},${p.ly.toFixed(1)} ${innerEdgeX.toFixed(1)},${p.ly.toFixed(1)}" fill="none" stroke="${p.accent}" stroke-opacity="${lineOpacity}" stroke-width="${strokeW}" />` +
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
  if (dx * dx + dy * dy > 25) return;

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
    const foundId = curr?.userData.partId as AnatomyPartId | undefined;
    if (foundId) {
      stopAutoTour();
      selectPart(foundId, true);
    }
  }
});

// ---------- UI Event Bindings ----------
btnOrganBrain.addEventListener("click", () => {
  void setOrgan("brain");
});
btnOrganHeart.addEventListener("click", () => {
  void setOrgan("heart");
});

btnModeTripo.addEventListener("click", () => setMode("tripo"));
btnModeAstra.addEventListener("click", () => setMode("astra"));

btnLang.addEventListener("click", () => {
  lang = lang === "en" ? "zh" : "en";
  narrator.setLang(lang);
  narrator.stop();
  updateOrganChrome();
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
    const meta = ORGAN_META[activeOrgan];
    narrator.speak(`overview_${activeOrgan}`, meta.overviewNarrationEn, meta.overviewNarrationZh);
  }
});

btnMute.addEventListener("click", () => {
  const next = !narrator.isMuted();
  narrator.setMuted(next);
  btnMute.textContent = next ? "🔇" : "🔊";
});

window.addEventListener("keydown", (e) => {
  if (document.activeElement?.tagName === "INPUT") return;
  if (e.code === "Space") {
    e.preventDefault();
    setMode(viewMode === "tripo" ? "astra" : "tripo");
  } else if (e.code === "Digit1") {
    void setOrgan("brain");
  } else if (e.code === "Digit2") {
    void setOrgan("heart");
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

// Expose deterministic QA hooks for automated visual verification & video capture
interface ExplainerApi {
  setOrgan: (organ: OrganId) => Promise<void>;
  setMode: (m: ViewMode) => void;
  setExplodeImmediate: (t: number) => void;
  selectPart: (id: AnatomyPartId | null) => void;
  setCamera: (pos: [number, number, number], target: [number, number, number]) => void;
  setLabelsVisible: (v: boolean) => void;
  isReady: () => boolean;
}

declare global {
  interface Window {
    __EXPLAINER_APP__?: ExplainerApi;
    __HEART_APP__?: ExplainerApi;
  }
}

const api: ExplainerApi = {
  setOrgan: (organ) => setOrgan(organ, true),
  setMode: (m) => setMode(m),
  setExplodeImmediate: (t) => {
    setExplodeTarget(t);
    explodeCurrent = explodeTarget;
    const pair = currentPair();
    if (pair) {
      pair.tripo.setExplode(explodeCurrent);
      pair.astra.setExplode(explodeCurrent * pair.astraExplodeScale);
    }
  },
  selectPart: (id) => selectPart(id, false),
  setCamera: (pos, target) => {
    camGoalPos = null;
    camGoalTarget = null;
    camera.position.set(...pos);
    controls.target.set(...target);
    controls.update();
  },
  setLabelsVisible: (v) => {
    labelsVisible = v;
    btnLabels.classList.toggle("active", labelsVisible);
  },
  isReady: () => Boolean(currentPair()),
};

window.__EXPLAINER_APP__ = api;
window.__HEART_APP__ = api;

// ---------- Animation Loop ----------
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  explodeCurrent = THREE.MathUtils.lerp(explodeCurrent, explodeTarget, 1 - Math.exp(-8 * dt));
  if (Math.abs(explodeCurrent - explodeTarget) < 0.001) explodeCurrent = explodeTarget;

  const pair = currentPair();
  if (pair) {
    pair.tripo.setExplode(explodeCurrent);
    pair.astra.setExplode(explodeCurrent * pair.astraExplodeScale);
    pair.tripo.setPulse(elapsed, pulseEnabled, explodeCurrent);
    pair.astra.setPulse(elapsed, pulseEnabled, explodeCurrent);
  }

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
  // Support ?organ=heart deep-link while defaulting to Human Brain
  const params = new URLSearchParams(window.location.search);
  const initialOrgan: OrganId = params.get("organ") === "heart" ? "heart" : "brain";
  activeOrgan = initialOrgan;

  buildPartControls();
  updateOrganChrome();
  animate();

  await ensureOrganLoaded(initialOrgan, (msg) => {
    loaderSub.textContent = msg;
  });

  const meta = ORGAN_META[activeOrgan];
  camera.position.set(...meta.defaultCamPos);
  controls.target.set(...meta.defaultCamTarget);
  controls.update();

  syncRigVisibility();
  updateTelemetryPanel();
  updateExplainerPanel();

  loadingOverlay.classList.add("hidden");
}

init().catch((err) => {
  console.error("Failed to initialize anatomy explainer:", err);
  loaderSub.textContent = `Load error: ${err instanceof Error ? err.message : String(err)}`;
});
