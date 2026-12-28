import { useEffect, useState } from 'react';
import { Save, RefreshCw, Trash2, ShieldCheck, User, Database, BookOpen, Loader2, CheckCircle2, AlertCircle, MapPin, KeyRound, LogOut, Phone } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiGet, apiPost, apiPut } from '../api';
import { useAuth } from '../auth';
import { regionInfo, provinceLabel } from '../regions';
import { Loading, Modal, useToast } from '../components/ui';
import { LICENSE_CONTACT } from '../license';

export default function SettingsPage() {
  const toast = useToast();
  const nav = useNavigate();
  const { logout } = useAuth();
  const [orig, setOrig] = useState<any>(null);
  const [f, setF] = useState<any>({});
  const [code, setCode] = useState('');
  const [activating, setActivating] = useState(false);
  const [licenseErr, setLicenseErr] = useState('');
  const [licenseMsg, setLicenseMsg] = useState<{ message: string; expCn: string; test?: any } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState('');
  const [pwd, setPwd] = useState({ old: '', next: '', confirm: '' });

  useEffect(() => {
    apiGet('/api/settings').then((s) => {
      setOrig(s);
      setF({ user_name: s.user_name, exam_date: s.exam_date, daily_minutes: s.daily_minutes, target_score: s.target_score });
    }).catch(() => {});
  }, []);

  if (!orig) return <div className="card"><Loading /></div>;
  const ri = regionInfo(orig.region);
  const lic = orig.license || { active: false, reason: 'missing', exp: '', expCn: '', daysLeft: 0 };

  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const s = await apiPut('/api/settings', { ...f });
      setOrig(s);
      toast('设置已保存', 'success');
    } catch (e: any) { toast(e.message); }
    setSaving(false);
  };

  const changePwd = async () => {
    if (!pwd.old || !pwd.next) { toast('请填写原密码和新密码'); return; }
    if (pwd.next.length < 6) { toast('新密码至少 6 位'); return; }
    if (pwd.next !== pwd.confirm) { toast('两次输入的新密码不一致'); return; }
    setBusy('pwd');
    try {
      await apiPost('/api/account/password', { oldPassword: pwd.old, newPassword: pwd.next });
      toast('密码已修改，请用新密码重新登录', 'success');
      setTimeout(() => { window.location.href = '/login'; }, 800);
    } catch (e: any) { toast(e.message); }
    setBusy('');
  };

  const doLogout = async () => {
    if (!window.confirm('确定退出当前账号吗？（学习数据会保留在本机）')) return;
    await logout();
    nav('/login', { replace: true });
  };

  const activateLicense = async () => {
    setLicenseErr('');
    const c = code.trim();
    if (!c) { setLicenseErr('请粘贴项目作者提供的注册码'); return; }
    setActivating(true);
    try {
      const r = await apiPost('/api/license/activate', { code: c });
      setOrig((s: any) => ({ ...s, license: r.license }));
      setCode('');
      setLicenseMsg({ message: r.message || `恭喜系统授权成功！VIP（AI助学）延续至${r.license?.expCn || ''}`, expCn: r.license?.expCn || '', test: r.test });
      toast('系统授权成功', 'success');
    } catch (e: any) {
      setLicenseErr(e.message || '激活失败，请检查注册码');
      toast(e.message || '激活失败，请检查注册码');
    }
    setActivating(false);
  };

  const reimport = async () => {
    setBusy('reimport');
    try { const r = await apiPost('/api/admin/reimport'); toast(`题库已重新导入：共 ${r.bank.total} 题（真题 ${r.bank.real} / 章节 ${r.bank.practice} / 变式 ${r.bank.variant}）`, 'success'); }
    catch (e: any) { toast(e.message); }
    setBusy('');
  };

  const resetData = async () => {
    if (!window.confirm('确定重置全部学习数据吗？\n将清空：答题记录、掌握度、错题本、XP/成就、考试记录、学习计划、番茄钟记录与宠物成长。\n（题库、讲义、通俗教程、示意图、视频、系统授权与个人档案会保留）')) return;
    if (!window.confirm('再次确认：此操作不可恢复。')) return;
    setBusy('reset');
    try { await apiPost('/api/settings/reset'); toast('学习数据已重置', 'success'); setTimeout(() => window.location.reload(), 600); }
    catch (e: any) { toast(e.message); }
    setBusy('');
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">设置</div>
          <div className="page-sub">本地多用户版：每个账号的学习数据互相隔离，保存在本机 data/app.db 与 data/uploads；试卷地区（北京卷 / 贵州卷 / 新课标Ⅰ卷 / 天津卷 / 上海卷）在注册时选定、注册后不可更改；AI 功能使用 DeepSeek，需通过系统注册码授权后启用。</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-soft" onClick={() => nav('/backup')}><RefreshCw size={15} /> 备份与更新</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}><Save size={15} /> {saving ? '保存中…' : '保存设置'}</button>
        </div>
      </div>

      <div className="settings-grid">
        <div className="card">
          <div className="card-title"><User size={17} /> 学习档案</div>
          <div className="card-sub mb-3">用于今日问候、倒计时与每日计划</div>
          <div className="field mb-2">
            <label><MapPin size={13} style={{ verticalAlign: -2 }} /> 试卷地区（数学）</label>
            <div className="card card-soft card-flat" style={{ padding: '10px 12px', borderRadius: 12 }}>
              <span className="strong">{ri.paperTitle}</span>
              {orig.province && <span className="muted small"> · 考生省份：{orig.provinceLabel || provinceLabel(orig.province)}</span>}
              <span className="muted small"> · {ri.structureText} · {ri.yearsText}</span>
            </div>
            <div className="hint">试卷地区在注册时选定，<span className="strong">注册后不可更改</span>；题库、真题实战、得分位、预估分与增分模块都只按该地区展示。山东/浙江/江苏数学同用新课标Ⅰ卷，省份仅用于标识。如需更换地区，请退出后注册一个新账号。</div>
          </div>
          <div className="field mb-2">
            <label>称呼</label>
            <input className="input" value={f.user_name || ''} onChange={(e) => set('user_name', e.target.value)} placeholder="同学" />
          </div>
          <div className="grid cols-2" style={{ gap: 12 }}>
            <div className="field">
              <label>高考日期</label>
              <input className="input" type="date" value={f.exam_date || ''} onChange={(e) => set('exam_date', e.target.value)} />
              <div className="hint">用于首页倒计时，默认 2027-06-07</div>
            </div>
            <div className="field">
              <label>每日目标时长（分钟）</label>
              <input className="input" type="number" min={10} max={180} value={f.daily_minutes || ''} onChange={(e) => set('daily_minutes', e.target.value)} />
              <div className="hint">建议 25–45 分钟，重在每日出现</div>
            </div>
            <div className="field">
              <label>目标分数（/150）</label>
              <input className="input" type="number" min={60} max={150} value={f.target_score || ''} onChange={(e) => set('target_score', e.target.value)} />
              <div className="hint">冲刺清北建议 140+</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title"><KeyRound size={17} /> 账号与安全</div>
          <div className="card-sub mb-3">当前登录账号：<span className="strong">{orig.username}</span>（{orig.displayName}）。本机多个账号的学习数据互不影响。</div>
          <div className="row between wrap mb-2">
            <span className="badge badge-green">已登录 · {ri.paperTitle}</span>
            <button className="btn btn-ghost btn-sm" onClick={doLogout}><LogOut size={14} /> 退出登录 / 切换账号</button>
          </div>
          <div className="sep" />
          <div className="strong" style={{ fontSize: 14, marginBottom: 8 }}>修改密码</div>
          <div className="grid cols-2" style={{ gap: 12 }}>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label>原密码</label>
              <input className="input" type="password" value={pwd.old} onChange={(e) => setPwd({ ...pwd, old: e.target.value })} autoComplete="current-password" placeholder="输入当前密码" />
            </div>
            <div className="field">
              <label>新密码</label>
              <input className="input" type="password" value={pwd.next} onChange={(e) => setPwd({ ...pwd, next: e.target.value })} autoComplete="new-password" placeholder="至少 6 位" />
            </div>
            <div className="field">
              <label>确认新密码</label>
              <input className="input" type="password" value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} autoComplete="new-password" placeholder="再输入一次" />
            </div>
          </div>
          <div className="row mt-2 wrap">
            <button className="btn btn-soft btn-sm" onClick={changePwd} disabled={busy === 'pwd'}><KeyRound size={14} /> {busy === 'pwd' ? '提交中…' : '修改密码'}</button>
            <span className="tiny muted">修改成功后需要重新登录</span>
          </div>
        </div>

        <div className="card" data-testid="license-card">
          <div className="card-title"><ShieldCheck size={17} /> 系统注册码</div>
          <div className="card-sub mb-3">输入注册码并保存后，系统解密还原 API Key 并测试 DeepSeek 连接；成功后开启 VIP（AI 助学）至授权期限</div>

          {lic.active ? (
            <div className="card card-flat" style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--green-soft)', border: '1px solid rgba(47,122,89,.25)' }}>
              <div className="strong" style={{ color: 'var(--green-dark)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} /> VIP（AI助学）已授权
              </div>
              <div className="small mt-1">有效期至 <span className="strong">{lic.expCn || lic.exp}</span> · 剩余 {lic.daysLeft} 天</div>
            </div>
          ) : lic.reason === 'expired' ? (
            <div className="card card-flat" style={{ padding: '12px 14px', borderRadius: 12, background: '#fdecec', border: '1px solid #f0c4c4' }}>
              <div className="strong" style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertCircle size={16} /> 授权已过期
              </div>
              <div className="small mt-1">已于 <span className="strong">{lic.expCn || lic.exp}</span> 到期，AI 功能已暂停；基础学习功能仍可正常使用。</div>
            </div>
          ) : (
            <div className="card card-flat" style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--amber-soft)', border: '1px solid #e6d2a4' }}>
              <div className="strong" style={{ color: '#8a5a12', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={16} /> 未授权（仅基础功能可用）
              </div>
              <div className="small mt-1">题库、真题、错题本、学习地图、学习计划、小测、闪卡等基础功能不受影响；AI 功能需输入注册码后启用。</div>
            </div>
          )}

          <div className="field mt-3">
            <label>注册码</label>
            <textarea
              className="input license-code-input"
              rows={4}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="粘贴项目作者提供的注册码（GKL1. 开头，可跨行）"
              spellCheck={false}
              autoComplete="off"
            />
            <div className="hint">注册码内已加密 API Key 与授权期限；保存后系统会先测试 DeepSeek 连接，测试成功才会生效，API Key 不会在页面回显。</div>
          </div>
          <div className="row mt-2 wrap" style={{ gap: 10 }}>
            <button className="btn btn-primary" onClick={activateLicense} disabled={activating}>
              {activating ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
              {activating ? '正在解密并测试 DeepSeek 连接…' : '保存并激活'}
            </button>
            {licenseErr && <span className="badge badge-red"><AlertCircle size={12} /> {licenseErr}</span>}
          </div>
          <div className="lock-note mt-3">
            <Phone size={16} />
            <div className="tiny">请联系项目作者（{LICENSE_CONTACT.name}，{LICENSE_CONTACT.phones.join('、')}）获取注册码。注册码与授权期限绑定，一码一授权；到期后请联系作者续期。</div>
          </div>
        </div>

        <div className="card">
          <div className="card-title"><Database size={17} /> 题库与内容</div>
          <div className="card-sub mb-3">真题语料位于 data/corpus/beijing-YYYY.json，章节练习位于 data/practice-seed.json</div>
          <div className="row wrap">
            <button className="btn btn-soft" onClick={reimport} disabled={busy === 'reimport'}><RefreshCw size={15} /> {busy === 'reimport' ? '正在导入…' : '重新导入题库与种子讲义'}</button>
          </div>
          <div className="tiny muted mt-2">如果后台更新了语料文件或生成了新的讲义/练习，点击此处即可热更新入库。</div>
          <div className="sep" />
          <div className="card-title" style={{ color: 'var(--red)' }}><Trash2 size={16} /> 重置学习数据</div>
          <div className="card-sub mb-2">清空答题记录、掌握度、错题本、XP、成就与考试记录；保留题库、讲义、视频、系统授权和设置。</div>
          <button className="btn btn-danger-soft" onClick={resetData} disabled={busy === 'reset'}>{busy === 'reset' ? '正在重置…' : '重置全部学习数据'}</button>
        </div>

        <div className="card">
          <div className="card-title"><BookOpen size={17} /> 使用说明</div>
          <div className="mt-2 small" style={{ lineHeight: 1.9 }}>
            <div><span className="strong">启动：</span>项目根目录执行 <span className="kbd">npm run build</span> 后 <span className="kbd">npm start</span>，浏览器打开 <span className="kbd">http://127.0.0.1:8787</span>。</div>
            <div><span className="strong">系统授权：</span>联系项目作者吴兵（13520011319 / 17611186113）获取注册码后，在本页「系统注册码」中粘贴并激活；授权成功后解锁 AI 助教、AI 讲解、AI 阅卷、AI 变式题、AI 讲义、AI 学习规划与视频转教材，基础功能无需授权即可使用。</div>
            <div><span className="strong">每日闭环：</span>间隔复习 → 核心精学（零基础通俗教程 + 图解 + 系统讲义 + 入门三题）→ 变式闯关 → 每日真题；每步都有即时反馈、掌握度变化与 XP。</div>
            <div><span className="strong">学习计划与番茄钟：</span>「学习计划」可一键生成 7 天模板或让 AI 规划，支持勾选/顺延/增删；右下角小π是 25 分钟番茄钟 + 陪学宠物，专注时长就是宠物成长值。</div>
            <div><span className="strong">增分解锁：</span>基础池掌握度 ≥72% 或预估分 ≥90 解锁中档进阶池；中档池 ≥55% 或预估分 ≥120 解锁清北冲刺池。</div>
            <div><span className="strong">真题来源：</span>北京卷 2018–2026 共 187 题（2018–2019 为理科卷；2020 答案由 AI 求解并标注）；贵州卷（新课标Ⅱ卷）2024–2026 共 57 题（每年 19 题，含多选题）；新课标Ⅰ卷（全国一卷）2024–2026 共 57 题（每年 19 题，含多选题）；天津卷 2024–2026 共 60 题（每年 20 题）；上海卷 2024–2026 共 63 题（每年 21 题）；每题写明出处与来源链接，题库只展示你所在地区的真题。</div>
            <div><span className="strong">AI 内容：</span>章节配套练习、AI 变式题、AI 讲义均在来源/出处中明确标注“AI 命制/生成”，与真题区分。</div>
            <div><span className="strong">视频转教材：</span>上传视频 + 字幕/文字稿 → AI 生成教材要点、教案表格、例题、分层练习与板书提纲。</div>
          </div>
        </div>
      </div>

      <Modal open={!!licenseMsg} onClose={() => setLicenseMsg(null)} title="系统授权成功" width={460}>
        {licenseMsg && (
          <div style={{ textAlign: 'center', padding: '6px 4px 4px' }}>
            <div className="license-success-icon"><CheckCircle2 size={38} /></div>
            <div className="license-success-msg">{licenseMsg.message}</div>
            <div className="tiny muted mt-2" style={{ lineHeight: 1.8 }}>
              DeepSeek 连接测试成功{licenseMsg.test?.latencyMs ? `（${licenseMsg.test.latencyMs}ms）` : ''}，已解锁全部 AI 助学功能。
            </div>
            <div className="row mt-3" style={{ justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => setLicenseMsg(null)}><CheckCircle2 size={15} /> 开始使用</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
