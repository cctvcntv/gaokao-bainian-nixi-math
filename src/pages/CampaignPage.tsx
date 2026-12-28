import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Flag, Lock, Shield, Swords, Target, Trophy } from 'lucide-react';
import { apiGet } from '../api';
import { useAuth } from '../auth';
import { Bar, Loading, Ring } from '../components/ui';

export default function CampaignPage() {
  const nav = useNavigate();
  const { regionLabel } = useAuth();
  const [data, setData] = useState<any>(null);

  useEffect(() => { apiGet('/api/campaign').then(setData).catch(() => {}); }, []);
  if (!data) return <div className="card"><Loading text="正在展开作战地图…" /></div>;

  const current = data.stages[data.currentIndex];
  const doneCount = data.badges.filter((b: any) => b.unlocked).length;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">百日冲刺作战地图</div>
          <div className="page-sub">按距高考天数划分为「{regionLabel}」的三个作战营：基础扫盲 → 专项突破 → 套卷冲刺。每一营都有进度、Boss 关和专属徽章，把漫长的备考拆成看得见的关卡。</div>
        </div>
        <div className="page-actions">
          <span className="badge badge-green"><Trophy size={12} /> 已点亮 {doneCount} / {data.badges.length} 枚徽章</span>
        </div>
      </div>

      <div className="campaign-hero">
        <div className="campaign-hero-inner">
          <div>
            <div className="campaign-kicker"><Flag size={14} /> 当前阶段 · {current?.name}</div>
            <div className="campaign-title">距 {data.examDate.slice(0, 4)} 年高考还有 <span>{data.daysLeft}</span> 天</div>
            <div className="campaign-sub">当前预估 {data.estimated} / 150（{data.scoreLabel}）· 目标 {data.targetScore} 分 · {current?.subtitle}</div>
            <div className="row mt-3 wrap">
              <button className="btn btn-light" onClick={() => nav(data.nextAction.href)}>{data.nextAction.title} <ArrowRight size={15} /></button>
              <button className="btn btn-outline-light" onClick={() => nav('/exam')}><Swords size={15} /> 直接去套卷</button>
            </div>
          </div>
          <div className="hero-ring">
            <Ring value={current?.metric || 0} size={122} stroke={10} color="#9fe0bd" track="rgba(255,255,255,.16)">
              <div>
                <div className="ring-num">{Math.round((current?.metric || 0) * 100)}%</div>
                <div className="ring-cap">{current?.name}</div>
              </div>
            </Ring>
          </div>
        </div>
      </div>

      <div className="campaign-stages mt-4">
        {data.stages.map((st: any) => (
          <div key={st.id} className={`campaign-stage ${st.current ? 'current' : ''} ${!st.unlocked ? 'locked' : ''}`}>
            <div className="campaign-stage-head">
              <div className="campaign-stage-icon" style={{ background: `${st.color}18`, color: st.color }}>{st.icon}</div>
              <div className="grow">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <div>
                    <div className="campaign-stage-name">第 {st.index} 营 · {st.name} {st.current && <span className="badge badge-green" style={{ marginLeft: 6 }}>当前阶段</span>}</div>
                    <div className="small muted">{st.subtitle} · 通关目标：{st.target}</div>
                  </div>
                  <span className={`badge ${st.boss.done ? 'badge-green' : st.unlocked ? 'badge-amber' : 'badge'}`}>
                    {st.boss.done ? <><CheckCircle2 size={12} /> 已通关</> : st.unlocked ? '进行中' : <><Lock size={12} /> 未解锁</>}
                  </span>
                </div>
                <div className="row mt-2" style={{ gap: 10 }}>
                  <div className="grow"><Bar value={st.metric} height={8} color={st.color} /></div>
                  <span className="tiny muted" style={{ flex: 'none' }}>{st.metricLabel}</span>
                </div>
              </div>
            </div>

            <div className="campaign-boss">
              <div className="row between wrap" style={{ gap: 10 }}>
                <div className="grow" style={{ minWidth: 220 }}>
                  <div className="row" style={{ gap: 6, fontWeight: 650 }}><Swords size={15} color={st.color} /> {st.boss.title}</div>
                  <div className="small muted mt-1">{st.boss.desc}</div>
                  <div className="tiny muted mt-1">最佳成绩：{st.boss.best}</div>
                </div>
                <button
                  className={`btn ${st.boss.done ? 'btn-ghost' : st.unlocked ? 'btn-primary' : 'btn-ghost'} btn-sm`}
                  onClick={() => nav(st.boss.href)}
                  disabled={!st.unlocked && st.index > data.currentIndex + 1}
                >
                  {st.boss.done ? '再次挑战' : st.unlocked ? '挑战 Boss' : '先完成当前阶段'} <ArrowRight size={14} />
                </button>
              </div>
            </div>

            <div className="campaign-badge-row">
              <span className={`campaign-badge ${st.badge.unlocked ? 'unlocked' : ''}`}>
                <span className="campaign-badge-icon">{st.badge.icon}</span>
                <span>
                  <span className="strong">{st.badge.name}</span>
                  <span className="tiny muted" style={{ display: 'block' }}>{st.badge.unlocked ? `${new Date(st.badge.unlockedAt).toLocaleDateString('zh-CN')} 点亮` : st.badge.desc}</span>
                </span>
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="card mt-4">
        <div className="card-title"><Shield size={17} /> 当前行动建议</div>
        <div className="row between wrap mt-2" style={{ gap: 10 }}>
          <div>
            <div className="strong">{data.nextAction.title}</div>
            <div className="small muted mt-1">{data.nextAction.desc}</div>
            <div className="tiny muted mt-1">套卷记录：已完成 {data.exams.count} 套 · 平均 {data.exams.avg} 分 · 最高 {data.exams.best} 分</div>
          </div>
          <button className="btn btn-primary" onClick={() => nav(data.nextAction.href)}>马上行动 <ArrowRight size={15} /></button>
        </div>
      </div>
    </div>
  );
}
