export type HeartPartId =
  | "aortic_arch"
  | "pulmonary_trunk"
  | "vena_cava"
  | "left_ventricle"
  | "right_ventricle"
  | "atria"
  | "coronary_vessels";

export interface AnatomyPartSpec {
  id: HeartPartId;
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
  /** Keywords to match Tripo semantic segment names or spatial heuristics */
  matchHints: string[];
  /** Default camera direction offset from part center when focused */
  focusOffset: [number, number, number];
}

export const ANATOMY_PARTS: AnatomyPartSpec[] = [
  {
    id: "aortic_arch",
    order: 1,
    labelEn: "Aortic Arch",
    labelZh: "主动脉弓",
    shortTag: "01 · SYSTEMIC OUTFLOW",
    accentHex: "#ff5a5f",
    roleEn: "Main arterial highway distributing oxygenated blood from the left ventricle to the head, arms, and body via three superior branches.",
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
    roleEn: "Routes oxygen-poor blood from the right ventricle up and bifurcates into left and right pulmonary arteries toward the lungs.",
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
    roleEn: "Twin large veins returning systemic deoxygenated blood from the upper and lower body back into the right atrium.",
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
    roleEn: "Upper priming chambers with ear-like auricles that collect venous and pulmonary return before topping off the ventricles.",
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
    roleEn: "Thickest muscular chamber (10–15 mm wall) forming the cardiac apex, generating systemic pressure for every heartbeat.",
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
    roleEn: "Crescent-shaped anterior chamber pumping low-pressure venous blood up through the pulmonary valve into the lungs.",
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
    roleEn: "Surface vascular network branching from the aortic root to nourish the constantly contracting heart muscle itself.",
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

export const ANATOMY_BY_ID: Record<HeartPartId, AnatomyPartSpec> = Object.fromEntries(
  ANATOMY_PARTS.map((p) => [p.id, p])
) as Record<HeartPartId, AnatomyPartSpec>;
