# Human Heart 3D Exploded Explainer — GPT-6.3 Astra × Tripo

> **Live Demo**: [https://astra-heart-explainer.tripo.page](https://astra-heart-explainer.tripo.page)  
> **Companion Routing Skill**: [`TripoGrowthLab/vibe-3d-router`](https://github.com/TripoGrowthLab/vibe-3d-router)

An interactive 3D anatomy exploded-view & voice explainer built to compare—side by side, in the exact same camera, lighting, and explosion slider—what **Pure GPT-6.3 Astra procedural Three.js code** achieves versus **GPT-6.3 Astra + Tripo semantic segmentation (`v2.0`)**.

[English](./README.md) · [简体中文](./README.zh-CN.md)

---

## Why This Demo Is Fair (Zero Strawman)

- **Left / Code Baseline (`Pure GPT-6.3 Astra Code`)**: Genuinely authored by `gpt-6.3-astra` (`reasoningEffort: high`) in pure Three.js (`src/scene/pureAstraHeart.ts` — 111,686 procedural triangles, 7 separate anatomical groups, custom fiber textures, zero external meshes).
- **Right / Hybrid Workflow (`Astra + Tripo Segmented`)**: `gpt-6.3-astra` built the interactive exploded-view web app, 3D-to-2D SVG callout arrows, and voice tour; **Tripo** generated the detailed anatomical sculpture and semantically segmented it into **24 independent PBR parts** (optimized from 52.8 MB down to **5.0 MB**, zero-WASM CSP-safe glTF with `KHR_mesh_quantization` + 1K WebP).

Press **`Space`** at any moment to hot-swap between both models in place.

---

## Features

- **Hot-Swap Comparison (`Space`)**: Instant switch between `Astra + Tripo Segmented` (258k tris, 24 parts → 7 anatomical groups) and `Pure GPT-6.3 Astra Code` (111k tris, 7 procedural groups).
- **Interactive Exploded View (`0% – 100%`)**: Smooth radial separation with subtle per-subpart depth and a **72 BPM** cardiac pulse.
- **Dynamic 3D → 2D Callout Arrows**: Real-time projected SVG leader lines with vertical overlap avoidance.
- **Zero-Key Bilingual Voice Narration (`EN / 中文`)**: Click any 3D structure or callout pill to focus the camera and trigger guided medical narration (Web Speech API), plus **Auto Tour**.
- **Strict-CSP Static Build**: Zero external fonts, zero WebAssembly decoders—ready for static edge hosting.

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
