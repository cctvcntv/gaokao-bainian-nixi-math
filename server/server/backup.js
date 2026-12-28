// 学习数据备份与恢复（仅当前用户的学习数据；不含密码、系统授权、API Key、题库内容）
import crypto from 'node:crypto';
import { db, getUserById, getUserPrefs, setUserPref } from './db.js';
import { getAppVersion } from './version.js';

export const BACKUP_KIND = 'bainian-nixi-learning-backup';
export const BACKUP_SCHEMA_VERSION = 1;

// 参与备份的用户数据表（不含 auth_tokens / users / settings / meta / 全局内容表）
// 列名与当前 SQLite 表结构一一对应；自增 id 不导出，导入时由 SQLite 重新分配。
export const BACKUP_TABLES = {
  pet: ['name', 'xp', 'total_sessions', 'total_minutes', 'last_focus_date', 'updated_at'],
  mastery: ['kp_id', 'p', 'attempts', 'correct', 'streak', 'sealed', 'last_at', 'due_at', 'interval_days', 'ease'],
  review_items: ['question_id', 'wrong_count', 'due_at', 'interval_days', 'ease', 'last_result', 'last_at'],
  attempts: ['question_id', 'kp_ids', 'slot', 'is_correct', 'user_answer', 'time_ms', 'mode', 'self_judged', 'created_at', 'error_tag', 'earned'],
  daily: ['date', 'xp', 'questions', 'correct', 'seconds'],
  achievements: ['id', 'unlocked_at'],
  exams: ['title', 'year', 'score', 'total', 'detail', 'created_at'],
  plan_tasks: ['date', 'title', 'note', 'type', 'kp_id', 'target_count', 'minutes', 'priority', 'done', 'source', 'created_at', 'completed_at'],
  focus_sessions: ['minutes', 'mode', 'created_at', 'kp_id'],
  chat_messages: ['role', 'content', 'created_at'],
  videos: ['title', 'filename', 'kp_id', 'transcript', 'analysis', 'status', 'created_at'],
  score_snapshots: ['date', 'region', 'estimated', 'slots_json', 'created_at'],
  share_links: ['token', 'created_at'],
  streak_state: ['shields', 'week_key', 'repaired_json', 'updated_at'],
  flashcard_reviews: ['card_id', 'due_date', 'interval_days', 'ease', 'repetitions', 'last_known', 'last_at'],
  quick_quizzes: ['score', 'total', 'detail', 'created_at'],
  campaign_badges: ['badge_id', 'unlocked_at'],
  bridge_progress: ['module_id', 'completed', 'quiz_score', 'quiz_total', 'updated_at'],
};

const PREF_KEYS = ['user_name', 'exam_date', 'daily_minutes', 'target_score'];
const MAX_ROWS_PER_TABLE = 200000;
const MAX_ROWS_TOTAL = 500000;
const MAX_STRING_LEN = 4 * 1024 * 1024;

function bad(message) {
  const e = new Error(message);
  e.status = 400;
  return e;
}

function rowForExport(table, row) {
  const out = {};
  for (const col of BACKUP_TABLES[table]) out[col] = row[col] === undefined ? null : row[col];
  return out;
}

function countRows(uid) {
  const counts = {};
  for (const table of Object.keys(BACKUP_TABLES)) {
    counts[table] = db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE user_id=?`).get(uid).c;
  }
  return counts;
}

/** 当前用户数据概况（供备份页面展示） */
export function getBackupSummary(uid) {
  const user = getUserById(uid);
  if (!user) return null;
  const prefs = getUserPrefs(uid);
  const counts = countRows(uid);
  const totalAttempts = counts.attempts;
  const correct = db.prepare('SELECT COUNT(*) AS c FROM attempts WHERE user_id=? AND is_correct=1').get(uid).c;
  return {
    appVersion: getAppVersion(),
    schemaVersion: BACKUP_SCHEMA_VERSION,
    account: {
      username: user.username,
      displayName: user.displayName,
      region: user.region,
      regionLabel: prefs.region,
      province: prefs.province || '',
    },
    counts,
    stats: {
      totalAttempts,
      correctAttempts: correct,
      accuracy: totalAttempts ? correct / totalAttempts : 0,
      wrongQuestions: counts.review_items,
      masteredKnowledge: counts.mastery,
      planTasks: counts.plan_tasks,
      exams: counts.exams,
      focusSessions: counts.focus_sessions,
      flashcards: counts.flashcard_reviews,
      videos: counts.videos,
    },
  };
}

/** 导出当前用户学习数据（用于重装系统后恢复） */
export function exportUserData(uid) {
  const user = getUserById(uid);
  if (!user) throw bad('用户不存在');
  const prefs = getUserPrefs(uid);
  const tables = {};
  for (const [table, cols] of Object.entries(BACKUP_TABLES)) {
    const rows = db.prepare(`SELECT ${cols.join(',')} FROM ${table} WHERE user_id=? ORDER BY rowid`).all(uid);
    tables[table] = rows.map((r) => rowForExport(table, r));
  }
  const aiUsed = db.prepare('SELECT value FROM meta WHERE key=?').get(`ai_used_${uid}`);
  const summary = getBackupSummary(uid);
  return {
    kind: BACKUP_KIND,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: getAppVersion(),
    exportedAt: new Date().toISOString(),
    account: {
      username: user.username,
      displayName: user.displayName,
      region: user.region,
      province: prefs.province || '',
    },
    summary: summary ? summary.stats : {},
    data: {
      prefs: {
        user_name: prefs.user_name,
        exam_date: prefs.exam_date,
        daily_minutes: prefs.daily_minutes,
        target_score: prefs.target_score,
      },
      aiUsed: !!(aiUsed && aiUsed.value),
      tables,
    },
  };
}

function normalizeValue(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') return v.length > MAX_STRING_LEN ? v.slice(0, MAX_STRING_LEN) : v;
  const s = JSON.stringify(v);
  return s.length > MAX_STRING_LEN ? s.slice(0, MAX_STRING_LEN) : s;
}

function validDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }

/** 校验并恢复备份到当前账号（覆盖当前账号学习数据，不改变账号身份/地区/密码，不影响其他账号与题库） */
export function importUserData(uid, backup) {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) throw bad('备份文件格式无效，请选择本系统导出的 .json 备份文件');
  if (backup.kind !== BACKUP_KIND) throw bad('备份文件类型不匹配：不是「百日逆袭·学习数据备份」文件');
  if (backup.schemaVersion !== BACKUP_SCHEMA_VERSION) throw bad(`不支持的备份版本（需要 schemaVersion=${BACKUP_SCHEMA_VERSION}，实际为 ${backup.schemaVersion}）`);
  const user = getUserById(uid);
  if (!user) throw bad('用户不存在');
  const backupRegion = backup.account && backup.account.region;
  if (!backupRegion || backupRegion !== user.region) {
    throw bad('备份的地区与当前账号试卷地区不一致，无法导入：请在相同试卷地区的账号中恢复（当前账号注册后不可改区）');
  }
  const data = backup.data;
  if (!data || typeof data !== 'object' || !data.tables || typeof data.tables !== 'object') throw bad('备份文件缺少 data.tables 数据');

  // 先完成全部结构校验与行数限制，再开启事务
  let totalRows = 0;
  for (const table of Object.keys(BACKUP_TABLES)) {
    const rows = data.tables[table] === undefined ? [] : data.tables[table];
    if (!Array.isArray(rows)) throw bad(`备份数据表 ${table} 格式无效（应为数组）`);
    if (rows.length > MAX_ROWS_PER_TABLE) throw bad(`备份数据表 ${table} 行数超过限制`);
    totalRows += rows.length;
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i] || typeof rows[i] !== 'object' || Array.isArray(rows[i])) throw bad(`备份数据表 ${table} 第 ${i + 1} 行格式无效`);
    }
  }
  if (totalRows > MAX_ROWS_TOTAL) throw bad('备份数据总行数超过限制');

  const current = getUserPrefs(uid);
  const p = data.prefs && typeof data.prefs === 'object' ? data.prefs : {};
  const newPrefs = {
    user_name: typeof p.user_name === 'string' && p.user_name.trim() ? p.user_name.trim().slice(0, 20) : current.user_name,
    exam_date: validDate(p.exam_date) ? p.exam_date : current.exam_date,
    daily_minutes: String(Math.min(180, Math.max(10, Number(p.daily_minutes) || Number(current.daily_minutes) || 35))),
    target_score: String(Math.min(150, Math.max(60, Number(p.target_score) || Number(current.target_score) || 135))),
  };

  db.exec('BEGIN IMMEDIATE');
  try {
    // 1) 清空当前账号学习数据
    for (const table of Object.keys(BACKUP_TABLES)) db.prepare(`DELETE FROM ${table} WHERE user_id=?`).run(uid);
    db.prepare('DELETE FROM meta WHERE key=?').run(`ai_used_${uid}`);
    db.prepare("DELETE FROM user_prefs WHERE user_id=? AND key IN ('user_name','exam_date','daily_minutes','target_score')").run(uid);
    for (const k of PREF_KEYS) setUserPref(uid, k, newPrefs[k]);

    // 2) 导入各表（使用参数化插入；自增 id 由 SQLite 重新分配）
    for (const [table, cols] of Object.entries(BACKUP_TABLES)) {
      const rows = data.tables[table] || [];
      if (!rows.length) continue;
      const placeholders = ['?', ...cols.map(() => '?')].join(',');
      const stmt = db.prepare(`INSERT INTO ${table}(user_id,${cols.join(',')}) VALUES(${placeholders})`);
      for (const row of rows) {
        const values = cols.map((c) => normalizeValue(row[c]));
        if (table === 'share_links') {
          let token = String(values[0] || '');
          if (!/^[a-f0-9]{48}$/.test(token) || db.prepare('SELECT 1 FROM share_links WHERE token=? AND user_id<>?').get(token, uid)) {
            token = crypto.randomBytes(24).toString('hex');
            values[0] = token;
          }
        }
        try {
          stmt.run(uid, ...values);
        } catch (e) {
          throw bad(`导入数据表 ${table} 失败：${e.message}`);
        }
      }
    }
    // 3) 恢复 AI 使用标记与宠物兜底
    if (data.aiUsed) {
      db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(`ai_used_${uid}`, new Date().toISOString());
    }
    db.prepare("INSERT OR IGNORE INTO pet(user_id,name,xp,total_sessions,total_minutes) VALUES(?, '小π',0,0,0)").run(uid);
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    const err = bad(e.message || '导入失败');
    throw err;
  }

  const summary = getBackupSummary(uid);
  return {
    ok: true,
    message: '学习数据恢复成功',
    restoredAt: new Date().toISOString(),
    sourceAccount: {
      username: backup.account?.username || '',
      exportedAt: backup.exportedAt || '',
    },
    prefs: newPrefs,
    counts: summary?.counts || {},
    stats: summary?.stats || {},
  };
}
