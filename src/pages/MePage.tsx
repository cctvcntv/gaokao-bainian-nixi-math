import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Timer, RotateCcw, Sparkles, Video, BarChart3, Settings, Rocket, Flame, Trophy, Target, BookOpen, CalendarCheck, LogOut, Flag, Swords, Layers, TrendingUp, FileText, Database } from 'lucide-react';
import { apiGet, pct } from '../api';
import { useAuth } from '../auth';
import { Bar, Loading, StatusDot, useToast } from '../components/ui';

const LINKS = [
  { to: '/plan', label: '学习计划', sub: '每日/每周任务清单，模板与 AI 一键规划', icon: CalendarCheck, color: 'var(--amber-soft)' },
  { to: '/campaign', label: '百日冲刺作战地图', sub: '基础扫盲 → 专项突破 → 套卷冲刺，三营 Boss 关与专属徽章', icon: Flag, color: 'var(--green-soft)' },
  { to: '/quick10', label: '10 分钟限时小测', sub: '10 道客观题限时小测，交卷即得今日薄弱点处方', icon: Swords, color: 'var(--amber-soft)' },
  { to: '/flashcards', label: '公式 · 定理 · 易错点闪卡', sub: '每天 5 张，10 秒回忆，间隔重复', icon: Layers, color: 'var(--violet-soft)' },
  { to: '/exam', label: '真题实战', sub: '按所在地区高考卷结构限时 120 分钟全真模拟', icon: Timer, color: 'var(--green-soft)' },
  { to: '/review', label: '错题本', sub: '按 1/3/7/15 天间隔复习错题，可打印导出', icon: RotateCcw, color: 'var(--amber-soft)' },
  { to: '/tutor', label: 'AI 助教', sub: '苏格拉底式追问与高考卷视角讲解（对话按账号隔离）', icon: Sparkles, color: 'var(--violet-soft)' },
  { to: '/video', label: '视频转教材', sub: '上传教学视频，生成教材、教案与练习', icon: Video, color: '#e8eef8' },
  { to: '/weekly', label: '学情周报', sub: '得分位涨跌、错因画像、下周三件事与家长只读视图', icon: TrendingUp, color: 'var(--green-soft)' },
  { to: '/report', label: '学情报告', sub: '能力雷达、薄弱点、错因画像、成就墙与 AI 建议', icon: BarChart3, color: 'var(--green-soft)' },
  { to: '/export', label: '导出错题本 / 学习报告', sub: '打印或另存为 PDF，也可下载 Markdown', icon: FileText, color: 'var(--surface-3)' },
  { to: '/boost', label: '增分模块', sub: '基础必拿 → 中档进阶 → 清北冲刺', icon: Rocket, color: 'var(--violet-soft)' },
  { to: '/backup', label: '备份与更新', sub: '导出/导入学习数据（重装系统可恢复）；检查并在线更新网站系统', icon: Database, color: 'var(--green-soft)' },
  { to: '/settings', label: '设置', sub: '系统注册码、考试日期与数据管理', icon: Settings, color: 'var(--surface-3)' },
];

export default function MePage() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, logout, regionLabel } = useAuth();
  const [today, setToday] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);

  const doLogout = async () => {
    if (!window.confirm('退出当前账号并返回登录页？（学习数据会保留）')) return;
    await logout();
    nav('/login', { replace: true });
  };

  useEffect(() => {
    Promise.all([apiGet('/api/today'), apiGet('/api/stats')]).then(([t, s]) => { setToday(t); setStats(s); }).catch(() => {});
  }, []);

  if (!today || !stats) return <div className="card"><Loading /></div>;
  const s = today.summary;
  const weak = stats.weak.slice(0, 3);

  return (
    <div>
      <div className="hero" style={{ padding: '22px 20px' }}>
        <div className="row" style={{ gap: 14, position: 'relative', zIndex: 1 }}>
          <div style={{ width: 54, height: 54, borderRadius: 17, background: 'rgba(255,255,255,.16)', display: 'grid', placeItems: 'center', fontFamily: 'var(--serif)', fontSize: 24, fontWeight: 700 }}>{today.settings.user_name?.slice(0, 1) || '同'}</div>
          <div className="grow">
            <div className="hero-title" style={{ fontSize: 21, marginTop: 0 }}>{today.settings.user_name}</div>
            <div className="hero-pills" style={{ marginTop: 8 }}>
              <span className="hero-pill"><Trophy size={13} /> Lv.{s.level} · {s.xp} XP</span>
              <span className="hero-pill"><Flame size={13} /> 连续 {s.streakDays} 天</span>
              <span className="hero-pill"><Target size={13} /> 预估 {s.estimated} 分</span>
              <span className="hero-pill">@{user?.username} · {regionLabel}</span>
            </div>
          </div>
        </div>
        <div className="row mt-3" style={{ position: 'relative', zIndex: 1, gap: 10 }}>
          <button className="btn btn-light" onClick={() => nav('/')}><BookOpen size={15} /> 今日学习</button>
          <button className="btn btn-outline-light" onClick={() => nav('/map')}>学习地图</button>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 预估分</div>
          <div className="stat-value">{s.estimated}<small>/ 150</small></div>
          <div className="stat-foot">{s.scoreLabel}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><BookOpen size={13} /> 掌握知识点</div>
          <div className="stat-value">{s.greens}<small>/ {s.totalKps}</small></div>
          <div className="stat-foot">距高考 {s.daysLeft} 天</div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between">
          <div className="card-title">最该优先补齐的三个点</div>
          <span className="small strong" style={{ color: 'var(--green)' }} onClick={() => nav('/report')}>完整报告 →</span>
        </div>
        {weak.length === 0 ? (
          <div className="muted small mt-2">完成一些练习后，这里会显示你的薄弱知识点。</div>
        ) : weak.map((k: any) => (
          <div key={k.id} className="weak-item" onClick={() => nav(`/learn/${k.id}`)} style={{ cursor: 'pointer' }}>
            <div className="grow">
              <div className="row" style={{ gap: 7 }}><StatusDot status={k.status} /><span className="strong" style={{ fontSize: 14 }}>{k.name}</span></div>
              <div className="tiny muted" style={{ marginLeft: 15 }}>{k.grade} · 掌握度 {pct(k.p)}</div>
            </div>
            <div style={{ width: 70 }}><Bar value={k.p} height={6} color={k.status === 'green' ? 'var(--green)' : '#dfa143'} /></div>
            <ChevronRight size={16} color="var(--muted)" />
          </div>
        ))}
      </div>

      <div className="link-list mt-4">
        {LINKS.map((l) => (
          <div key={l.to} className="link-row" onClick={() => nav(l.to)} style={{ cursor: 'pointer' }}>
            <div className="lr-icon" style={{ background: l.color }}><l.icon size={18} /></div>
            <div className="grow">
              <div className="lr-title">{l.label}</div>
              <div className="lr-sub">{l.sub}</div>
            </div>
            <ChevronRight size={17} color="var(--muted)" />
          </div>
        ))}
      </div>

      <div className="row mt-4" style={{ justifyContent: 'center' }}>
        <button className="btn btn-ghost" onClick={doLogout}><LogOut size={15} /> 退出登录 / 切换账号</button>
      </div>
    </div>
  );
}
