// 学习引擎（多用户 & 多地区）：BKT、自适应选题、间隔复习、每日计划、得分位与增分池、组卷、学习队列、多选判分
import { db, KG, KP_MAP, KP_ORDER, getSlots, getSlotMap, normalizeRegion, getQuestion, getUserPref, getUserPrefs, rowToQuestion, kpsForRegion, excludedKpsFor, getRegionExam, getFlashcardDeck, regionMeta, regionPaperTitle } from './db.js';
const isRealSource = (st) => typeof st === 'string' && st.endsWith('_gaokao');

const pad = (n) => String(n).padStart(2, '0');
export function dateStr(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function nowIso() { return new Date().toISOString(); }
function addDays(iso, days) { return new Date(new Date(iso).getTime() + days * 86400000).toISOString(); }
function addMinutes(iso, mins) { return new Date(new Date(iso).getTime() + mins * 60000).toISOString(); }

export const TIER_DEFS = [
  {
    id: 'foundation', name: '基础必拿池', range: '0–90 分', accent: 'green',
    desc: '选择基础题、填空基础题与前三道解答——试卷的“必得分仓”。目标：把会做的题全部做对。', always: true,
  },
  {
    id: 'advanced', name: '中档进阶池', range: '90–120 分', accent: 'amber',
    desc: '选择压轴、多选、填空压轴与中档解答——在已掌握的知识上做“同一位置、更高完成度”的推进。',
    unlockHint: '基础池掌握度达到 72% 或预估分达到 90 分后解锁',
  },
  {
    id: 'sprint', name: '清北冲刺池', range: '120–150 分', accent: 'violet',
    desc: '压轴题专项：新定义、导数与解析几何压轴，按“第(1)问稳拿、第(2)问抢分、第(3)问量力”的策略冲刺高分。',
    unlockHint: '中档进阶池掌握度达到 55% 或预估分达到 120 分后解锁',
  },
];

export const ACHIEVEMENTS = [
  { id: 'first_step', name: '初试锋芒', desc: '完成第一道题', icon: '🌱' },
  { id: 'correct_10', name: '稳扎稳打', desc: '累计答对 10 题', icon: '🎯' },
  { id: 'correct_50', name: '百题斩', desc: '累计答对 50 题', icon: '⚔️' },
  { id: 'combo_3', name: '三连对', desc: '连续答对 3 题', icon: '🔥' },
  { id: 'master_1', name: '首个掌握', desc: '首个知识点达到绿色掌握', icon: '✅' },
  { id: 'master_10', name: '十全十美', desc: '10 个知识点达到绿色掌握', icon: '🏅' },
  { id: 'real_10', name: '真题猎手', desc: '完成 10 道高考真题', icon: '📜' },
  { id: 'review_20', name: '温故知新', desc: '完成 20 次间隔复习', icon: '🔄' },
  { id: 'exam_first', name: '全真首秀', desc: '完成第一次真题实战', icon: '⏱️' },
  { id: 'boost_unlock', name: '进阶解锁', desc: '解锁中档进阶池', icon: '🚀' },
  { id: 'sprint_unlock', name: '清北冲刺', desc: '解锁清北冲刺池', icon: '🏆' },
  { id: 'ai_first', name: 'AI 学习伙伴', desc: '首次向 AI 助教提问', icon: '🤖' },
  { id: 'seven_days', name: '七日之约', desc: '连续学习 7 天', icon: '📅' },
];
const ACH_MAP = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export const ERROR_TAGS = [
  { id: 'concept', label: '概念不清', hint: '回到通俗教程与讲义，把定义和适用条件重新过一遍' },
  { id: 'computation', label: '计算失误', hint: '放慢关键一步，写清中间结果并回代检验' },
  { id: 'reading', label: '审题偏差', hint: '圈出条件与设问，先翻译成数学式子再动笔' },
  { id: 'strategy', label: '思路不会', hint: '看方法模型与例题，总结这一类题的入口信号' },
  { id: 'time', label: '时间不够', hint: '做限时小测，训练选填的配速与取舍' },
];
const ERROR_TAG_MAP = new Map(ERROR_TAGS.map((t) => [t.id, t]));

export function statusOf(p, attempts) {
  if (p >= 0.85) return 'green';
  if (attempts > 0) return 'amber';
  return 'gray';
}

// ---------- 多选 / 客观题判分 ----------
export function normalizeMulti(ans) {
  return [...new Set(String(ans || '').toUpperCase().replace(/[^A-D]/g, ''))].sort().join('');
}
/** 返回 { correct, partial, selectedCount, correctCount }；choice/multi 自动判，其余返回 correct:null */
export function gradeObjective(q, rawAnswer) {
  if (q.type === 'choice') {
    return { correct: String(rawAnswer || '').trim().toUpperCase() === String(q.answer || '').trim().toUpperCase(), partial: false, selectedCount: 1, correctCount: 1 };
  }
  if (q.type === 'multi') {
    const sel = normalizeMulti(rawAnswer); const corr = normalizeMulti(q.answer);
    if (!sel) return { correct: false, partial: false, selectedCount: 0, correctCount: corr.length };
    const wrong = [...sel].some((ch) => !corr.includes(ch));
    if (wrong) return { correct: false, partial: false, selectedCount: sel.length, correctCount: corr.length };
    return { correct: sel === corr, partial: sel !== corr, selectedCount: sel.length, correctCount: corr.length };
  }
  return { correct: null, partial: false, selectedCount: 0, correctCount: 0 };
}
/** 多选部分分：全部选对得满分；选对但不全按 选中数/正确数 比例给分（四舍五入）；有错选 0 分 */
export function multiEarned(q, rawAnswer) {
  const g = gradeObjective(q, rawAnswer);
  if (q.type !== 'multi') return g.correct ? (q.score || 0) : 0;
  if (g.correct) return q.score || 0;
  if (g.partial && g.correctCount > 0) return Math.max(1, Math.round((q.score || 0) * g.selectedCount / g.correctCount));
  return 0;
}

// ---------- 掌握度 ----------
export function ensureMastery(kpId, userId) {
  let row = db.prepare('SELECT * FROM mastery WHERE user_id=? AND kp_id=?').get(userId, kpId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO mastery(user_id,kp_id,p,attempts,correct,streak,sealed,interval_days,ease) VALUES(?,?,?,0,0,0,0,1,2.3)').run(userId, kpId, 0.1);
    row = db.prepare('SELECT * FROM mastery WHERE user_id=? AND kp_id=?').get(userId, kpId);
  }
  return row;
}
export function getAllMastery(userId) {
  const map = new Map();
  for (const r of db.prepare('SELECT * FROM mastery WHERE user_id=?').all(userId)) map.set(r.kp_id, r);
  return map;
}
function masteryView(kpId, row) {
  const m = row;
  return { kpId, p: m.p, attempts: m.attempts, correct: m.correct, streak: m.streak, sealed: !!m.sealed, dueAt: m.due_at, intervalDays: m.interval_days, status: statusOf(m.p, m.attempts), lastAt: m.last_at };
}

export function updateMastery(kpId, { correct, difficulty = 3, type = 'choice', mode = 'practice' }, userId) {
  const kp = KP_MAP.get(kpId);
  if (!kp) return null;
  const m = ensureMastery(kpId, userId);
  const before = m.p;
  const pS = Math.min(0.3, 0.07 + 0.02 * difficulty);
  const pG = (type === 'choice' || type === 'multi') ? 0.25 : type === 'fill' ? 0.08 : 0.03;
  const pT = mode === 'learn' ? 0.2 : 0.15;
  let pPost;
  if (correct) pPost = (m.p * (1 - pS)) / (m.p * (1 - pS) + (1 - m.p) * pG);
  else pPost = (m.p * pS) / (m.p * pS + (1 - m.p) * (1 - pG));
  let pNew = pPost + (1 - pPost) * pT;
  if (correct) pNew += (difficulty - 3) * 0.012;
  else if (difficulty <= 2) pNew -= 0.02;
  pNew = Math.min(0.99, Math.max(0.02, pNew));

  const streak = correct ? m.streak + 1 : 0;
  let sealed = m.sealed;
  let interval = m.interval_days || 1;
  let ease = m.ease || 2.3;
  let dueAt = m.due_at;

  if (!correct) {
    sealed = 0; interval = 1; ease = Math.max(1.6, ease - 0.15); dueAt = addDays(nowIso(), 1);
  } else if (pNew >= 0.85 && streak >= 2) {
    if (!sealed) { sealed = 1; interval = 1; }
    else if (mode === 'review' || mode === 'exam' || (m.due_at && m.due_at <= nowIso())) {
      interval = Math.min(60, Math.max(1, Math.round(interval * ease * 10) / 10));
      ease = Math.min(2.8, ease + 0.05);
    }
    dueAt = addDays(nowIso(), interval);
  } else {
    sealed = 0; interval = 1; dueAt = addDays(nowIso(), 1);
  }
  db.prepare(`UPDATE mastery SET p=?, attempts=attempts+1, correct=correct+?, streak=?, sealed=?, last_at=?, due_at=?, interval_days=?, ease=? WHERE user_id=? AND kp_id=?`)
    .run(pNew, correct ? 1 : 0, streak, sealed, nowIso(), dueAt, interval, ease, userId, kpId);
  return { ...masteryView(kpId, ensureMastery(kpId, userId)), before, delta: pNew - before };
}

// ---------- 每日统计 & 成就 ----------
export function touchDaily({ xp = 0, questions = 0, correct = 0, seconds = 0 }, userId) {
  const d = dateStr();
  db.prepare(`INSERT INTO daily(user_id,date,xp,questions,correct,seconds) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id,date) DO UPDATE SET xp=xp+excluded.xp, questions=questions+excluded.questions, correct=correct+excluded.correct, seconds=seconds+excluded.seconds`)
    .run(userId, d, xp, questions, correct, seconds);
}

export function checkAchievements(userId, region = 'beijing') {
  const unlocked = new Set(db.prepare('SELECT id FROM achievements WHERE user_id=?').all(userId).map((r) => r.id));
  const newly = [];
  const give = (id) => { if (!unlocked.has(id)) { db.prepare('INSERT OR IGNORE INTO achievements(user_id,id,unlocked_at) VALUES(?,?,?)').run(userId, id, nowIso()); newly.push(ACH_MAP.get(id)); unlocked.add(id); } };
  const total = db.prepare('SELECT COUNT(*) c, COALESCE(SUM(is_correct),0) ok FROM attempts WHERE user_id=?').get(userId);
  const realDone = db.prepare(`SELECT COUNT(DISTINCT a.question_id) c FROM attempts a JOIN questions q ON q.id=a.question_id WHERE a.user_id=? AND q.source_type LIKE '%_gaokao'`).get(userId).c;
  const reviews = db.prepare(`SELECT COUNT(*) c FROM attempts WHERE user_id=? AND mode='review'`).get(userId).c;
  const greens = db.prepare('SELECT COUNT(*) c FROM mastery WHERE user_id=? AND p>=0.85').get(userId).c;
  const examDone = db.prepare('SELECT COUNT(*) c FROM exams WHERE user_id=?').get(userId).c;
  const aiUsed = db.prepare(`SELECT value FROM meta WHERE key=?`).get(`ai_used_${userId}`);
  const streakDays = getStreakDays(userId);
  let combo = 0;
  for (const a of db.prepare('SELECT is_correct FROM attempts WHERE user_id=? ORDER BY id DESC LIMIT 20').all(userId)) { if (a.is_correct) combo++; else break; }
  const boost = computeBoost(userId, region);

  if (total.c >= 1) give('first_step');
  if (total.ok >= 10) give('correct_10');
  if (total.ok >= 50) give('correct_50');
  if (combo >= 3) give('combo_3');
  if (greens >= 1) give('master_1');
  if (greens >= 10) give('master_10');
  if (realDone >= 10) give('real_10');
  if (reviews >= 20) give('review_20');
  if (examDone >= 1) give('exam_first');
  if (aiUsed) give('ai_first');
  if (streakDays >= 7) give('seven_days');
  if (boost.tiers.find((t) => t.id === 'advanced')?.unlocked) give('boost_unlock');
  if (boost.tiers.find((t) => t.id === 'sprint')?.unlocked) give('sprint_unlock');
  return newly;
}

export function markAiUsed(userId) {
  db.prepare(`INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value='1'`).run(`ai_used_${userId}`, '1');
}

// ---------- 答题记录 ----------
export function recordAttempt({ questionId, userAnswer = '', isCorrect, timeMs = 0, mode = 'practice', selfJudged = false, earned = null }, userId, region = 'beijing') {
  const q = getQuestion(questionId);
  if (!q) throw new Error('题目不存在');
  const correct = !!isCorrect;
  const info = db.prepare(`INSERT INTO attempts(user_id,question_id,kp_ids,slot,is_correct,user_answer,time_ms,mode,self_judged,created_at,earned) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run(userId, q.id, JSON.stringify(q.kpIds), q.slot, correct ? 1 : 0, String(userAnswer).slice(0, 2000), Math.max(0, Math.round(timeMs)), mode, selfJudged ? 1 : 0, nowIso(), earned == null ? null : Math.max(0, Number(earned) || 0));
  const attemptId = Number(info.lastInsertRowid);

  const masteryChanges = [];
  q.kpIds.forEach((kpId, idx) => {
    const res = updateMastery(kpId, { correct, difficulty: q.difficulty, type: q.type, mode }, userId);
    if (res) masteryChanges.push({ ...res, primary: idx === 0 });
  });

  // 错题本 / 间隔复习队列（SM-2 简化）
  const existing = db.prepare('SELECT * FROM review_items WHERE user_id=? AND question_id=?').get(userId, q.id);
  if (!correct) {
    if (existing) {
      db.prepare('UPDATE review_items SET wrong_count=wrong_count+1, due_at=?, interval_days=1, ease=?, last_result=0, last_at=? WHERE user_id=? AND question_id=?')
        .run(addMinutes(nowIso(), 20), Math.max(1.6, (existing.ease || 2.3) - 0.15), nowIso(), userId, q.id);
    } else {
      db.prepare('INSERT INTO review_items(user_id,question_id,wrong_count,due_at,interval_days,ease,last_result,last_at) VALUES(?,?,1,?,1,2.2,0,?)')
        .run(userId, q.id, addMinutes(nowIso(), 20), nowIso());
    }
  } else if (existing) {
    const passed = existing.last_result === 1;
    const ease = Math.min(2.8, (existing.ease || 2.3) + 0.05);
    // 错题回访阶梯：首次答对 1 天 → 3 天 → 7 天 → 之后按 ease 拉长到 45 天
    let interval;
    if (!passed) interval = 1;
    else if ((existing.interval_days || 1) < 3) interval = 3;
    else if ((existing.interval_days || 1) < 7) interval = 7;
    else interval = Math.min(45, Math.max(7, Math.round((existing.interval_days || 7) * ease)));
    db.prepare('UPDATE review_items SET due_at=?, interval_days=?, ease=?, last_result=1, last_at=? WHERE user_id=? AND question_id=?')
      .run(addDays(nowIso(), interval), interval, ease, nowIso(), userId, q.id);
  }

  let xp = correct ? 10 + q.difficulty * 2 : 2;
  if (mode === 'learn' && correct) xp += 4;
  if (mode === 'review' && correct) xp += 4;
  if (mode === 'daily-real' && correct) xp += 10;
  if (mode === 'quick10' && correct) xp += 2;
  if (mode === 'reinforce' && correct) xp += 6;
  if (mode === 'exam') xp = correct ? 6 + q.difficulty : 1;
  touchDaily({ xp, questions: 1, correct: correct ? 1 : 0, seconds: Math.floor(timeMs / 1000) }, userId);
  // 记录当日预估分快照（用于得分位涨跌周报；同一用户同一天只保留最新一次）
  try { ensureScoreSnapshot(userId, region); } catch { /* ignore */ }
  const achievements = checkAchievements(userId, region);

  return {
    attemptId, isCorrect: correct, correctAnswer: q.answer, explanation: q.explanation, figureNote: q.figureNote,
    xpGained: xp, mastery: masteryChanges, achievements, earned: earned == null ? (correct ? q.score || 0 : 0) : earned,
  };
}

/** 给一次作答打错因标签（只能修改自己的作答） */
export function tagError(attemptId, userId, tag) {
  if (!ERROR_TAG_MAP.has(tag)) throw new Error('未知的错因标签');
  const row = db.prepare('SELECT id, is_correct FROM attempts WHERE id=? AND user_id=?').get(Number(attemptId), userId);
  if (!row) throw new Error('作答记录不存在');
  db.prepare('UPDATE attempts SET error_tag=? WHERE id=? AND user_id=?').run(tag, row.id, userId);
  return { ok: true, attemptId: row.id, tag };
}

// ---------- 选题 ----------
function difficultyBand(p) {
  if (p < 0.35) return { pref: 1, min: 1, max: 2 };
  if (p < 0.6) return { pref: 2, min: 2, max: 3 };
  if (p < 0.8) return { pref: 3, min: 3, max: 4 };
  return { pref: 4, min: 3, max: 5 };
}
function recentQuestionIds(limit, userId) {
  return new Set(db.prepare('SELECT question_id FROM attempts WHERE user_id=? ORDER BY id DESC LIMIT ?').all(userId, limit).map((r) => r.question_id));
}
/** 某知识点的可用题目：用户所在地区真题 + 通用章节练习/AI 变式 */
export function getQuestionsByKp(kpId, region = 'beijing') {
  return db.prepare(`SELECT * FROM questions WHERE kp_ids LIKE ? AND region IN (?, 'common')`).all(`%"${kpId}"%`, normalizeRegion(region)).map(rowToQuestion);
}
function pickAdaptive(kpIds, count, { exclude = new Set(), userId, region = 'beijing' }) {
  const recent = recentQuestionIds(12, userId);
  const mastery = getAllMastery(userId);
  const pool = [];
  for (const kpId of kpIds) {
    const p = mastery.get(kpId)?.p ?? 0.1;
    for (const q of getQuestionsByKp(kpId, region)) pool.push({ q, p });
  }
  const seen = new Set();
  const uniq = pool.filter(({ q }) => { if (seen.has(q.id) || q.type === 'multi') return false; seen.add(q.id); return true; });
  const chosen = [];
  const used = new Set(exclude);
  while (chosen.length < count) {
    const remaining = uniq.filter(({ q }) => !used.has(q.id));
    if (!remaining.length) break;
    const scored = remaining.map(({ q, p }) => {
      const band = difficultyBand(p);
      let s = 0;
      if (q.difficulty >= band.min && q.difficulty <= band.max) s += 10 - Math.abs(q.difficulty - band.pref) * 2;
      else s -= Math.abs(q.difficulty - band.pref) * 3;
      if (isRealSource(q.sourceType)) s += 1.5;
      if (q.sourceType === 'chapter_practice') s += 1;
      if (recent.has(q.id)) s -= 8;
      s += Math.random() * 2.5;
      return { q, s };
    }).sort((a, b) => b.s - a.s);
    const pick = scored[0].q;
    chosen.push(pick); used.add(pick.id);
  }
  return chosen;
}

export function selectPractice({ kpId, count = 5, mode = 'practice' } = {}, userId, region = 'beijing') {
  let kpIds;
  if (kpId && KP_MAP.has(kpId)) kpIds = [kpId];
  else {
    const mastery = getAllMastery(userId);
    kpIds = KG.kps.filter((k) => k.slots.length > 0).map((k) => ({ id: k.id, p: mastery.get(k.id)?.p ?? 0.1 })).sort((a, b) => a.p - b.p).slice(0, 6).map((x) => x.id);
  }
  return pickAdaptive(kpIds, count, { userId, region, mode });
}

export function pickDailyReal(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const recent = recentQuestionIds(25, userId);
  const mastery = getAllMastery(userId);
  const overallP = kpsForRegion(reg).reduce((s, k) => s + (mastery.get(k.id)?.p ?? 0.1), 0) / kpsForRegion(reg).length;
  const band = difficultyBand(overallP);
  const rows = db.prepare(`SELECT * FROM questions WHERE region=? AND source_type LIKE '%_gaokao'`).all(reg).map(rowToQuestion);
  if (!rows.length) return null;
  const done = new Set(db.prepare(`SELECT DISTINCT question_id FROM attempts WHERE user_id=?`).all(userId).map((r) => r.question_id));
  const scored = rows.map((q) => {
    let s = 0;
    if (!done.has(q.id)) s += 6;
    if (q.difficulty >= band.min && q.difficulty <= band.max) s += 5 - Math.abs(q.difficulty - band.pref);
    else s -= Math.abs(q.difficulty - band.pref) * 2;
    if (recent.has(q.id)) s -= 6;
    if (q.type === 'choice') s += 1.5; else if (q.type === 'multi') s -= 1;
    s += (q.year - 2018) * 0.3;
    s += Math.random() * 2;
    return { q, s };
  }).sort((a, b) => b.s - a.s);
  return scored[0]?.q || null;
}

/** 按得分位取题（增分模块 / 专项突破）：优先本地区真题，再用通用章节练习按题型补齐 */
function slotTypeHint(slotId) {
  if (slotId.includes('multi')) return 'multi';
  if (slotId.includes('single') || slotId.includes('choice')) return 'choice';
  if (slotId.includes('fill')) return 'fill';
  return 'solution';
}
export function pickSlotQuestions(slotId, region, userId, count = 8) {
  const reg = normalizeRegion(region);
  const slot = getSlotMap(reg).get(slotId);
  if (!slot) return [];
  const softSkip = new Set(['kp-exam-strategy', 'kp-solution-standard', 'kp-methods']);
  const recent = recentQuestionIds(20, userId);
  const done = new Set(db.prepare('SELECT DISTINCT question_id FROM attempts WHERE user_id=?').all(userId).map((r) => r.question_id));
  const mastery = getAllMastery(userId);
  const avgP = slot.coreKps.reduce((sum, id) => sum + (mastery.get(id)?.p ?? 0.1), 0) / slot.coreKps.length;
  const target = avgP < 0.4 ? 1.5 : avgP < 0.65 ? 2.5 : avgP < 0.82 ? 3.2 : 4;
  const scoreOf = (q) => {
    let s = 0;
    if (q.region === reg) s += 6;
    if (!done.has(q.id)) s += 3;
    if (recent.has(q.id)) s -= 5;
    if (q.kpIds.some((k) => slot.coreKps.includes(k))) s += 3;
    s -= Math.abs(q.difficulty - target) * 1.2;
    s += Math.random() * 2.5;
    return s;
  };
  let exact = db.prepare(`SELECT * FROM questions WHERE slot=? AND region IN (?, 'common')`).all(slot.id, reg).map(rowToQuestion)
    .filter((q) => !(q.kpIds.length && q.kpIds.every((k) => softSkip.has(k))));
  exact.sort((a, b) => scoreOf(b) - scoreOf(a));
  const picked = exact.slice(0, count);
  if (picked.length < count) {
    const used = new Set(picked.map((q) => q.id));
    const type = slotTypeHint(slot.id);
    const sup = db.prepare(`SELECT * FROM questions WHERE type=? AND region IN (?, 'common')`).all(type, reg).map(rowToQuestion)
      .filter((q) => !used.has(q.id) && !(q.kpIds.length && q.kpIds.every((k) => softSkip.has(k))));
    sup.sort((a, b) => scoreOf(b) - scoreOf(a));
    picked.push(...sup.slice(0, count - picked.length));
  }
  return picked;
}

// ---------- 每日计划 ----------
function nextLearnKp(userId) {
  const mastery = getAllMastery(userId);
  const met = (id) => (mastery.get(id)?.p ?? 0.1) >= 0.55;
  const prereqMet = (kp) => (kp.prereq || []).every((id) => met(id));
  const inProgress = KG.kps.filter((k) => {
    const m = mastery.get(k.id);
    return m && m.attempts > 0 && m.p < 0.85 && prereqMet(k);
  }).sort((a, b) => (mastery.get(b.id)?.last_at || '').localeCompare(mastery.get(a.id)?.last_at || ''));
  if (inProgress.length) return inProgress[0];
  const fresh = KG.kps.filter((k) => {
    const m = mastery.get(k.id);
    return k.slots.length > 0 && (!m || m.attempts === 0) && prereqMet(k) && (k.prereq || []).length <= 2;
  });
  if (fresh.length) return fresh[0];
  return KG.kps.find((k) => !mastery.get(k.id)?.attempts && k.slots.length > 0) || null;
}

export function getTodayPlan(userId, region = 'beijing') {
  const today = dateStr();
  const now = nowIso();
  const mastery = getAllMastery(userId);
  const dayStart = new Date(`${today}T00:00:00`).toISOString();
  const dayEnd = new Date(new Date(`${today}T00:00:00`).getTime() + 86400000).toISOString();
  const attemptsToday = db.prepare('SELECT * FROM attempts WHERE user_id=? AND created_at >= ? AND created_at < ?').all(userId, dayStart, dayEnd);

  // 1) 到期错题与到期知识点
  const dueRows = db.prepare('SELECT * FROM review_items WHERE user_id=? AND due_at <= ? ORDER BY due_at ASC').all(userId, now);
  const reviewQuestions = [];
  const usedIds = new Set();
  const recent = recentQuestionIds(5, userId);
  for (const r of dueRows) {
    if (reviewQuestions.length >= 5) break;
    const q = getQuestion(r.question_id);
    if (q) { reviewQuestions.push(q); usedIds.add(q.id); }
  }
  const dueKps = [...mastery.values()].filter((m) => m.p >= 0.85 && m.due_at && m.due_at <= now).map((m) => m.kp_id);
  for (const kpId of dueKps) {
    if (reviewQuestions.length >= 6) break;
    const cands = getQuestionsByKp(kpId, region).filter((q) => !usedIds.has(q.id) && !recent.has(q.id) && q.type === 'choice');
    const pick = cands.sort((a, b) => Math.abs(a.difficulty - 3) - Math.abs(b.difficulty - 3))[0] || getQuestionsByKp(kpId, region).find((q) => !usedIds.has(q.id));
    if (pick) { reviewQuestions.push(pick); usedIds.add(pick.id); }
  }
  const reviewDone = attemptsToday.filter((a) => a.mode === 'review').length;

  // 2) 新学知识点
  const kp = nextLearnKp(userId);
  const learnDone = kp ? attemptsToday.filter((a) => a.mode === 'learn' && (a.kp_ids || '').includes(kp.id)).length : 0;
  const lessonRow = kp ? db.prepare('SELECT kp_id FROM lessons WHERE kp_id=?').get(kp.id) : null;
  const kpM = kp ? mastery.get(kp.id) : null;

  // 3) 巩固闯关
  const practiceTarget = 5;
  const practiceDone = attemptsToday.filter((a) => a.mode === 'practice').length;
  // 4) 每日一题
  const dailyDone = attemptsToday.filter((a) => a.mode === 'daily-real').length;

  const tasks = [
    {
      id: 'review', kind: 'review', title: '间隔复习', subtitle: reviewQuestions.length ? `有 ${reviewQuestions.length} 道到期题目，趁热打铁` : '今天没有到期复习，记忆正在巩固',
      minutes: reviewQuestions.length ? Math.max(3, reviewQuestions.length * 2) : 0, done: Math.min(reviewDone, reviewQuestions.length), total: reviewQuestions.length,
      questionIds: reviewQuestions.map((q) => q.id), href: '/quiz?mode=review', cta: reviewQuestions.length ? '开始复习' : '已完成',
    },
    {
      id: 'learn', kind: 'learn', title: '核心精学',
      subtitle: kp ? `${kp.grade} · ${kp.name}` : '全部知识点已掌握，进入综合提升',
      minutes: 12, done: Math.min(learnDone, 3), total: 3,
      kp: kp ? { id: kp.id, name: kp.name, grade: kp.grade, module: kp.module, difficulty: kp.difficulty, examNote: getRegionExam(region, kp.id)?.examNote || kp.examNote, p: kpM?.p ?? 0.1, status: kpM ? statusOf(kpM.p, kpM.attempts) : 'gray', lessonReady: !!lessonRow } : null,
      href: kp ? `/learn/${kp.id}` : '/boost', cta: '去学习',
    },
    {
      id: 'practice', kind: 'practice', title: '变式闯关', subtitle: kp ? `围绕「${kp.name}」与薄弱点，智能匹配 5 题` : '混合薄弱知识点，智能匹配 5 题',
      minutes: 10, done: Math.min(practiceDone, practiceTarget), total: practiceTarget,
      href: kp ? `/quiz?mode=practice&kp=${kp.id}` : '/quiz?mode=practice', cta: '开始闯关',
    },
    {
      id: 'daily-real', kind: 'daily-real', title: '每日真题', subtitle: `${regionMeta(region).label}真题一道，感受命题人的视角`, minutes: 5, done: Math.min(dailyDone, 1), total: 1,
      href: '/quiz?mode=daily-real', cta: '挑战真题',
    },
  ];
  const totalUnits = tasks.reduce((s, t) => s + t.total, 0);
  const doneUnits = tasks.reduce((s, t) => s + Math.min(t.done, t.total), 0);
  return { date: today, region: normalizeRegion(region), tasks, progress: totalUnits ? Math.round((doneUnits / totalUnits) * 100) : 0, doneUnits, totalUnits };
}

// ---------- 增分模块（按地区得分位） ----------
export function computeBoost(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const slots = getSlots(reg);
  const mastery = getAllMastery(userId);
  const kpP = (id) => mastery.get(id)?.p ?? 0.1;
  let estimated = 0;
  const slotViews = slots.map((s) => {
    const core = (s.coreKps || []).length ? s.coreKps : [];
    const avg = core.length ? core.reduce((sum, id) => sum + kpP(id), 0) / core.length : 0;
    estimated += s.score * avg;
    return { id: s.id, name: s.name, short: s.short, score: s.score, tier: s.tier, mastery: avg, estScore: s.score * avg };
  });
  estimated = Math.round(estimated);
  const tierStats = TIER_DEFS.map((t) => {
    const sl = slotViews.filter((s) => s.tier === t.id);
    const total = sl.reduce((s, x) => s + x.score, 0);
    const got = sl.reduce((s, x) => s + x.estScore, 0);
    return { ...t, totalScore: total, estScore: Math.round(got), pct: total ? got / total : 0 };
  });
  const [found, adv] = tierStats;
  const advUnlocked = found.pct >= 0.72 || estimated >= 90;
  const sprintUnlocked = adv.pct >= 0.55 || estimated >= 120;
  const tiers = tierStats.map((t) => ({ ...t, unlocked: t.id === 'foundation' ? true : t.id === 'advanced' ? advUnlocked : sprintUnlocked }));
  const units = tiers.map((t) => {
    const items = slots.filter((s) => s.tier === t.id).map((s) => {
      const view = slotViews.find((v) => v.id === s.id);
      const kps = (s.coreKps || []).map((id) => ({ id, name: KP_MAP.get(id)?.name, p: kpP(id), status: statusOf(kpP(id), mastery.get(id)?.attempts || 0) }));
      return {
        slotId: s.id, name: s.name, short: s.short, desc: s.desc, score: s.score, mastery: view.mastery, estScore: view.estScore,
        gain: Math.round((1 - view.mastery) * s.score * 10) / 10,
        kps, href: `/quiz?mode=boost&slot=${s.id}`,
      };
    }).sort((a, b) => b.gain - a.gain);
    return { tier: t.id, items };
  });
  return { region: reg, fullScore: (slots.reduce((s, x) => s + x.score, 0)) || 150, estimated, scoreLabel: scoreLabel(estimated), tiers, units, slotViews };
}

export function scoreLabel(s) {
  if (s < 60) return '基础待巩固';
  if (s < 90) return '稳步提升中';
  if (s < 110) return '中档突破期';
  if (s < 125) return '冲刺 985 段位';
  if (s < 140) return '清北冲刺段位';
  return '清北水平';
}

// ---------- 统计 ----------
function weekMonday(d = new Date()) {
  const dt = new Date(d);
  const day = (dt.getDay() + 6) % 7; // 周一=0
  dt.setDate(dt.getDate() - day);
  return dateStr(dt);
}
function ensureStreakState(userId) {
  db.prepare("INSERT OR IGNORE INTO streak_state(user_id,shields,week_key,repaired_json) VALUES(?,0,NULL,'[]')").run(userId);
  return db.prepare('SELECT * FROM streak_state WHERE user_id=?').get(userId);
}
/**
 * 连续学习（带护盾/补签卡）：
 * - 每周有效学习 ≥5 天奖励 1 张补签卡（最多存 2 张，每周最多 1 张）；
 * - 漏学一天时自动消耗 1 张补签卡补上（只补“前后都有学习记录”的缺口或昨天），护住连续天数；
 * - 返回连续天数、补签卡数量、本周有效天数与目标（5 天）。
 */
export function getStreakInfo(userId) {
  const state = ensureStreakState(userId);
  let shields = state.shields || 0;
  let repaired = [];
  try { repaired = JSON.parse(state.repaired_json || '[]'); } catch { repaired = []; }
  const activeSet = new Set(db.prepare('SELECT date FROM daily WHERE user_id=? AND questions>0').all(userId).map((r) => r.date));
  for (const d of repaired) activeSet.add(d);
  const wk = weekMonday();
  const weekDays = [];
  for (let i = 0; i < 7; i++) { const d = new Date(`${wk}T00:00:00`); d.setDate(d.getDate() + i); weekDays.push(dateStr(d)); }
  const activeThisWeek = weekDays.filter((d) => activeSet.has(d)).length;
  // 每周奖励：本周有效学习满 5 天且本周尚未领过、护盾未满
  let weekAwarded = state.week_key === wk;
  if (!weekAwarded && activeThisWeek >= 5 && shields < 2) {
    shields += 1; weekAwarded = true;
    db.prepare('UPDATE streak_state SET shields=?, week_key=?, updated_at=? WHERE user_id=?').run(shields, wk, nowIso(), userId);
  }
  const today = dateStr();
  const dayStr = (i) => dateStr(new Date(Date.now() - i * 86400000));
  let streak = 0;
  let i = activeSet.has(today) ? 0 : 1;
  let repairedNow = false;
  while (true) {
    const ds = dayStr(i);
    if (activeSet.has(ds)) { streak++; i++; continue; }
    // 缺失日：只有“更早一天有学习记录”（即夹在两个学习日之间）或缺失的是昨天（i===1）时才补签
    const canRepairByBridge = activeSet.has(dayStr(i + 1));
    if (shields > 0 && i >= 1 && (i === 1 || canRepairByBridge)) {
      shields--; repaired.push(ds); activeSet.add(ds); streak++; repairedNow = true;
      db.prepare('UPDATE streak_state SET shields=?, repaired_json=?, updated_at=? WHERE user_id=?').run(shields, JSON.stringify(repaired.slice(-90)), nowIso(), userId);
      i++;
      continue;
    }
    break;
  }
  // 如果今天尚未学习且昨天也没学习（也无法补签），连续天数为 0
  if (!activeSet.has(today) && !activeSet.has(dayStr(1))) streak = 0;
  return {
    streakDays: streak, shields, repairedDates: repaired.slice(-14), repairedNow, weekKey: wk, weeklyActive: activeThisWeek, weekGoal: 5,
    weekAwarded, shieldedToday: !activeSet.has(today) && !activeSet.has(dayStr(1)) ? false : undefined,
  };
}
export function getStreakDays(userId) {
  return getStreakInfo(userId).streakDays;
}

// ---------- 得分位快照 / 周报 ----------
export function ensureScoreSnapshot(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const boost = computeBoost(userId, reg);
  const slots = boost.slotViews.map((s) => ({ id: s.id, estScore: Math.round(s.estScore * 10) / 10, mastery: Math.round(s.mastery * 1000) / 1000 }));
  db.prepare(`INSERT INTO score_snapshots(user_id,date,region,estimated,slots_json,created_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id,date) DO UPDATE SET region=excluded.region, estimated=excluded.estimated, slots_json=excluded.slots_json, created_at=excluded.created_at`)
    .run(userId, dateStr(), reg, boost.estimated, JSON.stringify(slots), nowIso());
  return boost;
}

export function getErrorProfile(userId) {
  const rows = db.prepare("SELECT error_tag, kp_ids, COUNT(*) c FROM attempts WHERE user_id=? AND error_tag IS NOT NULL AND error_tag != '' GROUP BY error_tag, kp_ids").all(userId);
  const agg = new Map();
  let total = 0;
  for (const r of rows) {
    total += r.c;
    if (!agg.has(r.error_tag)) agg.set(r.error_tag, { count: 0, kps: new Map() });
    const a = agg.get(r.error_tag); a.count += r.c;
    let kpIds = []; try { kpIds = JSON.parse(r.kp_ids || '[]'); } catch { /* ignore */ }
    for (const k of kpIds) a.kps.set(k, (a.kps.get(k) || 0) + r.c);
  }
  const tags = ERROR_TAGS.map((t) => {
    const a = agg.get(t.id);
    const count = a?.count || 0;
    const kps = a ? [...a.kps.entries()].map(([id, c]) => ({ id, name: KP_MAP.get(id)?.name || id, count: c })).sort((x, y) => y.count - x.count).slice(0, 3) : [];
    return { ...t, count, share: total ? Math.round((count / total) * 1000) / 10 : 0, kps };
  }).sort((a, b) => b.count - a.count);
  return { total, tags, top: tags.find((t) => t.count > 0) || null };
}

export function getWeeklyReport(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const boost = ensureScoreSnapshot(userId, reg);
  const today = dateStr();
  const d7 = dateStr(new Date(Date.now() - 7 * 86400000));
  const rows = db.prepare('SELECT * FROM score_snapshots WHERE user_id=? AND region=? ORDER BY date ASC').all(userId, reg);
  const latest = rows[rows.length - 1];
  const beforeRow = [...rows].reverse().find((r) => r.date <= d7) || rows[0] || latest;
  const parseSlots = (r) => { try { return JSON.parse(r?.slots_json || '[]'); } catch { return []; } };
  const beforeMap = new Map(parseSlots(beforeRow).map((s) => [s.id, s]));
  const afterMap = new Map(parseSlots(latest).map((s) => [s.id, s]));
  const slots = getSlots(reg).map((s) => {
    const b = Number(beforeMap.get(s.id)?.estScore ?? 0); const a = Number(afterMap.get(s.id)?.estScore ?? 0);
    return {
      id: s.id, name: s.name, short: s.short, score: s.score, tier: s.tier,
      before: Math.round(b * 10) / 10, after: Math.round(a * 10) / 10, delta: Math.round((a - b) * 10) / 10,
      mastery: Number(afterMap.get(s.id)?.mastery ?? 0),
    };
  });
  const slotSorted = [...slots].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta) || y.score - x.score);
  const dailyRows = db.prepare('SELECT * FROM daily WHERE user_id=? AND date >= ? ORDER BY date ASC').all(userId, d7);
  const focusRows = db.prepare("SELECT minutes, created_at FROM focus_sessions WHERE user_id=? AND mode='focus' AND created_at >= ?").all(userId, new Date(`${d7}T00:00:00`).toISOString());
  const activity = {
    questions: dailyRows.reduce((s, r) => s + r.questions, 0),
    correct: dailyRows.reduce((s, r) => s + r.correct, 0),
    xp: dailyRows.reduce((s, r) => s + r.xp, 0),
    activeDays: new Set(dailyRows.filter((r) => r.questions > 0).map((r) => r.date)).size,
    focusMinutes: focusRows.reduce((s, r) => s + r.minutes, 0),
    accuracy: dailyRows.reduce((s, r) => s + r.questions, 0) ? dailyRows.reduce((s, r) => s + r.correct, 0) / dailyRows.reduce((s, r) => s + r.questions, 0) : 0,
  };
  const errorProfile = getErrorProfile(userId);
  const due = db.prepare('SELECT COUNT(*) c FROM review_items WHERE user_id=? AND due_at <= ?').get(userId, nowIso()).c;
  const streakInfo = getStreakInfo(userId);
  const gainSlot = [...slots].filter((s) => s.mastery < 0.85).sort((a, b) => (b.score * (1 - b.mastery)) - (a.score * (1 - a.mastery)))[0] || null;
  const actions = [];
  if (gainSlot) actions.push({ title: `主攻「${gainSlot.name}」`, desc: `该得分位还有 ${Math.round((1 - gainSlot.mastery) * 100)}% 提升空间，约 ${Math.round(gainSlot.score * (1 - gainSlot.mastery) * 10) / 10} 分`, href: `/quiz?mode=boost&slot=${gainSlot.id}` });
  if (due > 0) actions.push({ title: `清掉 ${due} 道到期错题`, desc: '先复习再学新内容，间隔复习能把“做过”变成“记住”', href: '/review' });
  if (errorProfile.top) actions.push({ title: `矫正「${errorProfile.top.label}」`, desc: `${errorProfile.top.hint}（近 30 天出现 ${errorProfile.top.count} 次）`, href: errorProfile.top.kps[0] ? `/quiz?mode=practice&kp=${errorProfile.top.kps[0].id}&count=3` : '/quiz?mode=practice' });
  actions.push({ title: '每天 5 张闪卡 + 一组 10 分钟小测', desc: '碎片时间巩固公式与易错点，小测交卷即得今日薄弱点处方', href: '/flashcards' });
  return {
    range: { from: beforeRow?.date || d7, to: latest?.date || today, days: 7 },
    estimated: { current: boost.estimated, before: Math.round(beforeRow?.estimated ?? boost.estimated), delta: Math.round(boost.estimated - (beforeRow?.estimated ?? boost.estimated)) },
    scoreLabel: boost.scoreLabel,
    slots, topMovers: slotSorted.slice(0, 3),
    activity, errorProfile, streak: { ...streakInfo, repairedNow: undefined },
    actions: actions.slice(0, 3),
    trend: rows.slice(-14).map((r) => ({ date: r.date, estimated: Math.round(r.estimated) })),
  };
}

/** 只读的家长视图数据（不需要登录，不暴露用户名/密码） */
export function getParentView(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const user = db.prepare('SELECT id, display_name, username FROM users WHERE id=?').get(userId);
  if (!user) return null;
  const prefs = getUserPrefs(userId);
  const boost = ensureScoreSnapshot(userId, reg);
  const streakInfo = getStreakInfo(userId);
  const weekly = getWeeklyReport(userId, reg);
  const examDate = prefs.exam_date || '2027-06-07';
  const daysLeft = Math.max(0, Math.ceil((new Date(`${examDate}T00:00:00`) - new Date()) / 86400000));
  const stats = getStats(userId, reg);
  const exams = db.prepare('SELECT id,title,score,total,created_at FROM exams WHERE user_id=? ORDER BY id DESC LIMIT 5').all(userId);
  return {
    studentName: prefs.user_name || user.display_name || '同学',
    region: reg, regionLabel: regionMeta(reg).label,
    examDate, daysLeft,
    estimated: boost.estimated, scoreLabel: boost.scoreLabel, targetScore: Number(prefs.target_score) || 135,
    streakDays: streakInfo.streakDays, shields: streakInfo.shields, weeklyActive: streakInfo.weeklyActive,
    greens: stats.greens, totalKps: stats.kps.length, totalQuestions: stats.totalQuestions, accuracy: stats.accuracy,
    weekly, exams, updatedAt: nowIso(),
  };
}

export function getStats(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const mastery = getAllMastery(userId);
  const regionKps = kpsForRegion(reg);
  const kps = regionKps.map((k) => {
    const m = mastery.get(k.id);
    const p = m?.p ?? 0.1;
    return { id: k.id, name: k.name, grade: k.grade, term: k.term, module: k.module, difficulty: k.difficulty, weight: k.weight, p, attempts: m?.attempts || 0, correct: m?.correct || 0, status: statusOf(p, m?.attempts || 0), sealed: !!m?.sealed, dueAt: m?.due_at || null, slots: k.slots, prereq: k.prereq || [] };
  });
  const greens = kps.filter((k) => k.status === 'green').length;
  const ambers = kps.filter((k) => k.status === 'amber').length;
  const attempts = db.prepare('SELECT COUNT(*) total, COALESCE(SUM(is_correct),0) correct, COALESCE(SUM(time_ms),0) ms FROM attempts WHERE user_id=?').get(userId);
  const dailyRows = db.prepare('SELECT * FROM daily WHERE user_id=? ORDER BY date DESC LIMIT 14').all(userId).reverse();
  const dailyMap = new Map(dailyRows.map((d) => [d.date, d]));
  const daily = [];
  for (let i = 13; i >= 0; i--) {
    const ds = dateStr(new Date(Date.now() - i * 86400000));
    const row = dailyMap.get(ds);
    daily.push({ date: ds, xp: row?.xp || 0, questions: row?.questions || 0, correct: row?.correct || 0, seconds: row?.seconds || 0 });
  }
  const xp = db.prepare('SELECT COALESCE(SUM(xp),0) xp FROM daily WHERE user_id=?').get(userId).xp;
  const level = Math.floor(Math.sqrt(xp / 40)) + 1;
  const nextLevelXp = 40 * level * level;
  const examDate = getUserPref(userId, 'exam_date') || '2027-06-07';
  const daysLeft = Math.max(0, Math.ceil((new Date(`${examDate}T00:00:00`) - new Date()) / 86400000));
  const boost = computeBoost(userId, reg);
  const weak = kps.filter((k) => k.attempts > 0 && k.status !== 'green').sort((a, b) => a.p - b.p).slice(0, 6);
  const gradeStats = ['高一', '高二', '高三'].map((g) => {
    const list = kps.filter((k) => k.grade === g);
    return { grade: g, avg: list.reduce((s, k) => s + k.p, 0) / list.length, total: list.length, green: list.filter((k) => k.status === 'green').length, attempts: list.reduce((s, k) => s + k.attempts, 0) };
  });
  const achRows = new Map(db.prepare('SELECT id, unlocked_at FROM achievements WHERE user_id=?').all(userId).map((r) => [r.id, r.unlocked_at]));
  return {
    region: reg, kps, greens, ambers, gray: kps.length - greens - ambers,
    totalQuestions: attempts.total || 0, correct: attempts.correct || 0,
    accuracy: attempts.total ? attempts.correct / attempts.total : 0,
    totalMs: attempts.ms || 0, xp, level, nextLevelXp, streakDays: getStreakDays(userId), daysLeft, examDate,
    daily, weak, gradeStats, boost,
    errorProfile: getErrorProfile(userId), streakInfo: getStreakInfo(userId),
    errorTags: ERROR_TAGS,
    achievements: ACHIEVEMENTS.map((a) => ({ ...a, unlocked: achRows.has(a.id), unlockedAt: achRows.get(a.id) || null })),
  };
}

export function getMapState(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const mastery = getAllMastery(userId);
  const regionKps = kpsForRegion(reg);
  const kps = regionKps.map((k) => {
    const m = mastery.get(k.id);
    const p = m?.p ?? 0.1;
    const prereqMet = (k.prereq || []).every((id) => (mastery.get(id)?.p ?? 0.1) >= 0.55);
    const qCount = db.prepare(`SELECT COUNT(*) c FROM questions WHERE kp_ids LIKE ? AND region IN (?, 'common')`).get(`%"${k.id}"%`, reg).c;
    return { ...k, p, status: statusOf(p, m?.attempts || 0), attempts: m?.attempts || 0, sealed: !!m?.sealed, dueAt: m?.due_at || null, prereqMet, qCount };
  });
  return { region: reg, regionMeta: (KG.regionMeta || {})[reg] || null, slots: getSlots(reg), kps, grades: [...new Set(regionKps.map((k) => k.grade))], modules: [...new Set(regionKps.map((k) => k.module))] };
}

// ---------- 试卷 ----------
export function composeExam(year, region = 'beijing', userId = 1) {
  const reg = normalizeRegion(region);
  const slots = getSlots(reg);
  const slotIdx = new Map(slots.map((s, i) => [s.id, i]));
  let rows;
  let title;
  if (year) {
    rows = db.prepare('SELECT * FROM questions WHERE region=? AND year=? ORDER BY no ASC').all(reg, Number(year)).map(rowToQuestion);
    title = `${year}年${regionPaperTitle(reg)}数学真题`;
  } else {
    rows = [];
    title = `${regionPaperTitle(reg)}结构智能模拟卷`;
    const used = new Set();
    const done = new Set(db.prepare('SELECT DISTINCT question_id FROM attempts WHERE user_id=?').all(userId).map((r) => r.question_id));
    const softSkip = new Set(['kp-exam-strategy', 'kp-solution-standard', 'kp-methods']);
    const targetDiff = (slot) => (slot.tier === 'foundation' ? 2 : slot.tier === 'advanced' ? 3 : 4);
    for (const slot of slots) {
      const typeHint = slotTypeHint(slot.id);
      const scoreOf = (q, exact) => {
        let s = 0;
        if (q.region === reg) s += 8; // 优先本地区真题
        if (exact) s += 4;
        if (!done.has(q.id)) s += 2.5;
        s -= Math.abs(q.difficulty - targetDiff(slot)) * 1.2;
        s += Math.random() * 3;
        return s;
      };
      const exactPool = db.prepare('SELECT * FROM questions WHERE slot=? AND region IN (?, \'common\')').all(slot.id, reg).map(rowToQuestion)
        .filter((q) => !used.has(q.id) && !(q.kpIds.length && q.kpIds.every((k) => softSkip.has(k))));
      const picked = exactPool.map((q) => ({ q, s: scoreOf(q, true) })).sort((a, b) => b.s - a.s).slice(0, slot.count).map((x) => x.q);
      if (picked.length < slot.count) {
        const usedIds = new Set([...used, ...picked.map((q) => q.id)]);
        const sup = db.prepare('SELECT * FROM questions WHERE type=? AND region IN (?, \'common\')').all(typeHint, reg).map(rowToQuestion)
          .filter((q) => !usedIds.has(q.id) && !(q.kpIds.length && q.kpIds.every((k) => softSkip.has(k))));
        sup.sort((a, b) => scoreOf(b, false) - scoreOf(a, false));
        picked.push(...sup.slice(0, slot.count - picked.length));
      }
      for (const q of picked) {
        rows.push({ ...q, _slot: slot.id, score: Math.round((slot.score / slot.count) * 100) / 100 });
        used.add(q.id);
      }
    }
    rows.sort((a, b) => (slotIdx.get(a._slot) - slotIdx.get(b._slot)) || (a.difficulty - b.difficulty));
    rows = rows.map(({ _slot, ...q }) => q);
  }
  const totalScore = rows.reduce((s, q) => s + (q.score || 0), 0);
  return { id: `exam-${Date.now()}`, region: reg, title, year: year || null, durationMin: 120, totalScore, questions: rows.map((q) => ({ ...q, answer: undefined, explanation: undefined })) };
}

// ---------- 学习计划推荐队列 ----------
export function getLearnQueue(limit = 7, userId = 1) {
  const mastery = getAllMastery(userId);
  const met = (id) => (mastery.get(id)?.p ?? 0.1) >= 0.55;
  const eligible = KG.kps.filter((k) => k.slots.length > 0 && !((mastery.get(k.id)?.p ?? 0.1) >= 0.85) && (k.prereq || []).every(met));
  eligible.sort((a, b) => {
    const ma = mastery.get(a.id); const mb = mastery.get(b.id);
    const pa = ma && ma.attempts > 0 ? 0 : 1; const pb = mb && mb.attempts > 0 ? 0 : 1;
    return (pa - pb) || (KP_ORDER.get(a.id) - KP_ORDER.get(b.id));
  });
  const picked = eligible.slice(0, limit);
  if (picked.length < limit) {
    for (const k of KG.kps) {
      if (picked.length >= limit) break;
      if (k.slots.length === 0 || picked.includes(k)) continue;
      if ((mastery.get(k.id)?.p ?? 0.1) >= 0.85) continue;
      picked.push(k);
    }
  }
  return picked;
}

export function getReviewData(userId) {
  const now = nowIso();
  const items = db.prepare('SELECT * FROM review_items WHERE user_id=? ORDER BY due_at ASC').all(userId).map((r) => {
    const q = getQuestion(r.question_id);
    if (!q) return null;
    return { ...q, wrongCount: r.wrong_count, dueAt: r.due_at, intervalDays: r.interval_days, ease: r.ease, lastResult: r.last_result, overdue: r.due_at <= now };
  }).filter(Boolean);
  return { due: items.filter((i) => i.overdue), upcoming: items.filter((i) => !i.overdue), totalWrong: items.length };
}

/** 错题后同类变式巩固：同知识点、难度相近、不同题目的选择题（优先本地区真题/未做过） */
export function pickReinforce(questionId, userId, region = 'beijing') {
  const q = getQuestion(questionId);
  if (!q) return null;
  const reg = normalizeRegion(region);
  const ex = excludedKpsFor(reg);
  const kpId = (q.kpIds || []).find((k) => !ex.includes(k));
  if (!kpId) return null;
  const rows = getQuestionsByKp(kpId, reg).filter((x) => x.id !== q.id && x.type === 'choice' && !(x.kpIds || []).every((k) => ex.includes(k)));
  if (!rows.length) return null;
  const recent = recentQuestionIds(12, userId);
  const scored = rows.map((x) => {
    let s = Math.random() * 2;
    s -= Math.abs((x.difficulty || 3) - (q.difficulty || 3)) * 1.5;
    if (!recent.has(x.id)) s += 1.5;
    if (isRealSource(x.sourceType)) s += 0.8;
    return { x, s };
  }).sort((a, b) => b.s - a.s);
  return scored[0].x;
}

// ---------- 百日冲刺作战地图 ----------
const CAMPAIGN_BADGES = {
  campaign_stage1: { id: 'campaign_stage1', name: '基础通关', icon: '🥉', desc: '基础池掌握度达到 72% 或 10 分钟小测正确率 ≥ 80%' },
  campaign_stage2: { id: 'campaign_stage2', name: '中档突破', icon: '🥈', desc: '解锁中档进阶池并把中档池掌握度推进到 55%' },
  campaign_stage3: { id: 'campaign_stage3', name: '套卷冲刺', icon: '🥇', desc: '完成至少一套 120 分钟全真模拟' },
};
export function getCampaign(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const boost = ensureScoreSnapshot(userId, reg);
  const prefs = getUserPrefs(userId);
  const examDate = prefs.exam_date || '2027-06-07';
  const daysLeft = Math.max(0, Math.ceil((new Date(`${examDate}T00:00:00`) - new Date()) / 86400000));
  const tierOf = (id) => boost.tiers.find((t) => t.id === id) || { pct: 0, unlocked: false };
  const found = tierOf('foundation'); const adv = tierOf('advanced'); const sprint = tierOf('sprint');
  const quick = db.prepare('SELECT score, total, detail, created_at FROM quick_quizzes WHERE user_id=? ORDER BY id DESC LIMIT 1').get(userId);
  let quickPct = 0;
  if (quick?.detail) { try { const d = JSON.parse(quick.detail); quickPct = d.count ? d.correctCount / d.count : 0; } catch { /* ignore */ } }
  const examRow = db.prepare('SELECT COUNT(*) c, COALESCE(AVG(score),0) avgScore, COALESCE(MAX(score),0) best FROM exams WHERE user_id=?').get(userId);
  const unlocked = new Map(db.prepare('SELECT badge_id, unlocked_at FROM campaign_badges WHERE user_id=?').all(userId).map((r) => [r.badge_id, r.unlocked_at]));
  const stages = [
    {
      id: 'stage1', index: 1, name: '基础扫盲营', en: 'FOUNDATION', subtitle: '把必得分仓全部拿稳',
      icon: '🧱', color: '#3f8f6c', target: '基础池掌握度 ≥ 72%',
      metric: found.pct, metricLabel: `基础池掌握度 ${Math.round(found.pct * 100)}%`, done: found.pct >= 0.72,
      boss: {
        id: 'boss1', title: 'Boss 1 · 10 分钟限时小测', desc: '10 道客观题限时 10 分钟，正确率 ≥ 80% 即通关；也可凭基础池掌握度 ≥ 72% 直接通关',
        href: '/quick10', done: found.pct >= 0.72 || quickPct >= 0.8, best: quick ? `${Math.round(quickPct * 100)}%` : '未挑战',
      },
      badge: CAMPAIGN_BADGES.campaign_stage1,
    },
    {
      id: 'stage2', index: 2, name: '专项突破营', en: 'BREAKTHROUGH', subtitle: '中档与压轴得分位逐个击破',
      icon: '⚔️', color: '#d9a041', target: '解锁中档池且中档池掌握度 ≥ 55%',
      metric: adv.pct, metricLabel: `中档池掌握度 ${Math.round(adv.pct * 100)}%${adv.unlocked ? '' : ' · 未解锁'}`, done: adv.unlocked && adv.pct >= 0.55,
      boss: {
        id: 'boss2', title: 'Boss 2 · 中档专项 20 分钟限时突破', desc: '挑一个中档得分位做 5 题专项限时训练，正确率 ≥ 80% 即通关',
        href: '/boost', done: sprint.unlocked || (adv.unlocked && adv.pct >= 0.55), best: adv.unlocked ? `${Math.round(adv.pct * 100)}%` : '未解锁',
      },
      badge: CAMPAIGN_BADGES.campaign_stage2,
    },
    {
      id: 'stage3', index: 3, name: '套卷冲刺营', en: 'SPRINT', subtitle: '全真套卷 + 得分位抢分',
      icon: '🏆', color: '#8a76dd', target: '完成 1 套全真模拟（建议 3 套）',
      metric: Math.min(1, examRow.c / 3), metricLabel: `已完成 ${examRow.c} 套 · 最高 ${Math.round(examRow.best)} 分`, done: examRow.c >= 1,
      boss: {
        id: 'boss3', title: 'Boss 3 · 120 分钟全真模拟卷', desc: '严格限时 120 分钟，交卷后看各得分位诊断；完成即通关，建议刷满 3 套',
        href: '/exam', done: examRow.c >= 1, best: examRow.c ? `${Math.round(examRow.best)} 分` : '未挑战',
      },
      badge: CAMPAIGN_BADGES.campaign_stage3,
    },
  ];
  // 解锁阶段徽章（持久化，可重复安全写入）
  const badges = [];
  for (const st of stages) {
    const shouldDone = st.boss.done || st.done;
    if (shouldDone && !unlocked.has(st.badge.id)) {
      const at = nowIso();
      db.prepare('INSERT OR IGNORE INTO campaign_badges(user_id,badge_id,unlocked_at) VALUES(?,?,?)').run(userId, st.badge.id, at);
      unlocked.set(st.badge.id, at);
    }
    badges.push({ ...st.badge, unlocked: unlocked.has(st.badge.id), unlockedAt: unlocked.get(st.badge.id) || null, stage: st.index });
  }
  const currentIndex = daysLeft > 60 ? 0 : daysLeft > 21 ? 1 : 2;
  const outStages = stages.map((st, i) => ({
    ...st, current: i === currentIndex, unlocked: i === 0 || (i === 1 ? adv.unlocked : sprint.unlocked),
    boss: { ...st.boss, bossBadgeUnlocked: badges[i].unlocked },
    badge: badges[i],
  }));
  const nextStage = outStages.find((st) => !st.boss.done) || null;
  return {
    region: reg, examDate, daysLeft, estimated: boost.estimated, scoreLabel: scoreLabel(boost.estimated),
    targetScore: Number(prefs.target_score) || 135, currentIndex,
    quickBest: quick ? { pct: quickPct, createdAt: quick.created_at } : null,
    exams: { count: examRow.c, avg: Math.round(examRow.avgScore), best: Math.round(examRow.best) },
    stages: outStages, badges,
    nextAction: nextStage ? { title: nextStage.boss.title, desc: nextStage.boss.desc, href: nextStage.boss.href } : { title: '继续刷套卷保持手感', desc: '三枚徽章已全部点亮，继续稳住状态冲刺目标分', href: '/exam' },
  };
}

// ---------- 公式 / 定理 / 易错点闪卡（间隔重复） ----------
export function getFlashcardsForRegion(region = 'beijing') {
  const ex = excludedKpsFor(region);
  return getFlashcardDeck().filter((c) => c && c.id && !ex.includes(c.kpId));
}
export function getTodayFlashcards(userId, region = 'beijing', limit = 5) {
  const deck = getFlashcardsForRegion(region);
  const byId = new Map(deck.map((c) => [c.id, c]));
  const rows = db.prepare('SELECT * FROM flashcard_reviews WHERE user_id=?').all(userId);
  const today = dateStr();
  const rowMap = new Map(rows.map((r) => [r.card_id, r]));
  const due = rows.filter((r) => byId.has(r.card_id) && r.due_date && r.due_date <= today)
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
    .map((r) => ({ card: byId.get(r.card_id), review: r }));
  const seen = new Set(rows.map((r) => r.card_id));
  const fresh = deck.filter((c) => !seen.has(c.id));
  const picked = [...due.slice(0, limit).map((x) => ({ ...x.card, isNew: false, dueDate: x.review.due_date })),
    ...fresh.slice(0, Math.max(0, limit - Math.min(limit, due.length))).map((c) => ({ ...c, isNew: true, dueDate: today }))];
  // 如果新卡不足，用最早到期的已学卡补齐（不重复）
  if (picked.length < limit) {
    const have = new Set(picked.map((c) => c.id));
    const more = rows.filter((r) => byId.has(r.card_id) && !have.has(r.card_id)).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
    for (const r of more.slice(0, limit - picked.length)) picked.push({ ...byId.get(r.card_id), isNew: false, dueDate: r.due_date });
  }
  const dueCount = rows.filter((r) => byId.has(r.card_id) && r.due_date <= today).length;
  const todayRow = db.prepare('SELECT COUNT(*) c, COALESCE(SUM(CASE WHEN last_known=1 THEN 1 ELSE 0 END),0) ok FROM flashcard_reviews WHERE user_id=? AND substr(last_at,1,10)=?').get(userId, today);
  // 注意 last_at 是 ISO(UTC)，用本地日期兜底统计改为按日期范围
  const startIso = new Date(`${today}T00:00:00`).toISOString();
  const endIso = new Date(new Date(`${today}T00:00:00`).getTime() + 86400000).toISOString();
  const todayAgg = db.prepare('SELECT COUNT(*) c, COALESCE(SUM(CASE WHEN last_known=1 THEN 1 ELSE 0 END),0) ok FROM flashcard_reviews WHERE user_id=? AND last_at>=? AND last_at<?').get(userId, startIso, endIso);
  return {
    cards: picked.slice(0, limit), dueCount, total: deck.length, learned: rows.length,
    today: { reviewed: todayAgg.c, known: todayAgg.ok },
  };
}
export function reviewFlashcard(userId, cardId, known, region = 'beijing') {
  const deck = getFlashcardsForRegion(region);
  const card = deck.find((c) => c.id === cardId);
  if (!card) throw new Error('闪卡不存在或不属于当前试卷地区');
  const row = db.prepare('SELECT * FROM flashcard_reviews WHERE user_id=? AND card_id=?').get(userId, cardId);
  const prevRep = row?.repetitions || 0;
  const prevEase = row?.ease || 2.3;
  const prevInterval = row?.interval_days || 0;
  let rep, interval, ease;
  if (known) {
    rep = prevRep + 1;
    ease = Math.min(2.8, prevEase + 0.05);
    interval = rep === 1 ? 1 : rep === 2 ? 3 : rep === 3 ? 7 : Math.min(30, Math.max(7, Math.round(prevInterval * ease)));
  } else {
    rep = 0; ease = Math.max(1.6, prevEase - 0.15); interval = 1;
  }
  const dueDate = dateStr(new Date(Date.now() + interval * 86400000));
  db.prepare(`INSERT INTO flashcard_reviews(user_id,card_id,due_date,interval_days,ease,repetitions,last_known,last_at) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id,card_id) DO UPDATE SET due_date=excluded.due_date, interval_days=excluded.interval_days, ease=excluded.ease, repetitions=excluded.repetitions, last_known=excluded.last_known, last_at=excluded.last_at`)
    .run(userId, cardId, dueDate, interval, ease, rep, known ? 1 : 0, nowIso());
  touchDaily({ xp: known ? 2 : 1 }, userId);
  return { ok: true, cardId, known: !!known, intervalDays: interval, dueDate };
}

// ---------- 10 分钟限时客观题小测 + 薄弱点处方 ----------
export function buildQuick10(userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const ex = excludedKpsFor(reg);
  const mastery = getAllMastery(userId);
  const recent = recentQuestionIds(40, userId);
  const pool = db.prepare("SELECT * FROM questions WHERE type IN ('choice','multi') AND region IN (?, 'common')").all(reg)
    .map(rowToQuestion)
    .filter((q) => !(q.kpIds || []).length || !(q.kpIds.every((k) => ex.includes(k))));
  const pOf = (q) => (q.kpIds || []).reduce((m, k) => Math.min(m, mastery.get(k)?.p ?? 0.1), 1);
  const scored = pool.map((q) => {
    let s = Math.random() * 2.5;
    if (q.region === reg) s += 2.2;
    if (isRealSource(q.sourceType)) s += 1.6;
    s += (1 - pOf(q)) * 4.5;
    if (recent.has(q.id)) s -= 3;
    if (q.type === 'multi') s += 0.8;
    return { q, s };
  }).sort((a, b) => b.s - a.s);
  const picked = [];
  const used = new Set();
  const usedKp = new Set();
  const add = (q) => { picked.push(q); used.add(q.id); (q.kpIds || []).forEach((k) => usedKp.add(k)); };
  // 2 道多选 + 8 道单选，尽量覆盖不同知识点
  const wantMulti = Math.min(2, scored.filter((x) => x.q.type === 'multi').length);
  for (const x of scored.filter((x) => x.q.type === 'multi')) { if (picked.length >= wantMulti) break; add(x.q); }
  for (const x of scored) {
    if (picked.length >= 10) break;
    if (x.q.type !== 'choice' || used.has(x.q.id)) continue;
    if ((x.q.kpIds || []).some((k) => usedKp.has(k))) continue;
    add(x.q);
  }
  for (const x of scored) {
    if (picked.length >= 10) break;
    if (used.has(x.q.id)) continue;
    if (x.q.type !== 'choice' && picked.length < 10 - 0 && x.q.type === 'multi' && picked.filter((q) => q.type === 'multi').length >= wantMulti) continue;
    add(x.q);
  }
  for (const x of scored) { if (picked.length >= 10) break; if (!used.has(x.q.id)) add(x.q); }
  return picked.slice(0, 10);
}

export function submitQuick10({ answers = [], durationSec = 0 }, userId, region = 'beijing') {
  const reg = normalizeRegion(region);
  const list = Array.isArray(answers) ? answers : Object.entries(answers || {}).map(([questionId, answer]) => ({ questionId, answer }));
  if (!list.length) throw new Error('答案不能为空');
  let correctCount = 0, score = 0, maxScore = 0;
  const items = [], kpAgg = new Map(), slotAgg = new Map();
  const slotMap = getSlotMap(reg), slotOrder = new Map(getSlots(reg).map((s, i) => [s.id, i]));
  const newly = [];
  const perMs = Math.max(0, Math.round((Number(durationSec) || 0) * 1000 / Math.max(1, list.length)));
  for (const a of list) {
    const q = getQuestion(a.questionId);
    if (!q) continue;
    if (q.type !== 'choice' && q.type !== 'multi') continue;
    const g = gradeObjective(q, a.answer || '');
    const earned = multiEarned(q, a.answer || '');
    correctCount += g.correct ? 1 : 0;
    score += earned; maxScore += q.score || 0;
    const r = recordAttempt({ questionId: q.id, userAnswer: a.answer || '', isCorrect: g.correct, timeMs: perMs, mode: 'quick10' }, userId, reg);
    newly.push(...(r.achievements || []));
    items.push({
      id: q.id, type: q.type, stem: q.stem, options: q.options, score: q.score, earned, correct: g.correct, partial: g.partial,
      userAnswer: a.answer || '', correctAnswer: q.answer, explanation: q.explanation, difficulty: q.difficulty,
      kpIds: q.kpIds, kpNames: q.kpIds.map((k) => KP_MAP.get(k)?.name || k), slot: q.slot, source: q.source, sourceType: q.sourceType,
      attemptId: r.attemptId,
    });
    for (const kpId of q.kpIds || []) {
      const cur = kpAgg.get(kpId) || { kpId, name: KP_MAP.get(kpId)?.name || kpId, total: 0, correct: 0, wrong: 0 };
      cur.total++; if (g.correct) cur.correct++; else cur.wrong++;
      kpAgg.set(kpId, cur);
    }
    const s = slotAgg.get(q.slot) || { id: q.slot, name: slotMap.get(q.slot)?.name || q.slot, short: slotMap.get(q.slot)?.short || '', total: 0, earned: 0, count: 0, correct: 0 };
    s.total += q.score || 0; s.earned += earned; s.count++; s.correct += g.correct ? 1 : 0;
    slotAgg.set(q.slot, s);
  }
  if (!items.length) throw new Error('没有可判分的题目');
  const slots = [...slotAgg.values()].map((s) => ({ ...s, rate: s.total ? s.earned / s.total : 0 })).sort((a, b) => (slotOrder.get(a.id) ?? 99) - (slotOrder.get(b.id) ?? 99));
  const mastery = getAllMastery(userId);
  // 今日薄弱点处方：优先本次做错/部分正确的知识点，其次整体掌握度最低的薄弱知识点
  const weakFromQuiz = [...kpAgg.values()].filter((k) => k.wrong > 0).sort((a, b) => (b.wrong - a.wrong) || ((mastery.get(a.kpId)?.p ?? 0.1) - (mastery.get(b.kpId)?.p ?? 0.1)));
  const weakOverall = kpsForRegion(reg)
    .filter((k) => k.slots.length > 0 && !['kp-methods', 'kp-solution-standard'].includes(k.id))
    .map((k) => ({ kpId: k.id, name: k.name, p: mastery.get(k.id)?.p ?? 0.1, total: 0, correct: 0, wrong: 0 }))
    .sort((a, b) => a.p - b.p);
  const pool = [...weakFromQuiz, ...weakOverall.filter((k) => !weakFromQuiz.some((w) => w.kpId === k.kpId))];
  const prescription = pool.slice(0, 2).map((k) => {
    const p = mastery.get(k.kpId)?.p ?? 0.1;
    const wrongPart = k.total > 0 ? `本次 ${k.total} 题错 ${k.wrong} 题` : `当前掌握度 ${Math.round(p * 100)}%`;
    return {
      kpId: k.kpId, kpName: KP_MAP.get(k.kpId)?.name || k.name, mastery: p, reason: wrongPart,
      actions: [
        { label: '看通俗教程 + 讲义', href: `/learn/${k.kpId}` },
        { label: '专项闯关 3 题', href: `/quiz?mode=practice&kp=${k.kpId}&count=3` },
        { label: '闪卡巩固', href: '/flashcards' },
      ],
    };
  });
  const detail = {
    region: reg, durationSec: Number(durationSec) || 0, count: items.length, correctCount, score: Math.round(score * 10) / 10, maxScore,
    accuracy: correctCount / items.length, items, slots, prescription,
    kpStats: [...kpAgg.values()].sort((a, b) => (a.correct / Math.max(1, a.total)) - (b.correct / Math.max(1, b.total))),
  };
  const info = db.prepare('INSERT INTO quick_quizzes(user_id,score,total,detail,created_at) VALUES(?,?,?,?,?)').run(userId, detail.score, maxScore, JSON.stringify(detail), nowIso());
  const boost = ensureScoreSnapshot(userId, reg);
  return { id: Number(info.lastInsertRowid), ...detail, estimated: boost.estimated, scoreLabel: scoreLabel(boost.estimated), newlyAchievements: newly.filter((v, i, a) => v && a.findIndex((x) => x && x.id === v.id) === i) };
}
