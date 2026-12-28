import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, Download, Upload, ShieldCheck, RefreshCw, CheckCircle2, AlertCircle, Loader2, Rocket, FileText, History } from 'lucide-react';
import { apiGet, apiPost } from '../api';
import { useAuth } from '../auth';
import { regionInfo } from '../regions';
import { Loading, Modal, useToast } from '../components/ui';

const TABLE_LABELS: Record<string, string> = {
  attempts: '答题记录', mastery: '知识点掌握', review_items: '错题本', daily: '每日学习',
  achievements: '成就', exams: '模考记录', plan_tasks: '学习计划', focus_sessions: '番茄专注',
  chat_messages: 'AI 对话', videos: '视频课程', score_snapshots: '预估快照', share_links: '家长链接',
  streak_state: '连续学习', flashcard_reviews: '闪卡复习', quick_quizzes: '限时小测',
  campaign_badges: '作战徽章', pet: '陪学宠物',
};

function fmtTime(s?: string) {
  if (!s) return '—';
  try { return new Date(s).toLocaleString('zh-CN'); } catch { return s; }
}
function fmtSize(n?: number) {
  const v = Number(n) || 0;
  if (!v) return '—';
  if (v > 1048576) return `${(v / 1048576).toFixed(2)} MB`;
  if (v > 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${v} B`;
}

export default function BackupPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, region, regionLabel } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const [summary, setSummary] = useState<any>(null);
  const [exporting, setExporting] = useState(false);

  const [preview, setPreview] = useState<any>(null);
  const [showImport, setShowImport] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importErr, setImportErr] = useState('');
  const [importDone, setImportDone] = useState<any>(null);

  const [updateStatus, setUpdateStatus] = useState<any>(null);
  const [updateCheck, setUpdateCheck] = useState<any>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateApplying, setUpdateApplying] = useState(false);
  const [updateErr, setUpdateErr] = useState('');
  const [updateMsg, setUpdateMsg] = useState('');

  const loadSummary = async () => {
    try { setSummary(await apiGet('/api/backup/summary')); } catch (e: any) { toast(e.message); }
  };
  const loadUpdateStatus = async () => {
    try { setUpdateStatus(await apiGet('/api/update/status')); } catch (e: any) { toast(e.message); }
  };
  useEffect(() => { loadSummary(); loadUpdateStatus(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const exportBackup = async () => {
    setExporting(true);
    try {
      const r = await fetch('/api/backup/export');
      if (!r.ok) {
        let msg = `导出失败（${r.status}）`;
        try { const j = await r.json(); if (j?.error) msg = j.error; } catch { /* ignore */ }
        throw new Error(msg);
      }
      const blob = await r.blob();
      const cd = r.headers.get('Content-Disposition') || '';
      const m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
      let filename = `高考百日逆袭-学习数据备份-${user?.username || 'user'}.json`;
      if (m) { try { filename = decodeURIComponent(m[1]); } catch { /* ignore */ } }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('学习数据备份已导出，请妥善保存 .json 文件', 'success');
    } catch (e: any) { toast(e.message || '导出失败'); }
    setExporting(false);
  };

  const chooseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) { toast('备份文件超过 30 MB，无法导入'); return; }
    setImportErr('');
    try {
      const text = await file.text();
      let obj: any;
      try { obj = JSON.parse(text); } catch { throw new Error('文件不是合法 JSON，请选择本系统导出的学习数据备份文件'); }
      if (!obj || obj.kind !== 'bainian-nixi-learning-backup') throw new Error('不是本系统导出的学习数据备份文件（缺少备份标识）');
      if (obj.schemaVersion !== 1) throw new Error(`不支持的备份版本：${obj.schemaVersion}`);
      if (obj.account?.region !== region) {
        const srcLabel = regionInfo(obj.account?.region).label;
        throw new Error(`备份地区为「${srcLabel}」，当前账号为「${regionInfo(region).label}」；请在相同试卷地区的账号中恢复`);
      }
      setPreview({ ...obj, _fileName: file.name, _fileSize: file.size });
      setShowImport(true);
    } catch (err: any) { toast(err.message || '无法读取备份文件'); }
  };

  const confirmImport = async () => {
    if (!preview) return;
    setImporting(true); setImportErr('');
    try {
      const r = await apiPost('/api/backup/import', preview);
      setShowImport(false);
      setPreview(null);
      setImportDone(r);
      await loadSummary();
    } catch (e: any) {
      setImportErr(e.message || '恢复失败');
    }
    setImporting(false);
  };

  const checkUpdate = async () => {
    setUpdateChecking(true); setUpdateErr('');
    try {
      const r = await apiGet('/api/update/check');
      setUpdateCheck(r);
      if (!r.hasUpdate) toast(`当前已是最新版本 v${r.currentVersion}`, 'success');
    } catch (e: any) {
      setUpdateErr(e.message || '检查更新失败');
    }
    setUpdateChecking(false);
  };

  const applyUpdate = async () => {
    if (!updateCheck?.hasUpdate) return;
    const target = updateCheck.latestVersion;
    if (!window.confirm(`确定更新到 v${target} 吗？\n\n将下载并校验更新包，替换网站程序文件后自动重启服务；\n学习数据与系统授权不受影响。更新前会自动备份旧程序文件。`)) return;
    setUpdateApplying(true); setUpdateErr(''); setUpdateMsg('正在下载、校验并应用更新…');
    try {
      const r = await apiPost('/api/update/apply', {});
      const ver = r.toVersion || target;
      setUpdateMsg(`更新已写入（v${ver}），正在等待服务重启…`);
      let ok = false;
      for (let i = 0; i < 60; i++) {
        await new Promise((res) => setTimeout(res, 800));
        try {
          const h = await fetch('/api/health', { cache: 'no-store' }).then((x) => x.json());
          if (h?.ok && h.version === ver) { ok = true; break; }
        } catch { /* 服务重启中，继续等待 */ }
      }
      if (ok) {
        toast(`已更新到 v${ver}，页面即将刷新`, 'success');
        setTimeout(() => window.location.reload(), 800);
      } else {
        setUpdateErr('更新文件已应用，但服务重启超时；请关闭并重新启动程序后刷新页面。');
        setUpdateApplying(false);
      }
    } catch (e: any) {
      setUpdateErr(e.message || '更新失败');
      setUpdateApplying(false);
    }
  };

  if (!summary) return <div className="card"><Loading text="正在读取当前账号学习数据概况…" /></div>;

  const st = summary.stats || {};
  const srcLabel = updateStatus?.config?.builtin ? '内置更新源（data/updates）' : (updateStatus?.config?.manifestUrl || '—');
  const lastState = updateStatus?.state;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">备份与更新</div>
          <div className="page-sub">重装系统前先导出学习数据，重装后登录同地区账号导入即可恢复；也可在此检查并在线更新网站系统到最新版本。</div>
        </div>
      </div>

      <div className="backup-grid">
        <div className="card">
          <div className="card-title"><Database size={17} /> 学习数据备份与恢复</div>
          <div className="card-sub mb-3">
            当前账号：<span className="strong">{summary.account?.username}</span> · {regionLabel} · 应用版本 v{summary.appVersion}
          </div>

          <div className="backup-stat-grid">
            <div><div className="backup-stat-num">{st.totalAttempts ?? 0}</div><div className="tiny muted">累计答题</div></div>
            <div><div className="backup-stat-num">{st.wrongQuestions ?? 0}</div><div className="tiny muted">错题本</div></div>
            <div><div className="backup-stat-num">{st.planTasks ?? 0}</div><div className="tiny muted">计划任务</div></div>
            <div><div className="backup-stat-num">{st.exams ?? 0}</div><div className="tiny muted">模考记录</div></div>
            <div><div className="backup-stat-num">{st.focusSessions ?? 0}</div><div className="tiny muted">番茄专注</div></div>
            <div><div className="backup-stat-num">{st.flashcards ?? 0}</div><div className="tiny muted">闪卡复习</div></div>
          </div>

          <div className="sep" />
          <div className="strong" style={{ fontSize: 14, marginBottom: 6 }}>① 导出学习数据（重装前请先导出）</div>
          <div className="tiny muted mb-2" style={{ lineHeight: 1.8 }}>
            导出文件为 JSON 备份，包含：答题记录、知识点掌握、错题本、每日学习、成就、模考、学习计划、番茄专注、AI 对话、视频文字稿、预估快照、闪卡复习、小测、作战徽章、宠物与个人偏好。
            <span className="strong">不包含</span>账号密码、系统授权/注册码/API Key、题库与讲义内容、已上传的原始视频文件。
          </div>
          <button className="btn btn-primary" onClick={exportBackup} disabled={exporting}>
            {exporting ? <Loader2 size={15} className="spin" /> : <Download size={15} />} {exporting ? '正在打包导出…' : '导出学习数据（.json）'}
          </button>

          <div className="sep" />
          <div className="strong" style={{ fontSize: 14, marginBottom: 6 }}>② 导入备份恢复学习数据</div>
          <div className="tiny muted mb-2" style={{ lineHeight: 1.8 }}>
            <span className="strong">重装系统恢复步骤：</span>重装前导出备份 → 重装系统并重新安装「高考百日逆袭（数学）」→ 注册/登录<strong>相同试卷地区</strong>的账号（或使用默认账号）→ 在此选择备份文件导入。导入会<span className="strong">覆盖当前账号</span>的学习数据，不影响其他账号、题库内容与系统授权（AI 授权需重新输入注册码激活）。
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={chooseFile} />
          <button className="btn btn-soft" onClick={() => fileRef.current?.click()}><Upload size={15} /> 选择备份文件并恢复…</button>
        </div>

        <div className="card">
          <div className="card-title"><RefreshCw size={17} /> 系统在线更新</div>
          <div className="card-sub mb-3">点击检查并更新网站系统到最新版本；更新前自动备份旧程序文件到 data/update-backups，学习数据不受影响。</div>

          <div className="card card-soft card-flat" style={{ padding: '12px 14px', borderRadius: 12 }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <span className="strong">当前版本</span>
              <span className="badge badge-green">v{updateStatus?.currentVersion || summary.appVersion}</span>
            </div>
            <div className="tiny muted mt-1" style={{ wordBreak: 'break-all' }}>更新源：{srcLabel}</div>
            <div className="tiny muted mt-1">可在 data/update-config.json 中配置 manifestUrl（支持 HTTPS 远程更新清单或内置 /updates/manifest.json）</div>
          </div>

          {lastState && (
            <div className="tiny muted mt-2" style={{ lineHeight: 1.8 }}>
              <History size={13} style={{ verticalAlign: -2 }} /> 上次更新：v{lastState.fromVersion} → v{lastState.toVersion}（{fmtTime(lastState.updatedAt)}）
            </div>
          )}

          <div className="row mt-3 wrap" style={{ gap: 10 }}>
            <button className="btn btn-primary" onClick={checkUpdate} disabled={updateChecking || updateApplying}>
              {updateChecking ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
              {updateChecking ? '正在检查更新…' : '检查更新'}
            </button>
            {updateCheck && !updateCheck.hasUpdate && (
              <span className="badge badge-green"><CheckCircle2 size={12} /> 已是最新版本 v{updateCheck.currentVersion}</span>
            )}
          </div>

          {updateCheck?.hasUpdate && (
            <div className="card card-flat mt-3" style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--amber-soft)', border: '1px solid #e6d2a4' }}>
              <div className="strong" style={{ color: '#8a5a12' }}><Rocket size={15} style={{ verticalAlign: -3 }} /> 发现新版本 v{updateCheck.latestVersion}</div>
              <div className="tiny mt-1" style={{ lineHeight: 1.8 }}>
                当前 v{updateCheck.currentVersion} · 发布时间：{fmtTime(updateCheck.publishedAt)} · 更新包：{fmtSize(updateCheck.size)}
                {updateCheck.notes ? <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>更新说明：{updateCheck.notes}</div> : null}
              </div>
              <button className="btn btn-primary mt-2" onClick={applyUpdate} disabled={updateApplying}>
                {updateApplying ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                {updateApplying ? '正在更新，请勿关闭…' : `立即更新到 v${updateCheck.latestVersion}`}
              </button>
              {updateApplying && <div className="tiny mt-2" style={{ lineHeight: 1.8 }}><FileText size={12} style={{ verticalAlign: -2 }} /> {updateMsg || '正在处理…'}</div>}
            </div>
          )}

          {updateErr && <div className="mt-2"><span className="badge badge-red"><AlertCircle size={12} /> {updateErr}</span></div>}

          <div className="lock-note mt-3">
            <ShieldCheck size={16} />
            <div className="tiny" style={{ lineHeight: 1.8 }}>
              更新包通过 SHA-256 完整性校验并验证版本号，更新后自动重启服务；若更新失败会回滚。更新源由项目作者发布，请仅使用可信更新清单。
            </div>
          </div>
        </div>
      </div>

      <Modal open={showImport} onClose={() => { if (!importing) { setShowImport(false); setPreview(null); setImportErr(''); } }} title="确认恢复学习数据" width={560}>
        {preview && (
          <div>
            <div className="small" style={{ lineHeight: 1.9 }}>
              <div><span className="strong">备份文件：</span>{preview._fileName}（{fmtSize(preview._fileSize)}）</div>
              <div><span className="strong">来源账号：</span>{preview.account?.username} · {regionInfo(preview.account?.region).label}</div>
              <div><span className="strong">导出时间：</span>{fmtTime(preview.exportedAt)} · 备份版本 v{preview.appVersion || '—'}</div>
            </div>
            <div className="backup-preview-counts mt-3">
              {Object.entries(preview.data?.tables || {}).filter(([, rows]: any) => Array.isArray(rows) && rows.length > 0).map(([k, rows]: any) => (
                <span key={k} className="badge badge-soft">{TABLE_LABELS[k] || k}：{rows.length}</span>
              ))}
            </div>
            <div className="lock-note mt-3">
              <AlertCircle size={16} />
              <div className="tiny">导入会<span className="strong">覆盖当前账号（{user?.username}）的全部学习数据</span>，账号密码、试卷地区、题库内容与系统授权不受影响。建议先导出当前数据作为备份。</div>
            </div>
            {importErr && <div className="login-err mt-2">{importErr}</div>}
            <div className="row mt-3 wrap" style={{ justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn btn-soft" onClick={() => { setShowImport(false); setPreview(null); }} disabled={importing}>取消</button>
              <button className="btn btn-primary" onClick={confirmImport} disabled={importing}>
                {importing ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
                {importing ? '正在恢复…' : '确认恢复（覆盖当前学习数据）'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!importDone} onClose={() => { setImportDone(null); window.location.href = '/'; }} title="学习数据已恢复" width={460}>
        {importDone && (
          <div style={{ textAlign: 'center', padding: '4px 2px' }}>
            <div className="license-success-icon"><CheckCircle2 size={38} /></div>
            <div className="strong" style={{ fontSize: 18, marginTop: 10 }}>学习数据恢复成功！</div>
            <div className="small muted mt-2" style={{ lineHeight: 1.9 }}>
              已恢复答题记录 {importDone.counts?.attempts ?? 0} 条、错题 {importDone.counts?.review_items ?? 0} 道、知识点掌握 {importDone.counts?.mastery ?? 0} 个、计划任务 {importDone.counts?.plan_tasks ?? 0} 项。
              {importDone.sourceAccount?.username ? <div>来源账号：{importDone.sourceAccount.username}</div> : null}
            </div>
            <div className="row mt-3" style={{ justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => { setImportDone(null); window.location.href = '/'; }}>进入今日学习</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
