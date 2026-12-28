// 服务端入口：多用户登录鉴权、按用户地区（北京卷/贵州卷）提供学习链路、题库、组卷、学习计划、番茄钟/宠物、AI 与视频转教材
import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  db, KG, KP_MAP, ROOT, UPLOAD_DIR, DIAGRAM_DIR, initSchema, importCorpus, importLessonsSeed, importTutorialsSeed,
  getTutorial, getDiagramManifest, getSetting, setSetting, getAllSettings, getUserPrefs, setUserPref,
  getQuestion, publicQuestion, rowToQuestion, getBankCounts, normalizeRegion, getSlots, getSlotMap, excludedKpsFor, kpsForRegion, getRegionExam, regionMeta, regionPaperTitle, REGIONS, PROVINCE_LABELS,
  createUser, verifyUser, getUserById, publicUser, createToken, getUserIdByToken, deleteToken, changePassword, DEFAULT_USER,
} from './db.js';
import {
  getTodayPlan, getStats, getMapState, getReviewData, recordAttempt, selectPractice, composeExam,
  computeBoost, checkAchievements, markAiUsed, getQuestionsByKp, dateStr, ACHIEVEMENTS,
  pickDailyReal, getLearnQueue, pickSlotQuestions, gradeObjective, multiEarned,
  ERROR_TAGS, tagError, getStreakInfo, getWeeklyReport, getErrorProfile, getParentView, ensureScoreSnapshot,
  getCampaign, getTodayFlashcards, reviewFlashcard, buildQuick10, submitQuick10, pickReinforce,
} from './engine.js';
import {
  getLlmConfig, llmChat, llmJson, llmStream, testConnection, testConnectionWithKey,
  promptExplain, promptJudge, promptVariants, promptLesson, promptVideoLesson, promptStudyPlan, promptTaskPlan,
} from './ai.js';
import {
  decryptLicense, evaluateLicensePayload, formatCnDate, activationMessage, licenseRequiredPayload,
  LICENSE_PLAN, LICENSE_CONTACT, LICENSE_REQUIRED_MESSAGE,
} from './license.js';
import { getLicenseStatus, publicLicenseStatus } from './licenseService.js';
import { getAppVersion } from './version.js';
import { getBackupSummary, exportUserData, importUserData } from './backup.js';
import { checkUpdate, applyUpdate, getUpdateConfig, getUpdateState, restartServer } from './update.js';
import { getBridgeModules, getBridgeModule, saveBridgeProgress } from './bridge.js';

initSchema();
const importResult = importCorpus();
const lessonsImported = importLessonsSeed();
const tutorialsImported = importTutorialsSeed();
const DIAGRAMS = getDiagramManifest();
console.log('[init] 题库导入:', JSON.stringify(importResult), '讲义:', lessonsImported, '通俗教程:', tutorialsImported, '示意图:', Object.keys(DIAGRAMS).length, '题库:', JSON.stringify(getBankCounts()));

const app = express();
app.use(express.json({ limit: '30mb' }));

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  console.error('[api error]', req.method, req.path, e.message);
  if (!res.headersSent) res.status(e.status && e.status >= 400 && e.status < 600 ? e.status : 500).json({ error: e.message || '服务器内部错误' });
});

// ---------- Cookie 与登录鉴权 ----------
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); } }
  }
  return out;
}
function setAuthCookie(res, token) {
  res.setHeader('Set-Cookie', `gk_token=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}`);
}
function clearAuthCookie(res) { res.setHeader('Set-Cookie', 'gk_token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'); }
const AUTH_FREE = new Set(['/api/health', '/api/auth/login', '/api/auth/register', '/api/auth/me', '/api/auth/logout']);
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/') || AUTH_FREE.has(req.path) || req.path.startsWith('/api/public/')) return next();
  const token = parseCookies(req).gk_token;
  const uid = getUserIdByToken(token);
  const user = uid ? getUserById(uid) : null;
  if (!user) return res.status(401).json({ error: '未登录或登录已过期' });
  req.user = user; req.uid = user.id; req.region = normalizeRegion(user.prefs.region || user.region); req.token = token;
  next();
});

// 系统注册码门禁：未授权 / 已过期时，所有 AI 功能统一返回 403 LICENSE_REQUIRED（基础学习功能不受影响）
function requireLicense(req, res, next) {
  const st = getLicenseStatus();
  if (st.active) return next();
  return res.status(403).json(licenseRequiredPayload(publicLicenseStatus(st)));
}
app.use('/api/ai', requireLicense);

const publicSettings = (req) => {
  const g = getAllSettings();
  const p = getUserPrefs(req.uid);
  return {
    username: req.user.username, displayName: req.user.displayName,
    user_name: p.user_name, exam_date: p.exam_date, daily_minutes: p.daily_minutes, target_score: p.target_score,
    region: req.region, regionLabel: regionMeta(req.region).label, regionFull: regionPaperTitle(req.region), regionMeta: regionMeta(req.region),
    province: p.province || '', provinceLabel: PROVINCE_LABELS[p.province] || '',
    llm_model: 'deepseek-chat',
    license: publicLicenseStatus(getLicenseStatus()),
  };
};

// ---------- 认证接口（免登录） ----------
app.post('/api/auth/register', wrap(async (req, res) => {
  const { username, password, region, displayName, province } = req.body || {};
  try {
    const user = createUser({ username, password, region: normalizeRegion(region), displayName: displayName || username, province: province || '' });
    const token = createToken(user.id);
    setAuthCookie(res, token);
    res.json({ user: publicUser(user) });
  } catch (e) { res.status(400).json({ error: e.message }); }
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const row = verifyUser(username, password);
  if (!row) return res.status(400).json({ error: '用户名或密码不正确' });
  const token = createToken(row.id);
  setAuthCookie(res, token);
  res.json({ user: publicUser(getUserById(row.id)) });
}));
app.post('/api/auth/logout', wrap(async (req, res) => {
  const token = parseCookies(req).gk_token;
  if (token) deleteToken(token);
  clearAuthCookie(res);
  res.json({ ok: true });
}));
app.get('/api/auth/me', wrap(async (req, res) => {
  const token = parseCookies(req).gk_token;
  const uid = getUserIdByToken(token);
  const user = uid ? getUserById(uid) : null;
  const regions = REGIONS.map((id) => ({ id, ...regionMeta(id) }));
  if (!user) return res.json({ user: null, defaultAccount: { username: DEFAULT_USER.username, password: DEFAULT_USER.password }, regions });
  res.json({ user: publicUser(user), regions });
}));
app.post('/api/account/password', wrap(async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  try {
    changePassword(req.uid, oldPassword, newPassword);
    clearAuthCookie(res);
    res.json({ ok: true, relogin: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
}));

// ---------- 基础状态 ----------
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString(), version: getAppVersion(), bank: getBankCounts() }));

app.get('/api/bootstrap', wrap(async (req, res) => {
  res.json({ settings: publicSettings(req), plan: getTodayPlan(req.uid, req.region), bank: getBankCounts(req.region), kpCount: kpsForRegion(req.region).length, regions: KG.regionMeta || {} });
}));

app.get('/api/kg', wrap(async (req, res) => res.json(getMapState(req.uid, req.region))));

app.get('/api/today', wrap(async (req, res) => {
  const stats = getStats(req.uid, req.region);
  const streak = getStreakInfo(req.uid);
  ensureScoreSnapshot(req.uid, req.region);
  res.json({
    plan: getTodayPlan(req.uid, req.region),
    summary: {
      estimated: stats.boost.estimated, scoreLabel: stats.boost.scoreLabel, level: stats.level, xp: stats.xp, nextLevelXp: stats.nextLevelXp,
      streakDays: streak.streakDays, daysLeft: stats.daysLeft, examDate: stats.examDate, greens: stats.greens, totalKps: stats.kps.length,
      todayXp: stats.daily.find((d) => d.date === dateStr())?.xp || 0, region: req.region,
      shields: streak.shields, weeklyActive: streak.weeklyActive, weekGoal: streak.weekGoal, repairedToday: !!streak.repairedNow,
    },
    settings: publicSettings(req),
  });
}));

app.get('/api/stats', wrap(async (req, res) => res.json(getStats(req.uid, req.region))));
app.get('/api/boost', wrap(async (req, res) => res.json(computeBoost(req.uid, req.region))));
app.get('/api/achievements', wrap(async (req, res) => {
  const got = new Map(db.prepare('SELECT id,unlocked_at FROM achievements WHERE user_id=?').all(req.uid).map((r) => [r.id, r.unlocked_at]));
  res.json(ACHIEVEMENTS.map((a) => ({ ...a, unlocked: got.has(a.id), unlockedAt: got.get(a.id) || null })));
}));

// ---------- 知识详情 / 讲义 ----------
app.get('/api/kp/:id', wrap(async (req, res) => {
  const kp = KP_MAP.get(req.params.id);
  if (!kp) return res.status(404).json({ error: '知识点不存在' });
  if (excludedKpsFor(req.region).includes(kp.id)) return res.status(404).json({ error: '该知识点按北京卷结构命制，当前地区账号不可见' });
  const m = db.prepare('SELECT * FROM mastery WHERE user_id=? AND kp_id=?').get(req.uid, kp.id);
  const lessonRow = db.prepare('SELECT content, source, updated_at FROM lessons WHERE kp_id=?').get(kp.id);
  let lesson = null;
  if (lessonRow) { try { lesson = { ...JSON.parse(lessonRow.content), source: lessonRow.source, updatedAt: lessonRow.updated_at }; } catch { lesson = null; } }
  // 按用户所在地区覆盖「怎么考」：贵州卷使用区域化考法分析（region-exam-seed.json），北京卷沿用原有北京卷考法
  const regExam = getRegionExam(req.region, kp.id);
  const kpOut = regExam ? { ...kp, examNote: regExam.examNote || kp.examNote } : kp;
  if (regExam && lesson && regExam.examLink) lesson = { ...lesson, examLink: regExam.examLink };
  let tutorial = getTutorial(kp.id);
  if (regExam && tutorial && Array.isArray(regExam.realLife) && regExam.realLife.length) tutorial = { ...tutorial, realLife: regExam.realLife };
  // 非北京地区：通俗教程里零星的“北京卷”表述统一改为“高考卷”（生活类比中的地名不受影响），避免考法提示串地区
  if (req.region !== 'beijing' && tutorial) {
    try { tutorial = JSON.parse(JSON.stringify(tutorial).replace(/北京卷/g, '高考卷')); } catch { /* ignore */ }
  }
  const qs = getQuestionsByKp(kp.id, req.region);
  const attempted = db.prepare(`SELECT COUNT(DISTINCT question_id) c FROM attempts WHERE user_id=? AND kp_ids LIKE ?`).get(req.uid, `%"${kp.id}"%`).c;
  const mp = m?.p ?? 0.1;
  res.json({
    kp: kpOut, region: req.region, regionExamSource: regExam ? 'region' : 'seed',
    mastery: { p: mp, attempts: m?.attempts || 0, correct: m?.correct || 0, streak: m?.streak || 0, sealed: !!m?.sealed, status: mp >= 0.85 ? 'green' : (m?.attempts || 0) > 0 ? 'amber' : 'gray', dueAt: m?.due_at || null },
    lesson, tutorial, diagram: DIAGRAMS[kp.id] || null,
    questionCount: qs.length, attemptedCount: attempted,
    prerequisites: (kp.prereq || []).map((id) => ({ id, name: KP_MAP.get(id)?.name || id, p: db.prepare('SELECT p FROM mastery WHERE user_id=? AND kp_id=?').get(req.uid, id)?.p ?? 0.1 })),
  });
}));

app.post('/api/ai/lesson', wrap(async (req, res) => {
  const kp = KP_MAP.get(req.body.kpId);
  if (!kp) return res.status(404).json({ error: '知识点不存在' });
  const regionLabel = regionPaperTitle(req.region);
  const regExam = getRegionExam(req.region, kp.id);
  const obj = await llmJson(promptLesson(regExam ? { ...kp, examNote: regExam.examNote || kp.examNote } : kp, regionLabel), { maxTokens: 3500, temperature: 0.4 });
  obj.kpId = kp.id; obj.generatedBy = getLlmConfig().model;
  const now = new Date().toISOString();
  db.prepare('INSERT INTO lessons(kp_id,content,source,updated_at) VALUES(?,?,?,?) ON CONFLICT(kp_id) DO UPDATE SET content=excluded.content, source=excluded.source, updated_at=excluded.updated_at')
    .run(kp.id, JSON.stringify(obj), 'ai', now);
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  res.json({ ...obj, source: 'ai', updatedAt: now });
}));

// ---------- 题库（按用户地区过滤：本地区真题 + 通用练习/变式） ----------
app.get('/api/questions', wrap(async (req, res) => {
  const { q = '', kp = '', year = '', type = '', difficulty = '', slot = '', sourceType = '', status = '', limit = '60', offset = '0' } = req.query;
  const where = ["q.region IN (?, 'common')"]; const params = [req.region];
  for (const exKp of excludedKpsFor(req.region)) { where.push('q.kp_ids NOT LIKE ?'); params.push(`%"${exKp}"%`); }
  if (kp) { where.push('q.kp_ids LIKE ?'); params.push(`%"${kp}"%`); }
  if (year) { where.push('q.year = ?'); params.push(Number(year)); }
  if (type) { where.push('q.type = ?'); params.push(type); }
  if (difficulty) { where.push('q.difficulty = ?'); params.push(Number(difficulty)); }
  if (slot) { where.push('q.slot = ?'); params.push(slot); }
  if (sourceType) { where.push('q.source_type = ?'); params.push(sourceType); }
  if (q) { where.push('(q.stem LIKE ? OR q.source LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  const rows = db.prepare(`SELECT q.* FROM questions q WHERE ${where.join(' AND ')} ORDER BY CASE WHEN q.source_type LIKE '%_gaokao' THEN 0 WHEN q.source_type='chapter_practice' THEN 1 ELSE 2 END, q.year DESC, q.no ASC, q.id ASC`).all(...params).map(rowToQuestion);
  const statRows = db.prepare(`SELECT question_id, COUNT(*) c, SUM(is_correct) ok, MAX(id) last_id FROM attempts WHERE user_id=? GROUP BY question_id`).all(req.uid);
  const lastMap = new Map(db.prepare('SELECT id, is_correct FROM attempts WHERE user_id=?').all(req.uid).map((r) => [r.id, r.is_correct]));
  const statMap = new Map(statRows.map((r) => [r.question_id, { count: r.c, correct: r.ok, lastCorrect: lastMap.get(r.last_id) }]));
  let items = rows.map((r) => {
    const st = statMap.get(r.id);
    return { ...publicQuestion(r), kpNames: r.kpIds.map((k) => KP_MAP.get(k)?.name || k), attemptCount: st?.count || 0, lastCorrect: st ? !!st.lastCorrect : null };
  });
  if (status === 'unseen') items = items.filter((i) => i.attemptCount === 0);
  else if (status === 'wrong') items = items.filter((i) => i.lastCorrect === false);
  else if (status === 'done') items = items.filter((i) => i.attemptCount > 0);
  const total = items.length;
  const off = Number(offset) || 0; const lim = Math.min(200, Number(limit) || 60);
  res.json({ total, items: items.slice(off, off + lim) });
}));

app.get('/api/questions/:id', wrap(async (req, res) => {
  const q = getQuestion(req.params.id);
  if (!q) return res.status(404).json({ error: '题目不存在' });
  if (excludedKpsFor(req.region).some((k) => q.kpIds.includes(k))) return res.status(404).json({ error: '该题按北京卷结构命制，当前地区账号不可见' });
  const attempt = db.prepare('SELECT * FROM attempts WHERE user_id=? AND question_id=? ORDER BY id DESC LIMIT 1').get(req.uid, q.id);
  res.json({ ...q, kpNames: q.kpIds.map((k) => KP_MAP.get(k)?.name || k), lastAttempt: attempt ? { isCorrect: !!attempt.is_correct, userAnswer: attempt.user_answer, createdAt: attempt.created_at } : null });
}));

app.get('/api/bank/meta', wrap(async (req, res) => {
  const reg = req.region;
  const years = db.prepare('SELECT year, COUNT(*) c FROM questions WHERE year>0 AND region=? GROUP BY year ORDER BY year DESC').all(reg);
  const types = db.prepare("SELECT type, COUNT(*) c FROM questions WHERE region IN (?, 'common') GROUP BY type").all(reg);
  const slots = getSlots(reg).map((s) => ({ id: s.id, name: s.name, count: db.prepare("SELECT COUNT(*) c FROM questions WHERE slot=? AND region IN (?, 'common')").get(s.id, reg).c }));
  const kps = kpsForRegion(reg).map((k) => ({ id: k.id, name: k.name, grade: k.grade, count: db.prepare("SELECT COUNT(*) c FROM questions WHERE kp_ids LIKE ? AND region IN (?, 'common')").get(`%"${k.id}"%`, reg).c }));
  res.json({ region: reg, years, types, slots, kps, counts: getBankCounts(reg) });
}));

// ---------- 答题 ----------
app.post('/api/answer', wrap(async (req, res) => {
  const { questionId, answer = '', isCorrect, timeMs = 0, mode = 'practice', earned } = req.body || {};
  const q = getQuestion(questionId);
  if (!q) return res.status(404).json({ error: '题目不存在' });
  let correct; let selfJudged = false; let partial = false; let earnedVal = null;
  if (q.type === 'choice' || q.type === 'multi') {
    const g = gradeObjective(q, answer);
    correct = g.correct; partial = g.partial;
  } else {
    selfJudged = true;
    const hasEarned = earned !== undefined && earned !== null && earned !== '' && Number.isFinite(Number(earned));
    if (hasEarned) {
      // 分问自评：按小问给分，合计达到满分才算「答对」，部分得分记 partial 并进入错题本
      const full = Number(q.score) || 0;
      earnedVal = Math.round(Math.max(0, Math.min(full, Number(earned))) * 10) / 10;
      correct = earnedVal >= full - 0.01;
      partial = !correct && earnedVal > 0;
    } else {
      if (typeof isCorrect !== 'boolean') return res.status(400).json({ error: '非选择题需要提交自评结果 isCorrect 或分问得分 earned' });
      correct = isCorrect;
    }
  }
  const result = recordAttempt({ questionId, userAnswer: answer, isCorrect: correct, timeMs, mode, selfJudged, earned: earnedVal }, req.uid, req.region);
  res.json({ ...result, isPartial: partial, today: getTodayPlan(req.uid, req.region) });
}));

app.get('/api/practice/next', wrap(async (req, res) => {
  const { kp = '', count = '5', slot = '', mode = 'practice' } = req.query;
  let questions = [];
  if (mode === 'daily-real') {
    const q = pickDailyReal(req.uid, req.region);
    return res.json({ questions: q ? [publicQuestion(q)] : [] });
  }
  if (mode === 'review') {
    const { due } = getReviewData(req.uid);
    return res.json({ questions: due.slice(0, Math.max(1, Number(count) || 6)).map(publicQuestion) });
  }
  if (slot) {
    questions = pickSlotQuestions(slot, req.region, req.uid, Math.min(12, Math.max(1, Number(count) || 5)));
  } else if (kp && KP_MAP.has(kp)) {
    questions = selectPractice({ kpId: kp, count: Number(count) || 5, mode }, req.uid, req.region);
  } else {
    questions = selectPractice({ count: Number(count) || 5, mode }, req.uid, req.region);
  }
  const exKps = excludedKpsFor(req.region);
  if (exKps.length) questions = questions.filter((q) => !(q.kpIds || []).some((k) => exKps.includes(k)));
  res.json({ questions: questions.map(publicQuestion) });
}));

// ---------- 错题后同类变式巩固 ----------
app.get('/api/practice/reinforce', wrap(async (req, res) => {
  const q = pickReinforce(String(req.query.questionId || ''), req.uid, req.region);
  res.json({ question: q ? publicQuestion(q) : null });
}));

// ---------- 错题本 / 增分专项 ----------
app.get('/api/review', wrap(async (req, res) => {
  const data = getReviewData(req.uid);
  res.json({ due: data.due.map(publicQuestion), upcoming: data.upcoming.map(publicQuestion), totalWrong: data.totalWrong });
}));

app.get('/api/boost/slot/:slotId', wrap(async (req, res) => {
  const s = getSlotMap(req.region).get(req.params.slotId);
  if (!s) return res.status(404).json({ error: '当前试卷地区没有这个得分位' });
  const qs = pickSlotQuestions(s.id, req.region, req.uid, 8);
  res.json({ slot: s, questions: qs.map(publicQuestion) });
}));

// ---------- 全真模拟 ----------
app.post('/api/exam/start', wrap(async (req, res) => {
  const { year } = req.body || {};
  const exam = composeExam(year ? Number(year) : null, req.region, req.uid);
  res.json(exam);
}));

app.post('/api/exam/submit', wrap(async (req, res) => {
  const { title = '模拟考试', year = null, durationSec = 0, answers = [] } = req.body || {};
  let score = 0, totalScore = 0;
  const items = [];
  const slotAgg = new Map();
  const newlyAll = [];
  const slotMap = getSlotMap(req.region);
  const slotOrder = new Map(getSlots(req.region).map((s, i) => [s.id, i]));
  for (let ai = 0; ai < answers.length; ai++) {
    const ans = answers[ai];
    const q = getQuestion(ans.questionId);
    if (!q) continue;
    const sentScore = Number(ans.score);
    const qScore = sentScore > 0 && sentScore <= 20 ? sentScore : (q.score || 0);
    let correct = false, selfJudged = false, partial = false, earned = 0;
    if (q.type === 'choice' || q.type === 'multi') {
      const g = gradeObjective(q, ans.answer || '');
      correct = g.correct; partial = g.partial;
      earned = multiEarned({ ...q, score: qScore }, ans.answer || '');
    } else {
      selfJudged = true;
      const hasEarned = ans.earned !== undefined && ans.earned !== null && ans.earned !== '' && Number.isFinite(Number(ans.earned));
      if (hasEarned) {
        // 分问自评得分：截断到 [0, 本题分值]，满分才算 correct，部分得分记 partial
        earned = Math.round(Math.max(0, Math.min(qScore, Number(ans.earned))) * 10) / 10;
        correct = earned >= qScore - 0.01;
        partial = !correct && earned > 0;
      } else {
        correct = ans.isCorrect === true;
        earned = correct ? qScore : 0;
      }
    }
    totalScore += qScore; score += earned;
    const r = recordAttempt({ questionId: q.id, userAnswer: ans.answer || '', isCorrect: correct, timeMs: (ans.timeMs || 0), mode: 'exam', selfJudged, earned }, req.uid, req.region);
    newlyAll.push(...(r.achievements || []));
    if (!slotAgg.has(q.slot)) slotAgg.set(q.slot, { id: q.slot, name: slotMap.get(q.slot)?.name || q.slot, short: slotMap.get(q.slot)?.short || '', total: 0, earned: 0, correct: 0, count: 0 });
    const agg = slotAgg.get(q.slot);
    agg.total += qScore; agg.earned += earned; agg.correct += correct ? 1 : 0; agg.count += 1;
    items.push({ id: q.id, attemptId: r.attemptId, no: ai + 1, type: q.type, score: qScore, earned, partial, difficulty: q.difficulty, slot: q.slot, source: q.source, stem: q.stem, options: q.options, kpIds: q.kpIds, userAnswer: ans.answer || '', isCorrect: correct, selfJudged, correctAnswer: q.answer, explanation: q.explanation });
  }
  const slots = [...slotAgg.values()].map((s) => ({ ...s, rate: s.total ? s.earned / s.total : 0 })).sort((a, b) => (slotOrder.get(a.id) ?? 99) - (slotOrder.get(b.id) ?? 99));
  const detail = { region: req.region, title, year, durationSec, score, totalScore, slots, items };
  db.prepare('INSERT INTO exams(user_id,title,year,score,total,detail,created_at) VALUES(?,?,?,?,?,?,?)').run(req.uid, title, year || null, score, totalScore, JSON.stringify(detail), new Date().toISOString());
  checkAchievements(req.uid, req.region);
  const boost = computeBoost(req.uid, req.region);
  res.json({ ...detail, newlyAchievements: newlyAll.filter((v, i, a) => v && a.findIndex((x) => x && x.id === v.id) === i), estimated: boost.estimated, scoreLabel: boost.scoreLabel });
}));

app.get('/api/exam/history', wrap(async (req, res) => {
  res.json(db.prepare('SELECT id,title,year,score,total,created_at FROM exams WHERE user_id=? ORDER BY id DESC LIMIT 20').all(req.uid));
}));

// ---------- 错因标签 ----------
app.post('/api/attempts/:id/error-tag', wrap(async (req, res) => {
  try {
    const r = tagError(Number(req.params.id), req.uid, String(req.body?.tag || ''));
    res.json(r);
  } catch (e) { res.status(400).json({ error: e.message }); }
}));

// ---------- 学情周报（得分位涨跌）与家长只读视图 ----------
app.get('/api/weekly', wrap(async (req, res) => {
  res.json(getWeeklyReport(req.uid, req.region));
}));
app.get('/api/parent/share', wrap(async (req, res) => {
  const row = db.prepare('SELECT token, created_at FROM share_links WHERE user_id=? ORDER BY created_at DESC LIMIT 1').get(req.uid);
  res.json({ share: row ? { token: row.token, url: `/parent/${row.token}`, createdAt: row.created_at } : null });
}));
app.post('/api/parent/share', wrap(async (req, res) => {
  if (req.body?.rotate) db.prepare('DELETE FROM share_links WHERE user_id=?').run(req.uid);
  let row = db.prepare('SELECT token, created_at FROM share_links WHERE user_id=? ORDER BY created_at DESC LIMIT 1').get(req.uid);
  if (!row) {
    const token = crypto.randomBytes(24).toString('hex');
    const at = new Date().toISOString();
    db.prepare('INSERT INTO share_links(token,user_id,created_at) VALUES(?,?,?)').run(token, req.uid, at);
    row = { token, created_at: at };
  }
  res.json({ share: { token: row.token, url: `/parent/${row.token}`, createdAt: row.created_at } });
}));
app.delete('/api/parent/share', wrap(async (req, res) => {
  db.prepare('DELETE FROM share_links WHERE user_id=?').run(req.uid);
  res.json({ ok: true });
}));
app.get('/api/public/parent/:token', wrap(async (req, res) => {
  const token = String(req.params.token || '');
  if (!/^[a-f0-9]{48}$/.test(token)) return res.status(404).json({ error: '分享链接无效或已撤销' });
  const share = db.prepare('SELECT user_id, created_at FROM share_links WHERE token=?').get(token);
  if (!share) return res.status(404).json({ error: '分享链接无效或已撤销' });
  const user = getUserById(share.user_id);
  if (!user) return res.status(404).json({ error: '分享链接无效或已撤销' });
  const view = getParentView(share.user_id, user.region);
  res.json({ ...view, sharedSince: share.created_at });
}));

// ---------- 百日冲刺作战地图 ----------
app.get('/api/campaign', wrap(async (req, res) => {
  res.json(getCampaign(req.uid, req.region));
}));

// ---------- 公式 / 定理 / 易错点闪卡 ----------
app.get('/api/flashcards/today', wrap(async (req, res) => {
  res.json(getTodayFlashcards(req.uid, req.region, Math.min(20, Math.max(1, Number(req.query.limit) || 5))));
}));
app.post('/api/flashcards/review', wrap(async (req, res) => {
  try {
    const r = reviewFlashcard(req.uid, String(req.body?.cardId || ''), !!req.body?.known, req.region);
    res.json(r);
  } catch (e) { res.status(400).json({ error: e.message }); }
}));

// ---------- 10 分钟限时客观题小测 ----------
app.post('/api/quick10/start', wrap(async (req, res) => {
  const qs = buildQuick10(req.uid, req.region);
  res.json({ questions: qs.map(publicQuestion), durationSec: 600, count: qs.length });
}));
app.post('/api/quick10/submit', wrap(async (req, res) => {
  try {
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : req.body?.answers || {};
    const r = submitQuick10({ answers, durationSec: Number(req.body?.durationSec) || 0 }, req.uid, req.region);
    res.json(r);
  } catch (e) { res.status(400).json({ error: e.message }); }
}));
app.get('/api/quick10/history', wrap(async (req, res) => {
  const rows = db.prepare('SELECT id,score,total,detail,created_at FROM quick_quizzes WHERE user_id=? ORDER BY id DESC LIMIT 10').all(req.uid);
  res.json(rows.map((r) => { let d = {}; try { d = JSON.parse(r.detail || '{}'); } catch { /* ignore */ } return { id: r.id, score: r.score, total: r.total, correctCount: d.correctCount, count: d.count, createdAt: r.created_at }; }));
}));

// ---------- 导出错题本 / 学习报告（浏览器打印为 PDF 或下载 Markdown） ----------
app.get('/api/export/notebook', wrap(async (req, res) => {
  const stats = getStats(req.uid, req.region);
  const wrongRows = db.prepare('SELECT question_id, wrong_count, due_at, last_at FROM review_items WHERE user_id=? ORDER BY due_at ASC').all(req.uid);
  const wrong = wrongRows.map((r) => {
    const q = getQuestion(r.question_id);
    if (!q) return null;
    const last = db.prepare('SELECT user_answer, is_correct, earned, created_at, error_tag FROM attempts WHERE user_id=? AND question_id=? ORDER BY id DESC LIMIT 1').get(req.uid, q.id);
    const tag = ERROR_TAGS.find((t) => t.id === last?.error_tag);
    return {
      ...q, wrongCount: r.wrong_count, dueAt: r.due_at, lastAnswer: last?.user_answer || '', lastAt: last?.created_at || '',
      errorTag: last?.error_tag || '', errorTagLabel: tag?.label || '',
    };
  }).filter(Boolean);
  res.json({
    generatedAt: new Date().toISOString(),
    user: { displayName: req.user.displayName, regionLabel: regionPaperTitle(req.region) },
    summary: { estimated: stats.boost.estimated, scoreLabel: stats.boost.scoreLabel, greens: stats.greens, totalKps: stats.kps.length, accuracy: stats.accuracy, totalQuestions: stats.totalQuestions, streakDays: stats.streakDays },
    weekly: getWeeklyReport(req.uid, req.region),
    errorProfile: getErrorProfile(req.uid),
    wrong,
  });
}));

// ---------- 学习数据备份与恢复（仅当前账号；用于重装系统后恢复） ----------
app.get('/api/backup/summary', wrap(async (req, res) => {
  res.json(getBackupSummary(req.uid));
}));
app.get('/api/backup/export', wrap(async (req, res) => {
  const data = exportUserData(req.uid);
  const safe = String(req.user.username || 'user').replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const filename = `bainian-nixi-backup-${safe}-${stamp}.json`;
  const cnName = `高考百日逆袭-学习数据备份-${safe}-${stamp}.json`;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(cnName)}`);
  res.send(JSON.stringify(data, null, 2));
}));
app.post('/api/backup/import', wrap(async (req, res) => {
  const r = importUserData(req.uid, req.body);
  res.json(r);
}));

// ---------- 初高衔接学习内容 ----------
app.get('/api/bridge', wrap(async (req, res) => {
  res.json(getBridgeModules(req.uid));
}));
app.get('/api/bridge/:id', wrap(async (req, res) => {
  const m = getBridgeModule(req.uid, String(req.params.id || ''));
  if (!m) return res.status(404).json({ error: '初高衔接模块不存在' });
  res.json(m);
}));
app.post('/api/bridge/:id/progress', wrap(async (req, res) => {
  res.json(saveBridgeProgress(req.uid, String(req.params.id || ''), req.body || {}));
}));

// ---------- 在线更新（下载并校验更新包，替换 server/dist/package.json 后自动重启） ----------
app.get('/api/update/status', wrap(async (req, res) => {
  res.json({ currentVersion: getAppVersion(), config: getUpdateConfig(), state: getUpdateState() });
}));
app.get('/api/update/check', wrap(async (req, res) => {
  res.json(await checkUpdate());
}));
app.post('/api/update/apply', wrap(async (req, res) => {
  const result = await applyUpdate();
  res.once('finish', () => { setTimeout(() => restartServer(), 500); });
  res.json(result);
}));

// ---------- 设置（系统授权 + 用户偏好/试卷地区） ----------
app.get('/api/settings', (req, res) => res.json(publicSettings(req)));
app.put('/api/settings', wrap(async (req, res) => {
  const b = req.body || {};
  for (const k of ['user_name', 'exam_date', 'daily_minutes', 'target_score']) {
    if (b[k] !== undefined && b[k] !== null && String(b[k]).trim() !== '') setUserPref(req.uid, k, String(b[k]).trim());
  }
  // 试卷地区在注册时选定，注册后不可更改（保持题库/得分位/预估分口径一致）
  if (b.region !== undefined && b.region !== null && String(b.region) !== '' && normalizeRegion(b.region) !== req.region) {
    return res.status(400).json({ error: '试卷地区在注册时选定，注册后不可更改；如需更换地区请退出后注册一个新账号' });
  }
  // 大模型配置已由「系统注册码」替代：此处不再接受任何 llm_* 明文配置写入
  req.user = getUserById(req.uid);
  req.region = normalizeRegion(req.user.prefs.region);
  res.json(publicSettings(req));
}));

// ---------- 系统注册码授权（全局，单机生效） ----------
app.get('/api/license', wrap(async (req, res) => {
  res.json({ license: publicLicenseStatus(getLicenseStatus()), contact: LICENSE_CONTACT, message: LICENSE_REQUIRED_MESSAGE });
}));
app.post('/api/license/activate', wrap(async (req, res) => {
  const clean = String(req.body?.code || '').replace(/\s+/g, '');
  if (!clean) return res.status(400).json({ error: '请输入注册码' });
  const dec = decryptLicense(clean);
  if (!dec.ok) return res.status(400).json({ error: dec.error });
  const p = dec.payload;
  const ev = evaluateLicensePayload(p);
  if (!ev.valid) {
    const msg = ev.reason === 'expired'
      ? `该注册码已过期（有效期至${formatCnDate(p.e)}），请联系项目作者（吴兵，13520011319、17611186113）获取新的注册码`
      : '注册码内容无效';
    return res.status(400).json({ error: msg });
  }
  // 先测试 DeepSeek 连接，成功后才落库授权（失败不改变原有授权状态）
  let test;
  try {
    test = await testConnectionWithKey(p.k);
  } catch (e) {
    return res.status(502).json({ error: `注册码有效（有效期至${formatCnDate(p.e)}），但 DeepSeek 连接测试失败：${e.message || '网络错误'}。授权未保存，请检查网络后重试` });
  }
  setSetting('license_code', clean);
  setSetting('license_exp', p.e);
  setSetting('license_plan', LICENSE_PLAN);
  setSetting('license_activated_at', new Date().toISOString());
  setSetting('llm_provider', 'deepseek');
  setSetting('llm_base_url', 'https://api.deepseek.com');
  setSetting('llm_model', 'deepseek-chat');
  // 激活后不再保留明文 API Key：运行时始终从 license_code 解密获取
  db.prepare("DELETE FROM settings WHERE key='llm_api_key'").run();
  const status = publicLicenseStatus(getLicenseStatus());
  res.json({
    ok: true,
    message: activationMessage(p.e),
    license: status,
    test: { ok: true, reply: test.reply, latencyMs: test.latencyMs, model: test.model },
  });
}));

app.post('/api/settings/reset', wrap(async (req, res) => {
  for (const t of ['attempts', 'mastery', 'review_items', 'daily', 'achievements', 'exams', 'plan_tasks', 'focus_sessions', 'score_snapshots', 'share_links', 'streak_state', 'flashcard_reviews', 'quick_quizzes', 'campaign_badges', 'bridge_progress']) {
    db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(req.uid);
  }
  db.prepare("UPDATE pet SET xp=0, total_sessions=0, total_minutes=0, last_focus_date=NULL, updated_at=NULL WHERE user_id=?").run(req.uid);
  db.prepare('DELETE FROM meta WHERE key=?').run(`ai_used_${req.uid}`);
  res.json({ ok: true });
}));

// ---------- AI 助教 ----------
app.post('/api/ai/chat', wrap(async (req, res) => {
  const { messages = [] } = req.body || {};
  const clean = messages.filter((m) => m && ['user', 'assistant', 'system'].includes(m.role) && typeof m.content === 'string').slice(-16);
  if (!clean.length) return res.status(400).json({ error: '消息不能为空' });
  const regionLabel = regionPaperTitle(req.region);
  const sys = {
    role: 'system',
    content: `你是「百日逆袭·高考数学」的 AI 助教，精通高考数学命题规律（当前学生使用${regionLabel}）、人教A版教材与教育心理学。回答要求：准确、具体、分步，公式用 $LaTeX$；学生卡住时先用问题引导而非直接给答案；每次回答结尾给一句具体鼓励。当前日期 ${new Date().toLocaleDateString('zh-CN')}。`,
  };
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  await llmStream(res, [sys, ...clean], { maxTokens: 2048, temperature: 0.5 });
}));

app.post('/api/ai/explain', wrap(async (req, res) => {
  const q = getQuestion(req.body.questionId);
  if (!q) return res.status(404).json({ error: '题目不存在' });
  const regionLabel = regionPaperTitle(req.region);
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  await llmStream(res, promptExplain(q, regionLabel), { maxTokens: 2400, temperature: 0.4 });
}));

app.post('/api/ai/judge', wrap(async (req, res) => {
  const q = getQuestion(req.body.questionId);
  if (!q) return res.status(404).json({ error: '题目不存在' });
  const obj = await llmJson(promptJudge(q, String(req.body.userAnswer || '')), { maxTokens: 700, temperature: 0.1 });
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  const pct = Math.max(0, Math.min(100, Math.round(Number(obj.score) || 0)));
  res.json({
    correct: !!obj.correct, confidence: Number(obj.confidence) || 0, percent: pct,
    deductions: Array.isArray(obj.deductions) ? obj.deductions.map((x) => String(x).slice(0, 120)).slice(0, 6) : [],
    standard: String(obj.standard || '').slice(0, 600),
    feedback: String(obj.feedback || '').slice(0, 600),
  });
}));

app.post('/api/ai/variants', wrap(async (req, res) => {
  const q = getQuestion(req.body.questionId);
  if (!q) return res.status(404).json({ error: '题目不存在' });
  const regionLabel = regionPaperTitle(req.region);
  const count = Math.min(4, Math.max(1, Number(req.body.count) || 2));
  const obj = await llmJson(promptVariants(q, count, regionLabel), { maxTokens: 3200, temperature: 0.6 });
  const list = (obj.questions || []).map((v, i) => {
    const type = ['choice', 'multi', 'fill', 'solution'].includes(v.type) ? v.type : (Array.isArray(v.options) && v.options.length ? 'choice' : 'fill');
    const id = `ai-${crypto.randomUUID().slice(0, 8)}`;
    const item = {
      // AI 变式题归属当前用户所在地区（基于通用章节练习生成的变式也不跨用户共享），保证个人题库隔离
      id, region: q.region === 'common' ? req.region : q.region, year: 0, source: `AI 变式题·基于${q.source}`, sourceType: 'ai_variant', sourceUrl: '', no: i + 1,
      type, score: type === 'choice' ? 4 : type === 'multi' ? 6 : type === 'fill' ? 5 : 12,
      difficulty: Math.min(5, Math.max(1, Math.round(Number(v.difficulty) || q.difficulty))),
      kpIds: q.kpIds, slot: q.slot, stem: String(v.stem || '').trim(),
      options: (type === 'choice' || type === 'multi') ? (v.options || []).slice(0, 4).map((o) => String(o).replace(/^\s*[（(]?[A-D][）)]?[\.、．:：]?\s*/, '').trim()) : null,
      answer: String(v.answer || '').trim(), explanation: String(v.explanation || '').trim(), figureNote: '', answerSource: 'ai_generated',
    };
    if (!item.stem || !item.answer) return null;
    db.prepare(`INSERT INTO questions(id,region,year,source,source_type,source_url,no,type,score,difficulty,kp_ids,slot,stem,options,answer,explanation,figure_note,answer_source,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(item.id, item.region, 0, item.source, item.sourceType, '', item.no, item.type, item.score, item.difficulty, JSON.stringify(item.kpIds), item.slot, item.stem, item.options ? JSON.stringify(item.options) : null, item.answer, item.explanation, '', 'ai_generated', new Date().toISOString());
    return item;
  }).filter(Boolean);
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  res.json({ questions: list });
}));

app.post('/api/ai/plan', wrap(async (req, res) => {
  const stats = getStats(req.uid, req.region);
  const regionLabel = regionPaperTitle(req.region);
  const text = await llmChat(promptStudyPlan(stats, stats.boost, dateStr(), regionLabel), { maxTokens: 900, temperature: 0.6 });
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  res.json({ text, generatedAt: new Date().toISOString() });
}));

app.post('/api/ai/test', wrap(async (req, res) => res.json(await testConnection())));

// ---------- 教学视频 → 教材/教案（按用户隔离） ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => { const ext = path.extname(file.originalname || '').slice(0, 12); cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 6)}${ext}`); },
});
const upload = multer({ storage, limits: { fileSize: 800 * 1024 * 1024 } });
function parseSubtitle(text) {
  return String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)
    .filter((line) => !/^\d+$/.test(line.trim()) && !/-->/.test(line) && !/^WEBVTT/i.test(line.trim()) && line.trim() !== '')
    .map((line) => line.replace(/<[^>]+>/g, '').trim()).join(' ');
}
app.get('/api/videos', wrap(async (req, res) => {
  const rows = db.prepare('SELECT id,title,filename,kp_id,status,created_at,length(transcript) AS transcript_len,analysis FROM videos WHERE user_id=? ORDER BY id DESC').all(req.uid);
  res.json(rows.map((r) => ({ id: r.id, title: r.title, filename: r.filename, kpId: r.kp_id, status: r.status, createdAt: r.created_at, transcriptLen: r.transcript_len, analysis: r.analysis ? JSON.parse(r.analysis) : null })));
}));
app.post('/api/videos', upload.fields([{ name: 'video', maxCount: 1 }, { name: 'subtitle', maxCount: 1 }]), wrap(async (req, res) => {
  const files = req.files || {};
  const videoFile = files.video?.[0]; const subFile = files.subtitle?.[0];
  const title = String(req.body.title || videoFile?.originalname || '未命名课程').slice(0, 120);
  let transcript = String(req.body.transcript || '').trim();
  if (subFile) { try { transcript = [parseSubtitle(fs.readFileSync(subFile.path, 'utf8')), transcript].filter(Boolean).join(' '); } catch { /* ignore */ } }
  if (!videoFile && !transcript) return res.status(400).json({ error: '请上传视频文件，或至少提供文字稿/字幕' });
  const kpId = KP_MAP.has(req.body.kpId) ? req.body.kpId : null;
  const info = db.prepare('INSERT INTO videos(user_id,title,filename,kp_id,transcript,status,created_at) VALUES(?,?,?,?,?,?,?)').run(req.uid, title, videoFile?.filename || '', kpId, transcript, transcript ? 'transcribed' : 'uploaded', new Date().toISOString());
  res.json({ id: Number(info.lastInsertRowid), title, filename: videoFile?.filename || '', kpId, status: transcript ? 'transcribed' : 'uploaded', transcriptLen: transcript.length });
}));
app.get('/api/videos/:id', wrap(async (req, res) => {
  const r = db.prepare('SELECT * FROM videos WHERE id=? AND user_id=?').get(Number(req.params.id), req.uid);
  if (!r) return res.status(404).json({ error: '视频不存在' });
  res.json({ id: r.id, title: r.title, filename: r.filename, kpId: r.kp_id, transcript: r.transcript, status: r.status, createdAt: r.created_at, analysis: r.analysis ? JSON.parse(r.analysis) : null, url: r.filename ? `/uploads/${r.filename}` : null });
}));
app.put('/api/videos/:id/transcript', wrap(async (req, res) => {
  const r = db.prepare('SELECT * FROM videos WHERE id=? AND user_id=?').get(Number(req.params.id), req.uid);
  if (!r) return res.status(404).json({ error: '视频不存在' });
  const transcript = String(req.body.transcript || '').trim();
  db.prepare('UPDATE videos SET transcript=?, status=? WHERE id=? AND user_id=?').run(transcript, transcript ? 'transcribed' : 'uploaded', r.id, req.uid);
  res.json({ ok: true, transcriptLen: transcript.length });
}));
app.post('/api/ai/video-analyze', wrap(async (req, res) => {
  const r = db.prepare('SELECT * FROM videos WHERE id=? AND user_id=?').get(Number(req.body.videoId), req.uid);
  if (!r) return res.status(404).json({ error: '视频不存在' });
  if (!r.transcript || r.transcript.length < 30) return res.status(400).json({ error: '文字稿太短：请先上传字幕文件或粘贴视频文字稿，再生成教材教案' });
  const kp = r.kp_id ? KP_MAP.get(r.kp_id) : null;
  const regionLabel = regionPaperTitle(req.region);
  const obj = await llmJson(promptVideoLesson(r, r.transcript, kp, regionLabel), { maxTokens: 4500, temperature: 0.4 });
  db.prepare('UPDATE videos SET analysis=?, status=? WHERE id=? AND user_id=?').run(JSON.stringify(obj), 'analyzed', r.id, req.uid);
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  res.json(obj);
}));
app.delete('/api/videos/:id', wrap(async (req, res) => {
  const r = db.prepare('SELECT * FROM videos WHERE id=? AND user_id=?').get(Number(req.params.id), req.uid);
  if (!r) return res.status(404).json({ error: '视频不存在' });
  if (r.filename) { try { fs.unlinkSync(path.join(UPLOAD_DIR, r.filename)); } catch { /* ignore */ } }
  db.prepare('DELETE FROM videos WHERE id=? AND user_id=?').run(r.id, req.uid);
  res.json({ ok: true });
}));

// ---------- 学习计划（按用户隔离） ----------
const PLAN_TYPES = new Set(['learn', 'practice', 'review', 'exam', 'daily', 'custom']);
const shiftDate = (ds, n) => { const d = new Date(`${ds}T00:00:00`); d.setDate(d.getDate() + n); return dateStr(d); };
const planTaskView = (r) => ({ id: r.id, date: r.date, title: r.title, note: r.note || '', type: r.type, kpId: r.kp_id || null, kpName: r.kp_id ? (KP_MAP.get(r.kp_id)?.name || r.kp_id) : null, targetCount: r.target_count, minutes: r.minutes, priority: r.priority, done: !!r.done, source: r.source, createdAt: r.created_at, completedAt: r.completed_at });
const getPlanRange = (userId, from, to) => db.prepare('SELECT * FROM plan_tasks WHERE user_id=? AND date >= ? AND date <= ? ORDER BY date ASC, priority DESC, id ASC').all(userId, from, to).map(planTaskView);
function insertPlanTask(userId, { date, title, note = '', type = 'custom', kpId = null, minutes = 15, targetCount = 1, priority = 2, source = 'manual' }) {
  return db.prepare('INSERT INTO plan_tasks(user_id,date,title,note,type,kp_id,target_count,minutes,priority,done,source,created_at) VALUES(?,?,?,?,?,?,?,?,?,0,?,?)')
    .run(userId, date, title, note, type, KP_MAP.has(kpId) ? kpId : null, targetCount, minutes, priority, source, new Date().toISOString());
}

app.get('/api/plan', wrap(async (req, res) => {
  const today = dateStr();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from || '')) ? String(req.query.from) : today;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to || '')) ? String(req.query.to) : shiftDate(from, 6);
  const tasks = getPlanRange(req.uid, from, to);
  const todayTasks = getPlanRange(req.uid, today, today);
  const overdue = db.prepare('SELECT COUNT(*) c FROM plan_tasks WHERE user_id=? AND date < ? AND done=0').get(req.uid, today).c;
  const byDate = {};
  for (const t of tasks) (byDate[t.date] = byDate[t.date] || []).push(t);
  res.json({ today, from, to, tasks, byDate, summary: { todayTotal: todayTasks.length, todayDone: todayTasks.filter((t) => t.done).length, rangeTotal: tasks.length, rangeDone: tasks.filter((t) => t.done).length, overdue } });
}));

app.post('/api/plan/tasks', wrap(async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim().slice(0, 100);
  if (!title) return res.status(400).json({ error: '任务标题不能为空' });
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : dateStr();
  const info = insertPlanTask(req.uid, {
    date, title, note: String(b.note || '').slice(0, 300), type: PLAN_TYPES.has(b.type) ? b.type : 'custom',
    kpId: KP_MAP.has(b.kpId) ? b.kpId : null, minutes: Math.min(240, Math.max(5, Number(b.minutes) || 15)),
    targetCount: Math.min(200, Math.max(1, Number(b.targetCount) || 1)), priority: Math.min(3, Math.max(1, Number(b.priority) || 2)), source: 'manual',
  });
  res.json(planTaskView(db.prepare('SELECT * FROM plan_tasks WHERE id=?').get(Number(info.lastInsertRowid))));
}));

app.put('/api/plan/tasks/:id', wrap(async (req, res) => {
  const row = db.prepare('SELECT * FROM plan_tasks WHERE id=? AND user_id=?').get(Number(req.params.id), req.uid);
  if (!row) return res.status(404).json({ error: '任务不存在' });
  const b = req.body || {};
  const done = b.done !== undefined ? (b.done ? 1 : 0) : row.done;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : row.date;
  const title = b.title !== undefined ? (String(b.title).trim().slice(0, 100) || row.title) : row.title;
  const minutes = b.minutes !== undefined ? Math.min(240, Math.max(5, Number(b.minutes) || row.minutes)) : row.minutes;
  const note = b.note !== undefined ? String(b.note).slice(0, 300) : row.note;
  const priority = b.priority !== undefined ? Math.min(3, Math.max(1, Number(b.priority) || row.priority)) : row.priority;
  db.prepare('UPDATE plan_tasks SET date=?, title=?, note=?, minutes=?, priority=?, done=?, completed_at=? WHERE id=? AND user_id=?')
    .run(date, title, note, minutes, priority, done, done ? (row.completed_at || new Date().toISOString()) : null, row.id, req.uid);
  res.json(planTaskView(db.prepare('SELECT * FROM plan_tasks WHERE id=?').get(row.id)));
}));

app.delete('/api/plan/tasks/:id', wrap(async (req, res) => {
  db.prepare('DELETE FROM plan_tasks WHERE id=? AND user_id=?').run(Number(req.params.id), req.uid);
  res.json({ ok: true });
}));

app.post('/api/plan/generate', wrap(async (req, res) => {
  const { mode = 'template', days: rawDays, startDate: rawStart, replace = false } = req.body || {};
  const today = dateStr();
  const start = /^\d{4}-\d{2}-\d{2}$/.test(rawStart || '') ? rawStart : today;
  const days = Math.min(14, Math.max(1, Number(rawDays) || 7));
  const end = shiftDate(start, days - 1);
  if (replace) db.prepare("DELETE FROM plan_tasks WHERE user_id=? AND date >= ? AND date <= ? AND source IN ('template','ai')").run(req.uid, start, end);
  let created = 0;
  if (mode === 'template') {
    const queue = getLearnQueue(days, req.uid);
    for (let i = 0; i < days; i++) {
      const date = shiftDate(start, i);
      const kp = queue.length ? queue[i % queue.length] : null;
      const defs = [
        { title: kp ? `核心精学：${kp.name}` : '核心精学：复习薄弱知识点', type: 'learn', kpId: kp?.id || null, minutes: 15, targetCount: 1, priority: 3, note: '先看「通俗教程 + 示意图」，再读系统讲义，最后完成入门三题' },
        { title: '间隔复习', type: 'review', kpId: null, minutes: 8, targetCount: 1, priority: 2, note: '清掉今天到期的错题与知识点，再开始新内容' },
        { title: kp ? `变式闯关：${kp.name} 5 题` : '变式闯关 5 题', type: 'practice', kpId: kp?.id || null, minutes: 12, targetCount: 5, priority: 2, note: '做完立刻看解析，错题自动进入错题本' },
        { title: '每日真题 1 道', type: 'daily', kpId: null, minutes: 6, targetCount: 1, priority: 1, note: '感受本省高考卷命题角度，选做一道客观题' },
      ];
      if (i === days - 1) defs.push({ title: '全真模拟：一套高考卷', type: 'exam', kpId: null, minutes: 120, targetCount: 1, priority: 3, note: '限时 120 分钟，交卷后看得分位诊断' });
      for (const d of defs) {
        const dup = db.prepare("SELECT id FROM plan_tasks WHERE user_id=? AND date=? AND title=? AND source='template'").get(req.uid, date, d.title);
        if (dup) continue;
        insertPlanTask(req.uid, { date, ...d, source: 'template' });
        created++;
      }
    }
    return res.json({ mode, created, start, end });
  }
  const stats = getStats(req.uid, req.region);
  const queue = getLearnQueue(Math.min(days, 7), req.uid).map((k) => ({ id: k.id, name: k.name, grade: k.grade, difficulty: k.difficulty }));
  const regionLabel = regionPaperTitle(req.region);
  const obj = await llmJson(promptTaskPlan(stats, queue, days, start, regionLabel), { maxTokens: 2400, temperature: 0.5 });
  const tasks = Array.isArray(obj.tasks) ? obj.tasks : [];
  for (const t of tasks.slice(0, days * 3)) {
    if (!t || !t.title) continue;
    let date = /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? t.date : start;
    if (date < start || date > end) date = start;
    insertPlanTask(req.uid, {
      date, title: String(t.title).slice(0, 60), note: String(t.note || '').slice(0, 200), type: PLAN_TYPES.has(t.type) ? t.type : 'custom',
      kpId: KP_MAP.has(t.kpId) ? t.kpId : null, minutes: Math.min(120, Math.max(5, Number(t.minutes) || 15)),
      targetCount: Math.min(50, Math.max(1, Number(t.targetCount) || 1)), priority: Math.min(3, Math.max(1, Number(t.priority) || 2)), source: 'ai',
    });
    created++;
  }
  markAiUsed(req.uid); checkAchievements(req.uid, req.region);
  res.json({ mode: 'ai', created, start, end });
}));

// ---------- 番茄钟 & 陪学宠物（按用户隔离） ----------
const PET_STAGES = [
  { minXp: 0, id: 'sprout', name: '萌芽小π', emoji: '🌱', desc: '刚破土的小芽，专注一次就长高一点' },
  { minXp: 100, id: 'bean', name: '元气团子', emoji: '🍡', desc: '圆滚滚的团子，已经会陪你一起刷题了' },
  { minXp: 260, id: 'scholar', name: '学霸小π', emoji: '🎓', desc: '戴上眼镜的小π，解题越来越溜' },
  { minXp: 500, id: 'master', name: '清北学神', emoji: '👑', desc: '披上学士袍的完全体，目标是清北！' },
];
const PET_LINES = {
  study: ['今天也一起加油吧，我会在旁边陪着你～', '番茄钟一响，我就给你鼓掌！', '别怕题难，我们先做最简单的那一步。', '你专注的时候，我也在认真长大哦。'],
  happy: ['刚才的专注好棒！我的能量又满啦～', '嘿嘿，又长大了一点点！', '休息一下眼睛，再出发～', '今天的你，比昨天更稳了。'],
};
function petView(userId) {
  db.prepare("INSERT OR IGNORE INTO pet(user_id,name,xp,total_sessions,total_minutes) VALUES(?,?,0,0,0)").run(userId, '小π');
  const row = db.prepare('SELECT * FROM pet WHERE user_id=?').get(userId);
  const xp = row?.xp || 0;
  const today = dateStr();
  const dayStart = new Date(`${today}T00:00:00`).toISOString();
  const dayEnd = new Date(new Date(`${today}T00:00:00`).getTime() + 86400000).toISOString();
  const todayAgg = db.prepare("SELECT COUNT(*) c, COALESCE(SUM(minutes),0) m FROM focus_sessions WHERE user_id=? AND mode='focus' AND created_at >= ? AND created_at < ?").get(userId, dayStart, dayEnd);
  const kpAgg = db.prepare("SELECT kp_id, COALESCE(SUM(minutes),0) m FROM focus_sessions WHERE user_id=? AND mode='focus' AND kp_id IS NOT NULL AND created_at >= ? AND created_at < ? GROUP BY kp_id").all(userId, dayStart, dayEnd);
  let idx = 0;
  for (let i = 0; i < PET_STAGES.length; i++) if (xp >= PET_STAGES[i].minXp) idx = i;
  const stage = PET_STAGES[idx];
  const next = PET_STAGES[idx + 1] || null;
  const level = Math.floor(xp / 60) + 1;
  const mood = todayAgg.c > 0 ? 'happy' : 'study';
  const line = PET_LINES[mood][Math.floor(Math.random() * PET_LINES[mood].length)];
  return {
    name: row?.name || '小π', xp, level, stage: { ...stage, index: idx }, nextStage: next, xpToNext: next ? next.minXp - xp : 0,
    progress: next ? Math.min(1, Math.max(0, (xp - stage.minXp) / (next.minXp - stage.minXp))) : 1,
    totalSessions: row?.total_sessions || 0, totalMinutes: row?.total_minutes || 0, todaySessions: todayAgg.c, todayMinutes: todayAgg.m,
    mood, line, stages: PET_STAGES.map((s) => ({ id: s.id, name: s.name, emoji: s.emoji, minXp: s.minXp, desc: s.desc })),
    todayKpFocus: kpAgg.map((r) => ({ kpId: r.kp_id, name: KP_MAP.get(r.kp_id)?.name || r.kp_id, minutes: r.m })),
  };
}
app.get('/api/pet', wrap(async (req, res) => res.json(petView(req.uid))));
app.put('/api/pet', wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 10);
  if (!name) return res.status(400).json({ error: '名字不能为空' });
  petView(req.uid);
  db.prepare('UPDATE pet SET name=?, updated_at=? WHERE user_id=?').run(name, new Date().toISOString(), req.uid);
  res.json(petView(req.uid));
}));
app.post('/api/pet/focus', wrap(async (req, res) => {
  const minutes = Math.min(180, Math.max(1, Math.round(Number(req.body?.minutes) || 25)));
  const mode = ['focus', 'short', 'long'].includes(req.body?.mode) ? req.body.mode : 'focus';
  const now = new Date().toISOString();
  let kpId = null;
  const rawKp = req.body?.kpId;
  if (rawKp && KP_MAP.has(rawKp) && !excludedKpsFor(req.region).includes(rawKp)) kpId = rawKp;
  petView(req.uid);
  db.prepare('INSERT INTO focus_sessions(user_id,minutes,mode,created_at,kp_id) VALUES(?,?,?,?,?)').run(req.uid, minutes, mode, now, kpId);
  const before = petView(req.uid);
  let gained = 0;
  if (mode === 'focus') {
    gained = minutes;
    db.prepare('UPDATE pet SET xp=xp+?, total_sessions=total_sessions+1, total_minutes=total_minutes+?, last_focus_date=?, updated_at=? WHERE user_id=?').run(gained, minutes, dateStr(), now, req.uid);
  }
  const after = petView(req.uid);
  const levelUp = after.level > before.level;
  const stageUp = after.stage.index > before.stage.index;
  const kpName = kpId ? (KP_MAP.get(kpId)?.name || kpId) : '';
  const baseMsg = stageUp ? `进化啦！${after.name}变成了「${after.stage.name}」` : levelUp ? `升级啦！${after.name}现在是 Lv.${after.level}` : mode === 'focus' ? `专注 ${minutes} 分钟完成，${after.name} +${gained} 成长值` : '休息也是学习的一部分';
  res.json({
    pet: after, gained, levelUp, stageUp, kpId, kpName,
    message: mode === 'focus' && kpId ? `专注 ${minutes} 分钟已记入「${kpName}」 · ${baseMsg}` : baseMsg,
  });
}));

// ---------- 管理员/维护 ----------
app.post('/api/admin/reimport', wrap(async (req, res) => {
  const r = importCorpus(); const l = importLessonsSeed(); const t = importTutorialsSeed();
  res.json({ import: r, lessonsImported: l, tutorialsImported: t, bank: getBankCounts() });
}));

app.use('/diagrams', express.static(DIAGRAM_DIR, { maxAge: 0, etag: true }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '1d' }));
// 内置更新源（离线/内网更新包目录；也可在 data/update-config.json 配置远程 HTTPS 清单）
app.use('/updates', express.static(path.join(ROOT, 'data', 'updates'), { maxAge: 0, etag: true }));

// ---------- 静态资源（生产构建） ----------
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/diagrams/') || req.path.startsWith('/updates/')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('[server error]', err.message);
  if (!res.headersSent) res.status(500).json({ error: err.message || '服务器内部错误' });
});

// 内容种子后台刷新
setInterval(() => {
  try {
    const r = importCorpus();
    if (!r.skipped) console.log('[refresh] 题库更新:', JSON.stringify(r));
    const l = importLessonsSeed();
    if (l) console.log('[refresh] 新增讲义:', l);
    const t = importTutorialsSeed();
    if (t) console.log('[refresh] 新增通俗教程:', t);
  } catch (e) { /* 静默重试 */ }
}, 20000);

const PORT = Number(process.env.PORT) || 8787;
app.listen(PORT, '127.0.0.1', () => {
  console.log(`[server] 百日逆袭·高考数学 v${getAppVersion()} 已启动: http://127.0.0.1:${PORT}`);
});
