import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ChevronRight, Compass, CheckCircle2 } from 'lucide-react';
import { apiGet, pct } from '../api';
import { Bar, Loading, Stars, StatusDot } from '../components/ui';

const TIER_LABEL: Record<string, string> = { foundation: '基础必拿池', advanced: '中档进阶池', sprint: '清北冲刺池' };

export default function MapPage() {
  const nav = useNavigate();
  const [kg, setKg] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [grade, setGrade] = useState('全部');

  useEffect(() => {
    Promise.all([apiGet('/api/kg'), apiGet('/api/stats')]).then(([k, s]) => { setKg(k); setStats(s); }).catch(() => {});
  }, []);

  const suggested = useMemo(() => {
    if (!kg) return null;
    const inProgress = kg.kps.filter((k: any) => k.attempts > 0 && k.status !== 'green' && k.prereqMet).sort((a: any, b: any) => b.attempts - a.attempts)[0];
    if (inProgress) return inProgress.id;
    const fresh = kg.kps.find((k: any) => k.attempts === 0 && k.prereqMet && k.slots.length > 0);
    return fresh?.id || null;
  }, [kg]);

  if (!kg || !stats) return <div className="card"><Loading /></div>;

  const list = kg.kps.filter((k: any) => grade === '全部' || k.grade === grade);
  const modules: { name: string; items: any[] }[] = [];
  for (const k of list) {
    let m = modules.find((x) => x.name === k.module);
    if (!m) { m = { name: k.module, items: [] }; modules.push(m); }
    m.items.push(k);
  }
  const slotViews = stats.boost.slotViews;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">学习地图</div>
          <div className="page-sub">高一打地基 → 高二建体系 → 高三上强度。每个知识点以「连续答对 + 间隔复测」判定为真正掌握。</div>
        </div>
        <div className="page-actions">
          <span className="chip"><StatusDot status="green" /> 已掌握 {kg.kps.filter((k: any) => k.status === 'green').length}</span>
          <span className="chip"><StatusDot status="amber" /> 学习中 {kg.kps.filter((k: any) => k.status === 'amber').length}</span>
          <span className="chip"><StatusDot status="gray" /> 未开始 {kg.kps.filter((k: any) => k.status === 'gray').length}</span>
        </div>
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <div>
            <div className="card-title"><Compass size={17} /> {kg.regionMeta?.label || '北京卷'}得分位蓝图</div>
            <div className="card-sub">按{kg.regionMeta?.full || '北京卷'}结构：{kg.regionMeta?.structure || ''}，满分 150；预估分 = 各得分位分值 × 对应知识点掌握度</div>
          </div>
          <div className="strong serif" style={{ fontSize: 22, color: 'var(--green-dark)' }}>{stats.boost.estimated}<span className="small muted"> / 150</span></div>
        </div>
        <div className="slot-strip">
          {slotViews.map((s: any) => (
            <div key={s.id} className={`slot-cell ${s.tier}`} title={s.name}>
              <div className="sc-name">{s.name} <span className="muted">· {s.short}</span></div>
              <div className="sc-score">{Math.round(s.estScore)}<small> / {s.score} 分</small></div>
              <Bar value={s.mastery} color={s.tier === 'foundation' ? '#48a077' : s.tier === 'advanced' ? '#d9a041' : '#8977dd'} height={6} />
              <div className="tiny muted mt-1">{TIER_LABEL[s.tier]} · 掌握 {pct(s.mastery)}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="row between mt-4 wrap">
        <div className="grade-tabs">
          {['全部', '高一', '高二', '高三'].map((g) => (
            <button key={g} className={`grade-tab ${grade === g ? 'active' : ''}`} onClick={() => setGrade(g)}>{g}</button>
          ))}
        </div>
        <div className="small muted">共 {list.length} 个知识点 · 点击卡片查看讲义并开始学习</div>
      </div>

      {modules.map((m) => (
        <div key={m.name} className="module-block">
          <div className="module-head">
            <div className="module-name">{m.name}</div>
            <div className="module-meta">{m.items.length} 个知识点 · 已掌握 {m.items.filter((k: any) => k.status === 'green').length} 个</div>
          </div>
          <div className="kp-grid">
            {m.items.map((k: any) => (
              <div key={k.id} className={`kp-card ${!k.prereqMet ? 'locked' : ''}`} onClick={() => nav(`/learn/${k.id}`)}>
                <div style={{ paddingTop: 5 }}><StatusDot status={k.status} /></div>
                <div className="kp-main">
                  <div className="kp-name">
                    {k.name}
                    {suggested === k.id && <span className="badge badge-green">建议下一站</span>}
                    {k.sealed && <span className="badge badge-green"><CheckCircle2 size={11} /> 已闭合</span>}
                    {!k.prereqMet && <span className="badge"><Lock size={11} /> 先修待完成</span>}
                  </div>
                  <div className="kp-meta">
                    <Stars n={k.difficulty} />
                    <span>{k.grade} · {k.term}</span>
                    <span>{k.qCount} 题</span>
                  </div>
                </div>
                <div className="kp-mastery">
                  <div className="km-num" style={{ color: k.status === 'green' ? 'var(--green-dark)' : k.status === 'amber' ? 'var(--amber)' : 'var(--muted)' }}>{pct(k.p)}</div>
                  <div className="km-label">掌握度</div>
                  <div style={{ width: 62, marginTop: 4 }}><Bar value={k.p} color={k.status === 'green' ? 'var(--green)' : k.status === 'amber' ? '#dfa143' : '#d9d4c6'} height={5} /></div>
                </div>
                <ChevronRight size={16} color="var(--muted)" style={{ marginTop: 6 }} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
