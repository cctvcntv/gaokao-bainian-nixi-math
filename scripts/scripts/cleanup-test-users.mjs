// 清理冒烟/测试产生的临时账号（用户名以 gz_ / test_ / browser_ / chk_ 开头），并保留其他真实用户
// 用法: node --no-warnings scripts/cleanup-test-users.mjs
import { db, initSchema } from '../server/db.js';

initSchema();
const ids = db.prepare("SELECT id FROM users WHERE username GLOB 'gz_*' OR username GLOB 'test_*' OR username GLOB 'browser_*' OR username GLOB 'chk_*'").all().map((r) => r.id);
const tables = ['attempts', 'mastery', 'review_items', 'daily', 'achievements', 'exams', 'plan_tasks', 'focus_sessions', 'pet', 'videos', 'chat_messages',
  'score_snapshots', 'share_links', 'streak_state', 'flashcard_reviews', 'quick_quizzes', 'campaign_badges', 'bridge_progress'];
for (const id of ids) {
  for (const t of tables) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(id);
  db.prepare('DELETE FROM user_prefs WHERE user_id=?').run(id);
  db.prepare('DELETE FROM auth_tokens WHERE user_id=?').run(id);
  db.prepare('DELETE FROM meta WHERE key=?').run(`ai_used_${id}`);
  db.prepare('DELETE FROM users WHERE id=?').run(id);
}
console.log(`已清理测试账号 ${ids.length} 个；剩余账号：${db.prepare('SELECT username FROM users').all().map((r) => r.username).join(', ') || '无'}`);
