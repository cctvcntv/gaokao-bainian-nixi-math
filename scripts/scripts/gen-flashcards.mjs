// 从知识图谱 / 系统讲义 / 通俗教程抽取「公式 · 定理 · 易错点」闪卡
// 输出 data/flashcards-seed.json（幂等，可重复执行）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const kg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'knowledge-graph.json'), 'utf8'));
const lessons = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lessons-seed.json'), 'utf8'));
const tutorials = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tutorials-seed.json'), 'utf8'));

const cards = [];
const seen = new Set();
function push(card) {
  if (!card.front || !card.back) return;
  const front = String(card.front).trim().slice(0, 300);
  const back = String(card.back).trim().slice(0, 1200);
  const key = `${card.kpId}|${front}`;
  if (seen.has(key)) return;
  seen.add(key);
  cards.push({ id: `fc-${card.kpId}-${cards.length}`, ...card, front, back });
}

for (const kp of kg.kps) {
  const l = lessons[kp.id];
  const t = tutorials[kp.id];
  if (kp.core) push({ kpId: kp.id, kpName: kp.name, grade: kp.grade, module: kp.module, type: 'method', front: `「${kp.name}」的核心方法是什么？`, back: kp.core });
  for (const c of l?.concepts || []) {
    if (!c?.title || !c?.body) continue;
    const title = String(c.title).trim();
    const front = /[？?]$/.test(title) ? title : `${title}：核心要点是什么？`;
    push({ kpId: kp.id, kpName: kp.name, grade: kp.grade, module: kp.module, type: 'concept', front: `「${kp.name}」${front}`, back: c.body });
  }
  if (Array.isArray(l?.pitfalls) && l.pitfalls.length) {
    push({ kpId: kp.id, kpName: kp.name, grade: kp.grade, module: kp.module, type: 'pitfall', front: `「${kp.name}」最容易踩的坑有哪些？`, back: l.pitfalls.map((p, i) => `${i + 1}. ${p}`).join('\n') });
  }
  if (t?.memoryTrick) {
    push({ kpId: kp.id, kpName: kp.name, grade: kp.grade, module: kp.module, type: 'memory', front: `「${kp.name}」的记忆口诀是什么？`, back: t.memoryTrick });
  }
  if (t?.misconception?.wrong && t?.misconception?.right) {
    push({ kpId: kp.id, kpName: kp.name, grade: kp.grade, module: kp.module, type: 'misconception', front: `判断：${t.misconception.wrong}\n\n——这个想法对吗？错在哪？`, back: `**不对。** 正确想法：${t.misconception.right}` });
  }
}

const byType = {};
for (const c of cards) byType[c.type] = (byType[c.type] || 0) + 1;
const out = { generatedAt: new Date().toISOString(), count: cards.length, byType, cards };
fs.writeFileSync(path.join(ROOT, 'data', 'flashcards-seed.json'), JSON.stringify(out, null, 1));
console.log(`[flashcards] 生成 ${cards.length} 张闪卡：${JSON.stringify(byType)}`);
