// 为每个知识点生成 6 道章节配套练习（AI 命制，明确标注来源），输出 data/practice-seed.json
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'practice-seed.json');
const TMP = path.join(os.tmpdir(), 'gk-practice');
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
const SLOT_IDS = kg.slots.map((s) => s.id);

function promptFor(kp) {
  const slots = (kp.slots && kp.slots.length ? kp.slots : ['choice-basic']).join(' / ');
  return `你是北京高考数学命题专家。请围绕知识点「${kp.name}」（${kp.grade}${kp.term}，${kp.module}，教材 ${kp.textbook}，基准难度 ${kp.difficulty}/5 星）命制 6 道配套练习题，专门用于该知识点的针对性训练。

北京卷背景：选择题每题 4 分（4 选 1），填空题每题 5 分（可多空），解答题分值 13–15 分；本知识点常落在得分位：${slots}。
核心方法：${kp.core}
北京卷考法：${kp.examNote}

只输出严格 JSON（不要代码围栏）：
{"kpId":"${kp.id}","questions":[
 {"type":"choice","difficulty":2,"slot":"${(kp.slots && kp.slots[0]) || 'choice-basic'}","stem":"...","options":["...","...","...","..."],"answer":"B","explanation":"...","figureNote":""},
 {"type":"fill","difficulty":2,"slot":"${(kp.slots && kp.slots[0]) || 'choice-basic'}","stem":"...","answer":"...","explanation":"..."},
 {"type":"solution","difficulty":3,"slot":"${(kp.slots && kp.slots[0]) || 'choice-basic'}","stem":"(Ⅰ)... (Ⅱ)...","answer":"(Ⅰ)...；(Ⅱ)...","explanation":"...","figureNote":""}
]}

命题要求：
1. 6 题中：4 道 choice、1 道 fill、1 道 solution；slot 从 ${SLOT_IDS.join(' / ')} 中按内容选。
2. 难度分布与知识点基准匹配：2 道基础（比基准低 1 星或不低于 1）、3 道中档（接近基准）、1 道进阶（比基准高 1 星，最高 5 星）；difficulty 为 1–5 整数。
3. 题目必须数学正确、条件充分、答案唯一（或明确说明答案不唯一并给出一个正确示例）、无超纲；选择题 4 个选项要有合理干扰项且只有一个正确；解析要写出关键步骤，不能只写“略”。
4. 题目风格贴近北京卷：重视概念理解、情境应用与思维层次，避免偏怪难和机械重复；同一知识点 6 道题考法要有变化（如直接应用、逆向、含参、情境、综合）。
5. 所有公式用 $...$ LaTeX；不依赖图片（几何题用文字描述图形）。
6. 输出前请自行逐题验算答案与解析的一致性。`;
}

async function callDeepSeek(messages, maxTokens = 4096) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 240000);
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({ model: MODEL, messages, temperature: 0.5, max_tokens: maxTokens, response_format: { type: 'json_object' } }),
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

function validate(obj) {
  const errs = [];
  if (!Array.isArray(obj.questions) || obj.questions.length < 6) { errs.push('题量不足6'); return errs; }
  obj.questions.forEach((q, i) => {
    if (!q.stem || !q.answer || !q.explanation) errs.push(`第${i + 1}题字段缺失`);
    if (!['choice', 'fill', 'solution'].includes(q.type)) errs.push(`第${i + 1}题 type 非法`);
    if (q.type === 'choice') {
      if (!Array.isArray(q.options) || q.options.length !== 4) errs.push(`第${i + 1}题选项不为4`);
      if (!/^[A-D]$/.test(String(q.answer).trim().toUpperCase())) errs.push(`第${i + 1}题 choice 答案非 A-D`);
    }
    if (!(Number(q.difficulty) >= 1 && Number(q.difficulty) <= 5)) errs.push(`第${i + 1}题 difficulty 非法`);
    if (!SLOT_IDS.includes(q.slot)) errs.push(`第${i + 1}题 slot 非法`);
  });
  return errs;
}

const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const todo = kg.kps.map((k) => k.id).filter((id) => !existing[id] || validate(existing[id]).length);
console.log(`待生成练习：${todo.length} / ${kg.kps.length}`);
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
          { role: 'system', content: '你是严谨的北京高考数学命题专家，只输出严格 JSON。' },
          { role: 'user', content: promptFor(kp) },
        ]);
        obj = parseJsonLoose(content);
      }
      const errs = validate(obj);
      if (errs.length) throw new Error('校验失败：' + errs.join('; '));
      fs.writeFileSync(cacheFile, JSON.stringify(obj));
      existing[id] = { kpId: id, questions: obj.questions.slice(0, 6).map((q) => ({ ...q, kpIds: [id], answer: String(q.answer).trim(), options: q.type === 'choice' ? q.options.map((o) => String(o).replace(/^\s*[（(]?[A-D][）)]?[\.、．:：]?\s*/, '').trim()) : undefined })) };
      done++;
      save();
      console.log(`[practice ${done}/${todo.length}] ${id} ${kp.name} ✓ (${obj.questions.length} 题)`);
    } catch (e) {
      console.error(`[practice] ${id} 失败: ${e.message}`);
    }
  }
}));
console.log(`练习生成完成：${Object.keys(existing).length}/${kg.kps.length}`);
