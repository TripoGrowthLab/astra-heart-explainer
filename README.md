# Human Brain & Heart 3D Exploded Explainer — GPT-6.3 Astra × Tripo

> **Live Demo**: [https://astra-heart-explainer.tripo.page](https://astra-heart-explainer.tripo.page)  
> **Companion Routing Skill**: [`TripoGrowthLab/vibe-3d-router`](https://github.com/TripoGrowthLab/vibe-3d-router)

An interactive 3D anatomy exploded-view & voice explainer built to compare—side by side, in the exact same camera, lighting, and explosion slider—what **Pure GPT-6.3 Astra procedural Three.js code** achieves versus **GPT-6.3 Astra + Tripo semantic segmentation (`v2.0`)**, across a `Heart → Brain` organic complexity ladder.

[English](./README.md) · [简体中文](./README.zh-CN.md)

---

## Why This Demo Is Fair (Zero Strawman)

| Specimen | Pure GPT-6.3 Astra Code (`reasoningEffort: high`) | Astra + Tripo Segmented (`H-Series + segment v2.0`) |
| :--- | :--- | :--- |
| **Human Brain** *(Default · Organic Max)* | [src/scene/pureAstraBrain.ts](./src/scene/pureAstraBrain.ts) — **157,376 tris**, 7 procedural structures (bilateral 4 cortical lobes + cerebellum + brainstem + nested limbic core) | **323,539 tris** (sulcal-cut lobes + intact cerebellum/brainstem + Tripo sculpted corpus callosum/thalamus/hippocampus core, **6.6 MB** zero-WASM WebP glTF) |
| **Human Heart** *(Key `2` · Tubular Baseline)* | [src/scene/pureAstraHeart.ts](./src/scene/pureAstraHeart.ts) — **111,686 tris**, 7 procedural anatomical groups | **258,102 tris** (24 segmented PBR parts → 7 anatomical groups, **5.0 MB** zero-WASM WebP glTF) |

Press **`Space`** at any moment to hot-swap between both models in place. Press **`1`** / **`2`** (or use the top-left Specimen Ladder) to switch between **Human Brain** and **Human Heart**.

---

## Features

- **Hot-Swap Comparison (`Space`)**: Instant switch between `Astra + Tripo Segmented` and `Pure GPT-6.3 Astra Code` at any explosion depth.
- **Difficulty Ladder (`1` Brain / `2` Heart)**: Starts on Human Brain (dense gyri/sulci, cerebellar folia, deep limbic core); lazy-loads Human Heart on demand.
- **Interactive Exploded View (`0% – 100%`)**: Smooth radial & bilateral separation exposing deep internal anatomy, plus physiological neural/cardiac pulse.
- **Dynamic 3D → 2D Callout Arrows**: Real-time projected SVG leader lines with vertical overlap avoidance and HUD edge clamping.
- **Zero-Key Bilingual Voice Narration (`EN / 中文`)**: Click any 3D structure or callout pill to focus the camera and trigger guided medical narration (Web Speech API), plus **Auto Tour**.
- **Strict-CSP Static Build**: Zero external fonts, zero WebAssembly decoders (`KHR_mesh_quantization` + 1K WebP)—ready for static edge hosting.

---

## Run Locally

```bash
bun install
bun run dev
```

Build static bundle:

```bash
bun run build
```

---

## Pair With Our Routing Skill

Want your coding agent (GPT-6.3 Astra / Codex, Claude Code, Cursor) to automatically know when to write procedural code vs route hero characters, creatures, or segmented anatomy to Tripo Studio MCP?

```bash
npx skills add Tripo-Developer/Tripo-Studio-MCP
npx skills add TripoGrowthLab/vibe-3d-router
```

See [`TripoGrowthLab/vibe-3d-router`](https://github.com/TripoGrowthLab/vibe-3d-router) for the full 18-case blinded benchmark report.

---

## License

[MIT](./LICENSE) © 2026 Tripo 3D Growth Engineering
