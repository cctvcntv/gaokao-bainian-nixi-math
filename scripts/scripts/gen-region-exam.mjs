// 为各地区生成「本地高考卷怎么考」知识点考法分析（examLink / examNote / realLife）
// 目前仅生成贵州卷（新课标Ⅱ卷）：以 2024–2026 贵州真题的实际知识点分布为依据，避免编造
// 输出 data/region-exam-seed.json（按 region -> kpId 组织），缓存到临时目录，支持断点续跑
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'region-exam-seed.json');
const TMP = path.join(os.tmpdir(), 'gk-regexam');
fs.mkdirSync(TMP, { recursive: true });

const API_KEY = process.env.DEEPSEEK_API_KEY || '';
if (!API_KEY) {
  console.error('缺少环境变量 DEEPSEEK_API_KEY：出于安全考虑不再内置默认 Key，请先设置环境变量后再运行。');
  process.exit(1);
}
const BASE = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
const REGION = process.argv[2] || 'guizhou';
const CONCURRENCY = Math.max(1, Math.min(6, Number(process.argv[3]) || 3));

const kg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'knowledge-graph.json'), 'utf8'));
const lessons = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lessons-seed.json'), 'utf8'));
const tutorials = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tutorials-seed.json'), 'utf8'));
const kpById = new Map(kg.kps.map((k) => [k.id, k]));

const REGION_CFG = {
  guizhou: {
    name: '贵州卷（新课标Ⅱ卷）',
    short: '贵州卷',
    intro: '贵州自 2024 年起新高考数学使用新课标Ⅱ卷',
    structure: '8 道单选（1–8 题，每题 5 分）+ 3 道多选（9–11 题，每题 6 分）+ 3 道填空（12–14 题，每题 5 分）+ 5 道解答（15–19 题，13/15/15/17/17 分），满分 150 分',
    ruleStructure: '新课标新高考 19 题结构（1–8 单选、9–11 多选、12–14 填空、15–19 解答）',
    files: ['guizhou-2024.json', 'guizhou-2025.json', 'guizhou-2026.json'],
  },
  xkb1: {
    name: '新课标Ⅰ卷',
    short: '新课标Ⅰ卷',
    intro: '新课标Ⅰ卷（全国一卷）由教育部教育考试院命制，2024 年起数学采用 19 题新结构，主要适用于山东、广东、江苏、河北、湖北、湖南、福建、浙江、江西、安徽等新高考省份',
    ruleStructure: '新课标新高考 19 题结构（1–8 单选、9–11 多选、12–14 填空、15–19 解答）',
    structure: '8 道单选（1–8 题，每题 5 分）+ 3 道多选（9–11 题，每题 6 分）+ 3 道填空（12–14 题，每题 5 分）+ 5 道解答（15–19 题，13/15/15/17/17 分），满分 150 分',
    files: ['xkb1-2024.json', 'xkb1-2025.json', 'xkb1-2026.json'],
  },
  tianjin: {
    name: '天津卷',
    short: '天津卷',
    intro: '天津卷数学由天津市自主命题，全卷 20 题、满分 150 分，考试时间 120 分钟',
    ruleStructure: '天津卷结构（1–9 单选、10–15 填空、16–20 解答）',
    structure: '9 道单选（1–9 题，每题 5 分）+ 6 道填空（10–15 题，每题 5 分，部分题两空按空给分）+ 5 道解答（16–20 题，14/15/15/15/16 分），满分 150 分',
    files: ['tianjin-2024.json', 'tianjin-2025.json', 'tianjin-2026.json'],
  },
  shanghai: {
    name: '上海卷',
    short: '上海卷',
    intro: '上海卷数学由上海市自主命题，全卷 21 题、满分 150 分，考试时间 120 分钟',
    ruleStructure: '上海卷结构（1–12 填空、13–16 单选、17–21 解答）',
    structure: '12 道填空（1–6 题每题 4 分，7–12 题每题 5 分，共 54 分）+ 4 道单选（13–14 题每题 4 分，15–16 题每题 5 分，共 18 分）+ 5 道解答（17–21 题，14/14/14/18/18 分，共 78 分），满分 150 分',
    files: ['shanghai-2024.json', 'shanghai-2025.json', 'shanghai-2026.json'],
  },
};

const cfg = REGION_CFG[REGION];
if (!cfg) { console.error('未知地区', REGION); process.exit(1); }

// 统计该地区近三年真题中每个知识点实际出现的题目
const byKp = new Map();
for (const file of cfg.files) {
  const f = path.join(ROOT, 'data', 'corpus', file);
  if (!fs.existsSync(f)) continue;
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const q of j.questions || []) {
    for (const kpId of q.kpIds || []) {
      if (!byKp.has(kpId)) byKp.set(kpId, []);
      byKp.get(kpId).push({
        year: j.year, no: q.no, type: q.type, score: q.score,
        stem: String(q.stem || '').replace(/\s+/g, ' ').slice(0, 110),
      });
    }
  }
}

const TYPE_CN = { choice: '单选', multi: '多选', fill: '填空', solution: '解答' };

function buildPrompt(kp) {
  const hits = (byKp.get(kp.id) || []).sort((a, b) => a.year - b.year || a.no - b.no);
  const fact = hits.length
    ? hits.map((h) => `- ${h.year} 年第 ${h.no} 题（${TYPE_CN[h.type] || h.type}，${h.score} 分）：${h.stem}…`).join('\n')
    : `（2024–2026 ${cfg.short}真题中没有直接以本知识点为主要考查目标的题目）`;
  return `你是熟悉${cfg.short}的资深教研员。${cfg.intro}，结构为：${cfg.structure}。

请为知识点「${kp.name}」（${kp.grade}${kp.term}，${kp.module}，${kp.textbook}，难度 ${kp.difficulty}/5）撰写面向${cfg.short}考生的「${cfg.short}怎么考」考法分析。

【知识点核心方法】${kp.core}
【2024–2026 ${cfg.short}中实际涉及本知识点的题目】
${fact}

硬性要求：
1. 必须站在「${cfg.name}」的视角写，全文不得出现“北京卷”“北京”字样（包括引用例题）。
2. 题号、题型、分值必须符合${cfg.ruleStructure}；只能引用上面列出的真实${cfg.short}真题，不得编造年份、题号或题干；若上面列表为空，就明确写“近三年${cfg.short}未直接单独命题”，再说明该知识点通常会以什么形式出现在哪个题型/题号段（作为基础或工具参与命题），不要伪造真题。
3. examLink（180–260 字，面向学生，Markdown + LaTeX）：说明在${cfg.short}里常出现在哪些题号/题型、分值、常见设问、近三年趋势与易错提醒。
4. examNote（25–50 字，一句话）：概括${cfg.short}考法，供知识点卡片展示。
5. realLife（2 条，每条 ≤40 字）：第一条必须是「${cfg.short}怎么考」的一句具体场景描述（可引用真实题号/题型），第二条是生活场景。
6. 只输出严格 JSON，不要 Markdown 代码围栏：{"kpId":"${kp.id}","examNote":"...","examLink":"...","realLife":["...","..."]}`;
}

async function callDeepSeek(messages, maxTokens = 900) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120000);
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({ model: MODEL, messages, temperature: 0.45, max_tokens: maxTokens, response_format: { type: 'json_object' } }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? '';
  } finally { clearTimeout(timer); }
}

function parseJsonLoose(text) {
  const t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* ignore */ }
  const s = t.indexOf('{'); const e = t.lastIndexOf('}');
  const body = s >= 0 && e > s ? t.slice(s, e + 1) : t;
  try { return JSON.parse(body); } catch { /* ignore */ }
  const fixed = body.replace(/\\(?:u(?![0-9a-fA-F]{4})|(?!["\\/bfnrtu]))/g, '\\\\');
  return JSON.parse(fixed);
}

function validate(obj, kp) {
  const errs = [];
  if (!obj || typeof obj !== 'object') return ['非对象'];
  if (!obj.examLink || obj.examLink.length < 60) errs.push('examLink过短');
  if (!obj.examNote || obj.examNote.length < 8) errs.push('examNote');
  if (!Array.isArray(obj.realLife) || obj.realLife.length < 2) errs.push('realLife');
  const all = `${obj.examNote} ${obj.examLink} ${(obj.realLife || []).join(' ')}`;
  if (REGION !== 'beijing' && /北京/.test(all)) errs.push('包含北京字样');
  return errs;
}

async function genOne(kp) {
  const cacheFile = path.join(TMP, `${REGION}-${kp.id}.json`);
  if (fs.existsSync(cacheFile)) {
    try {
      const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (!validate(c, kp).length) return c;
    } catch { /* ignore cache */ }
  }
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const raw = await callDeepSeek([{ role: 'user', content: buildPrompt(kp) }]);
      const obj = parseJsonLoose(raw);
      obj.kpId = kp.id;
      const errs = validate(obj, kp);
      if (errs.length) throw new Error(`校验失败: ${errs.join(',')}`);
      fs.writeFileSync(cacheFile, JSON.stringify(obj, null, 2));
      return obj;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1200 * attempt));
    }
  }
  throw lastErr;
}

const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
out[REGION] = out[REGION] || {};

// 保留旧缓存结果
for (const kp of kg.kps) {
  const cacheFile = path.join(TMP, `${REGION}-${kp.id}.json`);
  if (!out[REGION][kp.id] && fs.existsSync(cacheFile)) {
    try {
      const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (!validate(c, kp).length) out[REGION][kp.id] = c;
    } catch { /* ignore */ }
  }
}

const todo = kg.kps.filter((kp) => !out[REGION][kp.id]);
console.log(`[regexam] 地区=${REGION}，知识点=${kg.kps.length}，待生成=${todo.length}，并发=${CONCURRENCY}`);

let done = 0, failed = 0;
let cursor = 0;
async function worker() {
  while (cursor < todo.length) {
    const kp = todo[cursor++];
    try {
      const obj = await genOne(kp);
      out[REGION][kp.id] = obj;
      done++;
      console.log(`[regexam] ✓ ${kp.id} ${kp.name}`);
    } catch (e) {
      failed++;
      console.error(`[regexam] ✗ ${kp.id} ${kp.name}: ${e.message}`);
    }
    if (done % 5 === 0) fs.writeFileSync(OUT, JSON.stringify({ ...out, generatedAt: new Date().toISOString(), model: MODEL }, null, 1));
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
out.generatedAt = new Date().toISOString();
out.model = MODEL;
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`[regexam] 完成：成功 ${done}，失败 ${failed}，覆盖 ${Object.keys(out[REGION]).length}/${kg.kps.length}`);
process.exit(failed ? 1 : 0);
