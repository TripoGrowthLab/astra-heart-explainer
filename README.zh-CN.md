# 人体心脏 3D 交互爆炸图与语音拆解展厅 — GPT-6.3 Astra × Tripo

> **在线试玩**：[https://astra-heart-explainer.tripo.page](https://astra-heart-explainer.tripo.page)  
> **配套开源路由 Skill**：[`TripoGrowthLab/vibe-3d-router`](https://github.com/TripoGrowthLab/vibe-3d-router)

同机位、同灯光、同爆炸滑块、同标注系统实时对比 **纯 GPT-6.3 Astra 代码手写心脏** 与 **GPT-6.3 Astra 写交互 + Tripo 生成并语义分件的高精解剖心脏**。

[English](./README.md) · [简体中文](./README.zh-CN.md)

---

## 零稻草人对照

- **纯代码对照组（`Pure GPT-6.3 Astra Code`）**：由真身 `gpt-6.3-astra`（`high`）在公平条件下纯 Three.js 手写（[src/scene/pureAstraHeart.ts](./src/scene/pureAstraHeart.ts)，111,686 个三角面、7 大独立解剖组、零外部模型）。
- **黄金协同组（`Astra + Tripo Segmented`）**：GPT-6.3 Astra 负责爆炸图交互、动态 3D 引线投影与语音导览；Tripo 生成高精度解剖模型并完成 `v2.0` 语义分件（24 个独立 PBR 分件，从 52.8 MB 压缩至 **5.0 MB** 零 WASM 依赖 GLB，支持严苛 CSP 静态托管秒开）。

按 **`空格键（Space）`** 随时原地切换两套模型。

---

## 本地运行

```bash
bun install
bun run dev
```

## 配套路由 Skill（Codex / Claude Code / Cursor）

```bash
npx skills add Tripo-Developer/Tripo-Studio-MCP
npx skills add TripoGrowthLab/vibe-3d-router
```

## License

[MIT](./LICENSE) © 2026 Tripo 3D Growth Engineering
