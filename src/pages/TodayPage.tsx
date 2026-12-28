import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip, CartesianGrid } from 'recharts';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Flame, RotateCcw, Sparkles, Swords, Target, Trophy, Zap, ChevronRight, CalendarCheck, Plus, Circle, Layers, Flag, Share2, Shield } from 'lucide-react';
import { apiGet, apiPut, greeting, todayLabel, pct } from '../api';
import { useAuth } from '../auth';
import { Bar as MiniBar, Loading, Ring, Stars, StatusDot, useToast } from '../components/ui';
import TodayPoster from '../components/TodayPoster';

const ICONS: Record<string, any> = { review: RotateCcw, learn: BookOpen, practice: Swords, 'daily-real': Target };

export default function TodayPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { regionLabel } = useAuth();
  const [today, setToday] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [planData, setPlanData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [posterOpen, setPosterOpen] = useState(false);

  useEffect(() => {
    Promise.all([apiGet('/api/today'), apiGet('/api/stats'), apiGet('/api/plan').catch(() => null)]).then(([t, s, p]) => { setToday(t); setStats(s); setPlanData(p); }).catch((e) => setErr(e.message));
  }, []);

  const togglePlanTask = async (t: any) => {
    try {
      const updated = await apiPut(`/api/plan/tasks/${t.id}`, { done: !t.done });
      setPlanData((d: any) => {
        if (!d) return d;
        const list = (d.byDate[d.today] || []).map((x: any) => (x.id === t.id ? updated : x));
        return { ...d, byDate: { ...d.byDate, [d.today]: list }, summary: { ...d.summary, todayDone: list.filter((x: any) => x.done).length } };
      });
      if (updated.done) {
        toast('完成一项，很棒！', 'success');
        window.dispatchEvent(new CustomEvent('pet:cheer'));
      }
    } catch (e: any) { toast(e.message); }
  };

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!today || !stats) return <div className="card"><Loading text="正在准备今日计划…" /></div>;

  const { plan, summary } = today;
  const nextTask = plan.tasks.find((t: any) => t.total > 0 && t.done < t.total) || plan.tasks[0];
  const nextLabel = nextTask.done >= nextTask.total && nextTask.total > 0 ? '再加练一组' : nextTask.cta;
  const nextHref = nextTask.done >= nextTask.total && nextTask.total > 0 && nextTask.kind !== 'review' ? (nextTask.kind === 'learn' ? nextTask.href : '/quiz?mode=practice') : nextTask.href;
  const newAch = stats.achievements.filter((a: any) => a.unlocked).slice(-3).reverse();
  const maxQ = Math.max(1, ...stats.daily.map((d: any) => d.questions));
  const chartData = stats.daily.map((d: any) => ({ ...d, label: d.date.slice(5), fill: d.questions ? '#3f8f6c' : '#e7e2d5' }));
  const planTasks: any[] = planData?.byDate?.[planData?.today] || [];
  const planDone = planTasks.filter((t) => t.done).length;
  const todayRow = stats.daily.find((d: any) => d.date === plan.date) || { questions: 0, xp: 0 };

  return (
    <div>
      <div className="hero">
        <div className="hero-inner">
          <div>
            <div className="hero-greet">{todayLabel()} · {greeting()}，{today.settings.user_name}</div>
            <div className="hero-title">
              {plan.progress >= 100 ? '今日计划已完成，漂亮！' : plan.progress > 0 ? '节奏正好，把今天走完' : '把今天的每一环，都变成得分'}
            </div>
            <div className="hero-sub">
              {plan.progress >= 100
                ? '大脑在睡眠中会继续巩固今天学过的内容。可以提前看看错题，或者去挑战一套真题。'
                : `今日 ${plan.doneUnits}/${plan.totalUnits} 个学习单元 · 建议 ${today.settings.daily_minutes} 分钟 · 先复习，再精学，最后闯关，每一步都有即时反馈。`}
            </div>
            <div className="hero-pills">
              <span className="hero-pill"><Clock3 size={13} /> 距高考 {summary.daysLeft} 天</span>
              <span className="hero-pill"><Flame size={13} /> 连续学习 {summary.streakDays} 天{summary.shields > 0 ? ` · 护盾 ×${summary.shields}` : ''}</span>
              <span className="hero-pill"><Trophy size={13} /> Lv.{summary.level} · {summary.xp} XP</span>
              <span className="hero-pill"><Shield size={13} /> 本周 {summary.weeklyActive ?? 0} / {summary.weekGoal ?? 5} 天</span>
            </div>
            <div className="hero-cta">
              <button className="btn btn-light btn-lg" onClick={() => nav(nextHref)}>
                {nextLabel} <ArrowRight size={17} />
              </button>
              <button className="btn btn-outline-light" onClick={() => nav('/tutor')}>
                <Sparkles size={15} /> 问问 AI 助教
              </button>
              <button className="btn btn-outline-light" onClick={() => setPosterOpen(true)}>
                <Share2 size={15} /> 生成今日战报
              </button>
            </div>
          </div>
          <div className="hero-ring">
            <Ring value={plan.progress / 100} size={132} stroke={10} color="#9fe0bd" track="rgba(255,255,255,.16)">
              <div>
                <div className="ring-num">{plan.progress}%</div>
                <div className="ring-cap">今日进度</div>
              </div>
            </Ring>
          </div>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 预估分</div>
          <div className="stat-value">{summary.estimated}<small>/ 150</small></div>
          <div className="stat-foot">{summary.scoreLabel}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><BookOpen size={13} /> 已掌握</div>
          <div className="stat-value">{summary.greens}<small>/ {summary.totalKps} 个知识点</small></div>
          <div className="stat-foot">掌握判定：连续答对 + 间隔复测</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Flame size={13} /> 连续学习</div>
          <div className="stat-value">{summary.streakDays}<small>天</small></div>
          <div className="mt-1"><MiniBar value={(summary.weeklyActive || 0) / (summary.weekGoal || 5)} height={6} color="var(--green)" /></div>
          <div className="stat-foot">本周 {summary.weeklyActive ?? 0}/{summary.weekGoal ?? 5} 天达标 · 补签卡 ×{summary.shields ?? 0}{summary.repairedToday ? ' · 今日已自动补签' : ''}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Zap size={13} /> 今日经验</div>
          <div className="stat-value">+{summary.todayXp}<small>XP</small></div>
          <div className="mt-1"><MiniBar value={summary.xp / summary.nextLevelXp} height={6} color="var(--gold)" /></div>
          <div className="stat-foot">Lv.{summary.level} · 距离下一级还差 {Math.max(0, summary.nextLevelXp - summary.xp)} XP</div>
        </div>
      </div>

      <div className="quick-actions mt-4">
        <button className="quick-action-card" onClick={() => nav('/quick10')}>
          <span className="qa-icon" style={{ background: '#e8f4ee', color: '#2f7a59' }}><Swords size={19} /></span>
          <span><span className="qa-title">10 分钟小测</span><span className="qa-sub">10 道客观题 · 交卷出处方</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/flashcards')}>
          <span className="qa-icon" style={{ background: '#f1eefc', color: '#6b58c9' }}><Layers size={19} /></span>
          <span><span className="qa-title">公式闪卡</span><span className="qa-sub">每天 5 张 · 10 秒回忆</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/campaign')}>
          <span className="qa-icon" style={{ background: '#fdf3e3', color: '#b7802a' }}><Flag size={19} /></span>
          <span><span className="qa-title">百日作战</span><span className="qa-sub">三阶段 · Boss 关 · 徽章</span></span>
        </button>
        <button className="quick-action-card" onClick={() => setPosterOpen(true)}>
          <span className="qa-icon" style={{ background: '#eaf1f8', color: '#3f7fb5' }}><Share2 size={19} /></span>
          <span><span className="qa-title">今日战报</span><span className="qa-sub">生成分享图 · 打印 / 下载</span></span>
        </button>
      </div>

      <div className="mt-4 card-title" style={{ marginBottom: 10 }}>今日四环 <span className="small muted" style={{ fontWeight: 400 }}>· 每一环都对应确定的收获</span></div>
      <div className="task-list">
        {plan.tasks.map((t: any) => {
          const Icon = ICONS[t.kind] || BookOpen;
          const done = t.total > 0 && t.done >= t.total;
          const skipped = t.total === 0;
          return (
            <div key={t.id} className={`task-card ${done || skipped ? 'done' : ''}`} onClick={() => nav(done && t.total > 0 && t.kind !== 'review' ? (t.kind === 'learn' ? t.href : '/quiz?mode=practice') : (skipped ? '/review' : t.href))}>
              <div className={`task-icon ${t.kind}`}><Icon size={20} /></div>
              <div className="task-body">
                <div className="task-title">
                  {t.title}
                  {done && <span className="badge badge-green"><CheckCircle2 size={12} /> 已完成</span>}
                  {t.kind === 'learn' && t.kp && <StatusDot status={t.kp.status} />}
                </div>
                <div className="task-sub">
                  {t.kind === 'learn' && t.kp ? `${t.kp.grade} · ${t.kp.module} · ${t.kp.name}` : t.subtitle}
                </div>
              </div>
              <div className="task-right">
                <div className="task-progress">
                  <MiniBar value={t.total ? Math.min(1, t.done / t.total) : 0} color={done ? 'var(--green)' : 'var(--amber)'} />
                  <div className="task-min">{skipped ? '无到期任务' : `${t.done}/${t.total} · 约 ${t.minutes || 3} 分钟`}</div>
                </div>
                <ChevronRight size={18} color="var(--muted)" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="card mt-4">
        <div className="row between wrap">
          <div>
            <div className="card-title"><CalendarCheck size={17} /> 今日学习计划 {planTasks.length > 0 && <span className="small muted" style={{ fontWeight: 400 }}>· {planDone}/{planTasks.length} 已完成</span>}</div>
            <div className="card-sub">这是你自己（或 AI）制定的详细清单，和上面的「今日四环」互补；勾选完成会同步到学习计划页</div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => nav('/plan')}><Plus size={14} /> 管理计划</button>
          </div>
        </div>
        {planTasks.length === 0 ? (
          <div className="row between wrap mt-2" style={{ gap: 10 }}>
            <span className="small muted">今天还没有制定详细计划。可以先一键生成 7 天模板，再按自己的节奏调整。</span>
            <button className="btn btn-soft btn-sm" onClick={() => nav('/plan')}>去制定今日计划 <ArrowRight size={14} /></button>
          </div>
        ) : (
          <div className="today-plan-list">
            {planTasks.slice(0, 6).map((t: any) => (
              <div key={t.id} className={`today-plan-row ${t.done ? 'done' : ''}`}>
                <button className="plan-check" onClick={() => togglePlanTask(t)} aria-label={t.done ? '标记未完成' : '标记完成'}>
                  {t.done ? <CheckCircle2 size={19} color="var(--green)" /> : <Circle size={19} color="#c9c3b3" />}
                </button>
                <span className={`grow ${t.done ? 'plan-done-text' : ''}`} style={{ fontSize: 14 }}>{t.title}</span>
                <span className="tiny muted">{t.minutes} 分钟</span>
                {t.kpId && !t.done && <button className="btn btn-ghost btn-sm" onClick={() => nav(`/learn/${t.kpId}`)}>去学习</button>}
              </div>
            ))}
            {planTasks.length > 6 && <div className="tiny muted mt-1">还有 {planTasks.length - 6} 项，去学习计划页查看全部 →</div>}
          </div>
        )}
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="row between">
            <div>
              <div className="card-title">近 14 天学习节奏</div>
              <div className="card-sub">每天做几题不是关键，持续出现才关键</div>
            </div>
            <span className="badge badge-green">累计 {stats.totalQuestions} 题</span>
          </div>
          <div className="week-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 4, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee9dc" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a968f' }} interval={1} />
                <Tooltip cursor={{ fill: 'rgba(47,122,89,.06)' }} contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} formatter={(v: any, n: any) => [v, n === 'questions' ? '做题数' : n]} labelFormatter={(l) => `日期 ${l}`} />
                <Bar dataKey="questions" radius={[6, 6, 0, 0]} maxBarSize={22}>
                  {chartData.map((d: any, i: number) => <Bar key={i} dataKey="questions" fill={d.questions >= maxQ && maxQ > 1 ? '#2f7a59' : d.fill} />)
                  }
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="row mt-2 small muted" style={{ gap: 16, flexWrap: 'wrap' }}>
            <span>正确率 {pct(stats.accuracy)}</span>
            <span>累计投入 {Math.round(stats.totalMs / 60000)} 分钟</span>
            <span>掌握 {stats.greens} 个知识点</span>
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <div className="row between">
              <div className="card-title">当前薄弱点</div>
              <a className="small strong" style={{ color: 'var(--green)' }} href="/report">完整报告 →</a>
            </div>
            {stats.weak.length === 0 ? (
              <div className="muted small mt-2">还没有做题记录。完成第一组练习后，这里会显示最值得优先补齐的知识点。</div>
            ) : (
              <div className="mt-1">
                {stats.weak.slice(0, 4).map((k: any) => (
                  <div key={k.id} className="weak-item" onClick={() => nav(`/learn/${k.id}`)} style={{ cursor: 'pointer' }}>
                    <div className="grow">
                      <div className="row" style={{ gap: 7 }}><StatusDot status={k.status} /><span className="strong" style={{ fontSize: 14 }}>{k.name}</span></div>
                      <div className="tiny muted" style={{ marginLeft: 15 }}>{k.grade} · 掌握度 {pct(k.p)}</div>
                    </div>
                    <div style={{ width: 62, flex: 'none' }}><MiniBar value={k.p} height={6} /></div>
                    <ChevronRight size={16} color="var(--muted)" style={{ flex: 'none' }} />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <div className="row between">
              <div className="card-title">最近解锁</div>
              <a className="small strong" style={{ color: 'var(--green)' }} href="/report">成就墙 →</a>
            </div>
            {newAch.length === 0 ? (
              <div className="muted small mt-2">完成第一道题，就会点亮第一枚成就。</div>
            ) : (
              <div className="row mt-2" style={{ gap: 10, flexWrap: 'wrap' }}>
                {newAch.map((a: any) => (
                  <div key={a.id} className="chip" title={a.desc}><span>{a.icon}</span> {a.name}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <TodayPoster
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        data={{
          userName: today.settings.user_name, regionLabel, examDate: summary.examDate, daysLeft: summary.daysLeft,
          estimated: summary.estimated, scoreLabel: summary.scoreLabel, level: summary.level, xp: summary.xp,
          streakDays: summary.streakDays, todayXp: summary.todayXp, todayQuestions: todayRow.questions || 0,
          greens: summary.greens, totalKps: summary.totalKps, accuracy: stats.accuracy,
          weakName: stats.weak[0]?.name, weakP: stats.weak[0]?.p,
        }}
      />
    </div>
  );
}
