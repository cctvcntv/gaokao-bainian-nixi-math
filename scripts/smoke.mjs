// 端到端 API 冒烟测试：node scripts/smoke.mjs [baseUrl]
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { encryptLicense, formatCnDate, todayLocal } from '../server/license.js';

// 冒烟测试会临时改写系统授权与 DeepSeek Key：开始时备份，退出时无条件恢复原状态
const smokeDb = new DatabaseSync(fileURLToPath(new URL('../data/app.db', import.meta.url)));
const LICENSE_SETTING_KEYS = ['license_code', 'license_exp', 'license_plan', 'license_activated_at', 'llm_api_key', 'llm_provider', 'llm_base_url', 'llm_model'];
const licenseBackup = {};
for (const k of LICENSE_SETTING_KEYS) {
  const row = smokeDb.prepare('SELECT value FROM settings WHERE key=?').get(k);
  if (row) licenseBackup[k] = row.value;
}
let licenseRestored = false;
const setSettingRaw = (k, v) => smokeDb.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, String(v));
const deleteSettingRaw = (k) => smokeDb.prepare('DELETE FROM settings WHERE key=?').run(k);
function restoreLicenseSettings() {
  if (licenseRestored) return;
  try {
    for (const k of LICENSE_SETTING_KEYS) deleteSettingRaw(k);
    for (const [k, v] of Object.entries(licenseBackup)) setSettingRaw(k, v);
    licenseRestored = true;
  } catch { /* 忽略退出阶段的清理错误 */ }
}
// 在线更新断言使用内置临时清单，退出时恢复更新配置并清理临时清单，确保冒烟不依赖外部网络
const UPDATE_CONFIG_FILE = fileURLToPath(new URL('../data/update-config.json', import.meta.url));
const UPDATE_FIXTURE_FILE = fileURLToPath(new URL('../data/updates/_smoke-no-update-manifest.json', import.meta.url));
const updateConfigBackup = fs.existsSync(UPDATE_CONFIG_FILE) ? fs.readFileSync(UPDATE_CONFIG_FILE, 'utf8') : null;
let updateConfigRestored = false;
function restoreUpdateConfig() {
  if (updateConfigRestored) return;
  try {
    if (updateConfigBackup === null) fs.rmSync(UPDATE_CONFIG_FILE, { force: true });
    else fs.writeFileSync(UPDATE_CONFIG_FILE, updateConfigBackup);
    fs.rmSync(UPDATE_FIXTURE_FILE, { force: true });
    updateConfigRestored = true;
  } catch { /* 忽略退出阶段的清理错误 */ }
}
process.on('exit', () => { restoreLicenseSettings(); restoreUpdateConfig(); });

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${extra ? ' · ' + extra : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ' · ' + extra : ''}`); }
};
let COOKIE = '';
const H = (extra = {}) => ({ ...(COOKIE ? { cookie: COOKIE } : {}), ...extra });
async function rawGet(path, cookie) {
  const r = await fetch(BASE + path, { headers: cookie ? { cookie } : {} });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
async function get(path) {
  const r = await fetch(BASE + path, { headers: H() });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}
async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: H({ 'content-type': 'application/json' }), body: JSON.stringify(body ?? {}) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}
async function put(path, body) {
  const r = await fetch(BASE + path, { method: 'PUT', headers: H({ 'content-type': 'application/json' }), body: JSON.stringify(body ?? {}) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}
async function del(path) {
  const r = await fetch(BASE + path, { method: 'DELETE', headers: H() });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}
async function login(username, password) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) });
  const sc = r.headers.get('set-cookie') || '';
  COOKIE = sc.split(';')[0];
  return { status: r.status, j: await r.json().catch(() => ({})) };
}

console.log('== 登录与鉴权 ==');
const unauth = await rawGet('/api/today');
ok(unauth.status === 401, '未登录访问学习接口被拒绝（401）');
const me0 = await rawGet('/api/auth/me');
ok(me0.j.user === null && !!me0.j.defaultAccount, '未登录时可读取默认账号提示', JSON.stringify(me0.j.defaultAccount));
const lg = await login(me0.j.defaultAccount.username, me0.j.defaultAccount.password);
ok(lg.status === 200 && lg.j.user?.region === 'beijing' && COOKIE.includes('gk_token='), '默认本地账号登录成功（北京卷）', `user=${lg.j.user?.username}`);
const me1 = await get('/api/auth/me');
ok(me1.j.user?.username === 'student', '会话查询返回当前用户');
const badLogin = await login('student', 'wrong-password');
ok(badLogin.status === 400, '错误密码被拒绝');
await login(me0.j.defaultAccount.username, me0.j.defaultAccount.password);
await post('/api/settings/reset');

console.log('== 基础与内容 ==');
const h = await get('/api/health');
ok(h.status === 200 && h.j.ok, '健康检查', `题库 ${JSON.stringify(h.j.bank)}`);
ok(h.j.bank.beijingReal >= 180, '北京真题 >= 180 题', String(h.j.bank.beijingReal));
ok(h.j.bank.guizhouReal >= 57, '贵州真题 >= 57 题（2024–2026 新课标Ⅱ卷）', String(h.j.bank.guizhouReal));
ok(h.j.bank.practice >= 290, '章节练习 >= 290 题', String(h.j.bank.practice));

const boot = await get('/api/bootstrap');
ok(boot.j.settings?.llm_model === 'deepseek-chat', '默认模型 deepseek-chat');
ok(boot.j.plan?.tasks?.length === 4, '今日计划含四环', `进度 ${boot.j.plan?.progress}%`);

const kg = await get('/api/kg');
ok(kg.j.kps?.length === 49, '知识图谱 49 个知识点');
ok(kg.j.kps.every((k) => typeof k.p === 'number' && k.status), '知识点含掌握度状态');

console.log('== 题库与题目 ==');
const qs = await get('/api/questions?year=2026&limit=5');
ok(qs.j.total === 21, '2026 北京卷筛出 21 题', `total=${qs.j.total}`);
ok(qs.j.items?.every((q) => q.answer === undefined && q.stem), '列表接口不泄露答案');
const q1 = await get('/api/questions/bj2026-01');
ok(q1.status === 200 && q1.j.answer && q1.j.explanation?.length > 10, '题目详情含答案与解析', `答案 ${q1.j.answer}`);
ok(q1.j.kpNames?.length > 0 && q1.j.source?.includes('2026'), '题目含知识点与出处', q1.j.source);

const kp = await get('/api/kp/kp-set');
ok(kp.j.lesson?.concepts?.length >= 2 && kp.j.lesson?.examples?.length >= 1, '讲义包含概念与例题', `概念 ${kp.j.lesson?.concepts?.length} 条`);
ok(kp.j.questionCount >= 6, '知识点关联题目充足', `${kp.j.questionCount} 题`);

console.log('== 答题闭环 ==');
const wrong = await post('/api/answer', { questionId: 'bj2026-01', answer: 'A', timeMs: 5000, mode: 'practice' });
ok(wrong.status === 200 && wrong.j.isCorrect === false, '选择题自动判错', JSON.stringify({ ans: wrong.j.correctAnswer, xp: wrong.j.xpGained }));
ok(wrong.j.mastery?.[0]?.kpId === 'kp-set' && typeof wrong.j.mastery[0].p === 'number', '掌握度更新并返回', `p=${wrong.j.mastery?.[0]?.p?.toFixed(3)}`);
const right = await post('/api/answer', { questionId: 'bj2026-01', answer: 'B', timeMs: 4200, mode: 'practice' });
ok(right.j.isCorrect === true && right.j.xpGained > 0, '选择题自动判对并获得 XP', `+${right.j.xpGained} XP`);
ok(right.j.today?.tasks?.length === 4, '答题后返回最新今日计划');
const subj = await post('/api/answer', { questionId: 'bj2026-16', answer: '自评测试', isCorrect: true, timeMs: 30000, mode: 'learn' });
ok(subj.status === 200 && subj.j.isCorrect === true, '非选择题自评记录');
const bad = await post('/api/answer', { questionId: 'bj2026-16', answer: 'x' });
ok(bad.status === 400, '非选择题缺自评时拒绝并提示');

const next = await get('/api/practice/next?kp=kp-set&count=3');
ok(next.j.questions?.length === 3 && next.j.questions.every((q) => q.answer === undefined), '自适应取题 3 道且不泄露答案');
const daily = await get('/api/practice/next?mode=daily-real');
ok(daily.j.questions?.length === 1 && daily.j.questions[0].sourceType === 'beijing_gaokao', '每日真题返回北京真题');

console.log('== 错题与统计 ==');
const rev = await get('/api/review');
ok(rev.j.totalWrong >= 1 && Array.isArray(rev.j.due) && Array.isArray(rev.j.upcoming), '错题本收录错题', `错题 ${rev.j.totalWrong} 道，到期 ${rev.j.due.length} 道`);
const stats = await get('/api/stats');
ok(stats.j.totalQuestions >= 3 && stats.j.kps?.length === 49 && stats.j.achievements?.length >= 10, '学情统计结构完整', `累计 ${stats.j.totalQuestions} 题，XP ${stats.j.xp}`);
ok(typeof stats.j.boost?.estimated === 'number' && stats.j.boost?.tiers?.length === 3, '预估分与三级增分池', `预估 ${stats.j.boost.estimated} 分`);
const boost = await get('/api/boost');
ok(boost.j.tiers.length === 3 && boost.j.units.length === 3, '增分模块返回三级池与推荐单元');
ok(boost.j.tiers[0].unlocked === true && boost.j.tiers[1].unlocked === false, '初始仅基础池解锁（符合边界锁死）');

console.log('== 全真模拟 ==');
const exam = await post('/api/exam/start', { year: 2026 });
ok(exam.j.questions?.length === 21 && exam.j.totalScore === 150, '2026 北京卷组卷：21 题 / 150 分', `title=${exam.j.title}`);
ok(exam.j.questions.every((q) => q.answer === undefined), '试卷不下发答案');
const answers = exam.j.questions.map((q, i) => ({ questionId: q.id, answer: q.type === 'choice' ? 'ABCD'[i % 4] : '略', isCorrect: q.type === 'choice' ? undefined : i % 2 === 0 }));
const submitted = await post('/api/exam/submit', { title: exam.j.title, year: 2026, durationSec: 3600, answers });
ok(submitted.status === 200 && typeof submitted.j.score === 'number' && submitted.j.items?.length === 21, '交卷并生成报告', `得分 ${submitted.j.score}/${submitted.j.totalScore}`);
ok(submitted.j.slots?.length >= 8, '报告含得分位拆解', `${submitted.j.slots?.length} 个得分位`);
const history = await get('/api/exam/history');
ok(history.j.length >= 1, '考试历史已保存');
const smart = await post('/api/exam/start', {});
ok(smart.j.questions?.length >= 12 && smart.j.questions.every((q) => q.id), '智能组卷可用', `${smart.j.questions?.length} 题 / ${smart.j.totalScore} 分`);

console.log('== 系统注册码授权 ==');
const realKey = licenseBackup.llm_api_key || '';
for (const k of ['license_code', 'license_exp', 'license_plan', 'license_activated_at']) deleteSettingRaw(k);
const lic0 = await get('/api/settings');
ok(lic0.j.license?.active === false && lic0.j.license?.reason === 'missing' && lic0.j.hasKey === undefined && lic0.j.keyMasked === undefined, '未授权状态：设置接口返回 license=false 且不泄露 API Key', JSON.stringify(lic0.j.license));
const aiBlocked = await post('/api/ai/test', {});
ok(aiBlocked.status === 403 && aiBlocked.j.code === 'LICENSE_REQUIRED' && /乐呵/.test(aiBlocked.j.error || '') && /13520011319/.test(aiBlocked.j.error || '') && /17611186113/.test(aiBlocked.j.error || ''), '未授权时 AI 接口被 403 拦截并提示联系作者', aiBlocked.j.error);
const basicOk = await get('/api/today');
ok(basicOk.status === 200, '未授权时基础学习功能仍可正常访问');
const badAct = await post('/api/license/activate', { code: 'GKL1.bad.code.mac' });
ok(badAct.status === 400 && /注册码/.test(badAct.j.error || ''), '非法注册码被拒绝（400）', badAct.j.error);
const expiredCode = encryptLicense({ key: 'sk-expired-1234567890', exp: '2020-01-01', note: 'expired' });
const expAct = await post('/api/license/activate', { code: expiredCode });
ok(expAct.status === 400 && /过期/.test(expAct.j.error || '') && /2020年01月01日/.test(expAct.j.error || ''), '过期注册码被拒绝（400）', expAct.j.error);
const licBefore = await get('/api/settings');
ok(licBefore.j.license?.active === false, '失败激活不改变未授权状态');
const expDate = todayLocal(new Date(Date.now() + 30 * 86400000));
const liveCode = encryptLicense({ key: realKey || 'sk-missing-test-key-000000', exp: expDate, note: 'smoke 自动化测试' });
const act = await post('/api/license/activate', { code: liveCode });
ok(!!realKey && act.status === 200 && act.j.ok && act.j.license?.active === true && act.j.license?.exp === expDate && act.j.message === `恭喜系统授权成功！VIP（AI助学）延续至${formatCnDate(expDate)}` && act.j.test?.ok, '保存注册码并激活 → 授权成功', `${act.j.message}`);
const licAfter = await get('/api/settings');
const plainKeyAfter = smokeDb.prepare("SELECT value FROM settings WHERE key='llm_api_key'").get();
ok(licAfter.j.license?.active === true && licAfter.j.license?.exp === expDate && licAfter.j.hasKey === undefined && licAfter.j.keyMasked === undefined && !plainKeyAfter, '授权后设置接口返回有效状态、不泄露 Key 且删除数据库明文 Key', `到期 ${licAfter.j.license?.expCn}，剩余 ${licAfter.j.license?.daysLeft} 天`);
const aiOpen = await post('/api/ai/test', {});
ok(aiOpen.status === 200 && aiOpen.j.ok === true, '授权后 AI 接口恢复可用');
// 运行时到期门禁：直接切换为过期注册码
setSettingRaw('license_code', expiredCode);
const aiExpired = await post('/api/ai/test', {});
ok(aiExpired.status === 403 && aiExpired.j.code === 'LICENSE_REQUIRED' && aiExpired.j.license?.reason === 'expired', '授权到期后 AI 接口自动停用（403 expired）', aiExpired.j.error);
// 恢复测试用有效授权，供后续既有 AI 学习计划断言使用
setSettingRaw('license_code', liveCode); setSettingRaw('license_exp', expDate); setSettingRaw('license_activated_at', new Date().toISOString());

console.log('== 视频转教材 ==');
const vlist0 = await get('/api/videos');
ok(Array.isArray(vlist0.j), '视频列表接口可用');

console.log('== 零基础通俗教程与示意图 ==');
const kp2 = await get('/api/kp/kp-triangle');
ok(kp2.j.tutorial?.steps?.length >= 3 && kp2.j.tutorial?.analogy?.mapping?.length >= 2, '知识点含零基础通俗教程', `标题：${kp2.j.tutorial?.headline}`);
ok(kp2.j.tutorial?.worked?.solution && kp2.j.tutorial?.memoryTrick && kp2.j.tutorial?.ifStuck, '通俗教程含例题/口诀/保底策略');
ok(!!kp2.j.diagram?.file, '知识点含示意图配置', kp2.j.diagram?.file);
const svgResp = await fetch(BASE + (kp2.j.diagram?.file || '/diagrams/kp-triangle.svg'));
const svgText = await svgResp.text();
ok(svgResp.status === 200 && svgText.includes('<svg') && !svgText.includes('[object'), '示意图 SVG 可访问且合法', `${svgResp.status} / ${svgText.length} bytes`);

console.log('== 学习计划 ==');
const plan0 = await get('/api/plan');
ok(Array.isArray(plan0.j.tasks) && plan0.j.summary, '学习计划查询可用', `今日 ${plan0.j.summary.todayTotal} 项`);
const t1 = await post('/api/plan/tasks', { title: '冒烟测试：重做 3 道错题', date: plan0.j.today, type: 'custom', minutes: 10 });
ok(t1.status === 200 && t1.j.id && t1.j.title.includes('冒烟'), '新增计划任务');
const t1u = (await put(`/api/plan/tasks/${t1.j.id}`, { done: true })).j;
ok(t1u.done === true && !!t1u.completedAt, '勾选完成任务');
const tg = await post('/api/plan/generate', { mode: 'template', days: 7, replace: true });
ok(tg.j.created >= 20, '模板生成 7 天计划', `创建 ${tg.j.created} 项`);
const plan1 = await get('/api/plan');
ok(plan1.j.summary.todayTotal >= 4 && plan1.j.summary.rangeTotal >= 20, '计划汇总正确', JSON.stringify(plan1.j.summary));
const tdel = (await del(`/api/plan/tasks/${t1.j.id}`)).j;
ok(tdel.ok === true, '删除计划任务');
const tgenAi = await post('/api/plan/generate', { mode: 'ai', days: 7, replace: true });
ok(tgenAi.status === 200 && tgenAi.j.created >= 5, 'AI 生成 7 天学习计划', `创建 ${tgenAi.j.created} 项`);

console.log('== 番茄钟与陪学宠物 ==');
const pet0 = await get('/api/pet');
ok(pet0.j.name === '小π' && pet0.j.stage && Array.isArray(pet0.j.stages), '宠物初始状态', `${pet0.j.stage.name} Lv.${pet0.j.level} XP ${pet0.j.xp}`);
const focus = await post('/api/pet/focus', { minutes: 25, mode: 'focus' });
ok(focus.j.gained === 25 && focus.j.pet.xp === pet0.j.xp + 25 && focus.j.pet.todaySessions >= 1, '专注完成获得成长值', focus.j.message);
const petRename = (await put('/api/pet', { name: '小π' })).j;
ok(petRename.name === '小π', '宠物改名接口可用');

console.log('== 设置 ==');
const st = await get('/api/settings');
ok(st.j.llm_model === 'deepseek-chat' && st.j.license?.active === true && st.j.hasKey === undefined && st.j.keyMasked === undefined, '设置接口返回授权状态且不暴露明文 Key', `VIP 到期 ${st.j.license?.expCn}`);

console.log('== 贵州卷与多用户隔离 ==');
const studentCookie = COOKIE;
const gzName = `gz_${Date.now().toString(36).slice(-6)}`;
const regResp = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: gzName, password: 'abc123456', displayName: '贵州同学', region: 'guizhou' }) });
const regJ = await regResp.json().catch(() => ({}));
COOKIE = (regResp.headers.get('set-cookie') || '').split(';')[0];
ok(regResp.status === 200 && regJ.user?.region === 'guizhou', '注册贵州卷新用户成功', `user=${gzName}`);
const gzKg = await get('/api/kg');
ok(gzKg.j.region === 'guizhou' && gzKg.j.slots?.length === 10 && gzKg.j.slots.every((s) => s.id.startsWith('gz-')), '贵州卷得分位蓝图（10 个得分位）', gzKg.j.slots.map((s) => s.score).join('+'));
const gzMeta = await get('/api/bank/meta');
ok(gzMeta.j.years?.map((y) => y.year).join(',') === '2026,2025,2024' && gzMeta.j.years.every((y) => y.c === 19), '贵州卷真题年份（2024–2026 各 19 题）', gzMeta.j.years.map((y) => y.year + ':' + y.c).join(' '));
ok(gzMeta.j.kps?.length === 48 && !gzMeta.j.kps.some((k) => k.name.includes('北京卷')), '贵州卷知识点列表不含北京专属知识点（48 个）', `kps=${gzMeta.j.kps?.length}`);
ok(gzMeta.j.counts?.practice === 288 && gzMeta.j.counts?.beijingReal === 187, '贵州卷章节练习不含北京专属 6 题（288 题）', `practice=${gzMeta.j.counts?.practice}`);
ok(gzKg.j.kps?.length === 48 && gzKg.j.kps.every((k) => !k.name.includes('北京卷')), '贵州卷知识图谱不展示北京专属知识点');
const gzAll = await get('/api/questions?limit=200');
ok(gzAll.j.total === 345 && !gzAll.j.items.some((q) => q.kpNames.some((n) => n.includes('北京卷'))), '贵州卷题库仅本地区真题 + 通用练习（345 题，无北京专属题）', `total=${gzAll.j.total}`);
const gzHidden = await get('/api/kp/kp-exam-strategy');
ok(gzHidden.status === 404, '贵州卷访问北京专属知识点详情被拒绝（404）');
const gzKp = await get('/api/kp/kp-set');
ok(gzKp.j.regionExamSource === 'region' && /贵州卷/.test(gzKp.j.lesson?.examLink || '') && !/北京卷/.test(gzKp.j.lesson?.examLink || '') && !/北京卷/.test(JSON.stringify(gzKp.j.tutorial || {})), '贵州卷知识点首页“怎么考”使用贵州卷分析（含教程，无北京卷字样）', (gzKp.j.lesson?.examLink || '').slice(0, 28));
const gzQ = await get('/api/questions?year=2025&limit=30');
ok(gzQ.j.total === 19 && gzQ.j.items.some((q) => q.type === 'multi'), '贵州卷题库含多选题');
const gzExam = await post('/api/exam/start', { year: 2025 });
ok(gzExam.j.questions?.length === 19 && gzExam.j.totalScore === 150 && gzExam.j.title.includes('贵州卷'), '贵州 2025 真题组卷 19 题 / 150 分', gzExam.j.title);
const gzTypes = gzExam.j.questions.reduce((m, q) => { m[q.type] = (m[q.type] || 0) + 1; return m; }, {});
ok(gzTypes.choice === 8 && gzTypes.multi === 3 && gzTypes.fill === 3 && gzTypes.solution === 5, '贵州卷题型结构 8 单选 + 3 多选 + 3 填空 + 5 解答', JSON.stringify(gzTypes));
const gzSmart = await post('/api/exam/start', {});
ok(gzSmart.j.questions?.length === 19 && gzSmart.j.totalScore === 150 && gzSmart.j.questions.filter((q) => q.type === 'multi').length === 3, '贵州卷智能组卷 19 题 / 150 分（含 3 道多选）', `${gzSmart.j.questions?.length} 题/${gzSmart.j.totalScore} 分`);
// 多选判分：gz2025-09 正确答案 AD
const mRight = await post('/api/answer', { questionId: 'gz2025-09', answer: 'AD', mode: 'practice' });
ok(mRight.j.isCorrect === true && mRight.j.isPartial === false, '多选全部选对判正确', `+${mRight.j.xpGained} XP`);
const mPart = await post('/api/answer', { questionId: 'gz2025-09', answer: 'A', mode: 'practice' });
ok(mPart.j.isCorrect === false && mPart.j.isPartial === true, '多选选对但不全判部分正确');
const mWrong = await post('/api/answer', { questionId: 'gz2025-09', answer: 'AB', mode: 'practice' });
ok(mWrong.j.isCorrect === false && mWrong.j.isPartial === false, '多选含错选判错误');
const gzExam2 = await post('/api/exam/start', { year: 2025 });
const gzAnswers = gzExam2.j.questions.map((q) => ({ questionId: q.id, score: q.score, answer: q.id === 'gz2025-09' ? 'A' : q.id === 'gz2025-10' ? 'ABD' : '', isCorrect: false }));
const gzSub = await post('/api/exam/submit', { title: gzExam2.j.title, year: 2025, durationSec: 600, answers: gzAnswers });
const mItem = gzSub.j.items.find((it) => it.id === 'gz2025-09');
ok(gzSub.status === 200 && mItem?.partial === true && mItem?.earned === 3 && gzSub.j.score === 9, '全真模拟多选给部分分（6 分题选 1 个得 3 分）', `得分 ${gzSub.j.score}/${gzSub.j.totalScore}`);
ok(gzSub.j.slots?.length === 10 && gzSub.j.slots.every((s) => s.id.startsWith('gz-')), '贵州卷成绩报告按 10 个得分位拆解');
const gzStats = await get('/api/stats');
ok(gzStats.j.totalQuestions === 22 && gzStats.j.region === 'guizhou', '新用户数据与默认用户隔离（仅本账号 3 次多选 + 19 题模考）', `累计 ${gzStats.j.totalQuestions} 题`);
const gzDaily = await get('/api/practice/next?mode=daily-real');
ok(gzDaily.j.questions?.[0]?.id?.startsWith('gz'), '贵州卷每日真题来自贵州卷', gzDaily.j.questions?.[0]?.source);
const gzBoost = await get('/api/boost');
ok(gzBoost.j.region === 'guizhou' && gzBoost.j.tiers?.length === 3 && gzBoost.j.tiers[0].totalScore === 68, '贵州卷三级增分池分值（基础 68 / 中档 65 / 冲刺 17）', `${gzBoost.j.tiers[0].totalScore}/${gzBoost.j.tiers[1].totalScore}/${gzBoost.j.tiers[2].totalScore}`);
const gzSlotQ = await get('/api/boost/slot/gz-multi');
ok(gzSlotQ.j.questions?.length >= 6 && gzSlotQ.j.questions.every((q) => q.type === 'multi'), '贵州卷多选专项取题正常', `${gzSlotQ.j.questions?.length} 题`);
const chg = await put('/api/settings', { region: 'beijing' });
const backKg = await get('/api/kg');
ok(chg.status === 400 && backKg.j.region === 'guizhou' && backKg.j.slots?.every((s) => s.id.startsWith('gz-')), '试卷地区注册后不可更改（切换请求被拒绝 400）', chg.j?.error?.slice(0, 24));

console.log('== 新课标Ⅰ卷（第三地区） ==');
const x1Name = `gz_x1_${Date.now().toString(36).slice(-5)}`;
const x1Reg = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: x1Name, password: 'abc123456', displayName: '一卷同学', region: 'xkb1' }) });
const x1RegJ = await x1Reg.json().catch(() => ({}));
COOKIE = (x1Reg.headers.get('set-cookie') || '').split(';')[0];
ok(x1Reg.status === 200 && x1RegJ.user?.region === 'xkb1', '注册新课标Ⅰ卷新用户成功', `user=${x1Name}`);
const x1Kg = await get('/api/kg');
ok(x1Kg.j.region === 'xkb1' && x1Kg.j.slots?.length === 10 && x1Kg.j.slots.every((s) => s.id.startsWith('x1-')) && x1Kg.j.kps?.length === 48, '新课标Ⅰ卷得分位蓝图（10 个 x1-* 得分位）与 48 个知识点', x1Kg.j.slots?.map((s) => s.score).join('+'));
const x1Meta = await get('/api/bank/meta');
ok(x1Meta.j.years?.map((y) => y.year).join(',') === '2026,2025,2024' && x1Meta.j.years.every((y) => y.c === 19), '新课标Ⅰ卷真题年份（2024–2026 各 19 题）', x1Meta.j.years?.map((y) => y.year + ':' + y.c).join(' '));
ok(x1Meta.j.counts?.xkb1Real === 57 && x1Meta.j.counts?.practice === 288, '新课标Ⅰ卷真题 57 题 + 章节练习 288 题', `xkb1Real=${x1Meta.j.counts?.xkb1Real}`);
const x1All = await get('/api/questions?limit=200');
ok(x1All.j.total === 345 && !x1All.j.items.some((q) => q.kpNames.some((n) => n.includes('北京卷'))), '新课标Ⅰ卷题库仅本地区真题 + 通用练习（345 题）', `total=${x1All.j.total}`);
const x1Kp = await get('/api/kp/kp-set');
ok(x1Kp.j.regionExamSource === 'region' && /新课标Ⅰ卷/.test(x1Kp.j.lesson?.examLink || '') && !/北京卷/.test(JSON.stringify(x1Kp.j.tutorial || {})), '新课标Ⅰ卷知识点首页“怎么考”使用新课标Ⅰ卷分析', (x1Kp.j.lesson?.examLink || '').slice(0, 26));
const x1Exam = await post('/api/exam/start', { year: 2024 });
const x1Types = (x1Exam.j.questions || []).reduce((m, q) => { m[q.type] = (m[q.type] || 0) + 1; return m; }, {});
ok(x1Exam.j.questions?.length === 19 && x1Exam.j.totalScore === 150 && x1Exam.j.title.includes('新课标Ⅰ卷') && x1Exam.j.questions.every((q) => q.id.startsWith('x1')), '新课标Ⅰ卷 2024 真题组卷 19 题 / 150 分', x1Exam.j.title);
ok(x1Types.choice === 8 && x1Types.multi === 3 && x1Types.fill === 3 && x1Types.solution === 5, '新课标Ⅰ卷题型结构 8 单选 + 3 多选 + 3 填空 + 5 解答', JSON.stringify(x1Types));
const x1Smart = await post('/api/exam/start', {});
ok(x1Smart.j.questions?.length === 19 && x1Smart.j.totalScore === 150 && x1Smart.j.questions.filter((q) => q.type === 'multi').length === 3, '新课标Ⅰ卷智能组卷 19 题 / 150 分（含 3 道多选）', `${x1Smart.j.questions?.length} 题/${x1Smart.j.totalScore} 分`);
const x1MultiFull = await post('/api/answer', { questionId: 'x12024-09', answer: 'BC', mode: 'practice' });
const x1MultiPart = await post('/api/answer', { questionId: 'x12024-09', answer: 'B', mode: 'practice' });
ok(x1MultiFull.j.isCorrect === true && x1MultiPart.j.isPartial === true, '新课标Ⅰ卷多选题全对/部分正确判分', 'x12024-09 答案 BC');
const x1Daily = await get('/api/practice/next?mode=daily-real');
ok(x1Daily.j.questions?.[0]?.id?.startsWith('x1'), '新课标Ⅰ卷每日真题来自新课标Ⅰ卷', x1Daily.j.questions?.[0]?.source);
const x1Boost = await get('/api/boost');
ok(x1Boost.j.region === 'xkb1' && x1Boost.j.tiers?.length === 3 && x1Boost.j.tiers[0].totalScore === 68 && x1Boost.j.slotViews?.length === 10, '新课标Ⅰ卷三级增分池（基础 68 / 中档 65 / 冲刺 17）', `${x1Boost.j.tiers?.[0]?.totalScore}/${x1Boost.j.tiers?.[1]?.totalScore}/${x1Boost.j.tiers?.[2]?.totalScore}`);
const x1Lock = await put('/api/settings', { region: 'beijing' });
const x1Kg2 = await get('/api/kg');
ok(x1Lock.status === 400 && x1Kg2.j.region === 'xkb1', '新课标Ⅰ卷账号同样注册后不可改区（400）');
const x1Fc = await get('/api/flashcards/today');
ok(x1Fc.status === 200 && x1Fc.j.cards?.length === 5, '新课标Ⅰ卷闪卡正常发放', `牌库 ${x1Fc.j.total} 张`);

console.log('== 天津卷 / 上海卷（第四、第五地区） ==');
// ---------- 天津卷 ----------
const tjName = `gz_tj_${Date.now().toString(36).slice(-5)}`;
const tjReg = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: tjName, password: 'abc123456', displayName: '天津同学', region: 'tianjin' }) });
const tjRegJ = await tjReg.json().catch(() => ({}));
COOKIE = (tjReg.headers.get('set-cookie') || '').split(';')[0];
ok(tjReg.status === 200 && tjRegJ.user?.region === 'tianjin', '注册天津卷新用户成功', `user=${tjName}`);
const tjKg = await get('/api/kg');
ok(tjKg.j.region === 'tianjin' && tjKg.j.slots?.length === 9 && tjKg.j.slots.every((s) => s.id.startsWith('tj-')) && tjKg.j.slots.reduce((s, x) => s + x.score, 0) === 150 && tjKg.j.kps?.length === 48, '天津卷 9 个 tj-* 得分位（合计 150）与 48 个知识点', tjKg.j.slots?.map((s) => s.score).join('+'));
const tjMeta = await get('/api/bank/meta');
ok(tjMeta.j.years?.map((y) => y.year).join(',') === '2026,2025,2024' && tjMeta.j.years.every((y) => y.c === 20) && tjMeta.j.counts?.tianjinReal === 60, '天津卷真题 2024–2026 各 20 题（共 60 题）', tjMeta.j.years?.map((y) => y.year + ':' + y.c).join(' '));
const tjAll = await get('/api/questions?limit=200');
ok(tjAll.j.total === 348 && !tjAll.j.items.some((q) => q.kpNames.some((n) => n.includes('北京卷'))), '天津卷题库 = 60 真题 + 288 练习（348 题）', `total=${tjAll.j.total}`);
const tjKp = await get('/api/kp/kp-set');
ok(tjKp.j.regionExamSource === 'region' && /天津卷/.test(tjKp.j.lesson?.examLink || '') && !/北京卷/.test(JSON.stringify(tjKp.j.tutorial || {})), '天津卷知识点首页“怎么考”使用天津卷分析', (tjKp.j.lesson?.examLink || '').slice(0, 24));
const tjExam = await post('/api/exam/start', { year: 2024 });
const tjTypes = (tjExam.j.questions || []).reduce((m, q) => { m[q.type] = (m[q.type] || 0) + 1; return m; }, {});
const tjScores = (tjExam.j.questions || []).filter((q) => q.type === 'solution').map((q) => q.score).join('/');
ok(tjExam.j.questions?.length === 20 && tjExam.j.totalScore === 150 && tjExam.j.title.includes('天津卷') && tjExam.j.questions.every((q) => q.id.startsWith('tj')), '天津卷 2024 真题组卷 20 题 / 150 分', tjExam.j.title);
ok(tjTypes.choice === 9 && tjTypes.fill === 6 && tjTypes.solution === 5 && tjScores === '14/15/15/15/16', '天津卷结构 9 单选 + 6 填空 + 5 解答（14/15/15/15/16）', `${tjTypes.choice}/${tjTypes.fill}/${tjTypes.solution} · ${tjScores}`);
const tjSmart = await post('/api/exam/start', {});
ok(tjSmart.j.questions?.length === 20 && tjSmart.j.totalScore === 150, '天津卷智能组卷 20 题 / 150 分');
const tjDaily = await get('/api/practice/next?mode=daily-real');
ok(tjDaily.j.questions?.[0]?.id?.startsWith('tj'), '天津卷每日真题来自天津卷', tjDaily.j.questions?.[0]?.source);
const tjBoost = await get('/api/boost');
ok(tjBoost.j.region === 'tianjin' && tjBoost.j.tiers?.length === 3 && tjBoost.j.tiers[0].totalScore === 74 && tjBoost.j.tiers[1].totalScore === 60 && tjBoost.j.tiers[2].totalScore === 16 && tjBoost.j.slotViews?.length === 9, '天津卷三级增分池（基础 74 / 中档 60 / 冲刺 16）', `${tjBoost.j.tiers?.[0]?.totalScore}/${tjBoost.j.tiers?.[1]?.totalScore}/${tjBoost.j.tiers?.[2]?.totalScore}`);
const tjLock = await put('/api/settings', { region: 'beijing' });
const tjKg2 = await get('/api/kg');
ok(tjLock.status === 400 && tjKg2.j.region === 'tianjin', '天津卷账号同样注册后不可改区（400）');
const tjFc = await get('/api/flashcards/today');
ok(tjFc.status === 200 && tjFc.j.cards?.length === 5, '天津卷闪卡正常发放');

// ---------- 上海卷 ----------
const shName = `gz_sh_${Date.now().toString(36).slice(-5)}`;
const shReg = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: shName, password: 'abc123456', displayName: '上海同学', region: 'shanghai' }) });
const shRegJ = await shReg.json().catch(() => ({}));
COOKIE = (shReg.headers.get('set-cookie') || '').split(';')[0];
ok(shReg.status === 200 && shRegJ.user?.region === 'shanghai', '注册上海卷新用户成功', `user=${shName}`);
const shKg = await get('/api/kg');
ok(shKg.j.region === 'shanghai' && shKg.j.slots?.length === 9 && shKg.j.slots.every((s) => s.id.startsWith('sh-')) && shKg.j.slots.reduce((s, x) => s + x.score, 0) === 150 && shKg.j.kps?.length === 48, '上海卷 9 个 sh-* 得分位（合计 150）与 48 个知识点', shKg.j.slots?.map((s) => s.score).join('+'));
const shMeta = await get('/api/bank/meta');
ok(shMeta.j.years?.map((y) => y.year).join(',') === '2026,2025,2024' && shMeta.j.years.every((y) => y.c === 21) && shMeta.j.counts?.shanghaiReal === 63, '上海卷真题 2024–2026 各 21 题（共 63 题）', shMeta.j.years?.map((y) => y.year + ':' + y.c).join(' '));
const shAll = await get('/api/questions?limit=200');
ok(shAll.j.total === 351 && !shAll.j.items.some((q) => q.kpNames.some((n) => n.includes('北京卷'))), '上海卷题库 = 63 真题 + 288 练习（351 题）', `total=${shAll.j.total}`);
const shKp = await get('/api/kp/kp-set');
ok(shKp.j.regionExamSource === 'region' && /上海卷/.test(shKp.j.lesson?.examLink || '') && !/北京卷/.test(JSON.stringify(shKp.j.tutorial || {})), '上海卷知识点首页“怎么考”使用上海卷分析', (shKp.j.lesson?.examLink || '').slice(0, 24));
const shExam = await post('/api/exam/start', { year: 2024 });
const shTypes = (shExam.j.questions || []).reduce((m, q) => { m[q.type] = (m[q.type] || 0) + 1; return m; }, {});
const shScores = (shExam.j.questions || []).filter((q) => q.type === 'solution').map((q) => q.score).join('/');
const shSlotSum = (shExam.j.questions || []).reduce((m, q) => { m[q.slot] = (m[q.slot] || 0) + q.score; return m; }, {});
ok(shExam.j.questions?.length === 21 && shExam.j.totalScore === 150 && shExam.j.title.includes('上海卷') && shExam.j.questions.every((q) => q.id.startsWith('sh')), '上海卷 2024 真题组卷 21 题 / 150 分', shExam.j.title);
ok(shTypes.fill === 12 && shTypes.choice === 4 && shTypes.solution === 5 && shScores === '14/14/14/18/18' && shSlotSum['sh-fill-easy'] === 24 && shSlotSum['sh-fill-hard'] === 30 && shSlotSum['sh-choice-easy'] === 8 && shSlotSum['sh-choice-hard'] === 10, '上海卷结构 12 填空（4/5 分）+ 4 选择（4/5 分）+ 5 解答（14/14/14/18/18）', `${shTypes.fill}/${shTypes.choice}/${shTypes.solution} · ${shScores}`);
const shSmart = await post('/api/exam/start', {});
ok(shSmart.j.questions?.length === 21 && shSmart.j.totalScore === 150, '上海卷智能组卷 21 题 / 150 分');
const shDaily = await get('/api/practice/next?mode=daily-real');
ok(shDaily.j.questions?.[0]?.id?.startsWith('sh'), '上海卷每日真题来自上海卷', shDaily.j.questions?.[0]?.source);
const shBoost = await get('/api/boost');
ok(shBoost.j.region === 'shanghai' && shBoost.j.tiers?.length === 3 && shBoost.j.tiers[0].totalScore === 60 && shBoost.j.tiers[1].totalScore === 72 && shBoost.j.tiers[2].totalScore === 18 && shBoost.j.slotViews?.length === 9, '上海卷三级增分池（基础 60 / 中档 72 / 冲刺 18）', `${shBoost.j.tiers?.[0]?.totalScore}/${shBoost.j.tiers?.[1]?.totalScore}/${shBoost.j.tiers?.[2]?.totalScore}`);
const shLock = await put('/api/settings', { region: 'beijing' });
const shKg2 = await get('/api/kg');
ok(shLock.status === 400 && shKg2.j.region === 'shanghai', '上海卷账号同样注册后不可改区（400）');

// ---------- 山东 / 浙江 / 江苏（省份别名 → 新课标Ⅰ卷） ----------
const sdName = `gz_sd_${Date.now().toString(36).slice(-5)}`;
const sdReg = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: sdName, password: 'abc123456', displayName: '山东同学', region: 'xkb1', province: 'shandong' }) });
const sdRegJ = await sdReg.json().catch(() => ({}));
COOKIE = (sdReg.headers.get('set-cookie') || '').split(';')[0];
ok(sdReg.status === 200 && sdRegJ.user?.region === 'xkb1' && sdRegJ.user?.province === 'shandong' && sdRegJ.user?.prefs?.province === 'shandong', '山东考生注册：省份 shandong + 试卷新课标Ⅰ卷', `region=${sdRegJ.user?.region} province=${sdRegJ.user?.province}`);
const sdMe = await get('/api/auth/me');
ok(sdMe.j.user?.province === 'shandong' && sdMe.j.user?.region === 'xkb1', '/api/auth/me 返回省份与新课标Ⅰ卷');
const sdSet = await get('/api/settings');
ok(sdSet.j.region === 'xkb1' && sdSet.j.province === 'shandong' && sdSet.j.provinceLabel === '山东' && sdSet.j.regionFull === '新课标Ⅰ卷', '设置接口返回省份与新课标Ⅰ卷', `${sdSet.j.provinceLabel} · ${sdSet.j.regionFull}`);
const sdAll = await get('/api/questions?limit=200');
ok(sdAll.j.total === 345 && !sdAll.j.items.some((q) => q.kpNames.some((n) => n.includes('北京卷'))), '山东考生题库 = 新课标Ⅰ卷 345 题（57 真题 + 288 练习）', `total=${sdAll.j.total}`);
const sdKp = await get('/api/kp/kp-set');
ok(sdKp.j.regionExamSource === 'region' && /新课标Ⅰ卷/.test(sdKp.j.lesson?.examLink || ''), '山东考生知识点“怎么考”使用新课标Ⅰ卷分析', (sdKp.j.lesson?.examLink || '').slice(0, 24));
const sdExam = await post('/api/exam/start', { year: 2024 });
ok(sdExam.j.questions?.length === 19 && sdExam.j.totalScore === 150 && sdExam.j.title.includes('新课标Ⅰ卷') && sdExam.j.questions.every((q) => q.id.startsWith('x1')), '山东考生 2024 真题组卷 = 新课标Ⅰ卷 19 题 / 150 分', sdExam.j.title);
const sdLock = await put('/api/settings', { region: 'beijing' });
ok(sdLock.status === 400, '省份账号同样不可改区（400）');
// 浙江 / 江苏 映射校验
const zjReg = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `gz_zj_${Date.now().toString(36).slice(-5)}`, password: 'abc123456', region: 'xkb1', province: 'zhejiang' }) });
const zjJ = await zjReg.json().catch(() => ({}));
const jsReg = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `gz_js_${Date.now().toString(36).slice(-5)}`, password: 'abc123456', region: 'xkb1', province: 'jiangsu' }) });
const jsJ = await jsReg.json().catch(() => ({}));
ok(zjReg.status === 200 && zjJ.user?.province === 'zhejiang' && zjJ.user?.region === 'xkb1' && jsReg.status === 200 && jsJ.user?.province === 'jiangsu' && jsJ.user?.region === 'xkb1', '浙江 / 江苏考生同样映射到新课标Ⅰ卷', `zj=${zjJ.user?.province} js=${jsJ.user?.province}`);
const badProv1 = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `gz_bad1_${Date.now().toString(36).slice(-5)}`, password: 'abc123456', region: 'beijing', province: 'shandong' }) });
const badProv1J = await badProv1.json().catch(() => ({}));
const badProv2 = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `gz_bad2_${Date.now().toString(36).slice(-5)}`, password: 'abc123456', region: 'xkb1', province: 'hunan' }) });
ok(badProv1.status === 400 && /新课标Ⅰ卷/.test(badProv1J.error || '') && badProv2.status === 400, '非法省份组合被拒绝（非新课标Ⅰ卷带省份 / 未知省份 400）');
COOKIE = studentCookie;
const st0 = await get('/api/stats');
ok(st0.j.region === 'beijing' && st0.j.totalQuestions >= 3 && st0.j.totalQuestions !== gzStats.j.totalQuestions, '默认用户数据不受新用户影响', `默认用户累计 ${st0.j.totalQuestions} 题`);
const bjKp = await get('/api/kp/kp-set');
ok(bjKp.j.regionExamSource === 'seed' && /北京卷/.test(bjKp.j.lesson?.examLink || ''), '北京卷知识点首页保持北京卷考法分析');

console.log('== v1.3 学习提升功能 ==');
// 10 分钟限时小测 + 薄弱点处方
const q10Start = await post('/api/quick10/start', {});
ok(q10Start.status === 200 && q10Start.j.questions?.length === 10 && q10Start.j.questions.every((q) => ['choice', 'multi'].includes(q.type)) && q10Start.j.durationSec === 600, '10 分钟小测发放 10 道客观题（600 秒）', q10Start.j.questions.map((q) => q.type[0]).join(''));
const q10Sub = await post('/api/quick10/submit', { answers: q10Start.j.questions.map((q, i) => ({ questionId: q.id, answer: i === 0 ? 'A' : '' })), durationSec: 300 });
ok(q10Sub.status === 200 && q10Sub.j.count === 10 && q10Sub.j.slots?.length >= 1 && q10Sub.j.prescription?.length >= 1, '小测交卷：得分位表现 + 今日薄弱点处方', `答对 ${q10Sub.j.correctCount}/10，处方 ${q10Sub.j.prescription?.length} 条`);
const q10Hist = await get('/api/quick10/history');
ok(q10Hist.j.length >= 1 && q10Hist.j[0].count === 10, '小测历史成绩记录', `共 ${q10Hist.j.length} 次`);

// 错题后同类变式巩固
const pickQ = await get('/api/questions?type=choice&limit=5');
const refQ = pickQ.j.items[0];
const reinf = await get(`/api/practice/reinforce?questionId=${encodeURIComponent(refQ.id)}`);
ok(reinf.j.question && reinf.j.question.id !== refQ.id && reinf.j.question.type === 'choice', '错题后推荐同知识点变式题', `${refQ.id} → ${reinf.j.question?.id}`);
const reinfAns = await post('/api/answer', { questionId: reinf.j.question.id, answer: 'A', mode: 'reinforce' });
ok(reinfAns.status === 200 && typeof reinfAns.j.isCorrect === 'boolean', '巩固题可按 reinforce 模式作答');

// 错因标签画像
const tagTarget = q10Sub.j.items[0];
const tagRes = await post(`/api/attempts/${tagTarget.attemptId}/error-tag`, { tag: 'concept' });
ok(tagRes.status === 200 && tagRes.j.tag === 'concept', '错因标签写入成功');
const badTag = await post(`/api/attempts/${tagTarget.attemptId}/error-tag`, { tag: 'not-a-tag' });
ok(badTag.status === 400, '非法错因标签被拒绝');
const stErr = await get('/api/stats');
ok(stErr.j.errorProfile?.total >= 1 && stErr.j.errorProfile?.top?.label === '概念不清', '错因画像汇总到学情统计', `top=${stErr.j.errorProfile?.top?.label}`);

// 主观题分问自评（部分得分）与 AI 阅卷接口存在
const fillPick = await get('/api/questions?type=fill&limit=5');
const fillQ = fillPick.j.items[0];
const partAns = await post('/api/answer', { questionId: fillQ.id, answer: '部分作答', earned: 1, mode: 'practice' });
ok(partAns.status === 200 && partAns.j.isPartial === true && partAns.j.isCorrect === false && partAns.j.earned === 1, '分问自评部分得分：计 partial 并进入错题本', `earned=${partAns.j.earned}/${fillQ.score}`);
const fullAns = await post('/api/answer', { questionId: fillQ.id, answer: '完整作答', earned: fillQ.score, mode: 'practice' });
ok(fullAns.status === 200 && fullAns.j.isCorrect === true && fullAns.j.isPartial === false, '分问自评分满计正确');

// 闪卡
const fcToday = await get('/api/flashcards/today');
ok(fcToday.status === 200 && fcToday.j.cards?.length === 5 && fcToday.j.total >= 300, '闪卡每日 5 张（覆盖 ≥300 张）', `牌库 ${fcToday.j.total} 张`);
const fcRev = await post('/api/flashcards/review', { cardId: fcToday.j.cards[0].id, known: true });
ok(fcRev.status === 200 && fcRev.j.intervalDays === 1 && !!fcRev.j.dueDate, '闪卡“记住了”进入 1 天后回访', fcRev.j.dueDate);
const fcRev2 = await post('/api/flashcards/review', { cardId: fcToday.j.cards[1].id, known: false });
ok(fcRev2.status === 200 && fcRev2.j.intervalDays === 1, '闪卡“没记住”明天再来');

// 百日冲刺作战地图
const camp = await get('/api/campaign');
ok(camp.status === 200 && camp.j.stages?.length === 3 && camp.j.badges?.length === 3 && camp.j.daysLeft >= 0, '作战地图三阶段 + 三枚徽章', `距高考 ${camp.j.daysLeft} 天，当前 ${camp.j.stages[camp.j.currentIndex]?.name}`);
ok(camp.j.stages.some((s) => s.boss?.href) && !!camp.j.nextAction?.href, '作战地图含 Boss 关入口与下一步行动');

// 护盾 / 周目标
const today0 = await get('/api/today');
ok(typeof today0.j.summary.shields === 'number' && today0.j.summary.weekGoal === 5 && typeof today0.j.summary.weeklyActive === 'number', '今日接口返回护盾与周目标数据', `护盾 ${today0.j.summary.shields}，本周 ${today0.j.summary.weeklyActive}/${today0.j.summary.weekGoal}`);

// 番茄钟关联知识点
const focusKp = await post('/api/pet/focus', { minutes: 25, mode: 'focus', kpId: 'kp-set' });
ok(focusKp.status === 200 && focusKp.j.kpId === 'kp-set' && focusKp.j.pet.todayKpFocus?.some((x) => x.kpId === 'kp-set'), '番茄钟专注记入关联知识点', focusKp.j.message?.slice(0, 30));

// 学情周报 + 家长只读视图
const weekly = await get('/api/weekly');
ok(weekly.status === 200 && weekly.j.slots?.length === 10 && weekly.j.actions?.length === 3 && weekly.j.errorProfile?.total >= 1, '学情周报：10 个得分位涨跌 + 3 条行动建议', `预估 ${weekly.j.estimated.before}→${weekly.j.estimated.current}`);
const shareCreate = await post('/api/parent/share', {});
ok(shareCreate.status === 200 && /^\/parent\/[a-f0-9]{48}$/.test(shareCreate.j.share?.url || ''), '生成家长只读链接');
const pubResp = await rawGet(`/api/public/parent/${shareCreate.j.share.token}`);
ok(pubResp.status === 200 && pubResp.j.studentName && pubResp.j.weekly && pubResp.j.username === undefined, '家长只读视图免登录可访问且不暴露用户名', `${pubResp.j.studentName} · ${pubResp.j.regionLabel}`);
const shareDel = await del('/api/parent/share');
const pubAgain = await rawGet(`/api/public/parent/${shareCreate.j.share.token}`);
ok(shareDel.status === 200 && shareDel.j.ok && pubAgain.status === 404, '撤销家长链接后立即失效（404）');

// 导出错题本
const exportData = await get('/api/export/notebook');
ok(exportData.status === 200 && exportData.j.wrong?.length >= 1 && exportData.j.weekly && exportData.j.errorProfile, '导出接口返回错题本全文 + 周报 + 错因', `${exportData.j.wrong?.length} 道错题`);

console.log('== 初高衔接学习内容 ==');
const brList = await get('/api/bridge');
ok(brList.status === 200 && brList.j.modules?.length === 6 && brList.j.stats?.totalModules === 6 && brList.j.modules.every((m) => m.id.startsWith('bridge-')), '初高衔接 6 个模块与学习统计', `共 ${brList.j.modules?.length} 个 · ${brList.j.stats?.totalMinutes} 分钟`);
const brMod = await get('/api/bridge/bridge-number');
ok(brMod.status === 200 && brMod.j.sections?.length >= 2 && brMod.j.examples?.length >= 1 && brMod.j.exercises?.length >= 2 && (brMod.j.sections?.[0]?.body || '').includes('a^2'), '初高衔接模块含讲解/例题/易错点/自测', `${brMod.j.sections?.length} 节 · ${brMod.j.exercises?.length} 题`);
const brBad = await get('/api/bridge/not-exist');
ok(brBad.status === 404, '不存在的初高衔接模块返回 404');
const brSave = await post('/api/bridge/bridge-number/progress', { completed: true, quizScore: 2, quizTotal: 2 });
const brList2 = await get('/api/bridge');
ok(brSave.status === 200 && brSave.j.progress?.completed === true && brList2.j.stats?.completedModules === 1, '保存并读取初高衔接学习进度', `已完成 ${brList2.j.stats?.completedModules}/${brList2.j.stats?.totalModules}`);

console.log('== 学习数据备份与在线更新 ==');
const healthVer = await get('/api/health');
ok(healthVer.j.version === '1.5.1', '健康检查返回应用版本号 v1.5.1', healthVer.j.version);
const unauthBackup = await rawGet('/api/backup/export');
ok(unauthBackup.status === 401, '未登录不能导出学习数据备份（401）');
const bkStamp = Date.now().toString(36).slice(-5);
const bkNameA = `gz_bk_${bkStamp}a`;
const regBkA = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: bkNameA, password: 'abc123456', displayName: '备份甲', region: 'beijing' }) });
COOKIE = (regBkA.headers.get('set-cookie') || '').split(';')[0];
const bkQ = await get('/api/questions?limit=1');
await post('/api/answer', { questionId: bkQ.j.items[0].id, answer: 'A', mode: 'practice' });
await post('/api/plan/tasks', { title: '备份烟雾测试任务', date: new Date().toISOString().slice(0, 10), minutes: 15 });
await post('/api/pet/focus', { minutes: 25, mode: 'focus', kpId: 'kp-set' });
await post('/api/bridge/bridge-number/progress', { completed: true, quizScore: 2, quizTotal: 2 });
const bkStatsA = (await get('/api/stats')).j;
const bkExport = await get('/api/backup/export');
const bkData = bkExport.j;
ok(bkExport.status === 200 && bkData.kind === 'bainian-nixi-learning-backup' && bkData.schemaVersion === 1 && bkData.account?.region === 'beijing' && bkData.data?.tables?.attempts?.length >= 1 && bkData.data?.tables?.plan_tasks?.length >= 1, '导出学习数据备份：类型/版本/地区/数据表正确', `${bkData.account?.username} attempts=${bkData.data?.tables?.attempts?.length}`);
ok(!/password_hash|auth_tokens|license_code|llm_api_key|sk-[A-Za-z0-9]{10,}/i.test(JSON.stringify(bkData)), '学习备份不包含密码哈希、授权/API Key 等敏感信息');
const bkNameC = `gz_bk_${bkStamp}c`;
const regBkC = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: bkNameC, password: 'abc123456', displayName: '备份丙', region: 'guizhou' }) });
COOKIE = (regBkC.headers.get('set-cookie') || '').split(';')[0];
const wrongRegionImport = await post('/api/backup/import', bkData);
ok(wrongRegionImport.status === 400 && /地区/.test(wrongRegionImport.j.error || ''), '不同地区账号导入备份被拒绝（400）', (wrongRegionImport.j.error || '').slice(0, 28));
const bkNameB = `gz_bk_${bkStamp}b`;
const regBkB = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: bkNameB, password: 'abc123456', displayName: '备份乙', region: 'beijing' }) });
COOKIE = (regBkB.headers.get('set-cookie') || '').split(';')[0];
const bkImport = await post('/api/backup/import', bkData);
const bkStatsB = (await get('/api/stats')).j;
const bkPlanB = (await get('/api/plan')).j;
const bkSetB = (await get('/api/settings')).j;
ok(bkImport.status === 200 && bkImport.j.ok && bkStatsB.totalQuestions === bkStatsA.totalQuestions && bkPlanB.tasks?.some((t) => t.title === '备份烟雾测试任务'), '同地区账号导入备份恢复答题与学习计划', `${bkStatsB.totalQuestions} 题`);
const bkPetB = (await get('/api/pet')).j;
ok(bkPetB.xp >= 25 && bkSetB.user_name === '备份甲' && bkSetB.username === bkNameB && bkSetB.region === 'beijing', '恢复宠物成长与个人偏好，同时保留当前账号身份', `petXp=${bkPetB.xp} user=${bkSetB.username}`);
const bkBridgeB = await get('/api/bridge');
ok(bkBridgeB.status === 200 && bkBridgeB.j.stats?.completedModules === 1, '学习备份恢复包含初高衔接学习进度', `已完成 ${bkBridgeB.j.stats?.completedModules}/6`);
const bkBad = await post('/api/backup/import', { kind: 'wrong-backup' });
ok(bkBad.status === 400, '非法备份文件被拒绝（400）');
const upStatus = await get('/api/update/status');
ok(upStatus.status === 200 && upStatus.j.currentVersion === '1.5.1' && !!upStatus.j.config?.manifestUrl, '在线更新状态返回当前版本与更新源', `v${upStatus.j.currentVersion}`);
// 使用本地临时清单验证“已是最新”分支，避免 GitHub 网络波动导致检查/应用更新断言不稳定
fs.writeFileSync(UPDATE_FIXTURE_FILE, JSON.stringify({ version: healthVer.j.version, publishedAt: new Date().toISOString(), notes: '冒烟测试：当前版本无需更新', minVersion: '', url: '', sha256: '', size: 0 }));
fs.writeFileSync(UPDATE_CONFIG_FILE, JSON.stringify({ manifestUrl: '/updates/_smoke-no-update-manifest.json' }));
const upCheck = await get('/api/update/check');
const upApply = await post('/api/update/apply', {});
restoreUpdateConfig();
ok(upCheck.status === 200 && upCheck.j.currentVersion === '1.5.1' && upCheck.j.hasUpdate === false && upCheck.j.builtin === true && typeof upCheck.j.latestVersion === 'string', '检查更新：当前版本已不低于更新源版本（已是最新）');
ok(upApply.status === 400 && /最新版本/.test(upApply.j.error || ''), '无新版本时拒绝应用更新，程序文件不变');
COOKIE = studentCookie;

await post('/api/settings/reset');
const lgOut = await post('/api/auth/logout');
const afterOut = await rawGet('/api/today', COOKIE);
ok(lgOut.status === 200 && afterOut.status === 401, '退出登录后会话失效（401）');

restoreLicenseSettings();
console.log(`\n结果：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
