// 数据层：SQLite 建表与迁移、多用户与鉴权、用户偏好、区域得分位、内容种子导入
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const DIAGRAM_DIR = path.join(DATA_DIR, 'diagrams');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'app.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

export const KG = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'knowledge-graph.json'), 'utf8'));
export const KP_MAP = new Map(KG.kps.map((k) => [k.id, k]));
export const KP_ORDER = new Map(KG.kps.map((k, i) => [k.id, i]));

// ---------- 区域（试卷）配置 ----------
export const REGION_META = KG.regionMeta || {
  beijing: { label: '北京卷', full: '北京卷（自主命题）', totalScore: 150, structure: '10 单选×4 + 5 填空×5 + 6 解答' },
  guizhou: { label: '贵州卷', full: '贵州卷（新课标Ⅱ卷）', totalScore: 150, structure: '8 单选×5 + 3 多选×6 + 3 填空×5 + 5 解答' },
  xkb1: { label: '新课标Ⅰ卷', full: '新课标Ⅰ卷（全国一卷）', totalScore: 150, structure: '8 单选×5 + 3 多选×6 + 3 填空×5 + 5 解答' },
  tianjin: { label: '天津卷', full: '天津卷（自主命题）', totalScore: 150, structure: '9 单选×5 + 6 填空×5 + 5 解答（14/15/15/15/16）' },
  shanghai: { label: '上海卷', full: '上海卷（自主命题）', totalScore: 150, structure: '12 填空（54）+ 4 单选（18）+ 5 解答（78）' },
};
export const REGIONS = ['beijing', 'guizhou', 'xkb1', 'tianjin', 'shanghai'];
// 新高考省份 → 实际试卷：山东（2020 起）、江苏（2021 起）、浙江（2023 起）数学均使用新课标Ⅰ卷，不存在独立的“山东卷/浙江卷/江苏卷”
export const PROVINCE_LABELS = { shandong: '山东', zhejiang: '浙江', jiangsu: '江苏' };
export function normalizeRegion(r) { return REGIONS.includes(r) ? r : 'beijing'; }
export function regionMeta(region) {
  const reg = normalizeRegion(region);
  return REGION_META[reg] || { label: reg === 'guizhou' ? '贵州卷' : reg === 'xkb1' ? '新课标Ⅰ卷' : reg === 'tianjin' ? '天津卷' : reg === 'shanghai' ? '上海卷' : '北京卷', full: reg, totalScore: 150, structure: '' };
}
export function regionPaperTitle(region) {
  const reg = normalizeRegion(region);
  return reg === 'guizhou' ? '贵州卷（新课标Ⅱ卷）' : reg === 'xkb1' ? '新课标Ⅰ卷' : reg === 'tianjin' ? '天津卷' : reg === 'shanghai' ? '上海卷' : '北京卷';
}
export function getSlots(region) {
  const reg = normalizeRegion(region);
  if (reg === 'guizhou') return KG.guizhouSlots || [];
  if (reg === 'xkb1') return KG.xkb1Slots || [];
  if (reg === 'tianjin') return KG.tianjinSlots || [];
  if (reg === 'shanghai') return KG.shanghaiSlots || [];
  return KG.slots;
}
export function getSlotMap(region) { return new Map(getSlots(region).map((s) => [s.id, s])); }
export const SLOT_MAP = getSlotMap('beijing'); // 兼容旧引用（北京卷）
export const ALL_SLOT_IDS = new Set([
  ...KG.slots.map((s) => s.id), ...(KG.guizhouSlots || []).map((s) => s.id), ...(KG.xkb1Slots || []).map((s) => s.id),
  ...(KG.tianjinSlots || []).map((s) => s.id), ...(KG.shanghaiSlots || []).map((s) => s.id),
]);

// 地区专属知识点：kp-exam-strategy 的题号区间、分值结构与配套练习都按北京卷命制，
// 贵州卷（新课标Ⅱ卷）题号/题型不同，因此对贵州卷账号隐藏该知识点及其练习，避免混入北京卷内容。
// 新课标Ⅰ卷与新高考 19 题结构一致，但该知识点内容为北京卷专属，同样隐藏（非北京地区统一隐藏）。
export const BEIJING_ONLY_KPS = ['kp-exam-strategy'];
export function excludedKpsFor(region) { return normalizeRegion(region) !== 'beijing' ? BEIJING_ONLY_KPS : []; }
export function kpsForRegion(region) {
  const ex = excludedKpsFor(region);
  return ex.length ? KG.kps.filter((k) => !ex.includes(k.id)) : KG.kps;
}

// ---------- 设置：系统授权/全局设置与用户偏好 ----------
// 注意：不再在源码中内置任何大模型 API Key；AI Key 仅由系统注册码解密得到
export const DEFAULT_SETTINGS = {
  llm_provider: 'deepseek',
  llm_base_url: 'https://api.deepseek.com',
  llm_model: 'deepseek-chat',
  llm_api_key: '',
};
export const USER_DEFAULTS = {
  user_name: '同学',
  exam_date: '2027-06-07',
  daily_minutes: '35',
  target_score: '135',
  region: 'beijing',
};
export const DEFAULT_USER = { username: 'student', password: '123456', displayName: '同学' };

export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}
export function getAllSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare('SELECT key,value FROM settings').all()) out[row.key] = row.value;
  return out;
}
export function getUserPrefs(userId) {
  const out = { ...USER_DEFAULTS };
  for (const row of db.prepare('SELECT key,value FROM user_prefs WHERE user_id=?').all(userId)) out[row.key] = row.value;
  out.region = normalizeRegion(out.region);
  return out;
}
export function getUserPref(userId, key) { return getUserPrefs(userId)[key]; }
export function setUserPref(userId, key, value) {
  db.prepare('INSERT INTO user_prefs(user_id,key,value) VALUES(?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value').run(userId, key, String(value));
}

// ---------- 密码与登录令牌 ----------
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}
export function createUser({ username, password, region = 'beijing', displayName = '', province = '' }) {
  const uname = String(username || '').trim().toLowerCase();
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(uname)) throw new Error('用户名需为 2–20 位字母、数字、下划线或中文');
  if (String(password || '').length < 6) throw new Error('密码至少 6 位');
  const exists = db.prepare('SELECT id FROM users WHERE username=?').get(uname);
  if (exists) throw new Error('用户名已存在，换一个试试');
  const reg = normalizeRegion(region);
  if (province && region !== 'xkb1') throw new Error('山东/浙江/江苏数学同用新课标Ⅰ卷，请选择新课标Ⅰ卷并填写省份');
  if (province && !PROVINCE_LABELS[province]) throw new Error('省份仅支持 shandong / zhejiang / jiangsu');
  const prov = province || '';
  const salt = crypto.randomBytes(12).toString('hex');
  const now = new Date().toISOString();
  const info = db.prepare('INSERT INTO users(username,display_name,password_hash,region,created_at) VALUES(?,?,?,?,?)')
    .run(uname, String(displayName || uname).slice(0, 20), `${salt}:${hashPassword(password, salt)}`, reg, now);
  const id = Number(info.lastInsertRowid);
  const prefs = { ...USER_DEFAULTS, user_name: String(displayName || username).slice(0, 20), region: reg, ...(prov ? { province: prov } : {}) };
  for (const [k, v] of Object.entries(prefs)) setUserPref(id, k, v);
  db.prepare("INSERT OR IGNORE INTO pet(user_id,name,xp,total_sessions,total_minutes) VALUES(?,?,0,0,0)").run(id, '小π');
  return getUserById(id);
}
export function verifyUser(username, password) {
  const uname = String(username || '').trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE username=?').get(uname);
  if (!row) return null;
  const [salt, hash] = String(row.password_hash || '').split(':');
  if (!salt || !hash) return null;
  const test = hashPassword(password, salt);
  const a = Buffer.from(test, 'hex'); const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  db.prepare('UPDATE users SET last_login_at=? WHERE id=?').run(new Date().toISOString(), row.id);
  return row;
}
export function getUserById(id) {
  const row = db.prepare('SELECT id, username, display_name, region, created_at, last_login_at FROM users WHERE id=?').get(Number(id));
  if (!row) return null;
  const prefs = getUserPrefs(row.id);
  return { id: row.id, username: row.username, displayName: row.display_name || row.username, region: normalizeRegion(prefs.region || row.region), createdAt: row.created_at, lastLoginAt: row.last_login_at, prefs };
}
export function publicUser(user) {
  if (!user) return null;
  const province = user.prefs?.province || '';
  return { id: user.id, username: user.username, displayName: user.displayName, region: user.region, province, prefs: { user_name: user.prefs.user_name, exam_date: user.prefs.exam_date, daily_minutes: user.prefs.daily_minutes, target_score: user.prefs.target_score, region: user.prefs.region, province } };
}
export function createToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('INSERT INTO auth_tokens(token,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(token, userId, new Date(now).toISOString(), new Date(now + 30 * 86400000).toISOString());
  return token;
}
export function getUserIdByToken(token) {
  if (!token) return null;
  const row = db.prepare('SELECT user_id, expires_at FROM auth_tokens WHERE token=?').get(token);
  if (!row) return null;
  if (row.expires_at && row.expires_at < new Date().toISOString()) { db.prepare('DELETE FROM auth_tokens WHERE token=?').run(token); return null; }
  return row.user_id;
}
export function deleteToken(token) { if (token) db.prepare('DELETE FROM auth_tokens WHERE token=?').run(token); }
export function changePassword(userId, oldPassword, newPassword) {
  const row = db.prepare('SELECT * FROM users WHERE id=?').get(userId);
  if (!row) throw new Error('用户不存在');
  const [salt, hash] = String(row.password_hash || '').split(':');
  const a = Buffer.from(hashPassword(oldPassword, salt), 'hex'); const b = Buffer.from(hash || '', 'hex');
  if (!a.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('原密码不正确');
  if (String(newPassword || '').length < 6) throw new Error('新密码至少 6 位');
  const ns = crypto.randomBytes(12).toString('hex');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(`${ns}:${hashPassword(newPassword, ns)}`, userId);
  db.prepare('DELETE FROM auth_tokens WHERE user_id=?').run(userId);
}

// ---------- 建表与旧库迁移 ----------
const TABLES_DDL = {
  users: `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, display_name TEXT DEFAULT '', password_hash TEXT NOT NULL, region TEXT DEFAULT 'beijing', created_at TEXT, last_login_at TEXT)`,
  user_prefs: `CREATE TABLE IF NOT EXISTS user_prefs (user_id INTEGER NOT NULL, key TEXT NOT NULL, value TEXT, PRIMARY KEY(user_id, key))`,
  auth_tokens: `CREATE TABLE IF NOT EXISTS auth_tokens (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT, expires_at TEXT)`,
  settings: `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  meta: `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`,
  lessons: `CREATE TABLE IF NOT EXISTS lessons (kp_id TEXT PRIMARY KEY, content TEXT, source TEXT, updated_at TEXT)`,
  tutorials: `CREATE TABLE IF NOT EXISTS tutorials (kp_id TEXT PRIMARY KEY, content TEXT, source TEXT, updated_at TEXT)`,
  questions: `CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY, region TEXT DEFAULT 'common', year INTEGER, source TEXT, source_type TEXT, source_url TEXT,
    no INTEGER, type TEXT, score REAL, difficulty INTEGER, kp_ids TEXT, slot TEXT,
    stem TEXT, options TEXT, answer TEXT, explanation TEXT, figure_note TEXT,
    answer_source TEXT, created_at TEXT)`,
  attempts: `CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL DEFAULT 1, question_id TEXT, kp_ids TEXT, slot TEXT,
    is_correct INTEGER, user_answer TEXT, time_ms INTEGER, mode TEXT, self_judged INTEGER, created_at TEXT,
    error_tag TEXT DEFAULT '', earned REAL)`,
  mastery: `CREATE TABLE IF NOT EXISTS mastery (
    user_id INTEGER NOT NULL DEFAULT 1, kp_id TEXT NOT NULL, p REAL DEFAULT 0.1, attempts INTEGER DEFAULT 0, correct INTEGER DEFAULT 0,
    streak INTEGER DEFAULT 0, sealed INTEGER DEFAULT 0, last_at TEXT, due_at TEXT, interval_days REAL DEFAULT 1, ease REAL DEFAULT 2.3,
    PRIMARY KEY(user_id, kp_id))`,
  review_items: `CREATE TABLE IF NOT EXISTS review_items (
    user_id INTEGER NOT NULL DEFAULT 1, question_id TEXT NOT NULL, wrong_count INTEGER DEFAULT 1, due_at TEXT, interval_days REAL DEFAULT 1,
    ease REAL DEFAULT 2.3, last_result INTEGER DEFAULT 0, last_at TEXT, PRIMARY KEY(user_id, question_id))`,
  daily: `CREATE TABLE IF NOT EXISTS daily (
    user_id INTEGER NOT NULL DEFAULT 1, date TEXT NOT NULL, xp INTEGER DEFAULT 0, questions INTEGER DEFAULT 0, correct INTEGER DEFAULT 0, seconds INTEGER DEFAULT 0,
    PRIMARY KEY(user_id, date))`,
  achievements: `CREATE TABLE IF NOT EXISTS achievements (
    user_id INTEGER NOT NULL DEFAULT 1, id TEXT NOT NULL, unlocked_at TEXT, PRIMARY KEY(user_id, id))`,
  exams: `CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL DEFAULT 1, title TEXT, year INTEGER, score REAL, total REAL, detail TEXT, created_at TEXT)`,
  videos: `CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL DEFAULT 1, title TEXT, filename TEXT, kp_id TEXT, transcript TEXT,
    analysis TEXT, status TEXT DEFAULT 'uploaded', created_at TEXT)`,
  chat_messages: `CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL DEFAULT 1, role TEXT, content TEXT, created_at TEXT)`,
  plan_tasks: `CREATE TABLE IF NOT EXISTS plan_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL DEFAULT 1, date TEXT NOT NULL, title TEXT NOT NULL, note TEXT DEFAULT '',
    type TEXT DEFAULT 'custom', kp_id TEXT, target_count INTEGER DEFAULT 1, minutes INTEGER DEFAULT 15,
    priority INTEGER DEFAULT 2, done INTEGER DEFAULT 0, source TEXT DEFAULT 'manual', created_at TEXT, completed_at TEXT)`,
  pet: `CREATE TABLE IF NOT EXISTS pet (
    user_id INTEGER PRIMARY KEY, name TEXT DEFAULT '小π', xp INTEGER DEFAULT 0,
    total_sessions INTEGER DEFAULT 0, total_minutes INTEGER DEFAULT 0, last_focus_date TEXT, updated_at TEXT)`,
  focus_sessions: `CREATE TABLE IF NOT EXISTS focus_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL DEFAULT 1, minutes INTEGER, mode TEXT DEFAULT 'focus', created_at TEXT, kp_id TEXT)`,
  score_snapshots: `CREATE TABLE IF NOT EXISTS score_snapshots (
    user_id INTEGER NOT NULL DEFAULT 1, date TEXT NOT NULL, region TEXT, estimated REAL, slots_json TEXT, created_at TEXT,
    PRIMARY KEY(user_id, date))`,
  share_links: `CREATE TABLE IF NOT EXISTS share_links (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT)`,
  streak_state: `CREATE TABLE IF NOT EXISTS streak_state (
    user_id INTEGER PRIMARY KEY, shields INTEGER DEFAULT 0, week_key TEXT, repaired_json TEXT DEFAULT '[]', updated_at TEXT)`,
  flashcard_reviews: `CREATE TABLE IF NOT EXISTS flashcard_reviews (
    user_id INTEGER NOT NULL, card_id TEXT NOT NULL, due_date TEXT, interval_days REAL DEFAULT 0, ease REAL DEFAULT 2.3,
    repetitions INTEGER DEFAULT 0, last_known INTEGER, last_at TEXT, PRIMARY KEY(user_id, card_id))`,
  quick_quizzes: `CREATE TABLE IF NOT EXISTS quick_quizzes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, score REAL, total REAL, detail TEXT, created_at TEXT)`,
  campaign_badges: `CREATE TABLE IF NOT EXISTS campaign_badges (
    user_id INTEGER NOT NULL, badge_id TEXT NOT NULL, unlocked_at TEXT, PRIMARY KEY(user_id, badge_id))`,
};
// 这些表旧版主键不含 user_id，需要“重建 + 数据归入 user 1”
const REBUILD_TABLES = ['mastery', 'review_items', 'daily', 'achievements', 'pet'];
// 这些表只需 ALTER 增加 user_id 列
const ADD_COLUMN_TABLES = ['attempts', 'exams', 'plan_tasks', 'focus_sessions', 'videos', 'chat_messages'];
const LEGACY_COPY = {
  mastery: ['kp_id', 'p', 'attempts', 'correct', 'streak', 'sealed', 'last_at', 'due_at', 'interval_days', 'ease'],
  review_items: ['question_id', 'wrong_count', 'due_at', 'interval_days', 'ease', 'last_result', 'last_at'],
  daily: ['date', 'xp', 'questions', 'correct', 'seconds'],
  achievements: ['id', 'unlocked_at'],
  pet: ['id', 'name', 'xp', 'total_sessions', 'total_minutes', 'last_focus_date', 'updated_at'],
};

function tableExists(name) {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name);
}
function hasColumn(table, col) {
  try { return db.prepare(`PRAGMA table_info(${table})`).all().some((r) => r.name === col); } catch { return false; }
}
function columnList(table) {
  try { return db.prepare(`PRAGMA table_info(${table})`).all().map((r) => r.name); } catch { return []; }
}

export function initSchema() {
  // 1) 旧版单用户库迁移（v1.1 → v1.2）
  if (tableExists('questions') && !hasColumn('questions', 'region')) {
    db.exec("ALTER TABLE questions ADD COLUMN region TEXT DEFAULT 'common'");
  }
  for (const t of ADD_COLUMN_TABLES) {
    if (tableExists(t) && !hasColumn(t, 'user_id')) db.exec(`ALTER TABLE ${t} ADD COLUMN user_id INTEGER DEFAULT 1`);
  }
  for (const t of REBUILD_TABLES) {
    if (tableExists(t) && !hasColumn(t, 'user_id')) {
      const cols = LEGACY_COPY[t].filter((c) => columnList(t).includes(c));
      const oldName = `${t}__old`;
      db.exec(`ALTER TABLE ${t} RENAME TO ${oldName}`);
      db.exec(TABLES_DDL[t]);
      if (t === 'pet') {
        // 旧 pet 表用 id=1，迁移为 user_id=1
        const copyCols = ['name', 'xp', 'total_sessions', 'total_minutes', 'last_focus_date', 'updated_at'].filter((c) => cols.includes(c));
        db.exec(`INSERT INTO pet(user_id, ${copyCols.join(', ')}) SELECT 1, ${copyCols.join(', ')} FROM ${oldName} LIMIT 1`);
      } else if (cols.length) {
        db.exec(`INSERT INTO ${t}(user_id, ${cols.join(', ')}) SELECT 1, ${cols.join(', ')} FROM ${oldName}`);
      }
      db.exec(`DROP TABLE ${oldName}`);
    }
  }

  // 2) 建表（新库或补建）
  for (const ddl of Object.values(TABLES_DDL)) db.exec(ddl);
  // 增量列（v1.3：错因标签、自评得分、番茄钟关联知识点）
  if (tableExists('attempts')) {
    if (!hasColumn('attempts', 'error_tag')) db.exec("ALTER TABLE attempts ADD COLUMN error_tag TEXT DEFAULT ''");
    if (!hasColumn('attempts', 'earned')) db.exec('ALTER TABLE attempts ADD COLUMN earned REAL');
  }
  if (tableExists('focus_sessions') && !hasColumn('focus_sessions', 'kp_id')) db.exec('ALTER TABLE focus_sessions ADD COLUMN kp_id TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_attempts_user_created ON attempts(user_id, created_at)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_attempts_q ON attempts(question_id)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_plan_user_date ON plan_tasks(user_id, date)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_focus_user_created ON focus_sessions(user_id, created_at)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_quick_user ON quick_quizzes(user_id, created_at)');
  // 旧库中 questions 的 region 默认值：把 bj 前缀视为 beijing
  if (hasColumn('questions', 'region')) {
    try { db.exec("UPDATE questions SET region='beijing' WHERE region='common' AND id LIKE 'bj%'"); } catch { /* ignore */ }
  }

  // 3) 全局设置与默认用户
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (!db.prepare('SELECT value FROM settings WHERE key=?').get(k)) db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(k, v);
  }
  const userCount = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  if (userCount === 0) {
    try {
      createUser({ username: DEFAULT_USER.username, password: DEFAULT_USER.password, region: 'beijing', displayName: DEFAULT_USER.displayName });
      console.log(`[init] 已创建默认本地账号：${DEFAULT_USER.username} / ${DEFAULT_USER.password}（请登录后在设置中修改密码）`);
    } catch (e) { console.error('[init] 创建默认账号失败:', e.message); }
  }
  for (const u of db.prepare('SELECT id FROM users').all()) {
    db.prepare("INSERT OR IGNORE INTO pet(user_id,name,xp,total_sessions,total_minutes) VALUES(?,?,0,0,0)").run(u.id, '小π');
  }
}

function parseMaybe(v) {
  if (v == null) return null;
  try { return JSON.parse(v); } catch { return v; }
}

export function rowToQuestion(r) {
  if (!r) return null;
  return {
    id: r.id, region: r.region || 'common', year: r.year, source: r.source, sourceType: r.source_type, sourceUrl: r.source_url,
    no: r.no, type: r.type, score: r.score, difficulty: r.difficulty,
    kpIds: parseMaybe(r.kp_ids) || [], slot: r.slot,
    stem: r.stem, options: parseMaybe(r.options) || null, answer: r.answer,
    explanation: r.explanation, figureNote: r.figure_note || '', answerSource: r.answer_source,
  };
}
export function publicQuestion(q) {
  const { answer, explanation, ...rest } = q;
  return rest;
}
export function getQuestion(id) {
  return rowToQuestion(db.prepare('SELECT * FROM questions WHERE id=?').get(id));
}

function upsertQuestion(q) {
  db.prepare(`INSERT INTO questions(id,region,year,source,source_type,source_url,no,type,score,difficulty,kp_ids,slot,stem,options,answer,explanation,figure_note,answer_source,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET region=excluded.region,year=excluded.year,source=excluded.source,source_type=excluded.source_type,source_url=excluded.source_url,
      no=excluded.no,type=excluded.type,score=excluded.score,difficulty=excluded.difficulty,kp_ids=excluded.kp_ids,slot=excluded.slot,
      stem=excluded.stem,options=excluded.options,answer=excluded.answer,explanation=excluded.explanation,figure_note=excluded.figure_note,answer_source=excluded.answer_source`)
    .run(q.id, q.region || 'common', q.year ?? null, q.source, q.sourceType, q.sourceUrl || '', q.no ?? null, q.type, q.score ?? 4, q.difficulty ?? 2,
      JSON.stringify(q.kpIds || []), q.slot || '', q.stem, q.options ? JSON.stringify(q.options) : null,
      q.answer || '', q.explanation || '', q.figureNote || '', q.answerSource || '', new Date().toISOString());
}

function slotFromQuestion(region, year, type, no) {
  if (region === 'guizhou' || region === 'xkb1') {
    const p = region === 'xkb1' ? 'x1' : 'gz';
    if (type === 'multi') return `${p}-multi`;
    if (type === 'choice' || type === 'single') return no <= 6 ? `${p}-single-basic` : `${p}-single-hard`;
    if (type === 'fill') return no <= 13 ? `${p}-fill-basic` : `${p}-fill-hard`;
    return `${p}-sol-${no}`;
  }
  if (region === 'tianjin') {
    if (type === 'choice' || type === 'single') return no <= 6 ? 'tj-choice-basic' : 'tj-choice-hard';
    if (type === 'fill') return no <= 12 ? 'tj-fill-basic' : 'tj-fill-hard';
    return `tj-sol-${no}`;
  }
  if (region === 'shanghai') {
    if (type === 'fill') return no <= 6 ? 'sh-fill-easy' : 'sh-fill-hard';
    if (type === 'choice' || type === 'multi' || type === 'single') return no <= 14 ? 'sh-choice-easy' : 'sh-choice-hard';
    return `sh-sol-${no}`;
  }
  if (type === 'choice') return no <= 7 ? 'choice-basic' : 'choice-hard';
  if (type === 'multi') return 'choice-hard';
  if (type === 'fill') return no <= 13 ? 'fill-basic' : 'fill-hard';
  if (year <= 2019) return { 15: 'trig', 16: 'solid', 17: 'prob-stat', 18: 'conic', 19: 'deriv', 20: 'new-def' }[no] || 'new-def';
  return { 16: 'trig', 17: 'prob-stat', 18: 'solid', 19: 'conic', 20: 'deriv', 21: 'new-def' }[no] || 'new-def';
}

export function importCorpus() {
  const sigParts = [];
  const corpusDir = path.join(DATA_DIR, 'corpus');
  const files = [];
  if (fs.existsSync(corpusDir)) {
    for (const f of fs.readdirSync(corpusDir).filter((f) => /^(beijing|guizhou|xkb1|tianjin|shanghai)-\d{4}\.json$/.test(f)).sort()) files.push(path.join(corpusDir, f));
  }
  const practiceFile = path.join(DATA_DIR, 'practice-seed.json');
  if (fs.existsSync(practiceFile)) files.push(practiceFile);
  for (const f of files) { const st = fs.statSync(f); sigParts.push(`${path.basename(f)}:${st.size}:${Math.floor(st.mtimeMs)}`); }
  const sig = crypto.createHash('md5').update(sigParts.join('|')).digest('hex');
  const prev = db.prepare('SELECT value FROM meta WHERE key=?').get('bank_sig')?.value;
  if (prev === sig) return { skipped: true };

  let real = 0, practice = 0;
  for (const f of files) {
    let json;
    try { json = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.error('[import] 跳过无法解析的文件', f, e.message); continue; }
    const fbase = path.basename(f);
    if (Array.isArray(json.questions) && json.year) {
      const region = ['guizhou', 'xkb1', 'tianjin', 'shanghai'].find((r) => json.region === r || fbase.startsWith(`${r}-`)) || 'beijing';
      const validSlot = new Set(getSlots(region).map((s) => s.id));
      for (const q of json.questions) {
        if (!q || !q.stem) continue;
        const type = ['choice', 'multi', 'fill', 'solution'].includes(q.type) ? q.type : (Array.isArray(q.options) && q.options.length ? 'choice' : 'fill');
        const kpIds = (q.kpIds || q.kp_ids || []).filter((k) => KP_MAP.has(k));
        const slot = validSlot.has(q.slot) ? q.slot : slotFromQuestion(region, json.year, type, Number(q.no) || 0);
        const regionTitle = regionPaperTitle(region);
        const label = `${json.year}年${regionTitle}数学·第${q.no}题${type === 'choice' ? '' : type === 'multi' ? '（多选）' : type === 'fill' ? '（填空）' : '（解答）'}`;
        const idPrefix = { beijing: 'bj', guizhou: 'gz', xkb1: 'x1', tianjin: 'tj', shanghai: 'sh' }[region];
        upsertQuestion({
          id: `${idPrefix}${json.year}-${String(q.no).padStart(2, '0')}`,
          region, year: json.year, source: label, sourceType: `${region}_gaokao`,
          sourceUrl: (json.sourceUrls || [])[0] || '', no: q.no, type, score: q.score, difficulty: q.difficulty,
          kpIds: kpIds.length ? kpIds : ['kp-methods'], slot,
          stem: q.stem, options: (type === 'choice' || type === 'multi') ? (q.options || []).slice(0, 4) : null,
          answer: q.answer, explanation: q.explanation || '（暂无解析，可在 AI 助教中请求分步讲解）',
          figureNote: q.figureNote || '', answerSource: json.answerSource || '',
        });
        real++;
      }
    } else {
      for (const [kpId, pack] of Object.entries(json)) {
        if (!KP_MAP.has(kpId) || !Array.isArray(pack.questions)) continue;
        pack.questions.forEach((q, i) => {
          if (!q || !q.stem) return;
          const type = ['choice', 'multi', 'fill', 'solution'].includes(q.type) ? q.type : 'fill';
          const kpSlots = (KG.kps.find((k) => k.id === kpId)?.slots) || ['choice-basic'];
          upsertQuestion({
            id: `pr-${kpId}-${i + 1}`, region: 'common', year: 0,
            source: `章节配套练习·${KP_MAP.get(kpId)?.name || kpId}·第${i + 1}题（AI 命制）`,
            sourceType: 'chapter_practice', sourceUrl: '', no: i + 1, type,
            score: type === 'choice' ? 4 : type === 'multi' ? 6 : type === 'fill' ? 5 : 10,
            difficulty: q.difficulty, kpIds: [kpId], slot: SLOT_MAP.has(q.slot) ? q.slot : kpSlots[0],
            stem: q.stem, options: (type === 'choice' || type === 'multi') ? (q.options || []).slice(0, 4) : null,
            answer: q.answer, explanation: q.explanation || '', figureNote: q.figureNote || '', answerSource: 'ai_generated',
          });
          practice++;
        });
      }
    }
  }
  db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('bank_sig', sig);
  return { skipped: false, real, practice };
}

export function importLessonsSeed() {
  const f = path.join(DATA_DIR, 'lessons-seed.json');
  if (!fs.existsSync(f)) return 0;
  let json;
  try { json = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return 0; }
  let n = 0;
  for (const [kpId, content] of Object.entries(json)) {
    if (!KP_MAP.has(kpId)) continue;
    if (db.prepare('SELECT kp_id FROM lessons WHERE kp_id=?').get(kpId)) continue;
    db.prepare('INSERT INTO lessons(kp_id,content,source,updated_at) VALUES(?,?,?,?)').run(kpId, JSON.stringify(content), 'seed', new Date().toISOString());
    n++;
  }
  return n;
}

export function importTutorialsSeed() {
  const f = path.join(DATA_DIR, 'tutorials-seed.json');
  if (!fs.existsSync(f)) return 0;
  let json;
  try { json = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return 0; }
  let n = 0;
  for (const [kpId, content] of Object.entries(json)) {
    if (!KP_MAP.has(kpId)) continue;
    const exists = db.prepare('SELECT kp_id FROM tutorials WHERE kp_id=?').get(kpId);
    if (exists) continue;
    db.prepare('INSERT INTO tutorials(kp_id,content,source,updated_at) VALUES(?,?,?,?)').run(kpId, JSON.stringify(content), 'seed', new Date().toISOString());
    n++;
  }
  return n;
}

export function getTutorial(kpId) {
  const row = db.prepare('SELECT content, source, updated_at FROM tutorials WHERE kp_id=?').get(kpId);
  if (!row) return null;
  try { return { ...JSON.parse(row.content), source: row.source, updatedAt: row.updated_at }; } catch { return null; }
}

export function getDiagramManifest() {
  const f = path.join(DIAGRAM_DIR, 'manifest.json');
  if (!fs.existsSync(f)) return {};
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; }
}

export function getBankCounts(region) {
  const row = db.prepare(`SELECT COUNT(*) AS total,
    SUM(CASE WHEN source_type='beijing_gaokao' THEN 1 ELSE 0 END) AS real,
    SUM(CASE WHEN source_type='guizhou_gaokao' THEN 1 ELSE 0 END) AS gz_real,
    SUM(CASE WHEN source_type='xkb1_gaokao' THEN 1 ELSE 0 END) AS x1_real,
    SUM(CASE WHEN source_type='tianjin_gaokao' THEN 1 ELSE 0 END) AS tj_real,
    SUM(CASE WHEN source_type='shanghai_gaokao' THEN 1 ELSE 0 END) AS sh_real,
    SUM(CASE WHEN source_type='chapter_practice' THEN 1 ELSE 0 END) AS practice,
    SUM(CASE WHEN source_type='ai_variant' THEN 1 ELSE 0 END) AS variant FROM questions`).get();
  const out = {
    total: row.total || 0, real: (row.real || 0) + (row.gz_real || 0) + (row.x1_real || 0) + (row.tj_real || 0) + (row.sh_real || 0),
    beijingReal: row.real || 0, guizhouReal: row.gz_real || 0, xkb1Real: row.x1_real || 0,
    tianjinReal: row.tj_real || 0, shanghaiReal: row.sh_real || 0,
    practice: row.practice || 0, variant: row.variant || 0,
  };
  const ex = region ? excludedKpsFor(region) : [];
  if (ex.length) {
    let hidden = 0;
    for (const k of ex) hidden += db.prepare('SELECT COUNT(*) c FROM questions WHERE kp_ids LIKE ?').get(`%"${k}"%`).c;
    out.total -= hidden; out.practice -= hidden;
  }
  return out;
}

// ---------- 地区化知识点考法（data/region-exam-seed.json） ----------
let _regionExam = null; let _regionExamMtime = 0;
export function getRegionExam(region, kpId) {
  const f = path.join(DATA_DIR, 'region-exam-seed.json');
  try {
    const st = fs.statSync(f);
    if (!_regionExam || st.mtimeMs !== _regionExamMtime) { _regionExam = JSON.parse(fs.readFileSync(f, 'utf8')); _regionExamMtime = st.mtimeMs; }
  } catch { return null; }
  return _regionExam?.[normalizeRegion(region)]?.[kpId] || null;
}

// ---------- 闪卡种子（data/flashcards-seed.json） ----------
let _flashcards = null; let _flashcardsMtime = 0;
export function getFlashcardDeck() {
  const f = path.join(DATA_DIR, 'flashcards-seed.json');
  try {
    const st = fs.statSync(f);
    if (!_flashcards || st.mtimeMs !== _flashcardsMtime) { _flashcards = JSON.parse(fs.readFileSync(f, 'utf8')); _flashcardsMtime = st.mtimeMs; }
  } catch { return []; }
  return Array.isArray(_flashcards?.cards) ? _flashcards.cards : [];
}
