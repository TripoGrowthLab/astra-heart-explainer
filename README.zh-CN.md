# 人脑 & 心脏 3D 交互爆炸图与语音拆解展厅 — GPT-6.3 Astra × Tripo

> **在线试玩**：[https://astra-heart-explainer.tripo.page](https://astra-heart-explainer.tripo.page)  
> **配套开源路由 Skill**：[`TripoGrowthLab/vibe-3d-router`](https://github.com/TripoGrowthLab/vibe-3d-router)

同机位、同灯光、同爆炸滑块、同标注系统，沿 **Heart → Brain** 难度阶梯实时对比 **纯 GPT-6.3 Astra 代码手写解剖模型** 与 **GPT-6.3 Astra 写交互 + Tripo 雕塑并语义分件的高精度模型**。

[English](./README.md) · [简体中文](./README.zh-CN.md)

---

## 零稻草人对照

| 展品 | 纯代码对照组（`Pure GPT-6.3 Astra Code`，`high`） | 黄金协同组（`Astra + Tripo Segmented`） |
| :--- | :--- | :--- |
| **人类大脑**（首屏默认 · 高有机复杂度） | [src/scene/pureAstraBrain.ts](./src/scene/pureAstraBrain.ts) — **157,376 面**，双侧 4 脑叶 + 小脑 + 脑干 + 内部胼胝体/海马体 | **323,539 面**（`segment v2.0` 沿真实脑沟分件 + 完整小脑/脑干 + Tripo 雕塑深层边缘系统，**6.6 MB** 零 WASM WebP GLB） |
| **人类心脏**（按 `2` 懒加载切换） | [src/scene/pureAstraHeart.ts](./src/scene/pureAstraHeart.ts) — **111,686 面**，7 大独立解剖组 | **258,102 面**（24 个 PBR 语义分件 → 7 组，**5.0 MB** 零 WASM WebP GLB） |

按 **`空格键（Space）`** 随时原地热切两套模型，按 **`1` / `2`** 在 **人脑 / 心脏** 间切换。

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
