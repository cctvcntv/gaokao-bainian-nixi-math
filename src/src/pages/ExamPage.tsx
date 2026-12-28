import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Timer, Play, ArrowLeft, ArrowRight, CheckCircle2, Info, Clock3, History, Trophy, ListChecks, Sparkles } from 'lucide-react';
import { apiGet, apiPost, fmtMinutes } from '../api';
import { useAuth } from '../auth';
import { regionInfo } from '../regions';
import { Bar, Empty, Loading, Markdown, Stars, useToast } from '../components/ui';
import { AiJudgePanel, SubjectiveGrader } from '../components/SubjectiveGrader';

const isObjectiveType = (t: string) => t === 'choice' || t === 'multi';

type Phase = 'setup' | 'taking' | 'selfgrade' | 'result';

export default function ExamPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, regionLabel } = useAuth();
  const ri = regionInfo(user?.region);
  const region = ri.id;
  const structureText = ri.structureText;
  const [phase, setPhase] = useState<Phase>('setup');
  const [meta, setMeta] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [year, setYear] = useState<string>('smart');
  const [starting, setStarting] = useState(false);

  const [exam, setExam] = useState<any>(null);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState(7200);
  const endRef = useRef(0);
  const [subjectiveDetails, setSubjectiveDetails] = useState<Record<string, any>>({});
  const [selfGrades, setSelfGrades] = useState<Record<string, { earned: number; correct: boolean }>>({});
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [openReview, setOpenReview] = useState<Record<string, boolean>>({});
  const [itemTags, setItemTags] = useState<Record<string, string>>({});

  const refreshSetup = useCallback(() => {
    Promise.all([apiGet('/api/bank/meta'), apiGet('/api/exam/history')]).then(([m, h]) => { setMeta(m); setHistory(h); }).catch(() => {});
  }, []);
  useEffect(() => { refreshSetup(); }, [refreshSetup]);

  const startExam = async (y: string) => {
    setStarting(true);
    try {
      const e = await apiPost('/api/exam/start', { year: y === 'smart' ? null : Number(y) });
      if (!e.questions?.length) { toast('暂时无法组卷，请检查题库是否已导入'); setStarting(false); return; }
      setExam(e); setAnswers({}); setIdx(0); setResult(null); setSubjectiveDetails({}); setSelfGrades({}); setOpenReview({});
      endRef.current = Date.now() + e.durationMin * 60000;
      setRemaining(e.durationMin * 60);
      setPhase('taking');
    } catch (err: any) { toast(err.message); }
    setStarting(false);
  };

  const current = exam?.questions?.[idx];
  const answeredCount = useMemo(() => exam ? exam.questions.filter((q: any) => (answers[q.id] || '').trim() !== '').length : 0, [exam, answers]);

  const doSubmit = useCallback(async (finalGrades?: Record<string, { earned: number; correct: boolean }>) => {
    if (!exam || busy) return;
    setBusy(true);
    try {
      const grades = finalGrades || selfGrades;
      const payload = exam.questions.map((q: any) => {
        const g = grades[q.id];
        return {
          questionId: q.id,
          score: q.score,
          answer: answers[q.id] || '',
          isCorrect: isObjectiveType(q.type) ? undefined : !!(g?.correct),
          earned: isObjectiveType(q.type) ? undefined : (g?.earned ?? 0),
        };
      });
      const durationSec = exam.durationMin * 60 - Math.max(0, remaining);
      const r = await apiPost('/api/exam/submit', { title: exam.title, year: exam.year, durationSec, answers: payload });
      setResult(r); setPhase('result'); refreshSetup(); setItemTags({});
      toast(`交卷完成：${r.score} / ${r.totalScore} 分`, 'success');
    } catch (err: any) { toast(err.message); }
    setBusy(false);
  }, [exam, answers, selfGrades, remaining, busy, refreshSetup, toast]);

  const handleSubmitClick = useCallback(async () => {
    if (!exam || busy) return;
    const subjectives = exam.questions.filter((q: any) => !isObjectiveType(q.type) && (answers[q.id] || '').trim() !== '');
    if (subjectives.length === 0) { await doSubmit({}); return; }
    setBusy(true);
    try {
      const details: Record<string, any> = {};
      await Promise.all(subjectives.map(async (q: any) => {
        const d = await apiGet(`/api/questions/${q.id}`);
        details[q.id] = d;
      }));
      setSubjectiveDetails(details);
      const init: Record<string, { earned: number; correct: boolean }> = {};
      subjectives.forEach((q: any) => { init[q.id] = { earned: 0, correct: false }; });
      setSelfGrades(init);
      setPhase('selfgrade');
    } catch (err: any) {
      toast('获取参考答案失败：' + err.message);
    }
    setBusy(false);
  }, [exam, answers, busy, doSubmit, toast]);

  const submitRef = useRef(handleSubmitClick);
  submitRef.current = handleSubmitClick;

  const tagExamError = async (attemptId: number, tag: string) => {
    if (!attemptId || !tag) return;
    try {
      await apiPost(`/api/attempts/${attemptId}/error-tag`, { tag });
      setItemTags((m) => ({ ...m, [String(attemptId)]: tag }));
      toast('已记录错因，周报会帮你归因', 'success');
    } catch (e: any) { toast(e.message); }
  };

  useEffect(() => {
    if (phase !== 'taking') return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) { clearInterval(t); submitRef.current(); }
    }, 1000);
    return () => clearInterval(t);
  }, [phase]);

  /* ---------------- 配置页 ---------------- */
  if (phase === 'setup') {
    const yearOptions = meta?.years?.filter((y: any) => y.year >= 2018) || [];
    return (
      <div>
        <div className="page-head">
          <div>
            <div className="page-title">真题实战</div>
            <div className="page-sub">按{regionLabel}真实结构限时 120 分钟作答：{structureText}，满分 150。选择题自动判分（含多选的地区按规则给部分分），填空与解答可对照参考答案自评或分问给分，交卷后生成得分位诊断。</div>
          </div>
        </div>

        <div className="card">
          <div className="card-title"><ListChecks size={18} /> 选择试卷</div>
          <div className="card-sub mb-3">“智能组卷”会按{regionLabel}各得分位的题量，从题库中为你挑选未做过的题，适合日常限时训练；选年份则使用当年整套真题。</div>
          <div className="exam-setup-grid">
            <div className={`year-card ${year === 'smart' ? 'active' : ''}`} onClick={() => setYear('smart')}>
              <div className="yc-title">✨ 智能组卷</div>
              <div className="yc-sub">按 {regionLabel} 结构 · {structureText}</div>
            </div>
            {yearOptions.map((y: any) => (
              <div key={y.year} className={`year-card ${year === String(y.year) ? 'active' : ''}`} onClick={() => setYear(String(y.year))}>
                <div className="yc-title">{y.year} 年{ri.paperTitle}</div>
                <div className="yc-sub">收录 {y.c} 题 · 建议 120 分钟限时</div>
              </div>
            ))}
          </div>
          <div className="row between mt-4 wrap">
            <div className="small muted">
              答题建议：选填控制在 40–45 分钟，{ri.examTip}；遇到卡壳先跳过，留 10 分钟检查。
            </div>
            <button className="btn btn-primary btn-lg" onClick={() => startExam(year)} disabled={starting}>
              <Play size={17} /> {starting ? '正在组卷…' : '开始考试'}
            </button>
          </div>
        </div>

        <div className="card mt-3">
          <div className="card-title"><History size={17} /> 历史成绩</div>
          {history.length === 0 ? (
            <Empty title="还没有考试记录" desc="完成第一次全真模拟后，这里会记录你的分数与每套卷的得分位表现。" />
          ) : (
            <div className="mt-2">
              {history.map((h) => (
                <div key={h.id} className="weak-item">
                  <div>
                    <div className="strong">{h.title}</div>
                    <div className="tiny muted">{new Date(h.created_at).toLocaleString('zh-CN')}</div>
                  </div>
                  <div className="row">
                    <span className="serif strong" style={{ fontSize: 20, color: scoreColor(h.score / h.total) }}>{h.score}</span>
                    <span className="muted small">/ {h.total}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- 自评页 ---------------- */
  if (phase === 'selfgrade' && exam) {
    const subjectives = exam.questions.filter((q: any) => !isObjectiveType(q.type) && (answers[q.id] || '').trim() !== '');
    return (
      <div style={{ maxWidth: 840, margin: '0 auto' }}>
        <div className="card">
          <div className="page-title" style={{ fontSize: 23 }}>自评主观题</div>
          <div className="page-sub mb-3">解答题可以「按小问给分」：对照参考答案，每一问拿到多少分就填多少；也可以点「AI 阅卷」按阅卷标准得到得分率、扣分点与规范写法。诚实自评，错题本和掌握度才准确。</div>
          {subjectives.map((q: any) => {
            const d = subjectiveDetails[q.id];
            if (!d) return null;
            const g = selfGrades[q.id] || { earned: 0, correct: false };
            const ok = g.correct;
            return (
              <div key={q.id} className="exam-subjective-card">
                <div className="row between wrap">
                  <div className="row" style={{ gap: 7 }}>
                    <span className="badge badge-ink">第 {exam.questions.findIndex((x: any) => x.id === q.id) + 1} 题</span>
                    <span className="badge badge-amber">{q.score} 分</span>
                    <span className="chip tiny">{q.type === 'fill' ? '填空' : '解答'}</span>
                    <span className={`badge ${ok ? 'badge-green' : g.earned > 0 ? 'badge-amber' : 'badge-red'}`}>当前自评 {g.earned} / {q.score} 分</span>
                  </div>
                  <Stars n={q.difficulty} />
                </div>
                <div className="mt-2"><Markdown>{q.stem}</Markdown></div>
                <div className="fb-answer mt-2"><span className="strong">你的作答：</span><Markdown>{answers[q.id]}</Markdown></div>
                <div className="fb-answer"><span className="strong">参考答案：</span><Markdown>{String(d.answer)}</Markdown></div>
                <div className="example-solution"><Markdown>{d.explanation}</Markdown></div>
                <SubjectiveGrader question={q} referenceAnswer={String(d.answer || '')} onSubmit={(earned, correct) => setSelfGrades((s) => ({ ...s, [q.id]: { earned, correct } }))} />
                <AiJudgePanel questionId={q.id} questionScore={Number(q.score) || 0} userAnswer={answers[q.id] || ''} onAdopt={(earned, correct) => { setSelfGrades((s) => ({ ...s, [q.id]: { earned, correct } })); toast(`已采用 AI 评分：${earned} / ${q.score} 分`); }} />
                <div className="fb-actions">
                  <button className={`btn ${ok ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSelfGrades((s) => ({ ...s, [q.id]: { earned: q.score, correct: true } }))}><CheckCircle2 size={15} /> 我答对了（+{q.score} 分）</button>
                  <button className={`btn ${!ok && g.earned === 0 ? 'btn-amber-soft' : 'btn-ghost'}`} onClick={() => setSelfGrades((s) => ({ ...s, [q.id]: { earned: 0, correct: false } }))}><Info size={15} /> 没做对</button>
                </div>
              </div>
            );
          })}
          <div className="row between mt-3 wrap">
            <span className="small muted">其余未作答的主观题将按 0 分计。</span>
            <div className="row">
              <button className="btn btn-ghost" onClick={() => setPhase('taking')}><ArrowLeft size={15} /> 返回答题</button>
              <button className="btn btn-primary btn-lg" onClick={() => doSubmit(selfGrades)} disabled={busy}>{busy ? '正在判分…' : '确认并查看成绩'}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- 答题页 ---------------- */
  if (phase === 'taking' && exam && current) {
    const val = answers[current.id] || '';
    const setVal = (v: string) => setAnswers((a) => ({ ...a, [current.id]: v }));
    return (
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div className="exam-bar">
          <div className="row" style={{ gap: 12 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => { if (window.confirm('确定退出考试吗？本次作答不会保存。')) { setPhase('setup'); } }}><ArrowLeft size={15} /> 退出</button>
            <div>
              <div className="strong">{exam.title}</div>
              <div className="tiny muted">已答 {answeredCount} / {exam.questions.length} 题 · 满分 {exam.totalScore}</div>
            </div>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <span className={`exam-timer ${remaining <= 600 ? 'warn' : ''}`}><Clock3 size={17} style={{ verticalAlign: -3 }} /> {fmtMinutes(remaining)}</span>
            <button className="btn btn-primary" onClick={handleSubmitClick} disabled={busy}><CheckCircle2 size={15} /> 交卷</button>
          </div>
        </div>

        <div className="card mb-3" style={{ padding: '14px 18px' }}>
          <div className="exam-nav">
            {exam.questions.map((q: any, i: number) => (
              <button key={q.id} className={`${(answers[q.id] || '').trim() ? 'answered' : ''} ${i === idx ? 'current' : ''}`} onClick={() => setIdx(i)} title={`第 ${i + 1} 题`}>{i + 1}</button>
            ))}
          </div>
        </div>

        <div className="exam-q">
          <div className="exam-q-head">
            <span className="badge badge-ink">第 {idx + 1} 题</span>
            <span className="badge badge-amber">{current.score} 分</span>
            <span className="badge">{current.type === 'choice' ? '单选' : current.type === 'multi' ? '多选' : current.type === 'fill' ? '填空' : '解答'}</span>
            <Stars n={current.difficulty} />
            <span className="tiny muted" style={{ marginLeft: 'auto' }}>{current.source}</span>
          </div>
          <div className="quiz-stem"><Markdown>{current.stem}</Markdown></div>
          {current.figureNote && <div className="hook-box mt-2 small"><span className="strong">图形说明：</span>{current.figureNote}</div>}

          <div className="quiz-answer-area">
            {isObjectiveType(current.type) ? (
              <div>
                {current.options?.map((o: string, i: number) => {
                  const key = 'ABCD'[i];
                  const active = current.type === 'multi' ? val.includes(key) : val === key;
                  return (
                    <button key={i} className={`option-btn ${active ? 'selected' : ''}`} onClick={() => {
                      if (current.type === 'multi') {
                        setAnswers((a) => { const prev = a[current.id] || ''; const s = new Set(prev.split('')); if (s.has(key)) s.delete(key); else s.add(key); return { ...a, [current.id]: [...s].sort().join('') }; });
                      } else setVal(val === key ? '' : key);
                    }}>
                      <span className="opt-key">{key}</span>
                      <span style={{ flex: 1, minWidth: 0 }}><Markdown>{o}</Markdown></span>
                    </button>
                  );
                })}
                {current.type === 'multi' && <div className="tiny muted mt-1">多选题：可点选多个选项，全部选对得满分，选对但不全得部分分，有错选得 0 分</div>}
              </div>
            ) : (
              <textarea className="input" rows={current.type === 'solution' ? 8 : 2} placeholder={current.type === 'solution' ? '写出关键步骤与最终结论；交卷后对照参考答案自评' : '填写答案（多空请写全）'} value={val} onChange={(e) => setVal(e.target.value)} />
            )}
          </div>

          <div className="row between mt-3">
            <button className="btn btn-ghost" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}><ArrowLeft size={15} /> 上一题</button>
            {idx + 1 < exam.questions.length ? (
              <button className="btn btn-primary" onClick={() => setIdx((i) => Math.min(exam.questions.length - 1, i + 1))}>下一题 <ArrowRight size={15} /></button>
            ) : (
              <button className="btn btn-primary" onClick={handleSubmitClick} disabled={busy}>完成，去交卷 <CheckCircle2 size={15} /></button>
            )}
          </div>
        </div>
        <div className="tiny muted mt-2" style={{ textAlign: 'center' }}>交卷后：单选/多选自动判分（多选给部分分），填空/解答对照参考答案自评；随后给出 {regionLabel} 各得分位的逐项诊断。</div>
      </div>
    );
  }

  /* ---------------- 成绩页 ---------------- */
  if (phase === 'result' && result) {
    const rate = result.totalScore ? result.score / result.totalScore : 0;
    return (
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div className="card">
          <div className="score-hero">
            <div>
              <div className="small muted">本次成绩</div>
              <div className="score-big">{Math.round(result.score)}<small> / {result.totalScore}</small></div>
              <div className="row mt-1" style={{ gap: 8 }}>
                <span className="badge badge-green">得分率 {Math.round(rate * 100)}%</span>
                <span className="badge">用时 {fmtMinutes(result.durationSec)}</span>
                <span className="badge badge-amber"><Trophy size={12} /> 当前预估 {result.estimated} 分 · {result.scoreLabel}</span>
              </div>
            </div>
            <div className="grow">
              <div className="small muted mb-2">得分位表现（按{regionLabel}结构）</div>
              {result.slots.map((s: any) => (
                <div key={s.id} className="slot-row">
                  <span className="muted">{s.name} <span className="tiny">({s.short})</span></span>
                  <Bar value={s.rate} color={s.rate >= 0.85 ? 'var(--green)' : s.rate >= 0.5 ? '#d9a041' : '#d58a6a'} />
                  <span className="sr-num">{Math.round(s.earned)} / {s.total}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="row mt-4 wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => { setPhase('setup'); setExam(null); }}><Play size={16} /> 再战一套</button>
            <button className="btn btn-soft" onClick={() => nav('/')}>返回今日</button>
            <button className="btn btn-ghost" onClick={() => nav('/review')}>查看错题本</button>
          </div>
        </div>

        <div className="card mt-3">
          <div className="card-title"><Sparkles size={17} /> 逐题回顾 <span className="small muted" style={{ fontWeight: 400 }}>· 点击题目展开答案与解析</span></div>
          <div className="mt-2">
            {result.items.map((it: any, i: number) => (
              <div key={it.id} className="exam-subjective-card" style={{ padding: '12px 15px', cursor: 'pointer' }}>
                <div className="row between" onClick={() => setOpenReview((o) => ({ ...o, [it.id]: !o[it.id] }))}>
                  <div className="row" style={{ gap: 7 }}>
                    <span className="badge badge-ink">第 {it.no} 题</span>
                    <span className="badge">{it.type === 'choice' ? '单选' : it.type === 'multi' ? '多选' : it.type === 'fill' ? '填空' : '解答'}{it.selfJudged ? ' · 自评' : ''}</span>
                    <span className="chip tiny">{it.score} 分</span>
                  </div>
                  <div className="row">
                    {it.isCorrect
                      ? <span className="badge badge-green"><CheckCircle2 size={12} /> 正确 +{it.earned ?? it.score}</span>
                      : it.partial
                        ? <span className="badge badge-amber"><Info size={12} /> 部分正确 +{it.earned ?? 0}</span>
                        : <span className="badge badge-amber"><Info size={12} /> 失分</span>}
                    <span className="muted small">{openReview[it.id] ? '收起' : '展开'}</span>
                  </div>
                </div>
                {openReview[it.id] && (
                  <div className="mt-2">
                    <Markdown>{it.stem}</Markdown>
                    {it.options && <div className="mt-1 small muted">{it.options.map((o: string, j: number) => <div key={j}><span className="strong">{'ABCD'[j]}.</span> <Markdown>{o}</Markdown></div>)}</div>}
                    <div className="fb-answer mt-2"><span className="strong">你的作答：</span>{it.userAnswer ? <Markdown>{it.userAnswer}</Markdown> : <span className="muted">未作答</span>}</div>
                    <div className="fb-answer"><span className="strong">正确答案：</span>{isObjectiveType(it.type) ? <span className="strong">{it.correctAnswer}</span> : <Markdown>{String(it.correctAnswer)}</Markdown>}</div>
                    {it.explanation && <div className="mt-2"><Markdown>{it.explanation}</Markdown></div>}
                    {!it.isCorrect && it.attemptId && (
                      <div className="error-tag-box" onClick={(e) => e.stopPropagation()}>
                        <div className="row wrap" style={{ gap: 6 }}>
                          <span className="small strong" style={{ flex: 'none' }}>错因</span>
                          {['concept', 'computation', 'reading', 'strategy', 'time'].map((tid) => (
                            <button key={tid} className={`chip chip-btn ${itemTags[String(it.attemptId)] === tid ? 'chip-on' : ''}`} onClick={() => tagExamError(it.attemptId, tid)}>
                              {({ concept: '概念不清', computation: '计算失误', reading: '审题偏差', strategy: '思路不会', time: '时间不够' } as any)[tid]}
                            </button>
                          ))}
                          {itemTags[String(it.attemptId)] && <span className="tiny" style={{ color: 'var(--green-dark)' }}>已记录 ✓</span>}
                        </div>
                      </div>
                    )}
                    <div className="row mt-2">
                      <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); nav(`/question/${it.id}`); }}>单独重做这道题 →</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return <div className="card"><Loading /></div>;
}

function scoreColor(rate: number): string {
  if (rate >= 0.85) return 'var(--green-dark)';
  if (rate >= 0.6) return '#b7802a';
  return 'var(--red)';
}
