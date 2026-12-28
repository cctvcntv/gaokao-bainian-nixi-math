import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import {
  ArrowRight, Copy, Link2, Printer, RefreshCw, Share2, Trash2, TrendingDown, TrendingUp,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '../api';
import { Bar, Loading, useToast } from '../components/ui';

export default function WeeklyPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [share, setShare] = useState<any>(null);
  const [sharing, setSharing] = useState(false);

  const load = () => {
    Promise.all([apiGet('/api/weekly'), apiGet('/api/parent/share')]).then(([w, s]) => { setData(w); setShare(s.share || null); }).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const createShare = async (rotate = false) => {
    setSharing(true);
    try {
      const r = await apiPost('/api/parent/share', { rotate });
      setShare(r.share);
      toast(rotate ? '已生成新的只读链接，旧链接失效' : '已生成家长只读链接', 'success');
    } catch (e: any) { toast(e.message); }
    setSharing(false);
  };
  const revokeShare = async () => {
    if (!window.confirm('撤销后家长将无法再打开该链接，确定撤销吗？')) return;
    try { await apiDelete('/api/parent/share'); setShare(null); toast('已撤销只读链接', 'success'); } catch (e: any) { toast(e.message); }
  };
  const fullUrl = share ? `${window.location.origin}${share.url}` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(fullUrl); toast('只读链接已复制', 'success'); } catch { toast('复制失败，请手动复制'); }
  };

  if (!data) return <div className="card"><Loading text="正在生成你的学情周报…" /></div>;
  const { estimated, activity, slots, topMovers, errorProfile, streak, actions, trend } = data;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">学情周报 · 得分位涨跌</div>
          <div className="page-sub">对比 {data.range.from} 与 {data.range.to} 的预估分与各得分位变化：哪一块涨了、哪一块掉了、下周最值得做的三件事，一目了然。</div>
        </div>
        <div className="page-actions print-hide">
          <button className="btn btn-ghost btn-sm" onClick={() => window.print()}><Printer size={14} /> 打印 / 存 PDF</button>
          <button className="btn btn-ghost btn-sm" onClick={() => nav('/export?type=report')}><Share2 size={14} /> 导出完整报告</button>
        </div>
      </div>

      <div className="weekly-hero card">
        <div className="row between wrap" style={{ gap: 16 }}>
          <div>
            <div className="small muted">本周预估分变化</div>
            <div className="row" style={{ gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <span className="weekly-est">{estimated.current}</span>
              <span className="muted">/ 150 · {data.scoreLabel}</span>
            </div>
            <div className="row mt-1" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className={`badge ${estimated.delta > 0 ? 'badge-green' : estimated.delta < 0 ? 'badge-red' : 'badge'}`}>
                {estimated.delta > 0 ? <TrendingUp size={13} /> : estimated.delta < 0 ? <TrendingDown size={13} /> : null}
                {estimated.delta > 0 ? `较上周 +${estimated.delta} 分` : estimated.delta < 0 ? `较上周 ${estimated.delta} 分` : '与上周持平'}
              </span>
              <span className="badge">上周 {estimated.before} 分</span>
              <span className="badge badge-amber">本周学习 {activity.activeDays} 天 · 做题 {activity.questions} 道</span>
              {streak?.shields > 0 && <span className="badge badge-green">护盾 ×{streak.shields}</span>}
            </div>
          </div>
          <div className="weekly-activity-grid">
            <div className="weekly-act"><div className="v">+{activity.xp}</div><div className="l">本周 XP</div></div>
            <div className="weekly-act"><div className="v">{Math.round(activity.accuracy * 100)}%</div><div className="l">本周正确率</div></div>
            <div className="weekly-act"><div className="v">{activity.focusMinutes}<small>′</small></div><div className="l">番茄专注</div></div>
            <div className="weekly-act"><div className="v">{streak.streakDays}<small>天</small></div><div className="l">连续学习</div></div>
          </div>
        </div>

        {trend?.length > 1 && (
          <div style={{ height: 170, marginTop: 14 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee9dc" />
                <XAxis dataKey="date" tickFormatter={(d) => String(d).slice(5)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a968f' }} />
                <YAxis domain={['dataMin - 5', 'dataMax + 5']} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a968f' }} />
                <Tooltip formatter={(v: any) => [`${v} 分`, '预估分']} labelFormatter={(l) => `日期 ${l}`} contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} />
                <Line type="monotone" dataKey="estimated" stroke="#2f7a59" strokeWidth={2.5} dot={{ r: 2.5, fill: '#2f7a59' }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid cols-2 mt-4">
        <div className="card">
          <div className="card-title">各得分位涨跌 <span className="small muted" style={{ fontWeight: 400 }}>· 分值 × 掌握度变化</span></div>
          <div className="mt-2">
            {slots.map((s: any) => (
              <div key={s.id} className="weekly-slot-row">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row between">
                    <span className="strong small">{s.name} <span className="tiny muted">({s.short})</span></span>
                    <span className="small muted">{s.before} → <span className="strong" style={{ color: 'var(--ink)' }}>{s.after}</span></span>
                  </div>
                  <div className="mt-1"><Bar value={s.mastery} height={6} color={s.mastery >= 0.85 ? 'var(--green)' : s.mastery >= 0.5 ? '#d9a041' : '#d58a6a'} /></div>
                </div>
                <span className={`weekly-delta ${s.delta > 0 ? 'up' : s.delta < 0 ? 'down' : ''}`}>{s.delta > 0 ? `+${s.delta}` : s.delta === 0 ? '—' : s.delta}</span>
              </div>
            ))}
          </div>
          {topMovers?.length > 0 && (
            <div className="tiny muted mt-2">
              本周变化最大：
              {topMovers.map((m: any) => `${m.name} ${m.delta > 0 ? '+' : ''}${m.delta}`).join(' · ')}
            </div>
          )}
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-title">错因画像 <span className="small muted" style={{ fontWeight: 400 }}>· 已标注 {errorProfile.total} 次</span></div>
            {errorProfile.total === 0 ? (
              <div className="small muted mt-2">还没有错因数据。做题答错后点一下错因标签（概念不清 / 计算失误 / 审题偏差 / 思路不会 / 时间不够），周报会帮你找出最该改的习惯。</div>
            ) : (
              <div className="mt-2">
                {errorProfile.tags.filter((t: any) => t.count > 0).map((t: any) => (
                  <div key={t.id} className="error-profile-row">
                    <div className="row between small"><span className="strong">{t.label}</span><span className="muted">{t.count} 次 · {t.share}%</span></div>
                    <div className="mt-1"><Bar value={t.share / 100} height={6} color={t.id === 'concept' ? '#d58a6a' : t.id === 'computation' ? '#d9a041' : t.id === 'reading' ? '#8a76dd' : t.id === 'strategy' ? '#3f7fb5' : '#3f8f6c'} /></div>
                    <div className="tiny muted mt-1">{t.hint}{t.kps?.length ? ` · 高频：${t.kps.map((k: any) => k.name).join('、')}` : ''}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title">下周最值得做的三件事</div>
            <div className="mt-2">
              {actions.map((a: any, i: number) => (
                <div key={i} className="weekly-action" onClick={() => nav(a.href)}>
                  <span className="weekly-action-no">{i + 1}</span>
                  <div className="grow">
                    <div className="strong small">{a.title}</div>
                    <div className="tiny muted">{a.desc}</div>
                  </div>
                  <ArrowRight size={15} color="var(--muted)" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card mt-4 print-hide">
        <div className="row between wrap" style={{ gap: 12 }}>
          <div style={{ minWidth: 260 }}>
            <div className="card-title"><Link2 size={17} /> 家长只读视图</div>
            <div className="card-sub">生成一个只读链接，家长打开就能看到预估分、学习时长、得分位涨跌与薄弱点；看不到用户名、密码，也不能修改任何数据。链接可随时撤销或更换。</div>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {!share ? (
              <button className="btn btn-primary" onClick={() => createShare(false)} disabled={sharing}><Link2 size={15} /> {sharing ? '生成中…' : '生成家长只读链接'}</button>
            ) : (
              <>
                <button className="btn btn-primary" onClick={copy}><Copy size={15} /> 复制链接</button>
                <a className="btn btn-soft" href={fullUrl} target="_blank" rel="noreferrer">预览</a>
                <button className="btn btn-ghost" onClick={() => createShare(true)} disabled={sharing}><RefreshCw size={14} /> 更换链接</button>
                <button className="btn btn-ghost" onClick={revokeShare}><Trash2 size={14} /> 撤销</button>
              </>
            )}
          </div>
        </div>
        {share && (
          <div className="share-url-box mt-3">
            <span className="small muted">只读链接（长期有效，可随时更换或撤销）：</span>
            <code>{fullUrl}</code>
          </div>
        )}
      </div>
    </div>
  );
}
