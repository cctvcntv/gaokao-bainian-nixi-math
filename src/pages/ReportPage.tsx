import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, BarChart, Bar as RBar, XAxis, Tooltip, CartesianGrid } from 'recharts';
import { Sparkles, TrendingUp, Target, BookOpen, Clock3, Flame, ChevronRight, Loader2 } from 'lucide-react';
import { apiGet, apiPost, pct } from '../api';
import { Bar, Loading, Markdown, StatusDot } from '../components/ui';

const DIMS: { name: string; ids: string[] }[] = [
  { name: '集合与逻辑', ids: ['kp-set', 'kp-logic', 'kp-ineq', 'kp-quad-ineq'] },
  { name: '函数与导数', ids: ['kp-func-concept', 'kp-func-props', 'kp-power', 'kp-exp-log', 'kp-func-zero', 'kp-deriv-basic', 'kp-deriv-mono', 'kp-deriv-zero', 'kp-deriv-proof'] },
  { name: '三角与向量', ids: ['kp-vector', 'kp-complex', 'kp-trig-def', 'kp-trig-graph', 'kp-triangle'] },
  { name: '立体几何', ids: ['kp-solid-basic', 'kp-solid-par', 'kp-solid-perp', 'kp-space-vec'] },
  { name: '解析几何', ids: ['kp-line', 'kp-circle', 'kp-ellipse', 'kp-hyperbola', 'kp-parabola', 'kp-conic-line', 'kp-conic-fixed', 'kp-conic-range'] },
  { name: '数列', ids: ['kp-arith', 'kp-geo', 'kp-seq-sum', 'kp-seq-recur'] },
  { name: '概率统计', ids: ['kp-stats-basic', 'kp-prob-basic', 'kp-counting', 'kp-cond-prob', 'kp-dist', 'kp-normal'] },
  { name: '新定义与综合', ids: ['kp-new-def-seq', 'kp-new-def-set', 'kp-innovation', 'kp-app-model', 'kp-math-culture', 'kp-methods', 'kp-exam-strategy', 'kp-solution-standard', 'kp-choice-hard'] },
];

export default function ReportPage() {
  const nav = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [plan, setPlan] = useState('');
  const [planLoading, setPlanLoading] = useState(false);
  const [planErr, setPlanErr] = useState('');

  useEffect(() => { apiGet('/api/stats').then(setStats).catch(() => {}); }, []);
  if (!stats) return <div className="card"><Loading /></div>;

  const radar = DIMS.map((d) => {
    const list = stats.kps.filter((k: any) => d.ids.includes(k.id));
    const avg = list.length ? list.reduce((s: number, k: any) => s + k.p, 0) / list.length : 0;
    return { dim: d.name, value: Math.round(avg * 100), fullMark: 100 };
  });
  const chartData = stats.daily.map((d: any) => ({ ...d, label: d.date.slice(5) }));

  const genPlan = async () => {
    setPlanLoading(true); setPlanErr('');
    try {
      const d = await apiPost('/api/ai/plan');
      setPlan(d.text);
    } catch (e: any) { setPlanErr(e.message); }
    setPlanLoading(false);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">学情报告</div>
          <div className="page-sub">基于每次作答的 BKT 知识追踪：看得见的分数，来自看得见的掌握度；每一项建议都对应可执行的动作。</div>
        </div>
        <div className="page-actions">
          <span className="badge badge-green"><Target size={12} /> 预估 {stats.boost.estimated} / 150 · {stats.boost.scoreLabel}</span>
          <button className="btn btn-soft btn-sm" onClick={() => nav('/weekly')}><TrendingUp size={14} /> 本周涨跌周报</button>
          <button className="btn btn-ghost btn-sm" onClick={() => nav('/export')}>导出错题本 / PDF</button>
        </div>
      </div>

      <div className="stat-strip" style={{ marginTop: 0 }}>
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 预估分</div>
          <div className="stat-value">{stats.boost.estimated}<small>/ 150</small></div>
          <div className="stat-foot">{stats.boost.scoreLabel}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><BookOpen size={13} /> 掌握知识点</div>
          <div className="stat-value">{stats.greens}<small>/ {stats.kps.length}</small></div>
          <div className="stat-foot">学习中 {stats.ambers} 个 · 未开始 {stats.gray} 个</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><TrendingUp size={13} /> 累计正确率</div>
          <div className="stat-value">{pct(stats.accuracy)}</div>
          <div className="stat-foot">累计答题 {stats.totalQuestions} 道</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Clock3 size={13} /> 累计投入</div>
          <div className="stat-value">{Math.round(stats.totalMs / 60000)}<small>分钟</small></div>
          <div className="stat-foot"><Flame size={12} style={{ verticalAlign: -1 }} /> 连续学习 {stats.streakDays} 天 · Lv.{stats.level}</div>
        </div>
      </div>

      <div className="grid cols-2 mt-4">
        <div className="card">
          <div className="card-title">能力雷达 <span className="small muted" style={{ fontWeight: 400 }}>· 八大板块平均掌握度</span></div>
          <div style={{ height: 290, marginTop: 6 }}>
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radar} outerRadius="72%">
                <PolarGrid stroke="#e7e2d5" />
                <PolarAngleAxis dataKey="dim" tick={{ fontSize: 11.5, fill: '#5d6d64' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar dataKey="value" stroke="#2f7a59" fill="#3f8f6c" fillOpacity={0.3} strokeWidth={2} />
                <Tooltip formatter={(v: any) => [`${v}%`, '掌握度']} contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-title">近 14 天学习量 <span className="small muted" style={{ fontWeight: 400 }}>· 每日做题数</span></div>
          <div style={{ height: 190, marginTop: 10 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee9dc" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a968f' }} interval={1} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} labelFormatter={(l) => `日期 ${l}`} />
                <RBar dataKey="questions" name="做题数" fill="#3f8f6c" radius={[6, 6, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="sep" />
          <div className="grid cols-3" style={{ gap: 10 }}>
            {stats.gradeStats.map((g: any) => (
              <div key={g.grade}>
                <div className="row between small"><span className="strong">{g.grade}</span><span className="muted">{Math.round(g.avg * 100)}%</span></div>
                <div className="mt-1"><Bar value={g.avg} color={g.grade === '高一' ? '#48a077' : g.grade === '高二' ? '#d9a041' : '#8977dd'} height={6} /></div>
                <div className="tiny muted mt-1">掌握 {g.green}/{g.total} · 做题 {g.attempts}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid cols-2 mt-4">
        <div className="card">
          <div className="card-title">最该优先补齐的知识点</div>
          {stats.weak.length === 0 ? (
            <div className="muted small mt-2">完成一些练习后，这里会按掌握度从低到高列出薄弱点。</div>
          ) : (
            <div className="mt-1">
              {stats.weak.map((k: any) => (
                <div key={k.id} className="weak-item">
                  <div className="grow">
                    <div className="row" style={{ gap: 7 }}><StatusDot status={k.status} /><span className="strong" style={{ fontSize: 14 }}>{k.name}</span></div>
                    <div className="tiny muted" style={{ marginLeft: 15 }}>{k.grade} · 掌握度 {pct(k.p)} · 已练 {k.attempts} 题</div>
                  </div>
                  <button className="btn btn-soft btn-sm" onClick={() => nav(`/learn/${k.id}`)}>去巩固 <ChevronRight size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="row between">
            <div className="card-title"><Sparkles size={17} /> AI 学习建议</div>
            <button className="btn btn-soft btn-sm" onClick={genPlan} disabled={planLoading}>{planLoading ? '生成中…' : plan ? '重新生成' : '生成建议'}</button>
          </div>
          {planLoading && <div className="loading"><Loader2 size={15} className="spin" /> 正在结合你的掌握度数据生成可执行计划…</div>}
          {planErr && <div className="small mt-2" style={{ color: 'var(--red)' }}>{planErr}</div>}
          {!plan && !planLoading && !planErr && <div className="small muted mt-2">让 AI 教练根据你的预估分、薄弱点与剩余天数，给出本周三件事和今日 30 分钟微计划。</div>}
          {plan && <div className="advice-box mt-2"><Markdown>{plan}</Markdown></div>}
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between wrap" style={{ gap: 8 }}>
          <div>
            <div className="card-title">错因画像 <span className="small muted" style={{ fontWeight: 400 }}>· 已标注 {stats.errorProfile?.total || 0} 次</span></div>
            <div className="card-sub">做题答错后选一个错因标签，系统会按周汇总，并在周报里给出矫正建议。</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => nav('/weekly')}>查看周报明细 →</button>
        </div>
        {!stats.errorProfile?.total ? (
          <div className="small muted mt-2">还没有错因标注。下一次答错时，在解析下方点「概念不清 / 计算失误 / 审题偏差 / 思路不会 / 时间不够」，这里就会生成你的错因画像。</div>
        ) : (
          <div className="error-profile-grid mt-2">
            {stats.errorProfile.tags.filter((t: any) => t.count > 0).map((t: any) => (
              <div key={t.id} className="error-profile-card">
                <div className="row between"><span className="strong">{t.label}</span><span className="badge badge-amber">{t.count} 次 · {t.share}%</span></div>
                <div className="mt-1"><Bar value={t.share / 100} height={6} color={t.id === 'concept' ? '#d58a6a' : t.id === 'computation' ? '#d9a041' : t.id === 'reading' ? '#8a76dd' : t.id === 'strategy' ? '#3f7fb5' : '#3f8f6c'} /></div>
                <div className="tiny muted mt-1">{t.hint}</div>
                {t.kps?.length > 0 && (
                  <div className="row wrap mt-1" style={{ gap: 5 }}>
                    {t.kps.slice(0, 3).map((k: any) => <span key={k.id} className="chip tiny">{k.name} ×{k.count}</span>)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card mt-4">
        <div className="row between">
          <div className="card-title">成就墙 <span className="small muted" style={{ fontWeight: 400 }}>· 已解锁 {stats.achievements.filter((a: any) => a.unlocked).length} / {stats.achievements.length}</span></div>
        </div>
        <div className="ach-grid mt-2">
          {stats.achievements.map((a: any) => (
            <div key={a.id} className={`ach-card ${a.unlocked ? '' : 'locked'}`}>
              <div className="ach-icon">{a.icon}</div>
              <div className="ach-name">{a.name}</div>
              <div className="ach-desc">{a.desc}</div>
              {a.unlocked && a.unlockedAt && <div className="tiny" style={{ color: 'var(--green)', marginTop: 3 }}>{new Date(a.unlockedAt).toLocaleDateString('zh-CN')} 解锁</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
