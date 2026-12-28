import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar as RBar, XAxis, Tooltip, CartesianGrid } from 'recharts';
import { BookOpen, Clock3, Flame, Lock, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { apiGet } from '../api';
import { Bar, Loading } from '../components/ui';

export default function ParentPage() {
  const { token = '' } = useParams();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => { apiGet(`/api/public/parent/${encodeURIComponent(token)}`).then(setData).catch((e) => setErr(e.message)); }, [token]);

  if (err) {
    return (
      <div className="parent-shell">
        <div className="card parent-error">
          <div className="serif strong" style={{ fontSize: 20 }}>链接无效或已被撤销</div>
          <div className="small muted mt-2">请向学生索取新的只读链接。{err}</div>
        </div>
      </div>
    );
  }
  if (!data) return <div className="parent-shell"><div className="card"><Loading text="正在加载学情…" /></div></div>;

  const { weekly } = data;
  const est = weekly?.estimated || { current: data.estimated, before: data.estimated, delta: 0 };
  const activity = weekly?.activity || { questions: 0, xp: 0, activeDays: 0, focusMinutes: 0, accuracy: 0 };
  const dailyData = (weekly?.errorProfile ? [] : []);
  void dailyData;

  return (
    <div className="parent-shell">
      <div className="parent-head">
        <div className="row" style={{ gap: 12 }}>
          <div className="brand-mark">π</div>
          <div>
            <div className="serif strong" style={{ fontSize: 22 }}>百日逆袭 · 家长只读视图</div>
            <div className="small muted">{data.studentName} · {data.regionLabel} · {data.examDate.slice(0, 4)} 年高考</div>
          </div>
        </div>
        <span className="badge badge-green"><Lock size={12} /> 只读 · 不可修改任何数据</span>
      </div>

      <div className="parent-hero card">
        <div className="row between wrap" style={{ gap: 16 }}>
          <div>
            <div className="small muted">距高考还有</div>
            <div className="serif strong" style={{ fontSize: 40, color: 'var(--green-dark)' }}>{data.daysLeft}<small style={{ fontSize: 16, color: 'var(--muted)', fontWeight: 400 }}> 天</small></div>
          </div>
          <div>
            <div className="small muted">当前预估分</div>
            <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
              <span className="serif strong" style={{ fontSize: 40 }}>{data.estimated}</span>
              <span className="muted">/ 150</span>
              <span className="badge badge-green">{data.scoreLabel}</span>
            </div>
            <div className="tiny muted">目标 {data.targetScore} 分 · 距目标 {Math.max(0, data.targetScore - data.estimated)} 分</div>
          </div>
          <div>
            <div className="small muted">本周预估分变化</div>
            <div className="row" style={{ gap: 8 }}>
              <span className="serif strong" style={{ fontSize: 32, color: est.delta > 0 ? 'var(--green-dark)' : est.delta < 0 ? 'var(--red)' : 'var(--ink)' }}>
                {est.delta > 0 ? `+${est.delta}` : est.delta}
              </span>
              <span className="badge">{est.before} → {est.current}</span>
            </div>
            <div className="row mt-1" style={{ gap: 6 }}>
              {est.delta > 0 ? <span className="badge badge-green"><TrendingUp size={12} /> 进步中</span> : est.delta < 0 ? <span className="badge badge-red"><TrendingDown size={12} /> 需关注</span> : <span className="badge">保持稳定</span>}
              <span className="badge badge-amber"><Flame size={12} /> 连续学习 {data.streakDays} 天</span>
            </div>
          </div>
        </div>
      </div>

      <div className="stat-strip" style={{ marginTop: 16 }}>
        <div className="stat-card">
          <div className="stat-label"><BookOpen size={13} /> 已掌握知识点</div>
          <div className="stat-value">{data.greens}<small>/ {data.totalKps}</small></div>
          <div className="stat-foot">掌握度 ≥ 85% 且间隔复测通过</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 累计答题</div>
          <div className="stat-value">{data.totalQuestions}<small>题</small></div>
          <div className="stat-foot">累计正确率 {Math.round((data.accuracy || 0) * 100)}%</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Clock3 size={13} /> 近 7 天投入</div>
          <div className="stat-value">{activity.focusMinutes}<small>分钟专注</small></div>
          <div className="stat-foot">本周做题 {activity.questions} 道 · 学习 {activity.activeDays} 天</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Flame size={13} /> 本周经验</div>
          <div className="stat-value">+{activity.xp}<small>XP</small></div>
          <div className="stat-foot">本周有效学习 {data.weeklyActive} / 5 天 · 补签卡 ×{data.shields}</div>
        </div>
      </div>

      <div className="grid cols-2 mt-4">
        <div className="card">
          <div className="card-title">各得分位掌握与涨跌</div>
          <div className="mt-2">
            {(weekly?.slots || []).map((s: any) => (
              <div key={s.id} className="weekly-slot-row">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row between">
                    <span className="strong small">{s.name}</span>
                    <span className="small muted">{s.before} → <span className="strong">{s.after}</span></span>
                  </div>
                  <div className="mt-1"><Bar value={s.mastery} height={6} color={s.mastery >= 0.85 ? 'var(--green)' : s.mastery >= 0.5 ? '#d9a041' : '#d58a6a'} /></div>
                </div>
                <span className={`weekly-delta ${s.delta > 0 ? 'up' : s.delta < 0 ? 'down' : ''}`}>{s.delta > 0 ? `+${s.delta}` : s.delta === 0 ? '—' : s.delta}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-title">近 7 天学习量</div>
            <div style={{ height: 150, marginTop: 8 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekly?.trend || []} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee9dc" />
                  <XAxis dataKey="date" tickFormatter={(d) => String(d).slice(5)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a968f' }} />
                  <Tooltip formatter={(v: any) => [`${v} 分`, '预估分']} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                  <RBar dataKey="estimated" name="预估分" fill="#3f8f6c" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="tiny muted mt-1">柱高为当日预估分走势（按每日快照）。</div>
          </div>

          <div className="card">
            <div className="card-title">下周建议（系统自动生成）</div>
            <div className="mt-2">
              {(weekly?.actions || []).map((a: any, i: number) => (
                <div key={i} className="weekly-action" style={{ cursor: 'default' }}>
                  <span className="weekly-action-no">{i + 1}</span>
                  <div className="grow">
                    <div className="strong small">{a.title}</div>
                    <div className="tiny muted">{a.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="card-title">最近模拟考试成绩</div>
        {(data.exams || []).length === 0 ? <div className="small muted mt-2">还没有全真模拟记录。</div> : (
          <div className="mt-2">
            {data.exams.map((e: any) => (
              <div key={e.id} className="weak-item">
                <div><div className="strong small">{e.title}</div><div className="tiny muted">{new Date(e.created_at).toLocaleString('zh-CN')}</div></div>
                <span className="serif strong" style={{ fontSize: 19 }}>{e.score}<span className="small muted"> / {e.total}</span></span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="parent-foot">
        <Lock size={13} /> 本页面为学生主动分享的只读视图，不显示登录名与密码，不能修改任何数据；数据更新于 {new Date(data.updatedAt).toLocaleString('zh-CN')}。
      </div>
    </div>
  );
}
