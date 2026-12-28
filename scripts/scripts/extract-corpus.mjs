// 将 data/corpus/raw 下的真题原卷文本用 DeepSeek 结构化为 data/corpus/beijing-YYYY.json
// 用法: node --no-warnings scripts/extract-corpus.mjs [年份...]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORPUS = path.join(ROOT, 'data', 'corpus');
const RAW = path.join(CORPUS, 'raw');
const TMP = path.join(os.tmpdir(), 'gk-extract');
fs.mkdirSync(TMP, { recursive: true });

const API_KEY = process.env.DEEPSEEK_API_KEY || '';
if (!API_KEY) {
  console.error('缺少环境变量 DEEPSEEK_API_KEY：出于安全考虑不再内置默认 Key，请先设置环境变量后再运行。');
  process.exit(1);
}
const BASE = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

const kg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'knowledge-graph.json'), 'utf8'));
const KP_LIST = kg.kps.map((k) => `${k.id}(${k.name})`).join('；');
const SLOT_LIST = kg.slots.map((s) => `${s.id}(${s.name})`).join('；');
const GZ_SLOT_LIST = (kg.guizhouSlots || []).map((s) => `${s.id}(${s.name})`).join('；');
const X1_SLOT_LIST = (kg.xkb1Slots || []).map((s) => `${s.id}(${s.name})`).join('；');
const TJ_SLOT_LIST = (kg.tianjinSlots || []).map((s) => `${s.id}(${s.name})`).join('；');
const SH_SLOT_LIST = (kg.shanghaiSlots || []).map((s) => `${s.id}(${s.name})`).join('；');

const YEARS = {
  2018: {
    raws: ['2018.txt'],
    urls: ['http://bj.xdf.cn/uploads/soft/180614/2607_0945103791.pdf'],
    title: '2018年普通高等学校招生全国统一考试（北京卷）理科数学',
    total: 20, structure: 'choice8-fill6-solution6',
    note: '2018 北京卷理科（当年文理分科，选用理科卷）；程序框图题因不属于新课标内容不收录，其余全收。',
    solve: false,
  },
  2019: {
    raws: ['2019.txt'],
    urls: ['http://bj.xdf.cn/uploads/soft/190607/2019bjsxkzhuti.pdf'],
    title: '2019年普通高等学校招生全国统一考试（北京卷）理科数学',
    total: 20, structure: 'choice8-fill6-solution6',
    note: '2019 北京卷理科（当年文理分科，选用理科卷）；程序框图题因不属于新课标内容不收录，其余全收。',
    solve: false,
  },
  2020: {
    raws: ['2020.txt'],
    urls: ['http://file.xdf.cn/uploads/200710/157_200710234901hbrjzTvhEGhRyujC.pdf'],
    title: '2020年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '2020 北京新高考首年。原卷来源未附答案，答案与解析由模型求解并标注 answerSource=ai_solved。',
    solve: true,
  },
  2021: {
    raws: ['2021.txt'],
    urls: ['https://cdn.att.tthaoke.com/testpaper/RELEASE/e/e874e841d784974a077c699005c608c3/2021年北京高考数学试题及答案.pdf'],
    title: '2021年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '原卷附参考答案与解答。', solve: false,
  },
  2022: {
    raws: ['2022.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20230309/1678329324_5968.pdf'],
    title: '2022年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '原卷附答案与解析。', solve: false,
    chunks: [[1, 7], [8, 8], [9, 9], [10, 10], [11, 14], [15, 21]],
  },
  2023: {
    raws: ['2023.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20230623/1687510383_1693.pdf', 'https://17094505.s21i.faiusr.com/61/ABUIABA9GAAgss_NpgYo5Ki5_QI.pdf'],
    title: '2023年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '原卷附参考答案，解析需模型补写（与原答案一致）。', solve: false,
  },
  2024: {
    raws: ['2024.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20240614/1718337277_1692.pdf'],
    title: '2024年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '原卷附参考答案，解析需模型补写（与原答案一致）。', solve: false,
  },
  2025: {
    raws: ['2025-authentic.txt', '2025-answers.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20250612/1749718717_3208.pdf', 'https://cdn.xschu.com/zixunzhan/17549677973712025北京高考真题数学（有答案）.pdf'],
    title: '2025年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '经官方试题评析核对后的2025北京卷版本（选择前6题：集合、复数、圆锥曲线、函数、数列、不等式），试卷文本与独立参考答案/详解合并提取。', solve: false,
  },
  2026: {
    raws: ['2026-paper.txt', '2026-answers.txt'],
    urls: ['https://m.renrendoc.com/paper/530208304.html', 'https://cdn.xschu.com/zixunzhan/1781596760729《2026年北京高考数学试卷》参考答案.pdf'],
    title: '2026年普通高等学校招生全国统一考试（北京卷）数学',
    total: 21, structure: 'choice10-fill5-solution6',
    note: '试卷文本 + 独立参考答案/详解 PDF 合并提取。', solve: false,
  },
  'gz-2024': {
    region: 'guizhou', year: 2024,
    raws: ['gz-2024-paper.txt', 'gz-2024-answers.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20240609/1717916348_1990.pdf', 'http://imgs.app.gaokaozhitongche.com/resource/pdf/paper/202406/20240613032717_L1o5MA.pdf'],
    title: '2024年普通高等学校招生全国统一考试（新课标Ⅱ卷）数学（贵州新高考卷）',
    total: 19, structure: 'gz-8s-3m-3f-5sol',
    note: '贵州自 2024 年起新高考使用新课标Ⅱ卷。8 单选×5 + 3 多选×6 + 3 填空×5 + 5 解答（13/15/15/17/17）。原卷附答案与解析，slot 按贵州卷得分位映射。', solve: false,
  },
  'gz-2025': {
    region: 'guizhou', year: 2025,
    raws: ['gz-2025.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20250613/1749810784_2075.pdf'],
    title: '2025年普通高等学校招生全国统一考试（新课标Ⅱ卷）数学（贵州新高考卷）',
    total: 19, structure: 'gz-8s-3m-3f-5sol',
    note: '贵州 2025 新高考新课标Ⅱ卷；试卷文本附答案与解析。slot 按贵州卷得分位映射。', solve: false,
  },
  'gz-2026': {
    region: 'guizhou', year: 2026,
    raws: ['gz-2026.txt'],
    urls: ['http://59.110.7.117/upload/file/20260608/1780889599078003768.pdf'],
    title: '2026年普通高等学校招生全国统一考试（新高考Ⅱ卷）数学（贵州新高考卷）',
    total: 19, structure: 'gz-8s-3m-3f-5sol',
    note: '贵州 2026 新高考新课标Ⅱ卷；含答案与逐题解析。slot 按贵州卷得分位映射。', solve: false,
  },
  'xkb1-2024': {
    region: 'xkb1', year: 2024,
    raws: ['xkb1-2024.txt'],
    urls: ['https://app.gaokaozhitongche.com/newsexam/h/PMEZlGnw'],
    title: '2024年普通高等学校招生全国统一考试（新课标Ⅰ卷）数学',
    total: 19, structure: 'xkb1-8s-3m-3f-5sol',
    note: '新课标Ⅰ卷（全国一卷）2024 年，新结构首年：8 单选×5 + 3 多选×6 + 3 填空×5 + 5 解答（13/15/15/17/17）。原卷附参考答案与解析，slot 按新课标Ⅰ卷得分位映射。', solve: false,
  },
  'xkb1-2025': {
    region: 'xkb1', year: 2025,
    raws: ['xkb1-2025.txt'],
    urls: ['https://app.gaokaozhitongche.com/newsexam/h/KDVAOopg'],
    title: '2025年普通高等学校招生全国统一考试（新课标Ⅰ卷）数学',
    total: 19, structure: 'xkb1-8s-3m-3f-5sol',
    note: '新课标Ⅰ卷 2025 年；试卷文本附答案与解析。slot 按新课标Ⅰ卷得分位映射。', solve: false,
  },
  'xkb1-2026': {
    region: 'xkb1', year: 2026,
    raws: ['xkb1-2026.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20260608/1780882894_8535.pdf'],
    title: '2026年普通高等学校招生全国统一考试（新课标Ⅰ卷）数学',
    total: 19, structure: 'xkb1-8s-3m-3f-5sol',
    note: '新课标Ⅰ卷 2026 年；含答案与逐题解析。slot 按新课标Ⅰ卷得分位映射。', solve: false,
  },
  'tj-2024': {
    region: 'tianjin', year: 2024,
    raws: ['tj-2024.txt'],
    urls: ['https://m.book118.com/try_down/948112100072006077.pdf'],
    title: '2024年普通高等学校招生全国统一考试（天津卷）数学',
    total: 20, structure: 'tj-9c-6f-5s',
    note: '天津卷 2024：9 单选×5 + 6 填空×5 + 5 解答（14/15/15/15/16），150 分；答案与部分解析附于文末。', solve: false,
  },
  'tj-2025': {
    region: 'tianjin', year: 2025,
    raws: ['tj-2025.txt'],
    urls: ['https://app.gaokaozhitongche.com/newsexam/h/7DRARbeg'],
    title: '2025年普通高等学校招生全国统一考试（天津卷）数学',
    total: 20, structure: 'tj-9c-6f-5s',
    note: '天津卷 2025：9 单选 + 6 填空 + 5 解答，150 分；附参考答案与解析。', solve: false,
  },
  'tj-2026': {
    region: 'tianjin', year: 2026,
    raws: ['tj-2026.txt'],
    urls: ['https://cdn.gaokzx.com/zixunzhan/%E5%A4%A9%E6%B4%A5%E5%8D%B7%E6%95%B0%E5%AD%A6%E8%AF%95%E9%A2%98%E5%8F%8A%E7%AD%94%E6%A1%88%EF%BC%88%E5%85%A8%EF%BC%891781173763489.pdf'],
    title: '2026年普通高等学校招生全国统一考试（天津卷）数学',
    total: 20, structure: 'tj-9c-6f-5s',
    note: '天津卷 2026：含答案与逐题解析。', solve: false,
  },
  'sh-2024': {
    region: 'shanghai', year: 2024,
    raws: ['sh-2024.txt'],
    urls: ['https://www.bjxhbt.com/m/3a782d7aac49477abb2c1c3401e9453e_20240606111435.pdf'],
    title: '2024年普通高等学校招生全国统一考试（上海卷）数学',
    total: 21, structure: 'sh-12f-4c-5s',
    note: '上海卷 2024：填空 12（1–6 题×4 分、7–12 题×5 分=54）+ 单选 4（13–14×4、15–16×5=18）+ 解答 5（14/14/14/18/18=78），共 150 分；含解析。', solve: false,
  },
  'sh-2025': {
    region: 'shanghai', year: 2025,
    raws: ['sh-2025.txt'],
    urls: ['https://static-gkcx.gaokao.cn/upload/zhenti/20250608/1749350923_8743.pdf'],
    title: '2025年普通高等学校招生全国统一考试（上海卷）数学',
    total: 21, structure: 'sh-12f-4c-5s',
    note: '上海卷 2025：填空 12 + 选择 4 + 解答 5，150 分；含答案与解析。', solve: false,
  },
  'sh-2026': {
    region: 'shanghai', year: 2026,
    raws: ['sh-2026.txt'],
    urls: ['https://cdn.gaokzx.com/zixunzhan/%E4%B8%8A%E6%B5%B7%E6%95%B0%E5%AD%A6%E8%AF%95%E9%A2%98%E5%8F%8A%E7%AD%94%E6%A1%88%EF%BC%88%E5%85%A8%EF%BC%891781173421804.pdf'],
    title: '2026年普通高等学校招生全国统一考试（上海卷）数学',
    total: 21, structure: 'sh-12f-4c-5s',
    note: '上海卷 2026：填空 12 + 选择 4 + 解答 5，150 分；含答案与解析。', solve: false,
  },
};

const CHUNKS = (total, structure) => {
  if (structure === 'choice8-fill6-solution6') return [[1, 7], [8, 14], [15, 20]];
  if (structure === 'gz-8s-3m-3f-5sol' || structure === 'xkb1-8s-3m-3f-5sol') return [[1, 7], [8, 13], [14, 19]];
  return [[1, 7], [8, 14], [15, 21]];
};

function systemPrompt(cfg, range) {
  const [from, to] = range;
  if (cfg.region === 'tianjin') {
    return `你是高考数学命题与教研专家。请从用户提供的「原卷文本」中提取天津卷高考数学真题第 ${from} 到第 ${to} 题，输出严格 JSON。

输出 JSON 结构：
{"questions":[{"no":1,"type":"choice","score":5,"difficulty":2,"kpIds":["kp-set"],"slot":"tj-choice-basic","stem":"题干（Markdown+LaTeX）","options":["A选项内容","B","C","D"],"answer":"B","explanation":"解析（Markdown+LaTeX）","figureNote":""}]}

天津卷结构：第1–9题 单项选择题（每题5分）；第10–15题 填空题（每题5分，部分题有两个空：答对1空给3分、全部答对给5分）；第16–20题 解答题（14、15、15、15、16 分），全卷 150 分。

字段规则：
1. type：第1–9题用 "choice"（单选），第10–15题用 "fill"，第16–20题用 "solution"；不使用 multi。
2. choice 必须给 4 个 options（不带 A. 前缀），answer 为单个字母 A–D；fill 的 answer 为参考答案（多空用“；”连接，多解用“ || ”分隔）；solution 的 answer 为各问最终答案的简明汇总（如 (1)…；(2)…；(3)…）。
3. difficulty 为 1–5 整数星级（1 概念直接；2 基础运算；3 中档综合；4 较难；5 压轴）。
4. kpIds 只能从下列编号中选 1–2 个主要知识点：${KP_LIST}。
5. slot 按题号固定映射（天津卷得分位）：第1–6题→tj-choice-basic；第7–9题→tj-choice-hard；第10–12题→tj-fill-basic；第13–15题→tj-fill-hard；第16题→tj-sol-16；第17题→tj-sol-17；第18题→tj-sol-18；第19题→tj-sol-19；第20题→tj-sol-20。可用 slot：${TJ_SLOT_LIST}。
6. 数学公式一律用 $...$ LaTeX，准确还原上下标、分数、根号、集合、区间、向量、图表数据；不要用图片，图形题在 figureNote 中用文字说明图形或数据。
7. 答案必须与原卷/参考答案一致；若原卷只有答案没有解析，请写出与答案一致的清晰分步解析（解答题不能只写“略”）。
8. 只输出第 ${from}–${to} 题，编号连续，不漏题不重题；skip 的题写入顶层 "skipped":[题号]。
9. 只输出 JSON，不要任何解释文字或 Markdown 代码围栏。`;
  }
  if (cfg.region === 'shanghai') {
    return `你是高考数学命题与教研专家。请从用户提供的「原卷文本」中提取上海卷高考数学真题第 ${from} 到第 ${to} 题，输出严格 JSON。

输出 JSON 结构：
{"questions":[{"no":1,"type":"fill","score":4,"difficulty":2,"kpIds":["kp-set"],"slot":"sh-fill-easy","stem":"题干（Markdown+LaTeX）","answer":"答案","explanation":"解析（Markdown+LaTeX）","figureNote":""}]}

上海卷结构：第1–12题 填空题（第1–6题每题4分，第7–12题每题5分，共54分；部分题有两空，按空给分）；第13–16题 单项选择（第13–14题每题4分，第15–16题每题5分，共18分）；第17–21题 解答题（14、14、14、18、18 分，共78分），全卷 150 分。

字段规则：
1. type：第1–12题用 "fill"，第13–16题用 "choice"（单选，4 个 options 不带 A. 前缀，answer 为 A–D 单个字母），第17–21题用 "solution"；不使用 multi。
2. fill 的 answer 为参考答案（多空用“；”连接，多解用“ || ”分隔）；solution 的 answer 为各问最终答案的简明汇总。
3. difficulty 为 1–5 整数星级（1 概念直接；2 基础运算；3 中档综合；4 较难；5 压轴）。
4. kpIds 只能从下列编号中选 1–2 个主要知识点：${KP_LIST}。
5. slot 按题号固定映射（上海卷得分位）：第1–6题→sh-fill-easy；第7–12题→sh-fill-hard；第13–14题→sh-choice-easy；第15–16题→sh-choice-hard；第17题→sh-sol-17；第18题→sh-sol-18；第19题→sh-sol-19；第20题→sh-sol-20；第21题→sh-sol-21。可用 slot：${SH_SLOT_LIST}。
6. 数学公式一律用 $...$ LaTeX，准确还原上下标、分数、根号、集合、区间、向量、图表数据；不要用图片，图形题在 figureNote 中用文字说明图形或数据。
7. 答案必须与原卷/参考答案一致；若原卷只有答案没有解析，请写出与答案一致的清晰分步解析（解答题不能只写“略”）。
8. 只输出第 ${from}–${to} 题，编号连续，不漏题不重题；skip 的题写入顶层 "skipped":[题号]。
9. 只输出 JSON，不要任何解释文字或 Markdown 代码围栏。`;
  }
  if (cfg.region === 'guizhou' || cfg.region === 'xkb1') {
    const isGz = cfg.region === 'guizhou';
    const label = isGz ? '贵州卷（新课标Ⅱ卷）' : '新课标Ⅰ卷';
    const prefix = isGz ? 'gz' : 'x1';
    const slotList = isGz ? GZ_SLOT_LIST : X1_SLOT_LIST;
    return `你是高考数学命题与教研专家。请从用户提供的「原卷文本」中提取${label}高考数学真题第 ${from} 到第 ${to} 题，输出严格 JSON。

输出 JSON 结构：
{"questions":[{"no":9,"type":"multi","score":6,"difficulty":3,"kpIds":["kp-func-props"],"slot":"${prefix}-multi","stem":"题干（Markdown+LaTeX）","options":["选项A内容","B","C","D"],"answer":"ABD","explanation":"解析（Markdown+LaTeX）","figureNote":""}]}

${label}结构：第1–8题 单项选择题（每题5分）；第9–11题 多项选择题（每题6分，4 个选项，正确选项为 2–3 个，全部选对得6分、部分选对得部分分、有错选得0分）；第12–14题 填空题（每题5分，可多空）；第15–19题 解答题（13、15、15、17、17 分）。

字段规则：
1. type 只能是 single / multi / choice / fill / solution，其中：第1–8题用 "choice"（单选），第9–11题必须用 "multi"（多选，answer 为按字母顺序排列的大写字母串，如 "ABD"），第12–14题用 "fill"，第15–19题用 "solution"。
2. choice 与 multi 都必须给 4 个 options（不带 A. 前缀）。choice 的 answer 为单个字母；multi 的 answer 为 2–4 个大写字母（如 "AC"、"ABD"）；fill 的 answer 为参考答案（多空用“；”连接，多解用“ || ”分隔）；solution 的 answer 为各问最终答案的简明汇总。
3. difficulty 为 1–5 整数星级：1 概念直接；2 基础运算；3 中档综合；4 较难；5 压轴（新定义或压轴末问）。
4. kpIds 只能从下列编号中选 1–2 个主要知识点：${KP_LIST}。
5. slot 按题号固定映射（${label}得分位）：第1–6题→${prefix}-single-basic；第7–8题→${prefix}-single-hard；第9–11题→${prefix}-multi；第12–13题→${prefix}-fill-basic；第14题→${prefix}-fill-hard；第15题→${prefix}-sol-15；第16题→${prefix}-sol-16；第17题→${prefix}-sol-17；第18题→${prefix}-sol-18；第19题→${prefix}-sol-19。可用 slot：${slotList}。
6. 数学公式一律用 $...$ LaTeX，准确还原上下标、分数、根号、集合、区间、向量等；OCR 明显错误要结合数学逻辑修正。不要用图片，图形题在 figureNote 中用文字说明图形。
7. 答案必须与原卷/参考答案一致；若原卷只给答案没有解析，请你写出与答案一致的清晰分步解析（解答题写出关键步骤与结论，不能只写“略”）；若原卷已有解析，可精炼整理但不得省略关键步骤。
8. 只输出第 ${from}–${to} 题，编号连续，不漏题不重题；若原卷某题确属旧课标内容，跳过并在 JSON 顶层加 "skipped":[题号]。
9. 只输出 JSON，不要任何解释文字或 Markdown 代码围栏。`;
  }
  return `你是高考数学命题与教研专家。请从用户提供的「原卷文本」中提取北京高考数学真题第 ${from} 到第 ${to} 题，输出严格 JSON。

输出 JSON 结构：
{"questions":[{"no":1,"type":"choice","score":4,"difficulty":2,"kpIds":["kp-set"],"slot":"choice-basic","stem":"题干（Markdown+LaTeX）","options":["选项A内容","B","C","D"],"answer":"A","explanation":"解析（Markdown+LaTeX）","figureNote":""}]}

字段规则：
1. type 只能是 choice / fill / solution。choice 必须给 4 个 options（不带 A. 前缀），answer 为 A/B/C/D 单个字母；fill 的 answer 为参考答案（多空用“；”连接，多解用“ || ”分隔）；solution 的 answer 为各问最终答案的简明汇总。
2. difficulty 为 1–5 整数星级：1 概念直接；2 基础运算；3 中档综合；4 较难；5 压轴（新定义或压轴末问）。
3. kpIds 只能从下列编号中选 1–2 个主要知识点：${KP_LIST}。
4. slot 只能从：${SLOT_LIST}。按题目实际内容选择（不要只看题号）：集合/复数/向量/指对/三角定义/统计概率基础等小题→choice-basic；函数图像与零点/计数/新定义/选填压轴→choice-hard（选择）或 fill-hard（填空）；解三角形或三角函数解答→trig；概率统计解答→prob-stat；立体几何解答→solid；解析几何解答→conic；导数解答→deriv；新定义/数列/创新压轴→new-def。
5. 数学公式一律用 $...$ LaTeX，准确还原上下标、分数、根号、集合、区间、向量等；OCR 明显错误要结合数学逻辑修正。不要用图片，图形题在 figureNote 中用文字说明图形。
6. ${cfg.solve
    ? '原卷文本没有附答案与详细解析：请你逐题严谨求解，给出正确选项/答案和清晰、简明的分步解析（解答题写出关键推理步骤与结论，不能只写“略”）。'
    : '答案必须与原卷/参考答案一致；若原卷只给答案没有解析，请你写出与答案一致的清晰分步解析（解答题写出关键步骤与结论）；若原卷已有解析，可精炼整理但不得省略关键步骤。'}
7. 只输出第 ${from}–${to} 题，编号连续，不漏题不重题；若原卷某题确属旧课标内容（如程序框图），跳过并在 JSON 顶层加 "skipped":[题号]。
8. 只输出 JSON，不要任何解释文字或 Markdown 代码围栏。`;
}

async function callDeepSeek(messages, maxTokens = 8192) {
  const body = {
    model: MODEL,
    messages,
    temperature: 0.15,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 300000);
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? '';
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonLoose(text) {
  let t = String(text).trim();
  t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const s = t.indexOf('{');
  const e = t.lastIndexOf('}');
  let body = s >= 0 && e > s ? t.slice(s, e + 1) : t;
  try { return JSON.parse(body); } catch {}
  // 修复非法转义：非 JSON 合法转义（含 \u 后不是 4 位十六进制，如 \underline）
  const fixed = body.replace(/\\(?:u(?![0-9a-fA-F]{4})|(?!["\\/bfnrtu]))/g, '\\\\');
  try { return JSON.parse(fixed); } catch {}
  throw new Error('无法解析为 JSON');
}

const VALID_KP = new Set(kg.kps.map((k) => k.id));
const VALID_SLOT_BJ = new Set(kg.slots.map((s) => s.id));
const VALID_SLOT_GZ = new Set((kg.guizhouSlots || []).map((s) => s.id));
const VALID_SLOT_X1 = new Set((kg.xkb1Slots || []).map((s) => s.id));
const VALID_SLOT_TJ = new Set((kg.tianjinSlots || []).map((s) => s.id));
const VALID_SLOT_SH = new Set((kg.shanghaiSlots || []).map((s) => s.id));

function tjSlotOf(no, type) {
  if (type === 'choice') return no <= 6 ? 'tj-choice-basic' : 'tj-choice-hard';
  if (type === 'fill') return no <= 12 ? 'tj-fill-basic' : 'tj-fill-hard';
  return `tj-sol-${no}`;
}
function shSlotOf(no, type) {
  if (type === 'fill') return no <= 6 ? 'sh-fill-easy' : 'sh-fill-hard';
  if (type === 'choice' || type === 'multi') return no <= 14 ? 'sh-choice-easy' : 'sh-choice-hard';
  return `sh-sol-${no}`;
}

function regionSlotOf(no, type, prefix) {
  if (type === 'choice') return no <= 6 ? `${prefix}-single-basic` : `${prefix}-single-hard`;
  if (type === 'multi') return `${prefix}-multi`;
  if (type === 'fill') return no <= 13 ? `${prefix}-fill-basic` : `${prefix}-fill-hard`;
  return `${prefix}-sol-${no}`;
}

function normalizeQuestion(q, cfg) {
  const multiRegion = cfg.region === 'guizhou' || cfg.region === 'xkb1';
  const prefix = cfg.region === 'xkb1' ? 'x1' : 'gz';
  const gz = multiRegion;
  const out = { ...q };
  out.no = Number(q.no);
  let tp = q.type === 'single' ? 'choice' : q.type;
  if (!['choice', 'multi', 'fill', 'solution'].includes(tp)) tp = Array.isArray(q.options) && q.options.length ? 'choice' : 'fill';
  if (multiRegion && out.no >= 9 && out.no <= 11 && (tp === 'choice' || tp === 'multi' || Array.isArray(q.options))) tp = 'multi';
  // 天津 / 上海按题号强制题型（文本识别可能有偏差）
  if (cfg.region === 'tianjin') tp = out.no <= 9 ? 'choice' : out.no <= 15 ? 'fill' : 'solution';
  if (cfg.region === 'shanghai') tp = out.no <= 12 ? 'fill' : out.no <= 16 ? 'choice' : 'solution';
  out.type = tp;
  const gzSol = { 15: 13, 16: 15, 17: 15, 18: 17, 19: 17 };
  const tjSol = { 16: 14, 17: 15, 18: 15, 19: 15, 20: 16 };
  const shSol = { 17: 14, 18: 14, 19: 14, 20: 18, 21: 18 };
  let score;
  if (cfg.region === 'tianjin') score = tp === 'solution' ? (tjSol[out.no] || 15) : 5;
  else if (cfg.region === 'shanghai') score = tp === 'solution' ? (shSol[out.no] || 14) : tp === 'fill' ? (out.no <= 6 ? 4 : 5) : (out.no <= 14 ? 4 : 5);
  else if (multiRegion) score = tp === 'choice' ? 5 : tp === 'multi' ? 6 : tp === 'fill' ? 5 : (gzSol[out.no] || 15);
  else score = tp === 'choice' ? (cfg.structure.startsWith('choice8') ? 5 : 4) : tp === 'fill' ? 5 : 13;
  out.score = Number(q.score) || score;
  out.difficulty = Math.min(5, Math.max(1, Math.round(Number(q.difficulty) || 3)));
  out.kpIds = (Array.isArray(q.kpIds) ? q.kpIds : []).filter((k) => VALID_KP.has(k));
  if (!out.kpIds.length) out.kpIds = ['kp-methods'];
  const validSlot = cfg.region === 'tianjin' ? VALID_SLOT_TJ : cfg.region === 'shanghai' ? VALID_SLOT_SH : multiRegion ? (prefix === 'x1' ? VALID_SLOT_X1 : VALID_SLOT_GZ) : VALID_SLOT_BJ;
  if (!validSlot.has(q.slot)) {
    if (cfg.region === 'tianjin') out.slot = tjSlotOf(out.no, out.type);
    else if (cfg.region === 'shanghai') out.slot = shSlotOf(out.no, out.type);
    else if (multiRegion) out.slot = regionSlotOf(out.no, out.type, prefix);
    else if (out.type === 'choice') out.slot = out.no <= 7 ? 'choice-basic' : 'choice-hard';
    else if (out.type === 'fill') out.slot = out.no <= 13 ? 'fill-basic' : 'fill-hard';
    else {
      const map18 = { 15: 'trig', 16: 'solid', 17: 'prob-stat', 18: 'conic', 19: 'deriv', 20: 'new-def' };
      out.slot = cfg.structure.startsWith('choice8') ? (map18[out.no] || 'new-def') : ({ 16: 'trig', 17: 'prob-stat', 18: 'solid', 19: 'conic', 20: 'deriv', 21: 'new-def' }[out.no] || 'new-def');
    }
  }
  if (out.type === 'choice' || out.type === 'multi') {
    const opts = Array.isArray(q.options) ? q.options.map((o) => String(o).replace(/^\s*[（(]?[A-D][）)]?[\.、．:：]?\s*/, '').trim()) : [];
    out.options = opts.slice(0, 4);
    const letters = String(q.answer || '').toUpperCase().replace(/[^A-D]/g, '');
    if (out.type === 'multi') {
      const uniq = [...new Set(letters)].sort();
      out.answer = uniq.length >= 2 ? uniq.join('') : (uniq[0] ? `${uniq[0]}${uniq[0] === 'A' ? 'B' : 'A'}` : 'AB');
    } else {
      out.answer = letters ? letters[0] : 'A';
    }
  }
  out.stem = String(q.stem || '').trim();
  out.answer = String(out.answer ?? '').trim();
  out.explanation = String(q.explanation || '').trim();
  if (!out.figureNote && q.figureNote) out.figureNote = String(q.figureNote).trim();
  return out;
}

async function extractYear(key, cfg) {
  const region = cfg.region || 'beijing';
  const cachePrefix = region === 'guizhou' ? 'gz-' : region === 'xkb1' ? 'x1-' : region === 'tianjin' ? 'tj-' : region === 'shanghai' ? 'sh-' : '';
  const year = Number(cfg.year || key);
  const rawTexts = cfg.raws.map((f) => `===== ${f} =====\n${fs.readFileSync(path.join(RAW, f), 'utf8')}`).join('\n\n');
  const ranges = cfg.chunks || CHUNKS(cfg.total, cfg.structure);
  const all = new Map();
  const skipped = [];
  const failures = [];
  for (const range of ranges) {
    const cacheFile = path.join(TMP, `${cachePrefix}${year}-${range[0]}-${range[1]}.json`);
    let parsed;
    if (fs.existsSync(cacheFile)) {
      parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    } else {
      let lastErr;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const content = await callDeepSeek([
            { role: 'system', content: systemPrompt(cfg, range) },
            { role: 'user', content: `年份：${year}\n试卷：${cfg.title}\n补充说明：${cfg.note}\n\n${rawTexts}` },
          ]);
          parsed = parseJsonLoose(content);
          if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) throw new Error('questions 为空');
          fs.writeFileSync(cacheFile, JSON.stringify(parsed));
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          console.error(`[${year} ${range}] 第 ${attempt} 次失败: ${e.message}`);
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
      if (lastErr) { failures.push(`${range[0]}-${range[1]}: ${lastErr.message}`); continue; }
    }
    for (const q of parsed.questions || []) {
      const nq = normalizeQuestion(q, cfg);
      if (!nq.stem) continue;
      all.set(nq.no, nq);
    }
    if (Array.isArray(parsed.skipped)) skipped.push(...parsed.skipped);
  }
  const questions = [...all.values()].sort((a, b) => a.no - b.no);
  const out = {
    region: cfg.region || 'beijing',
    year,
    paper: cfg.title,
    sourceUrls: cfg.urls,
    collectedAt: new Date().toISOString().slice(0, 10),
    answerSource: cfg.solve ? 'ai_solved' : 'source_provided',
    notes: cfg.note,
    skipped: [...new Set(skipped)],
    extraction: { failures, expected: cfg.total, got: questions.length },
    questions,
  };
  fs.writeFileSync(path.join(CORPUS, region === 'beijing' ? `beijing-${year}.json` : `${region}-${year}.json`), JSON.stringify(out, null, 2));
  console.log(`[${key}] 完成：${questions.length}/${cfg.total} 题${failures.length ? `，失败块 ${failures.join('; ')}` : ''}`);
  return out;
}

const args = process.argv.slice(2);
const keys = args.length ? args : Object.keys(YEARS);

const queue = [...keys];
const workers = Array.from({ length: 3 }, async () => {
  while (queue.length) {
    const k = queue.shift();
    try { await extractYear(k, YEARS[k]); } catch (e) { console.error(`[${k}] 年度失败:`, e); }
  }
});
await Promise.all(workers);
console.log('全部完成');
