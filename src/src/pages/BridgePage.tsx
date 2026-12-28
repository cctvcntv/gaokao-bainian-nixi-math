import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronRight, Clock, Lightbulb, Target, Award, Sparkles, RotateCcw } from 'lucide-react';
import { apiGet, apiPost } from '../api';
import { Loading, Markdown, useToast } from '../components/ui';

function Stars({ n }: { n: number }) {
  return <span className="bridge-stars" title={`难度 ${n} 星`}>{'★'.repeat(n)}<span className="muted">{'☆'.repeat(Math.max(0, 5 - n))}</span></span>;
}

export default function BridgePage() {
  const toast = useToast();
  const [list, setList] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const loadList = async () => {
    try { setList(await apiGet('/api/bridge')); } catch (e: any) { toast(e.message); }
  };
  useEffect(() => { loadList(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openModule = async (id: string) => {
    setSelectedId(id); setLoadingDetail(true); setDetail(null); setAnswers({}); setChecked({});
    try {
      const d = await apiGet(`/api/bridge/${id}`);
      setDetail(d);
      window.scrollTo(0, 0);
    } catch (e: any) { toast(e.message); setSelectedId(null); }
    setLoadingDetail(false);
  };

  const closeModule = () => { setSelectedId(null); setDetail(null); loadList(); };

  const isCorrect = (ex: any) => {
    const a = String(answers[ex.id] ?? '').trim();
    if (!a) return false;
    if (ex.type === 'choice') return a.toUpperCase() === String(ex.answer).trim().toUpperCase();
    const norm = (s: string) => s.replace(/\s+/g, '').replace(/。/g, '.');
    return norm(a) === norm(String(ex.answer));
  };

  const checkExercise = (id: string) => setChecked((c) => ({ ...c, [id]: true }));

  const finishModule = async () => {
    if (!detail) return;
    const total = detail.exercises?.length || 0;
    const score = (detail.exercises || []).filter((ex: any) => checked[ex.id] && isCorrect(ex)).length;
    setSaving(true);
    try {
      const r = await apiPost(`/api/bridge/${detail.id}/progress`, { completed: true, quizScore: score, quizTotal: total });
      setDetail((d: any) => ({ ...d, progress: r.progress }));
      toast(`恭喜完成「${detail.title}」！自测答对 ${score}/${total} 题`, 'success');
      await loadList();
    } catch (e: any) { toast(e.message); }
    setSaving(false);
  };

  if (!list) return <div className="card"><Loading text="正在加载初高衔接学习内容…" /></div>;

  if (!selectedId) {
    const st = list.stats || {};
    const pct = st.totalModules ? Math.round((st.completedModules / st.totalModules) * 100) : 0;
    return (
      <div>
        <div className="page-head">
          <div>
            <div className="page-title">初高衔接</div>
            <div className="page-sub">专门为初中升高中打底：6 个核心模块从运算、方程、函数、几何、逻辑到三角函数，每篇都有讲解、例题、易错点与即时自测；完成后记录进度并随学习数据一起备份。</div>
          </div>
        </div>

        <div className="card bridge-hero">
          <div className="row between wrap" style={{ gap: 12 }}>
            <div>
              <div className="strong" style={{ fontSize: 17 }}><Sparkles size={17} style={{ verticalAlign: -3, marginRight: 6, color: 'var(--green)' }} />先补地基，再冲刺高考</div>
              <div className="small muted mt-1" style={{ lineHeight: 1.9 }}>
                共 {st.totalModules || 0} 个衔接模块 · 约 {st.totalMinutes || 0} 分钟 · 已完成 {st.completedModules || 0}/{st.totalModules || 0}
                <span className="muted">（建议高一开学前或一轮复习前系统过一遍，每个模块约 25–35 分钟）</span>
              </div>
            </div>
            <div className="bridge-progress-box">
              <div className="bridge-progress-num">{pct}%</div>
              <div className="tiny muted">衔接进度</div>
            </div>
          </div>
          <div className="bridge-progress-bar mt-2"><div style={{ width: `${pct}%` }} /></div>
        </div>

        <div className="bridge-grid">
          {list.modules.map((m: any, idx: number) => (
            <div key={m.id} className={`card bridge-card ${m.progress?.completed ? 'done' : ''}`} onClick={() => openModule(m.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') openModule(m.id); }}>
              <div className="row between" style={{ alignItems: 'flex-start', gap: 10 }}>
                <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                  <div className="bridge-index">{idx + 1}</div>
                  <div>
                    <div className="bridge-title">{m.title}</div>
                    <div className="tiny muted mt-1">{m.subtitle}</div>
                  </div>
                </div>
                {m.progress?.completed
                  ? <span className="badge badge-green"><CheckCircle2 size={12} /> 已完成</span>
                  : <span className="badge badge-soft">未完成</span>}
              </div>
              <div className="bridge-tags">
                {(m.tags || []).map((t: string) => <span key={t} className="badge badge-soft">{t}</span>)}
              </div>
              <div className="small muted bridge-intro">{m.intro}</div>
              <div className="row between wrap mt-2" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 12 }}>
                  <span className="tiny muted"><Clock size={13} style={{ verticalAlign: -2 }} /> 约 {m.minutes} 分钟</span>
                  <span className="tiny muted"><BookOpen size={13} style={{ verticalAlign: -2 }} /> {m.sectionCount} 节 · {m.exerciseCount} 题自测</span>
                  <Stars n={m.difficulty} />
                </div>
                <span className="bridge-go">学习 <ChevronRight size={14} style={{ verticalAlign: -2 }} /></span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (loadingDetail || !detail) return <div className="card"><Loading text="正在加载模块内容…" /></div>;
  const total = detail.exercises?.length || 0;
  const checkedCount = (detail.exercises || []).filter((ex: any) => checked[ex.id]).length;
  const correctCount = (detail.exercises || []).filter((ex: any) => checked[ex.id] && isCorrect(ex)).length;
  const done = !!detail.progress?.completed;

  return (
    <div>
      <div className="row between wrap mb-3" style={{ gap: 10 }}>
        <button className="btn btn-soft" onClick={closeModule}><ArrowLeft size={15} /> 返回初高衔接目录</button>
        <div className="row" style={{ gap: 8 }}>
          <span className="tiny muted"><Clock size={13} style={{ verticalAlign: -2 }} /> 约 {detail.minutes} 分钟</span>
          <Stars n={detail.difficulty} />
          {done && <span className="badge badge-green"><CheckCircle2 size={12} /> 已完成</span>}
        </div>
      </div>

      <div className="card bridge-detail">
        <div className="bridge-detail-head">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{(detail.tags || []).map((t: string) => <span key={t} className="badge badge-green">{t}</span>)}</div>
          <div className="page-title mt-2" style={{ fontSize: 24 }}>{detail.title}</div>
          <div className="small muted mt-1">{detail.subtitle}</div>
          <div className="bridge-intro-box mt-3">{detail.intro}</div>
        </div>

        {(detail.sections || []).map((s: any, i: number) => (
          <div key={i} className="bridge-section">
            <div className="bridge-section-title"><Target size={17} /> {s.title}</div>
            <div className="bridge-md"><Markdown>{s.body}</Markdown></div>
          </div>
        ))}

        {(detail.examples || []).length > 0 && (
          <div className="bridge-section">
            <div className="bridge-section-title"><BookOpen size={17} /> 典型例题</div>
            {detail.examples.map((ex: any, i: number) => (
              <div key={i} className="bridge-example">
                <div className="bridge-example-label">例 {i + 1}</div>
                <div className="bridge-md"><Markdown>{ex.problem}</Markdown></div>
                <div className="bridge-solution">
                  <div className="strong tiny" style={{ marginBottom: 4 }}>解析</div>
                  <div className="bridge-md"><Markdown>{ex.solution}</Markdown></div>
                </div>
              </div>
            ))}
          </div>
        )}

        {(detail.pitfalls || []).length > 0 && (
          <div className="bridge-section">
            <div className="bridge-section-title"><Lightbulb size={17} /> 常见易错点</div>
            <ul className="bridge-pitfalls">{detail.pitfalls.map((p: string, i: number) => <li key={i}>{p}</li>)}</ul>
            {detail.memoryTip && <div className="bridge-tip mt-2"><strong>记忆口诀：</strong>{detail.memoryTip}</div>}
          </div>
        )}

        {(detail.exercises || []).length > 0 && (
          <div className="bridge-section">
            <div className="bridge-section-title"><Award size={17} /> 即时自测（{total} 题）</div>
            {(detail.exercises || []).map((ex: any, i: number) => {
              const wasChecked = !!checked[ex.id];
              const ok = wasChecked && isCorrect(ex);
              return (
                <div key={ex.id} className="bridge-exercise">
                  <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <div className="bridge-ex-q"><span className="strong">{i + 1}.</span> <Markdown inline>{ex.stem}</Markdown></div>
                    {wasChecked && (ok ? <span className="badge badge-green"><CheckCircle2 size={12} /> 回答正确</span> : <span className="badge badge-red">再想想</span>)}
                  </div>
                  {ex.type === 'choice' ? (
                    <div className="bridge-options">
                      {(ex.options || []).map((opt: string, oi: number) => {
                        const letter = String.fromCharCode(65 + oi);
                        const active = answers[ex.id] === letter;
                        return (
                          <button key={letter} className={`bridge-option ${active ? 'active' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [ex.id]: letter }))}>
                            <span className="bridge-opt-letter">{letter}</span>
                            <span><Markdown inline>{opt}</Markdown></span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="field mt-2">
                      <input className="input" value={answers[ex.id] || ''} onChange={(e) => setAnswers((a) => ({ ...a, [ex.id]: e.target.value }))} placeholder="输入答案（如 x=3 / 分数 / 区间）" />
                    </div>
                  )}
                  <div className="row mt-2 wrap" style={{ gap: 8 }}>
                    <button className="btn btn-soft btn-sm" onClick={() => checkExercise(ex.id)} disabled={!answers[ex.id]}>
                      <CheckCircle2 size={14} /> 核对答案
                    </button>
                    {wasChecked && (
                      <div className="bridge-answer-reveal">
                        <div className="small"><span className="strong">答案：</span><Markdown inline>{ex.answer}</Markdown></div>
                        <div className="tiny muted mt-1"><Markdown inline>{ex.explanation}</Markdown></div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="bridge-submit-row mt-3">
              <div className="small">
                已核对 {checkedCount}/{total} 题，答对 {correctCount} 题
                {done && detail.progress?.updatedAt && <span className="muted"> · 上次完成：{detail.progress.quizScore}/{detail.progress.quizTotal} 题</span>}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-soft" onClick={() => { setAnswers({}); setChecked({}); }}><RotateCcw size={14} /> 重新自测</button>
                <button className="btn btn-primary" onClick={finishModule} disabled={saving}>
                  {saving ? '保存中…' : done ? '再次标记完成' : '完成本模块并记录进度'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
