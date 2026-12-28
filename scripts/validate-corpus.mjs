// 校验真题语料、章节练习与讲义的完整性与格式
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORPUS = path.join(ROOT, 'data', 'corpus');
const kg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'knowledge-graph.json'), 'utf8'));
const validKp = new Set(kg.kps.map((k) => k.id));
const validSlotBj = new Set(kg.slots.map((s) => s.id));
const validSlotGz = new Set((kg.guizhouSlots || []).map((s) => s.id));
const validSlotX1 = new Set((kg.xkb1Slots || []).map((s) => s.id));
const validSlotTJ = new Set((kg.tianjinSlots || []).map((s) => s.id));
const validSlotSH = new Set((kg.shanghaiSlots || []).map((s) => s.id));
let errors = 0;
const err = (m) => { errors++; console.log('  ✗', m); };

console.log('== 真题语料 ==');
let totalReal = 0;
for (const f of fs.readdirSync(CORPUS).filter((x) => /^(beijing|guizhou|xkb1|tianjin|shanghai)-\d{4}\.json$/.test(x)).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(CORPUS, f), 'utf8'));
  const isGz = f.startsWith('guizhou');
  const isX1 = f.startsWith('xkb1');
  const isTj = f.startsWith('tianjin');
  const isSh = f.startsWith('shanghai');
  const validSlot = isTj ? validSlotTJ : isSh ? validSlotSH : isX1 ? validSlotX1 : isGz ? validSlotGz : validSlotBj;
  const qs = j.questions || [];
  const nos = new Set(qs.map((q) => Number(q.no)));
  const expected = isTj ? 20 : isSh ? 21 : (isGz || isX1) ? 19 : (j.year <= 2019 ? 20 : 21);
  totalReal += qs.length;
  let bad = 0;
  const expectNos = Array.from({ length: expected }, (_, i) => i + 1);
  const missing = expectNos.filter((n) => !nos.has(n));
  const sum = qs.reduce((s, q) => s + (Number(q.score) || 0), 0);
  if (sum !== 150) { bad++; err(`${f} 总分 ${sum} ≠ 150`); }
  for (const q of qs) {
    if (!q.stem || q.stem.length < 8) { bad++; err(`${f} 第${q.no}题题干过短`); }
    if (!q.answer) { bad++; err(`${f} 第${q.no}题缺答案`); }
    if (!q.explanation || q.explanation.length < 12) { bad++; err(`${f} 第${q.no}题解析过短`); }
    if (!['choice', 'multi', 'fill', 'solution'].includes(q.type)) { bad++; err(`${f} 第${q.no}题 type 非法`); }
    if (!Array.isArray(q.kpIds) || !q.kpIds.length || q.kpIds.some((k) => !validKp.has(k))) { bad++; err(`${f} 第${q.no}题 kpIds 非法: ${JSON.stringify(q.kpIds)}`); }
    if (!validSlot.has(q.slot)) { bad++; err(`${f} 第${q.no}题 slot 非法: ${q.slot}`); }
    if (q.type === 'choice' && (!Array.isArray(q.options) || q.options.length !== 4 || !/^[A-D]$/.test(String(q.answer).trim()))) { bad++; err(`${f} 第${q.no}题选择题选项/答案异常`); }
    if (q.type === 'multi' && (!Array.isArray(q.options) || q.options.length !== 4 || !/^[A-D]{2,4}$/.test(String(q.answer).trim()) || new Set(String(q.answer).trim()).size < 2)) { bad++; err(`${f} 第${q.no}题多选题选项/答案异常: ${q.answer}`); }
    if (!(q.difficulty >= 1 && q.difficulty <= 5)) { bad++; err(`${f} 第${q.no}题难度非法`); }
  }
  console.log(`${isTj ? '天津' : isSh ? '上海' : isX1 ? '新课标Ⅰ' : isGz ? '贵州' : '北京'} ${j.year}: ${qs.length}/${expected} 题 ${missing.length ? `缺题号 [${missing.join(',')}]` : '完整'} · 总分 ${sum} · 难度 ${[1, 2, 3, 4, 5].map((d) => qs.filter((q) => q.difficulty === d).length).join('/')} · ${j.answerSource}${bad ? ` · ${bad} 处异常` : ''}`);
}
console.log(`真题合计: ${totalReal} 题`);

console.log('\n== 章节配套练习 ==');
const pf = path.join(ROOT, 'data', 'practice-seed.json');
if (!fs.existsSync(pf)) { err('practice-seed.json 不存在'); }
else {
  const pj = JSON.parse(fs.readFileSync(pf, 'utf8'));
  let n = 0; const perKp = {};
  for (const [kpId, pack] of Object.entries(pj)) {
    if (!validKp.has(kpId)) { err(`练习 kpId 非法 ${kpId}`); continue; }
    const qs = pack.questions || [];
    perKp[kpId] = qs.length; n += qs.length;
    qs.forEach((q, i) => {
      if (!q.stem || !q.answer || !q.explanation) err(`练习 ${kpId}#${i + 1} 字段缺失`);
      if (!(q.difficulty >= 1 && q.difficulty <= 5)) err(`练习 ${kpId}#${i + 1} 难度非法`);
      if (q.type === 'choice' && (!Array.isArray(q.options) || q.options.length !== 4 || !/^[A-D]$/.test(String(q.answer).trim()))) err(`练习 ${kpId}#${i + 1} 选择题异常`);
    });
  }
  const missingKp = kg.kps.map((k) => k.id).filter((id) => !perKp[id]);
  console.log(`覆盖知识点: ${Object.keys(perKp).length}/${kg.kps.length}，题目合计 ${n} 题（每知识点 ${Math.min(...Object.values(perKp))}–${Math.max(...Object.values(perKp))} 题）${missingKp.length ? `，缺失: ${missingKp.join(',')}` : ''}`);
}

console.log('\n== 讲义种子 ==');
const lf = path.join(ROOT, 'data', 'lessons-seed.json');
if (!fs.existsSync(lf)) { err('lessons-seed.json 不存在'); }
else {
  const lj = JSON.parse(fs.readFileSync(lf, 'utf8'));
  const missing = kg.kps.map((k) => k.id).filter((id) => !lj[id]);
  const bad = [];
  for (const [kpId, l] of Object.entries(lj)) {
    if (!Array.isArray(l.concepts) || l.concepts.length < 2 || !Array.isArray(l.examples) || !l.examples.length || !Array.isArray(l.checkQuestions) || !l.checkQuestions.length) bad.push(kpId);
  }
  console.log(`覆盖知识点: ${Object.keys(lj).length}/${kg.kps.length}${missing.length ? `，缺失: ${missing.join(',')}` : ''}${bad.length ? `，结构不足: ${bad.join(',')}` : ''}`);
  const exCount = Object.values(lj).reduce((s, l) => s + (l.examples?.length || 0), 0);
  const cqCount = Object.values(lj).reduce((s, l) => s + (l.checkQuestions?.length || 0), 0);
  console.log(`示例题合计 ${exCount} 道，随堂检测 ${cqCount} 道`);
}

console.log('\n== 零基础通俗教程 ==');
const tf = path.join(ROOT, 'data', 'tutorials-seed.json');
if (!fs.existsSync(tf)) { err('tutorials-seed.json 不存在'); }
else {
  const tj = JSON.parse(fs.readFileSync(tf, 'utf8'));
  const missing = kg.kps.map((k) => k.id).filter((id) => !tj[id]);
  const bad = [];
  for (const [kpId, t] of Object.entries(tj)) {
    const ok = t.headline && t.hook && t.bigIdea && t.analogy?.scene && Array.isArray(t.analogy?.mapping) && t.analogy.mapping.length >= 2
      && Array.isArray(t.steps) && t.steps.length >= 3 && t.worked?.problem && t.worked?.solution && t.memoryTrick && t.misconception?.wrong && t.misconception?.right && t.ifStuck;
    if (!ok) bad.push(kpId);
  }
  console.log(`覆盖知识点: ${Object.keys(tj).length}/${kg.kps.length}${missing.length ? `，缺失: ${missing.join(',')}` : ''}${bad.length ? `，结构不足: ${bad.join(',')}` : ''}`);
  if (missing.length) err('通俗教程缺失');
  if (bad.length) err('通俗教程结构不足');
  const steps = Object.values(tj).reduce((s, t) => s + (t.steps?.length || 0), 0);
  console.log(`慢讲步骤合计 ${steps} 步，类比映射 ${Object.values(tj).reduce((s, t) => s + (t.analogy?.mapping?.length || 0), 0)} 条`);
}

console.log('\n== 示意图 SVG ==');
const ddir = path.join(ROOT, 'data', 'diagrams');
const dmf = path.join(ddir, 'manifest.json');
if (!fs.existsSync(dmf)) { err('diagrams/manifest.json 不存在'); }
else {
  const dm = JSON.parse(fs.readFileSync(dmf, 'utf8'));
  const missing = kg.kps.map((k) => k.id).filter((id) => !dm[id]);
  let bad = 0;
  for (const [kpId, v] of Object.entries(dm)) {
    const f = path.join(ddir, `${kpId}.svg`);
    if (!fs.existsSync(f)) { bad++; err(`示意图文件缺失 ${kpId}.svg`); continue; }
    const svg = fs.readFileSync(f, 'utf8');
    if (!svg.startsWith('<svg') || !svg.includes('</svg>') || /NaN|undefined|\[object/.test(svg)) { bad++; err(`示意图内容异常 ${kpId}.svg`); }
  }
  console.log(`覆盖知识点: ${Object.keys(dm).length}/${kg.kps.length}${missing.length ? `，缺失: ${missing.join(',')}` : ''}${bad ? `，异常 ${bad} 个` : '，全部合法'}`);
  if (missing.length) err('示意图缺失');
}

console.log(`\n校验完成：${errors === 0 ? '全部通过 ✓' : `${errors} 处异常 ✗`}`);
process.exit(errors ? 1 : 0);
