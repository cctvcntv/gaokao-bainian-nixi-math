// 为知识图谱中的 48 个知识点生成结构化讲义（首次运行后写入 data/lessons-seed.json，并缓存到临时目录支持断点续跑）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'lessons-seed.json');
const TMP = path.join(os.tmpdir(), 'gk-lessons');
fs.mkdirSync(TMP, { recursive: true });

const API_KEY = process.env.DEEPSEEK_API_KEY || '';
if (!API_KEY) {
  console.error('缺少环境变量 DEEPSEEK_API_KEY：出于安全考虑不再内置默认 Key，请先设置环境变量后再运行。');
  process.exit(1);
}
const BASE = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

const kg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'knowledge-graph.json'), 'utf8'));
const kpById = new Map(kg.kps.map((k) => [k.id, k]));

function promptFor(kp) {
  const prereqNames = (kp.prereq || []).map((id) => kpById.get(id)?.name || id).join('、') || '无';
  return `你是北京高考数学教研专家，正在为「高一到高三、目标清北」的北京卷数学学习系统撰写知识点精讲讲义。请为下面这个知识点写一份科学、准确、面向自学的讲义。

知识点：${kp.name}（${kp.id}）
年级/学期：${kp.grade} ${kp.term}；模块：${kp.module}；教材：${kp.textbook}
难度星级：${kp.difficulty}/5；高考权重：${kp.weight}/5；前驱知识：${prereqNames}
核心方法一句话：${kp.core}
北京卷考法：${kp.examNote}

只输出严格 JSON（不要 Markdown 代码围栏），结构如下：
{
  "kpId": "${kp.id}",
  "summary": "2–3 句导语：这个知识点解决什么问题、在高考中的地位、学完能获得什么（有获得感，但不夸张）",
  "objectives": ["2–3 条可检测的学习目标，用‘能……’表述"],
  "concepts": [{"title": "概念/公式小标题", "body": "Markdown + $LaTeX$，讲清来龙去脉、适用条件、几何/代数意义，200 字以内"}],
  "methods": [{"title": "方法/模型名", "steps": ["步骤1", "步骤2", "步骤3"]}],
  "examples": [{"problem": "典型例题（含 LaTeX，难度标注在题干末尾如（★★））", "hint": "只给思路提示，不直接给答案", "solution": "完整规范解答（LaTeX）", "sourceNote": "如：改编自北京卷常见题型/教材例题"}],
  "pitfalls": ["2–3 条易错点，写成‘不要……，要……’的正向提醒"],
  "examLink": "北京卷怎么考：题号位置、分值、常见设问与近三年趋势（准确、具体，不编造具体年份题目）",
  "memoryHook": "一句口诀或记忆锚点（可选，没有就给空字符串）",
  "checkQuestions": [{"stem": "随堂检测题（LaTeX）", "type": "fill", "answer": "答案", "explanation": "解析", "difficulty": 2}]
}

要求：
1. concepts 3–5 条，methods 2–3 条，examples 1–2 道（必须含完整解答），pitfalls 2–3 条，checkQuestions 2 道（一道基础、一道稍变式，type 用 fill 或 choice；若 choice 需给 options 数组 4 项）。
2. 所有数学公式用 $...$ 或 $$...$$ LaTeX；中文表述严谨、简洁、具体；不要出现“本文”“笔者”等。
3. 内容必须数学正确，符合人教A版教材与北京卷实际（如北京卷解答题分值：16题13分、17题14分、18题14分、19题14分、20题15分、21题15分；选择题每题4分，填空每题5分）。
4. 若知识点是综合/策略类（如 kp-methods、kp-exam-strategy、kp-solution-standard、kp-choice-hard），也要按上述结构给出可操作的方法、示例与自测题。`;
}

async function callDeepSeek(messages, maxTokens = 5200) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 240000);
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({ model: MODEL, messages, temperature: 0.35, max_tokens: maxTokens, response_format: { type: 'json_object' } }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? '';
  } finally { clearTimeout(timer); }
}

function parseJsonLoose(text) {
  let t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const s = t.indexOf('{'); const e = t.lastIndexOf('}');
  let body = s >= 0 && e > s ? t.slice(s, e + 1) : t;
  try { return JSON.parse(body); } catch {}
  const fixed = body.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
  try { return JSON.parse(fixed); } catch {}
  throw new Error('JSON 解析失败');
}

function validate(kp, obj) {
  const errs = [];
  if (!obj || typeof obj !== 'object') return ['非对象'];
  if (!Array.isArray(obj.concepts) || obj.concepts.length < 2) errs.push('concepts 不足');
  if (!Array.isArray(obj.methods) || obj.methods.length < 1) errs.push('methods 不足');
  if (!Array.isArray(obj.examples) || obj.examples.length < 1) errs.push('examples 不足');
  if (!Array.isArray(obj.pitfalls) || obj.pitfalls.length < 1) errs.push('pitfalls 不足');
  if (!Array.isArray(obj.checkQuestions) || obj.checkQuestions.length < 1) errs.push('checkQuestions 不足');
  for (const cq of obj.checkQuestions || []) {
    if (!cq.stem || !cq.answer || !cq.explanation) errs.push('checkQuestion 字段缺失');
    if (cq.type === 'choice' && (!Array.isArray(cq.options) || cq.options.length !== 4)) errs.push('checkQuestion choice 选项不为4');
  }
  if (obj.kpId && obj.kpId !== kp.id) errs.push('kpId 不匹配');
  return errs;
}

const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const todo = kg.kps.map((k) => k.id).filter((id) => !existing[id] || validate(kpById.get(id), existing[id]).length);
console.log(`待生成讲义：${todo.length} / ${kg.kps.length}`);
const queue = [...todo];
let done = 0;
const save = () => fs.writeFileSync(OUT, JSON.stringify(existing, null, 2));

await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const id = queue.shift();
    const kp = kpById.get(id);
    const cacheFile = path.join(TMP, `${id}.json`);
    try {
      let obj;
      if (fs.existsSync(cacheFile)) obj = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      else {
        const content = await callDeepSeek([
          { role: 'system', content: '你是严谨的北京高考数学教研专家，只输出严格 JSON。' },
          { role: 'user', content: promptFor(kp) },
        ]);
        obj = parseJsonLoose(content);
      }
      const errs = validate(kp, obj);
      if (errs.length) throw new Error('校验失败：' + errs.join('; '));
      fs.writeFileSync(cacheFile, JSON.stringify(obj));
      obj.kpId = id;
      obj.generatedBy = MODEL;
      existing[id] = obj;
      done++;
      save();
      console.log(`[lesson ${done}/${todo.length}] ${id} ${kp.name} ✓`);
    } catch (e) {
      console.error(`[lesson] ${id} 失败: ${e.message}`);
    }
  }
}));
console.log(`讲义生成完成：${Object.keys(existing).length}/${kg.kps.length}`);
