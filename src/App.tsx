import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, useLocation, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import LoginPage from './pages/LoginPage';
import {
  Home, Map as MapIcon, Library, Timer, RotateCcw, Rocket, Sparkles, Video, BarChart3, Settings, User, Flame, GraduationCap, CalendarCheck, Flag, Swords, Layers, TrendingUp, Database, BookOpen,
} from 'lucide-react';
import { apiGet } from './api';
import { ToastProvider } from './components/ui';
import PetDock from './components/PetDock';
import TodayPage from './pages/TodayPage';
import PlanPage from './pages/PlanPage';
import MapPage from './pages/MapPage';
import LearnPage from './pages/LearnPage';
import QuizPage from './pages/QuizPage';
import QuestionPage from './pages/QuestionPage';
import BankPage from './pages/BankPage';
import ExamPage from './pages/ExamPage';
import ReviewPage from './pages/ReviewPage';
import BoostPage from './pages/BoostPage';
import TutorPage from './pages/TutorPage';
import VideoPage from './pages/VideoPage';
import ReportPage from './pages/ReportPage';
import SettingsPage from './pages/SettingsPage';
import MePage from './pages/MePage';
import Quick10Page from './pages/Quick10Page';
import FlashcardsPage from './pages/FlashcardsPage';
import CampaignPage from './pages/CampaignPage';
import WeeklyPage from './pages/WeeklyPage';
import ParentPage from './pages/ParentPage';
import ExportPage from './pages/ExportPage';
import BackupPage from './pages/BackupPage';
import BridgePage from './pages/BridgePage';
import LicenseRequiredModal from './components/LicenseRequiredModal';

const NAV_LEARN = [
  { to: '/', label: '今日学习', icon: Home, end: true },
  { to: '/plan', label: '学习计划', icon: CalendarCheck },
  { to: '/campaign', label: '百日作战', icon: Flag },
  { to: '/map', label: '学习地图', icon: MapIcon },
  { to: '/bridge', label: '初高衔接', icon: BookOpen },
  { to: '/quick10', label: '10分钟小测', icon: Swords },
  { to: '/flashcards', label: '公式闪卡', icon: Layers },
  { to: '/bank', label: '智能题库', icon: Library },
  { to: '/exam', label: '真题实战', icon: Timer },
  { to: '/review', label: '错题本', icon: RotateCcw },
  { to: '/boost', label: '增分模块', icon: Rocket },
];
const NAV_TOOLS = [
  { to: '/tutor', label: 'AI 助教', icon: Sparkles },
  { to: '/video', label: '视频转教材', icon: Video },
  { to: '/weekly', label: '学情周报', icon: TrendingUp },
  { to: '/report', label: '学情报告', icon: BarChart3 },
  { to: '/backup', label: '备份与更新', icon: Database },
  { to: '/settings', label: '设置', icon: Settings },
];
const BOTTOM = [
  { to: '/', label: '今日', icon: Home, end: true },
  { to: '/map', label: '地图', icon: MapIcon },
  { to: '/bank', label: '题库', icon: Library },
  { to: '/boost', label: '增分', icon: Rocket },
  { to: '/me', label: '我的', icon: User },
];

interface Summary {
  daysLeft: number; examDate: string; streakDays: number; estimated: number; scoreLabel: string; level: number;
}

function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { regionLabel } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    let alive = true;
    apiGet('/api/today').then((d) => {
      if (!alive) return;
      const s = d.summary;
      setSummary({ daysLeft: s.daysLeft, examDate: s.examDate, streakDays: s.streakDays, estimated: s.estimated, scoreLabel: s.scoreLabel, level: s.level });
    }).catch(() => {});
    return () => { alive = false; };
  }, [location.pathname]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">π</div>
          <div>
            <div className="brand-name">百日逆袭</div>
            <div className="brand-sub">高考数学 · {regionLabel}</div>
          </div>
        </div>
        <nav className="nav">
          <div className="nav-sep">学习</div>
          {NAV_LEARN.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
          <div className="nav-sep">工具与反馈</div>
          {NAV_TOOLS.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="count-card">
            <div className="cc-label">距 {summary?.examDate ? summary.examDate.slice(0, 4) : '2027'} 年高考 · {regionLabel}</div>
            <div className="cc-num">{summary ? summary.daysLeft : '—'}<small>天</small></div>
            <div className="cc-date">预估 {summary ? `${summary.estimated} 分 · ${summary.scoreLabel}` : '加载中…'}</div>
          </div>
        </div>
      </aside>

      <div className="main">
        <div className="mobile-top">
          <div className="mt-brand">
            <div className="brand-mark">π</div>
            <div className="mt-name">百日逆袭 · {regionLabel}数学</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {summary && <span className="badge badge-amber"><Flame size={12} /> {summary.streakDays} 天</span>}
            <span className="badge badge-green"><GraduationCap size={12} /> {summary ? summary.estimated : '—'} 分</span>
          </div>
        </div>
        <div className="main-inner">{children}</div>
      </div>

      <nav className="bottom-nav">
        {BOTTOM.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `bottom-item ${isActive ? 'active' : ''}`}>
            <n.icon size={20} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <PetDock />
    </div>
  );
}

function Gated() {
  const { user, loading } = useAuth();
  const location = useLocation();
  // 家长只读视图：公开路由，不需要登录（凭随机 token 访问，数据只读）
  if (location.pathname.startsWith('/parent/')) {
    return (
      <Routes>
        <Route path="/parent/:token" element={<ParentPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  if (loading) {
    return <div className="auth-loading"><div className="brand-mark" style={{ width: 46, height: 46, fontSize: 25 }}>π</div><div>正在进入…</div></div>;
  }
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<TodayPage />} />
        <Route path="/plan" element={<PlanPage />} />
        <Route path="/campaign" element={<CampaignPage />} />
        <Route path="/quick10" element={<Quick10Page />} />
        <Route path="/flashcards" element={<FlashcardsPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/learn/:kpId" element={<LearnPage />} />
        <Route path="/quiz" element={<QuizPage />} />
        <Route path="/question/:id" element={<QuestionPage />} />
        <Route path="/bank" element={<BankPage />} />
        <Route path="/exam" element={<ExamPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/boost" element={<BoostPage />} />
        <Route path="/tutor" element={<TutorPage />} />
        <Route path="/video" element={<VideoPage />} />
        <Route path="/report" element={<ReportPage />} />
        <Route path="/weekly" element={<WeeklyPage />} />
        <Route path="/export" element={<ExportPage />} />
        <Route path="/backup" element={<BackupPage />} />
        <Route path="/bridge" element={<BridgePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<div className="card" style={{ textAlign: 'center', padding: 40 }}>页面不存在，<a href="/" style={{ color: 'var(--green)', fontWeight: 650 }}>返回今日学习</a></div>} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Gated />
        <LicenseRequiredModal />
      </AuthProvider>
    </ToastProvider>
  );
}
