export type RegionId = 'beijing' | 'guizhou' | 'xkb1' | 'tianjin' | 'shanghai';

export interface RegionInfo {
  id: RegionId;
  /** 短标签，用于侧栏、标题、badge */
  label: string;
  /** 完整名称，用于设置页、题库、真题 */
  full: string;
  bankFull: string;
  paperTitle: string;
  registerSub: string;
  structureText: string;
  realSource: string;
  countsKey: 'beijingReal' | 'guizhouReal' | 'xkb1Real' | 'tianjinReal' | 'shanghaiReal';
  yearsText: string;
  examTip: string;
}

export const REGION_LIST: RegionInfo[] = [
  {
    id: 'beijing',
    label: '北京卷',
    full: '北京卷（自主命题）',
    bankFull: '北京卷',
    paperTitle: '北京卷',
    registerSub: '10 单选 + 5 填空 + 6 解答',
    structureText: '10 选择 + 5 填空 + 6 解答',
    realSource: 'beijing_gaokao',
    countsKey: 'beijingReal',
    yearsText: '2018–2026 真题',
    examTip: '16–18 题稳住，19–21 题分问拿分',
  },
  {
    id: 'guizhou',
    label: '贵州卷',
    full: '贵州卷（新课标Ⅱ卷）',
    bankFull: '贵州卷（新课标Ⅱ卷）',
    paperTitle: '贵州卷（新课标Ⅱ卷）',
    registerSub: '新课标Ⅱ卷 · 8 单选 + 3 多选 + 3 填空 + 5 解答',
    structureText: '8 单选 + 3 多选 + 3 填空 + 5 解答',
    realSource: 'guizhou_gaokao',
    countsKey: 'guizhouReal',
    yearsText: '2024–2026 真题',
    examTip: '15–17 题稳住，18–19 题分问拿分',
  },
  {
    id: 'xkb1',
    label: '新课标Ⅰ卷',
    full: '新课标Ⅰ卷（全国一卷）',
    bankFull: '新课标Ⅰ卷',
    paperTitle: '新课标Ⅰ卷',
    registerSub: '新课标Ⅰ卷 · 8 单选 + 3 多选 + 3 填空 + 5 解答',
    structureText: '8 单选 + 3 多选 + 3 填空 + 5 解答',
    realSource: 'xkb1_gaokao',
    countsKey: 'xkb1Real',
    yearsText: '2024–2026 真题',
    examTip: '15–17 题稳住，18–19 题分问拿分',
  },
  {
    id: 'tianjin',
    label: '天津卷',
    full: '天津卷（自主命题）',
    bankFull: '天津卷',
    paperTitle: '天津卷',
    registerSub: '天津卷 · 9 单选 + 6 填空 + 5 解答',
    structureText: '9 单选 + 6 填空 + 5 解答',
    realSource: 'tianjin_gaokao',
    countsKey: 'tianjinReal',
    yearsText: '2024–2026 真题',
    examTip: '16–18 题稳住，19–20 题分问拿分',
  },
  {
    id: 'shanghai',
    label: '上海卷',
    full: '上海卷（自主命题）',
    bankFull: '上海卷',
    paperTitle: '上海卷',
    registerSub: '上海卷 · 12 填空 + 4 选择 + 5 解答',
    structureText: '12 填空 + 4 选择 + 5 解答',
    realSource: 'shanghai_gaokao',
    countsKey: 'shanghaiReal',
    yearsText: '2024–2026 真题',
    examTip: '17–19 题稳住，20–21 题分问拿分',
  },
];

export const REGION_IDS: RegionId[] = REGION_LIST.map((r) => r.id);

export function regionInfo(id?: string): RegionInfo {
  return REGION_LIST.find((r) => r.id === id) || REGION_LIST[0];
}

/** 山东/浙江/江苏新高考数学均使用新课标Ⅰ卷（全国一卷），不存在独立的“山东卷/浙江卷/江苏卷” */
export type ProvinceId = 'shandong' | 'zhejiang' | 'jiangsu';
export const PROVINCE_LIST: { id: ProvinceId; label: string }[] = [
  { id: 'shandong', label: '山东' },
  { id: 'zhejiang', label: '浙江' },
  { id: 'jiangsu', label: '江苏' },
];
export function provinceLabel(id?: string): string {
  return PROVINCE_LIST.find((p) => p.id === id)?.label || '';
}
export function regionLabelWithProvince(region?: string, province?: string): string {
  const prov = provinceLabel(province);
  const base = regionInfo(region).label;
  return prov ? `${prov} · ${base}` : base;
}
