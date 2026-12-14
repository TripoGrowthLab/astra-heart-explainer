export type OrganId = "brain" | "heart";

export type HeartPartId =
  | "aortic_arch"
  | "pulmonary_trunk"
  | "vena_cava"
  | "left_ventricle"
  | "right_ventricle"
  | "atria"
  | "coronary_vessels";

export type BrainPartId =
  | "frontal_lobe"
  | "parietal_lobe"
  | "temporal_lobe"
  | "occipital_lobe"
  | "cerebellum"
  | "brainstem"
  | "limbic_core";

export type AnatomyPartId = BrainPartId | HeartPartId;

export interface AnatomyPartSpec<T extends AnatomyPartId = AnatomyPartId> {
  id: T;
  order: number;
  labelEn: string;
  labelZh: string;
  shortTag: string;
  accentHex: string;
  roleEn: string;
  roleZh: string;
  metricLabel: string;
  metricValue: string;
  narrationEn: string;
  narrationZh: string;
  matchHints: string[];
  focusOffset: [number, number, number];
}

export interface OrganMetadata {
  id: OrganId;
  badgeEn: string;
  badgeZh: string;
  difficultyTag: string;
  titleEn: string;
  titleZh: string;
  overviewTitleEn: string;
  overviewTitleZh: string;
  overviewDescEn: string;
  overviewDescZh: string;
  overviewMetricLabelEn: string;
  overviewMetricLabelZh: string;
  overviewMetricVal: string;
  overviewNarrationEn: string;
  overviewNarrationZh: string;
  pulseButtonLabel: string;
  pulseTitle: string;
  accentHex: string;
  defaultCamPos: [number, number, number];
  defaultCamTarget: [number, number, number];
  tripoVerdictEn: string;
  tripoVerdictZh: string;
  astraVerdictEn: string;
  astraVerdictZh: string;
}

export const ORGAN_META: Record<OrganId, OrganMetadata> = {
  brain: {
    id: "brain",
    badgeEn: "Human Brain",
    badgeZh: "人类大脑",
    difficultyTag: "ORGANIC MAX",
    titleEn: "Human Brain",
    titleZh: "人类大脑",
    overviewTitleEn: "Anatomical Human Brain",
    overviewTitleZh: "高精度人类大脑深度解剖",
    overviewDescEn:
      "Drag the explosion slider to peel apart cortical lobes and expose the deep corpus callosum & hippocampus, or click any structure for guided narration. Press <strong>Space</strong> to hot-swap against Pure GPT-6.3 Astra code.",
    overviewDescZh:
      "拖动底部爆炸图滑块展开大脑皮层沟回、小脑褶皱与深层胼胝体/海马体，或点击任意脑区听取语音讲解。按 <strong>空格键</strong> 实时切换对比纯 GPT-6.3 Astra 代码版。",
    overviewMetricLabelEn: "Cortical Neurons",
    overviewMetricLabelZh: "神经元规模",
    overviewMetricVal: "~86 Billion",
    overviewNarrationEn:
      "This interactive exhibit pushes procedural 3D code to its biological limit: comparing a purely coded Three.js human brain authored by GPT-6.3 Astra against a museum-grade sculpted and semantically segmented Tripo brain. Drag the explosion slider to reveal the deep corpus callosum and hippocampus inside.",
    overviewNarrationZh:
      "本展厅将纯代码 3D 推向有机几何极限：实时对比由 GPT-6.3 Astra 纯 Three.js 手写的人脑，与 Tripo 雕塑并语义分件的高精度解剖人脑。拖动滑块即可展开大脑皮层，露出深层的胼胝体与海马体。",
    pulseButtonLabel: "≈ Neural Pulse",
    pulseTitle: "Toggle subtle cerebral perfusion & neural wave pulse",
    accentHex: "#ff6b9d",
    defaultCamPos: [0.16, 1.12, 3.62],
    defaultCamTarget: [0, 0.94, 0],
    tripoVerdictEn:
      "GPT-6.3 Astra built the exploded-view app, 3D callout projection & voice tour. Tripo sculpted the dense cortical gyri/sulci, cerebellar folia, and deep limbic core.",
    tripoVerdictZh:
      "GPT-6.3 Astra 编写整套爆炸拆解交互、3D 动态引线与语音导览；Tripo 雕塑并语义分件出真实大脑沟回、小脑褶皱与深层边缘系统。",
    astraVerdictEn:
      "Zero strawman: genuinely authored by GPT-6.3 Astra in pure Three.js code. Unlike tubular hearts, non-repeating cortical gyri, sulci & cerebellar folia expose the real ceiling of procedural math.",
    astraVerdictZh:
      "零稻草人对照：由 GPT-6.3 Astra 本尊纯 Three.js 代码手写。相比偏管道结构的心脏，非重复的大脑皮层沟回与小脑细密褶皱直接拉开了程序化数学几何的真实上限。",
  },
  heart: {
    id: "heart",
    badgeEn: "Human Heart",
    badgeZh: "人类心脏",
    difficultyTag: "TUBULAR",
    titleEn: "Human Heart",
    titleZh: "人类心脏",
    overviewTitleEn: "Anatomical Human Heart",
    overviewTitleZh: "高精度人体心脏解剖",
    overviewDescEn:
      "Drag the explosion slider to inspect separated chambers and great vessels, or click any structure for guided voice narration. Press <strong>Space</strong> to hot-swap against Pure GPT-6.3 Astra code.",
    overviewDescZh:
      "拖动下方爆炸图滑块展开心脏腔室与大血管，或点击任意解剖部位触发 AI 语音讲解。按 <strong>空格键</strong> 实时切换对比纯 GPT-6.3 Astra 代码版。",
    overviewMetricLabelEn: "Resting Heart Rate",
    overviewMetricLabelZh: "静息心率",
    overviewMetricVal: "72 BPM",
    overviewNarrationEn:
      "This interactive exhibit compares a purely procedural Three.js human heart authored by GPT-6.3 Astra against a semantically segmented anatomical mesh created with Tripo. Drag the explosion slider or click any vessel to explore.",
    overviewNarrationZh:
      "本互动展厅实时对比由 GPT-6.3 Astra 纯 Three.js 代码手写的人体心脏，与 Tripo 生成并语义分件的高精度解剖模型。拖动底部滑块展开爆炸图，或点击任意大血管听取拆解讲解。",
    pulseButtonLabel: "♥ 72 BPM",
    pulseTitle: "Toggle 72 BPM cardiac pulse",
    accentHex: "#ff4d6d",
    defaultCamPos: [0.18, 1.14, 3.45],
    defaultCamTarget: [0, 0.94, 0],
    tripoVerdictEn:
      "GPT-6.3 Astra built the interactive exploded-view app, dynamic 3D callouts & voice tour. Tripo generated and semantically segmented the museum-grade anatomy.",
    tripoVerdictZh:
      "GPT-6.3 Astra 编写整套爆炸图交互、动态 3D 引线与语音导览；Tripo 生成并语义分件出真实高精度解剖心脏。",
    astraVerdictEn:
      "Zero strawman: genuinely authored by GPT-6.3 Astra in pure Three.js code (111k procedural triangles). Tubular vessels are code's comfort zone—switch to Human Brain to see organic complexity break procedural math.",
    astraVerdictZh:
      "零稻草人对照：由 GPT-6.3 Astra 本尊纯 Three.js 代码手写（11.1 万面）。管道与椭球属于纯代码舒适区——切换至「人类大脑」可直观看到高有机复杂度下的反差。",
  },
};

export const BRAIN_PARTS: AnatomyPartSpec<BrainPartId>[] = [
  {
    id: "frontal_lobe",
    order: 1,
    labelEn: "Frontal Lobe",
    labelZh: "额叶",
    shortTag: "01 · EXECUTIVE & MOTOR",
    accentHex: "#ff6b8b",
    roleEn:
      "Largest cerebral lobe governing planning, working memory, speech production (Broca's area), and voluntary motor control across its deeply folded precentral gyrus.",
    roleZh:
      "大脑最大的脑叶，负责决策规划、工作记忆、语言表达（布罗卡区）以及中央前回的精细运动控制。",
    metricLabel: "Cortex Share",
    metricValue: "~41% volume",
    narrationEn:
      "Occupying the anterior third of the cerebrum, the frontal lobe is the command center for executive planning, personality, Broca's speech motor area, and voluntary movement along the precentral gyrus.",
    narrationZh:
      "额叶占据大脑前半部，是执行决策、人格控制、语言运动中枢（布罗卡区）以及中央前回自主运动的核心司令部。",
    matchHints: ["frontal", "anterior", "prefrontal"],
    focusOffset: [-0.85, 0.45, 1.65],
  },
  {
    id: "parietal_lobe",
    order: 2,
    labelEn: "Parietal Lobe",
    labelZh: "顶叶",
    shortTag: "02 · SOMATOSENSORY",
    accentHex: "#f59e0b",
    roleEn:
      "Superior-posterior crown behind the central sulcus, integrating touch, temperature, spatial navigation, and proprioceptive body maps.",
    roleZh:
      "位于中央沟后方的顶部脑叶，整合触觉、痛温觉、空间定位与身体感知地图。",
    metricLabel: "Key Landmark",
    metricValue: "Central Sulcus",
    narrationEn:
      "Crowning the upper hemisphere behind the central sulcus, the parietal lobe stitches touch, proprioception, and visual cues into a continuous three-dimensional map of your body in space.",
    narrationZh:
      "顶叶横跨中央沟后上方，将触觉、本体感觉与视觉信号实时融合，构建大脑对身体和三维空间的连续感知。",
    matchHints: ["parietal", "crown", "superior"],
    focusOffset: [0.15, 0.85, 1.55],
  },
  {
    id: "temporal_lobe",
    order: 3,
    labelEn: "Temporal Lobe",
    labelZh: "颞叶",
    shortTag: "03 · AUDITORY & MEMORY",
    accentHex: "#38bdf8",
    roleEn:
      "Lateral lobe tucked below the Sylvian fissure, housing primary auditory cortex, language comprehension (Wernicke's area), and object recognition.",
    roleZh:
      "位于外侧裂下方的侧脑叶，承载初级听觉皮层、语言理解（韦尼克区）与人脸/物体识别。",
    metricLabel: "Primary Boundary",
    metricValue: "Sylvian Fissure",
    narrationEn:
      "Nestled beneath the lateral Sylvian fissure, the temporal lobe decodes sound and spoken language, recognizes faces, and links directly into the deep hippocampal memory circuit.",
    narrationZh:
      "颞叶紧贴外侧裂下方，负责听觉解析、口语理解与面孔识别，并与深处的海马记忆回路紧密相连。",
    matchHints: ["temporal", "lateral", "sylvian"],
    focusOffset: [-0.15, -0.05, 1.75],
  },
  {
    id: "occipital_lobe",
    order: 4,
    labelEn: "Occipital Lobe",
    labelZh: "枕叶",
    shortTag: "04 · VISUAL CORTEX",
    accentHex: "#a78bfa",
    roleEn:
      "Posterior cortical pole seated above the cerebellum, dedicating dense gyral folds around the calcarine sulcus to edge, color, motion, and depth vision.",
    roleZh:
      "位于小脑正上方的后极脑叶，围绕距状沟密集折叠，专司边缘、色彩、运动与立体视觉解码。",
    metricLabel: "Primary Area",
    metricValue: "V1–V5 Cortex",
    narrationEn:
      "At the posterior pole of the cerebrum, the occipital lobe processes raw retinal signals across visual areas V1 through V5, reconstructing color, motion, edges, and depth in real time.",
    narrationZh:
      "枕叶位于大脑最后极，通过 V1 至 V5 视觉皮层层级解码视网膜信号，实时重建色彩、运动轨迹与立体深度。",
    matchHints: ["occipital", "posterior", "visual"],
    focusOffset: [0.95, 0.35, 1.55],
  },
  {
    id: "cerebellum",
    order: 5,
    labelEn: "Cerebellum",
    labelZh: "小脑",
    shortTag: "05 · MOTOR COORDINATION",
    accentHex: "#fb7185",
    roleEn:
      "Finely foliated 'little brain' packed with tightly parallel horizontal ridges (folia), containing over half the brain's neurons for balance and millisecond motor timing.",
    roleZh:
      "表面布满细密平行树状褶皱（小脑叶），仅占脑体积一成却汇聚全脑过半神经元，负责平衡与毫秒级动作校准。",
    metricLabel: "Neuron Density",
    metricValue: ">50% of brain",
    narrationEn:
      "Tucked beneath the occipital lobe, the cerebellum packs more than half of all human neurons into razor-fine parallel folds called folia—tuning balance, posture, and millisecond motor precision.",
    narrationZh:
      "小脑隐藏于枕叶下方，细密平行的树状沟纹收纳了全脑超过一半的神经元，实现姿态平衡与毫秒级精细运动协调。",
    matchHints: ["cerebellum", "folia", "little_brain"],
    focusOffset: [0.9, -0.35, 1.45],
  },
  {
    id: "brainstem",
    order: 6,
    labelEn: "Brainstem (Pons & Medulla)",
    labelZh: "脑干（脑桥与延髓）",
    shortTag: "06 · AUTONOMIC RELAY",
    accentHex: "#38e2a6",
    roleEn:
      "Midbrain, bulging pons, and tapered medulla oblongata linking the brain to the spinal cord—regulating breathing, heart rate, sleep cycles, and cranial nerves.",
    roleZh:
      "由中脑、隆起的脑桥与锥形延髓构成的生命中枢通道，连接脊髓并调控呼吸、心跳与睡眠节律。",
    metricLabel: "Cranial Nerves",
    metricValue: "CN III – XII",
    narrationEn:
      "Descending from the midbrain through the rounded pons into the medulla oblongata, the brainstem routes every ascending sensory tract and descending motor command while sustaining breathing and heart rhythm.",
    narrationZh:
      "脑干自中脑向下经由脑桥延续至延髓，既是大脑与脊髓之间全部神经束的总干道，也是维系自主呼吸与心跳节律的生命中枢。",
    matchHints: ["brainstem", "pons", "medulla", "stem", "stalk"],
    focusOffset: [0.15, -0.55, 1.55],
  },
  {
    id: "limbic_core",
    order: 7,
    labelEn: "Corpus Callosum & Limbic Core",
    labelZh: "胼胝体与边缘系统（海马 / 丘脑）",
    shortTag: "07 · DEEP MEMORY & RELAY",
    accentHex: "#facc15",
    roleEn:
      "Nested deep inside the cerebral vault: the white-matter corpus callosum arch uniting both hemispheres above paired thalami, C-curved hippocampi, and fornix.",
    roleZh:
      "藏于大脑深处的内核架构：连接左右半球的白质胼胝体弓、中央丘脑中继站，以及呈 C 形卷曲的海马体与穹窿。",
    metricLabel: "Callosal Fibers",
    metricValue: "~200M axons",
    narrationEn:
      "Hidden deep between the separating hemispheres lies the limbic core: two hundred million white-matter axons form the arched corpus callosum above the sensory-relay thalamus and the C-shaped hippocampi that consolidate long-term memory.",
    narrationZh:
      "随着左右大脑皮层向外展开，深层的边缘内核完整显露：约两亿条白质纤维组成胼胝体桥连接双半球，下方环抱着感觉中继站丘脑与负责长时记忆巩固的海马体。",
    matchHints: ["limbic", "callosum", "hippocampus", "thalamus", "fornix", "inner"],
    focusOffset: [0.12, 0.25, 1.48],
  },
];

export const HEART_PARTS: AnatomyPartSpec<HeartPartId>[] = [
  {
    id: "aortic_arch",
    order: 1,
    labelEn: "Aortic Arch",
    labelZh: "主动脉弓",
    shortTag: "01 · SYSTEMIC OUTFLOW",
    accentHex: "#ff5a5f",
    roleEn:
      "Main arterial highway distributing oxygenated blood from the left ventricle to the head, arms, and body via three superior branches.",
    roleZh: "从左心室出发的主动脉干弯弓，经顶部三条分支向头部、上肢及全身输送富氧动脉血。",
    metricLabel: "Peak Systolic Pressure",
    metricValue: "~120 mmHg",
    narrationEn:
      "The aortic arch curves over the top of the heart, carrying high-pressure oxygenated blood out of the left ventricle. Its three superior branches—the brachiocephalic, left common carotid, and left subclavian arteries—supply the brain and upper body.",
    narrationZh:
      "主动脉弓横跨心脏顶部，承接左心室泵出的高压富氧血，并通过顶部的头臂干、左颈总动脉与左锁骨下动脉为大脑与上肢供血。",
    matchHints: ["aorta", "aortic", "arch", "artery_top", "branch"],
    focusOffset: [0.3, 0.55, 1.55],
  },
  {
    id: "pulmonary_trunk",
    order: 2,
    labelEn: "Pulmonary Trunk",
    labelZh: "肺动脉干",
    shortTag: "02 · PULMONARY CIRCUIT",
    accentHex: "#4da3ff",
    roleEn:
      "Routes oxygen-poor blood from the right ventricle up and bifurcates into left and right pulmonary arteries toward the lungs.",
    roleZh: "将右心室的缺氧静脉血向上送出并分叉为左右肺动脉，进入肺部完成气体交换。",
    metricLabel: "Mean Pressure",
    metricValue: "~15 mmHg",
    narrationEn:
      "The pulmonary trunk rises anteriorly from the right ventricle and bifurcates beneath the aortic arch into the left and right pulmonary arteries, delivering deoxygenated blood to the lungs for gas exchange.",
    narrationZh:
      "肺动脉干从右心室前上方升起，在主动脉弓下方分叉为左右肺动脉，把缺氧血送往双肺进行氧合。",
    matchHints: ["pulmonary", "trunk", "lung_artery"],
    focusOffset: [0.75, 0.4, 1.5],
  },
  {
    id: "vena_cava",
    order: 3,
    labelEn: "Superior & Inferior Vena Cava",
    labelZh: "上 / 下腔静脉",
    shortTag: "03 · VENOUS RETURN",
    accentHex: "#6d8dff",
    roleEn:
      "Twin large veins returning systemic deoxygenated blood from the upper and lower body back into the right atrium.",
    roleZh: "汇集全身上下半身回流静脉血的两条主干大静脉，直接注入右心房。",
    metricLabel: "Venous Return",
    metricValue: "~5.2 L/min",
    narrationEn:
      "The superior and inferior vena cava act as the body's main venous return conduits, draining deoxygenated blood from the head, arms, torso, and legs straight into the right atrium.",
    narrationZh:
      "上腔静脉与下腔静脉共同承担全身静脉血回流任务，将上下半身的缺氧血直接汇入右心房。",
    matchHints: ["vena", "cava", "svc", "ivc", "vein"],
    focusOffset: [-0.95, 0.45, 1.45],
  },
  {
    id: "atria",
    order: 4,
    labelEn: "Left & Right Atria",
    labelZh: "左 / 右心房",
    shortTag: "04 · RECEIVING CHAMBERS",
    accentHex: "#ff9b71",
    roleEn:
      "Upper priming chambers with ear-like auricles that collect venous and pulmonary return before topping off the ventricles.",
    roleZh: "位于心脏上部的接收腔室与心耳结构，负责汇聚回心血流并在舒张末期为心室补液。",
    metricLabel: "Atrial Kick Share",
    metricValue: "~20% filling",
    narrationEn:
      "Seated above the ventricles, the right atrium collects systemic venous blood while the left atrium receives freshly oxygenated blood from four pulmonary veins, contracting just before ventricular systole to maximize filling.",
    narrationZh:
      "左、右心房位于心室上方，分别承接来自肺静脉的富氧血和腔静脉的回流血，并在心室收缩前完成最后百分之二十的充盈助推。",
    matchHints: ["atrium", "atria", "auricle", "upper_chamber"],
    focusOffset: [-0.7, 0.35, 1.55],
  },
  {
    id: "left_ventricle",
    order: 5,
    labelEn: "Left Ventricle & Apex",
    labelZh: "左心室与心尖",
    shortTag: "05 · PRIMARY PUMP",
    accentHex: "#ff4769",
    roleEn:
      "Thickest muscular chamber (10–15 mm wall) forming the cardiac apex, generating systemic pressure for every heartbeat.",
    roleZh: "心肌壁最厚（10–15 毫米）的腔室，构成心尖主体，是驱动全身大循环的核心动力源。",
    metricLabel: "Wall Thickness",
    metricValue: "10–15 mm",
    narrationEn:
      "The left ventricle is the powerhouse of the human heart, forming the pointed apex. Its myocardium is roughly three times thicker than the right ventricle so it can propel blood through the entire systemic circulation.",
    narrationZh:
      "左心室是心脏动力最强的泵腔并构成心尖。其心肌壁厚度约为右心室的三倍，每次收缩都能将血液推送至全身动脉网络。",
    matchHints: ["left_ventricle", "apex", "lv", "ventricle_left", "myocardium"],
    focusOffset: [0.8, -0.2, 1.55],
  },
  {
    id: "right_ventricle",
    order: 6,
    labelEn: "Right Ventricle",
    labelZh: "右心室",
    shortTag: "06 · ANTERIOR PUMP",
    accentHex: "#e0667b",
    roleEn:
      "Crescent-shaped anterior chamber pumping low-pressure venous blood up through the pulmonary valve into the lungs.",
    roleZh: "呈新月形位于心脏前侧，将低阻力的缺氧血经肺动脉瓣泵入肺循环。",
    metricLabel: "Wall Thickness",
    metricValue: "3–5 mm",
    narrationEn:
      "Wrapping across the anterior face of the heart, the right ventricle operates as a low-pressure volume pump, propelling venous blood upward into the pulmonary trunk with far less muscular resistance than the left side.",
    narrationZh:
      "右心室包裹在心脏前侧，作为低压容积泵将静脉血向上推入肺动脉干，其壁厚仅三至五毫米即可满足肺循环需求。",
    matchHints: ["right_ventricle", "rv", "ventricle_right", "anterior"],
    focusOffset: [-0.65, -0.25, 1.55],
  },
  {
    id: "coronary_vessels",
    order: 7,
    labelEn: "Coronary Arteries & Veins",
    labelZh: "冠状动脉与静脉网",
    shortTag: "07 · MYOCARDIAL SUPPLY",
    accentHex: "#ff3b5c",
    roleEn:
      "Surface vascular network branching from the aortic root to nourish the constantly contracting heart muscle itself.",
    roleZh: "自升主动脉根部发出并贴附于心肌表面的供血网络，为永不休止的心肌持续供氧。",
    metricLabel: "Resting Coronary Flow",
    metricValue: "~250 mL/min",
    narrationEn:
      "Coursing across the epicardial grooves, the left and right coronary arteries branch directly off the base of the aorta to feed the myocardium itself, while cardiac veins drain spent blood into the coronary sinus.",
    narrationZh:
      "左右冠状动脉直接起自升主动脉根部，沿心肌表面沟壑分支，为持续跳动的心肌提供氧气和营养，再经心静脉汇入冠状窦回流。",
    matchHints: ["coronary", "vessel", "sulcus", "vascular"],
    focusOffset: [0.15, -0.1, 1.4],
  },
];

export const PARTS_BY_ORGAN: Record<OrganId, AnatomyPartSpec[]> = {
  brain: BRAIN_PARTS,
  heart: HEART_PARTS,
};

export const ANATOMY_BY_ID: Record<AnatomyPartId, AnatomyPartSpec> = Object.fromEntries(
  [...BRAIN_PARTS, ...HEART_PARTS].map((p) => [p.id, p])
) as Record<AnatomyPartId, AnatomyPartSpec>;

// Backward-compatible exports for Heart modules
export const ANATOMY_PARTS = HEART_PARTS;
