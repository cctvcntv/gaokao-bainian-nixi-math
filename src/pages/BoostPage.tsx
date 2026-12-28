import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Rocket, Lock, Unlock, ArrowRight, TrendingUp, Crown, Target, ShieldCheck, Sparkles } from 'lucide-react';
import { apiGet, pct } from '../api';
import { Bar, Loading, StatusDot } from '../components/ui';

const TIER_ICON: Record<string, any> = { foundation: ShieldCheck, advanced: Rocket, sprint: Crown };

export default function BoostPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);

  useEffect(() => { apiGet('/api/boost').then(setData).catch(() => {}); }, []);
  if (!data) return <div className="card"><Loading /></div>;

  const est = data.estimated;
  const tiers = data.tiers;
  const unitsByTier = (id: string) => data.units.find((u: any) => u.tier === id)?.items || [];
  const ladder = Math.min(100, (est / 150) * 100);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">增分模块</div>
          <div className="page-sub">基础分锁住之后，再向上走。三个池子逐级解锁：基础必拿池 → 中档进阶池 → 清北冲刺池，每个池子都对应明确的得分位与分值。</div>
        </div>
      </div>

      <div className="card">
        <div className="row between wrap" style={{ gap: 20 }}>
          <div>
            <div className="small muted">当前预估分</div>
            <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
              <span className="serif strong" style={{ fontSize: 46, color: 'var(--green-dark)', lineHeight: 1.1 }}>{est}</span>
              <span className="muted">/ 150</span>
              <span className="badge badge-green"><TrendingUp size={12} /> {data.scoreLabel}</span>
            </div>
            <div className="small muted mt-1">
              {est < 90 && `先锁定基础必拿池，距离 90 分还差约 ${Math.max(0, 90 - est)} 分。`}
              {est >= 90 && est < 120 && `基础分已基本锁定，距离 120 分还差约 ${Math.max(0, 120 - est)} 分，重点在中档进阶池。`}
              {est >= 120 && `已进入 120+ 段位，距离 140 分（清北冲刺线）还差约 ${Math.max(0, 140 - est)} 分，主攻新定义压轴与细节零失误。`}
            </div>
          </div>
          <div className="grow" style={{ minWidth: 280 }}>
            <div style={{ position: 'relative', paddingTop: 22, paddingBottom: 20 }}>
              <div style={{ position: 'relative', height: 12, borderRadius: 999, background: 'linear-gradient(90deg, #e3efe8 0%, #e3efe8 56%, #fbf1dc 56%, #fbf1dc 76%, #efecfb 76%, #efecfb 100%)' }}>
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${ladder}%`, borderRadius: 999, background: 'linear-gradient(90deg, #4aa37c, #2f7a59)', transition: 'width .8s cubic-bezier(.22,.8,.3,1)' }} />
                {[{ v: 90, l: '90 及格线' }, { v: 120, l: '120 名校线' }, { v: 140, l: '140 清北线' }].map((m) => (
                  <div key={m.v} style={{ position: 'absolute', left: `${(m.v / 150) * 100}%`, top: -6, bottom: -6, width: 2, background: 'var(--ink-2)', opacity: .45 }} />
                ))}
              </div>
              {[{ v: 90, l: '90' }, { v: 120, l: '120' }, { v: 140, l: '140' }].map((m) => (
                <div key={m.v} className="tiny muted" style={{ position: 'absolute', left: `${(m.v / 150) * 100}%`, top: 38, transform: 'translateX(-50%)' }}>{m.l}</div>
              ))}
              <div className="tiny" style={{ position: 'absolute', left: `${Math.min(96, ladder)}%`, top: 0, transform: 'translateX(-50%)', fontWeight: 700, color: 'var(--green-dark)', whiteSpace: 'nowrap' }}>你现在 {est}</div>
            </div>
            <div className="row small muted" style={{ gap: 14, flexWrap: 'wrap' }}>
              <span><StatusDot status="green" /> 基础池 {pct(tiers[0].pct)}</span>
              <span><StatusDot status="amber" /> 中档池 {pct(tiers[1].pct)}</span>
              <span><StatusDot status="gray" /> 冲刺池 {pct(tiers[2].pct)}</span>
            </div>
          </div>
        </div>
      </div>

      {tiers.map((t: any) => {
        const Icon = TIER_ICON[t.id] || Rocket;
        const units = unitsByTier(t.id);
        return (
          <div key={t.id} className={`tier-card mt-3 ${t.id} ${t.unlocked ? '' : 'locked'}`}>
            <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <span className={`tier-badge ${t.id}`}><Icon size={13} /> {t.unlocked ? '已解锁' : '未解锁'} · {t.name}</span>
                <div>
                  <span className="tier-title">{t.name}</span>
                  <span className="tier-range">{t.range}</span>
                </div>
                <div className="tier-desc">{t.desc}</div>
              </div>
              <div style={{ minWidth: 220, flex: '0 0 240px' }}>
                <div className="row between small">
                  <span className="muted">本池得分位预估</span>
                  <span className="strong">{t.estScore} / {t.totalScore} 分</span>
                </div>
                <div className="mt-1"><Bar value={t.pct} color={t.id === 'foundation' ? '#48a077' : t.id === 'advanced' ? '#d9a041' : '#8977dd'} /></div>
                <div className="tiny muted mt-1">掌握度 {pct(t.pct)} · 未掌握分值约 {Math.max(0, t.totalScore - t.estScore).toFixed(1)} 分</div>
              </div>
            </div>

            {!t.unlocked ? (
              <div className="lock-note">
                <Lock size={17} />
                <div>
                  <div className="strong" style={{ fontSize: 13.5 }}>解锁条件：{t.unlockHint}</div>
                  <div className="tiny muted">
                    {t.id === 'advanced' ? `当前基础池掌握度 ${pct(tiers[0].pct)}（需 72%） · 当前预估分 ${est}（需 90）` : `当前中档池掌握度 ${pct(tiers[1].pct)}（需 55%） · 当前预估分 ${est}（需 120）`}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => nav(t.id === 'advanced' ? '/quiz?mode=practice' : '/quiz?mode=practice')}>
                  <Target size={14} /> 去稳固基础
                </button>
              </div>
            ) : (
              <div className="mt-2">
                <div className="row between mt-2">
                  <div className="small muted"><Unlock size={13} style={{ verticalAlign: -2 }} /> 按“提分空间”排序，点击右侧按钮直接开始该得分位专项</div>
                </div>
                {units.map((u: any) => (
                  <div key={u.slotId} className="unit-row">
                    <div className="grow">
                      <div className="strong" style={{ fontSize: 14.5 }}>{u.name} <span className="muted small" style={{ fontWeight: 400 }}>· {u.short} · {u.score} 分</span></div>
                      <div className="tiny muted" style={{ marginTop: 2 }}>{u.desc}</div>
                      <div className="unit-meta">
                        {u.kps?.map((k: any) => (
                          <span key={k.id} className="chip tiny chip-btn" onClick={() => nav(`/learn/${k.id}`)} title="点击查看讲义">
                            <StatusDot status={k.status} size={6} /> {k.name} {pct(k.p)}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ width: 96 }} className="hide-mobile">
                      <Bar value={u.mastery} color={t.id === 'foundation' ? '#48a077' : t.id === 'advanced' ? '#d9a041' : '#8977dd'} height={6} />
                      <div className="tiny muted mt-1">当前 {pct(u.mastery)}</div>
                    </div>
                    <div className="unit-gain">+{u.gain}<span className="tiny" style={{ fontWeight: 400 }}> 分空间</span></div>
                    <button className="btn btn-soft btn-sm" onClick={() => nav(u.href)}>专项突破 <ArrowRight size={14} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className="card mt-3" style={{ background: 'linear-gradient(135deg, #f2f8f4, #fbf8ee)' }}>
        <div className="card-title"><Sparkles size={17} /> 清北冲刺策略（高考卷命题规律）</div>
        <div className="grid cols-3 mt-2">
          <div>
            <div className="strong" style={{ fontSize: 14 }}>① 选填零失误</div>
            <div className="small muted" style={{ marginTop: 3 }}>选择、填空的基础题是“隐形得分仓”，限时训练控制在 18 分钟内，全对优先于做难。</div>
          </div>
          <div>
            <div className="strong" style={{ fontSize: 14 }}>② 前三道解答满分</div>
            <div className="small muted" style={{ marginTop: 3 }}>三角、概率统计、立体几何（约 41 分）必须拿满，书写规范、建系先证垂直、分布列列表完整。</div>
          </div>
          <div>
            <div className="strong" style={{ fontSize: 14 }}>③ 压轴分问拿分</div>
            <div className="small muted" style={{ marginTop: 3 }}>解析几何、导数、新定义每道题的第(1)问都要拿；第(2)问写关键转化；第(3)问写构造与特例也有分。</div>
          </div>
        </div>
      </div>
    </div>
  );
}
