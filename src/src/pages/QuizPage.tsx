import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CheckCircle2, Info, Sparkles, XCircle, RotateCcw, Home, Swords, Lightbulb, Trophy,
} from 'lucide-react';
import { apiGet, apiPost, apiStream } from '../api';
import { useAuth } from '../auth';
import { Bar, Empty, Loading, Markdown, Ring, SourceBadge, Stars, useToast } from '../components/ui';
import { AiJudgePanel, SubjectiveGrader } from '../components/SubjectiveGrader';
import AiBoard from '../components/AiBoard';

const MODE_TITLE: Record<string, string> = {
  practice: '变式闯关', learn: '入门三题 · 学完即测', review: '间隔复习', 'daily-real': '每日一题 · 真题', boost: '专项突破',
};

export default function QuizPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const { regionLabel } = useAuth();
  const mode = params.get('mode') || 'practice';
  const kpId = params.get('kp') || '';
  const slotId = params.get('slot') || '';
  const count = Number(params.get('count') || (mode === 'review' ? 6 : mode === 'daily-real' ? 1 : 5));

  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [kpName, setKpName] = useState('');
  const [slotName, setSlotName] = useState('');

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState('');
  const [text, setText] = useState('');
  const [revealed, setRevealed] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [results, setResults] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<number, { answer: string; isCorrect: boolean; xp: number }>>({});
  const [finished, setFinished] = useState(false);
  const [sessionXp, setSessionXp] = useState(0);
  const [combo, setCombo] = useState(0);
  const [floatXp, setFloatXp] = useState<{ id: number; val: number } | null>(null);
  const [newAch, setNewAch] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [aiText, setAiText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [showAi, setShowAi] = useState(false);
  const [errorTag, setErrorTag] = useState('');
  const [reinforce, setReinforce] = useState<any>(null);
  const [reinforceBusy, setReinforceBusy] = useState(false);

  const startRef = useRef<number>(Date.now());

  const loadQuestions = useCallback(async () => {
    setLoading(true); setLoadErr('');
    try {
      let qs: any[] = [];
      if (mode === 'review') {
        const d = await apiGet(`/api/practice/next?mode=review&count=${count}`);
        qs = d.questions;
      } else if (mode === 'daily-real') {
        const d = await apiGet('/api/practice/next?mode=daily-real');
        qs = d.questions;
      } else if (mode === 'boost' && slotId) {
        const d = await apiGet(`/api/boost/slot/${slotId}`);
        qs = d.questions.slice(0, count || 5);
        setSlotName(`${d.slot.name} · ${d.slot.short}`);
      } else {
        const q = new URLSearchParams();
        q.set('count', String(count));
        if (kpId) q.set('kp', kpId);
        q.set('mode', mode);
        const d = await apiGet(`/api/practice/next?${q.toString()}`);
        qs = d.questions;
      }
      if (kpId) {
        try { const kd = await apiGet(`/api/kp/${kpId}`); setKpName(kd.kp.name); } catch { /* ignore */ }
      }
      setQuestions(qs);
    } catch (e: any) { setLoadErr(e.message); }
    setLoading(false);
  }, [mode, kpId, slotId, count]);

  useEffect(() => {
    setIdx(0); setSelected(''); setText(''); setRevealed(null); setResult(null); setResults([]); setAnswers({}); setFinished(false); setSessionXp(0); setCombo(0); setNewAch([]); setAiText(''); setShowAi(false); setAiError(''); setErrorTag(''); setReinforce(null);
    startRef.current = Date.now();
    loadQuestions();
  }, [loadQuestions]);

  const cur = questions[idx];
  const isChoice = cur?.type === 'choice' && Array.isArray(cur.options) && cur.options.length > 0;
  const isMulti = cur?.type === 'multi' && Array.isArray(cur.options) && cur.options.length > 0;
  const toggleMulti = (key: string) => {
    if (!cur || result || submitting) return;
    setSelected((prev) => { const s = new Set(prev.split('')); if (s.has(key)) s.delete(key); else s.add(key); return [...s].sort().join(''); });
  };

  const submitChoice = async (key: string) => {
    if (!cur || result || submitting) return;
    setSubmitting(true); setSelected(key);
    try {
      const res = await apiPost('/api/answer', { questionId: cur.id, answer: key, timeMs: Date.now() - startRef.current, mode });
      setResult(res);
      recordResult(cur, key, res);
    } catch (e: any) { toast(e.message); setSelected(''); }
    setSubmitting(false);
  };

  const revealSubjective = async () => {
    if (!cur || revealed || submitting) return;
    setSubmitting(true);
    try {
      const full = await apiGet(`/api/questions/${cur.id}`);
      setRevealed(full);
    } catch (e: any) { toast(e.message); }
    setSubmitting(false);
  };

  const selfJudge = async (isCorrect: boolean, earned?: number) => {
    if (!cur || result || submitting) return;
    setSubmitting(true);
    try {
      const body: any = { questionId: cur.id, answer: text, timeMs: Date.now() - startRef.current, mode };
      if (earned !== undefined) body.earned = earned; else body.isCorrect = isCorrect;
      const res = await apiPost('/api/answer', body);
      setResult(res);
      recordResult(cur, text, res);
    } catch (e: any) { toast(e.message); }
    setSubmitting(false);
  };

  const recordResult = (q: any, answer: string, res: any) => {
    setResults((r) => [...r, { questionId: q.id, isCorrect: res.isCorrect }]);
    setAnswers((a) => ({ ...a, [idx]: { answer, isCorrect: res.isCorrect, xp: res.xpGained } }));
    setSessionXp((x) => x + (res.xpGained || 0));
    setCombo((c) => (res.isCorrect ? c + 1 : 0));
    if (res.xpGained) {
      setFloatXp({ id: Date.now(), val: res.xpGained });
      setTimeout(() => setFloatXp(null), 1400);
    }
    if (res.achievements?.length) setNewAch((a) => [...a, ...res.achievements]);
    if (res.isCorrect) window.dispatchEvent(new CustomEvent('pet:cheer'));
    setErrorTag('');
    setReinforce(null);
    if (!res.isCorrect) loadReinforce(q.id);
  };

  // 错题后立刻推一道同知识点、难度相近的选择题，做对才算真正过关
  const loadReinforce = async (questionId: string) => {
    try {
      const d = await apiGet(`/api/practice/reinforce?questionId=${encodeURIComponent(questionId)}`);
      if (d.question) setReinforce({ q: d.question, selected: '', result: null });
    } catch { /* 没有同类题时不显示巩固卡 */ }
  };
  const submitReinforce = async (key: string) => {
    if (!reinforce?.q || reinforceBusy || reinforce.result) return;
    setReinforceBusy(true);
    try {
      const res = await apiPost('/api/answer', { questionId: reinforce.q.id, answer: key, timeMs: 0, mode: 'reinforce' });
      setReinforce((r: any) => ({ ...r, selected: key, result: res }));
      if (res.isCorrect) {
        window.dispatchEvent(new CustomEvent('pet:cheer'));
        toast(`巩固成功！+${res.xpGained || 0} XP`, 'success');
      }
    } catch (e: any) { toast(e.message); }
    setReinforceBusy(false);
  };
  const tagError = async (tag: string) => {
    if (!result?.attemptId || !tag) return;
    try {
      await apiPost(`/api/attempts/${result.attemptId}/error-tag`, { tag });
      setErrorTag(tag);
      toast('已记录错因，周报会帮你归因', 'success');
    } catch (e: any) { toast(e.message); }
  };

  const next = () => {
    if (idx + 1 >= questions.length) { setFinished(true); return; }
    setIdx((i) => i + 1); setSelected(''); setText(''); setRevealed(null); setResult(null); setAiText(''); setShowAi(false); setAiError(''); setErrorTag(''); setReinforce(null);
    startRef.current = Date.now();
  };

  const explainWithAi = () => {
    if (!cur) return;
    setShowAi(true); setAiText(''); setAiError(''); setAiLoading(true);
    apiStream('/api/ai/explain', { questionId: cur.id }, {
      onDelta: (t) => setAiText((prev) => prev + t),
      onError: (m) => setAiError(m),
      onDone: () => setAiLoading(false),
    }).finally(() => setAiLoading(false));
  };

  const retrySet = () => {
    setIdx(0); setSelected(''); setText(''); setRevealed(null); setResult(null); setResults([]); setAnswers({}); setFinished(false); setSessionXp(0); setCombo(0); setNewAch([]); setAiText(''); setShowAi(false); setAiError('');
    startRef.current = Date.now();
    loadQuestions();
  };

  const correctCount = results.filter((r) => r.isCorrect).length;
  const title = mode === 'daily-real' ? `每日一题 · ${regionLabel}真题` : (MODE_TITLE[mode] || '练习');

  if (loading) return <div className="quiz-wrap"><div className="card"><Loading text="正在根据你的掌握度匹配题目…" /></div></div>;
  if (loadErr) return <div className="quiz-wrap"><div className="card"><Empty title="加载失败" desc={loadErr}><button className="btn btn-soft mt-2" onClick={retrySet}>重试</button></Empty></div></div>;

  if (!questions.length) {
    return (
      <div className="quiz-wrap">
        <div className="card">
          <Empty
            title={mode === 'review' ? '今天没有到期的复习题' : '暂时没有可用题目'}
            desc={mode === 'review' ? '间隔复习队列已清空，记忆正在被巩固。明天再来，或者现在去闯关新题。' : '题库可能还在导入中，请稍后刷新或到题库浏览。'}
          >
            <div className="row mt-3" style={{ justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => nav('/')}><Home size={15} /> 返回今日</button>
              <button className="btn btn-soft" onClick={() => nav('/quiz?mode=practice')}><Swords size={15} /> 随机闯关</button>
            </div>
          </Empty>
        </div>
      </div>
    );
  }

  if (finished) {
    const accuracy = results.length ? correctCount / results.length : 0;
    const titleText = accuracy >= 0.99 ? '全对！这一组知识已经稳稳落袋' : accuracy >= 0.8 ? '非常稳，这组题已经形成手感' : accuracy >= 0.5 ? '过半答对，错的那几道正是提分点' : '别急，错题已进入复习队列，明天你会明显更顺';
    const uniqAch = newAch.filter((a, i, arr) => a && arr.findIndex((x) => x && x.id === a.id) === i);
    return (
      <div className="quiz-wrap">
        <div className="card">
          <div className="quiz-summary">
            <Ring value={accuracy} size={124} stroke={10} color={accuracy >= 0.8 ? 'var(--green)' : '#dfa143'}>
              <div>
                <div className="serif strong" style={{ fontSize: 25 }}>{Math.round(accuracy * 100)}%</div>
                <div className="tiny muted">正确率</div>
              </div>
            </Ring>
            <div className="qs-title">{titleText}</div>
            <div className="qs-sub">{title}{kpName ? ` · ${kpName}` : ''}{slotName ? ` · ${slotName}` : ''}</div>
            <div className="qs-stats">
              <div className="qs-stat"><div className="v">{correctCount}<span className="muted" style={{ fontSize: 15 }}> / {results.length}</span></div><div className="l">答对题数</div></div>
              <div className="qs-stat"><div className="v" style={{ color: 'var(--green)' }}>+{sessionXp}</div><div className="l">获得经验值</div></div>
              <div className="qs-stat"><div className="v">{new Set(results.filter((r) => !r.isCorrect).map((r) => r.questionId)).size}</div><div className="l">新增错题</div></div>
            </div>
            {uniqAch.length > 0 && (
              <div className="row mt-2" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                {uniqAch.map((a: any) => <span key={a.id} className="badge badge-amber" style={{ padding: '5px 11px' }}>{a.icon} 解锁成就：{a.name}</span>)}
              </div>
            )}
            <div className="row mt-4" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-lg" onClick={() => nav('/')}><Home size={16} /> 返回今日</button>
              <button className="btn btn-soft btn-lg" onClick={retrySet}><RotateCcw size={16} /> 再来一组</button>
              {mode === 'learn' && kpId && (
                <button className="btn btn-violet-soft btn-lg" onClick={() => nav(`/quiz?mode=practice&kp=${kpId}&count=5`)}><Swords size={16} /> 继续专项闯关 5 题</button>
              )}
              <button className="btn btn-ghost btn-lg" onClick={() => nav('/review')}><RotateCcw size={16} /> 查看错题本</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const correctKey = result ? String(result.correctAnswer || '').trim().toUpperCase().slice(0, 1) : '';
  const masteryChanges = (result?.mastery || []).filter((m: any) => m.primary);

  return (
    <div className="quiz-wrap">
      {floatXp && <div key={floatXp.id} className="xp-float">+{floatXp.val} XP</div>}
      <div className="quiz-top">
        <button className="btn btn-ghost btn-sm" onClick={() => nav(-1)}><ArrowLeft size={15} /> 退出</button>
        <div className="grow" style={{ textAlign: 'center' }}>
          <div className="strong" style={{ fontSize: 14.5 }}>{title}{kpName ? ` · ${kpName}` : ''}{slotName ? ` · ${slotName}` : ''}</div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {combo >= 2 && <span className="badge badge-amber">🔥 {combo} 连对</span>}
          <span className="badge badge-green">+{sessionXp} XP</span>
        </div>
      </div>
      <div className="quiz-progress mb-2">
        {questions.map((q, i) => {
          const r = results[i];
          const cls = r ? (r.isCorrect ? 'done-correct' : 'done-wrong') : i === idx ? 'current' : '';
          return <div key={q.id} className={`quiz-seg ${cls}`} />;
        })}
      </div>

      <div className="card">
        <div className="quiz-meta">
          <span className="badge badge-ink">第 {idx + 1} / {questions.length} 题</span>
          <SourceBadge sourceType={cur.sourceType} />
          <Stars n={cur.difficulty} />
          {cur.type === 'solution' && <span className="badge badge-amber">解答题 · 自评</span>}
          {cur.type === 'fill' && <span className="badge badge-amber">填空题 · 自评</span>}
          {cur.type === 'multi' && <span className="badge badge-violet">多选题 · 部分分</span>}
          {cur.kpNames?.slice(0, 2).map((n: string) => <span key={n} className="chip tiny">{n}</span>)}
        </div>
        <div className="tiny muted mb-2">{cur.source}</div>
        {cur.slot === 'new-def' && <div className="exam-link-box mb-2 small"><Lightbulb size={13} style={{ verticalAlign: -2 }} /> 新定义压轴策略：先逐字翻译定义，第(1)问代入验证拿稳，第(2)问从特殊情况找规律，第(3)问量力而行、写出能写的结论也有分。</div>}
        <div className="quiz-stem"><Markdown>{cur.stem}</Markdown></div>
        {cur.figureNote && <div className="hook-box mt-2 small"><span className="strong">图形说明：</span>{cur.figureNote}</div>}

        {!result && (
          <div className="quiz-answer-area">
            {(isChoice || isMulti) ? (
              <div>
                {cur.options.map((o: string, i: number) => {
                  const key = 'ABCD'[i];
                  const active = isMulti ? selected.includes(key) : selected === key;
                  const cls = `option-btn ${active ? 'selected' : ''}`;
                  return (
                    <button key={i} className={cls} onClick={() => (isMulti ? toggleMulti(key) : submitChoice(key))} disabled={submitting}>
                      <span className="opt-key">{key}</span>
                      <span style={{ flex: 1, minWidth: 0 }}><Markdown>{o}</Markdown></span>
                    </button>
                  );
                })}
                {isMulti && (
                  <div className="row mt-2 wrap">
                    <button className="btn btn-primary" onClick={() => submitChoice(selected)} disabled={submitting || !selected}>
                      <CheckCircle2 size={16} /> {submitting ? '提交中…' : '提交答案（多选）'}
                    </button>
                    <span className="tiny muted">全部选对得满分；选对但不全得部分分；有错选得 0 分</span>
                  </div>
                )}
              </div>
            ) : !revealed ? (
              <div>
                <textarea className="input" rows={cur.type === 'solution' ? 7 : 2} placeholder={cur.type === 'solution' ? '在这里写关键步骤与结论（也可以先写在纸上，再写最终结果）' : '填写答案（多空请写全）'} value={text} onChange={(e) => setText(e.target.value)} />
                <div className="row mt-2 wrap">
                  <button className="btn btn-primary" onClick={revealSubjective} disabled={submitting}><CheckCircle2 size={16} /> {submitting ? '正在核对…' : '提交并核对参考答案'}</button>
                  <span className="tiny muted">先独立完成，再对照答案自评——诚实自评，错题本才会真正帮到你。</span>
                </div>
              </div>
            ) : (
              <div className="quiz-feedback" style={{ marginTop: 4 }}>
                <div className="row between">
                  <div className="strong">参考答案与解析</div>
                  <span className="badge badge-violet">请诚实自评</span>
                </div>
                <div className="fb-answer"><span className="strong">答案：</span><Markdown>{String(revealed.answer)}</Markdown></div>
                <Markdown>{revealed.explanation}</Markdown>
                <SubjectiveGrader question={{ ...cur, score: revealed.score || cur.score }} referenceAnswer={String(revealed.answer || '')} busy={submitting} onSubmit={(earned, correct) => selfJudge(correct, earned)} />
                <AiJudgePanel questionId={cur.id} questionScore={Number(revealed.score || cur.score) || 0} userAnswer={text} busy={submitting} onAdopt={(earned, correct) => selfJudge(correct, earned)} />
                <div className="fb-actions">
                  <button className="btn btn-primary" onClick={() => selfJudge(true)} disabled={submitting}><CheckCircle2 size={16} /> 我答对了，记入正确</button>
                  <button className="btn btn-amber-soft" onClick={() => selfJudge(false)} disabled={submitting}><XCircle size={16} /> 没做对，加入错题本</button>
                </div>
              </div>
            )}
          </div>
        )}

        {result && (
          <div className={`quiz-feedback ${result.isCorrect ? 'good' : 'retry'}`}>
            <div className={`fb-head ${result.isCorrect ? 'good' : 'retry'}`}>
              {result.isCorrect ? <CheckCircle2 size={19} /> : <Info size={19} />}
              {result.isCorrect ? `答对了！+${result.xpGained} XP` : result.isPartial ? ((isChoice || isMulti) ? '部分正确：选对了一部分，但还不完整' : `部分正确：拿到 ${result.earned ?? 0} / ${cur.score || 0} 分，已加入错题本`) : '这一步正是提分点，看看卡在哪'}
              {result.mastery?.[0] && (
                <span className="badge" style={{ marginLeft: 'auto' }}>
                  掌握度 {Math.round((result.mastery[0].before || 0) * 100)}% → {Math.round((result.mastery[0].p || 0) * 100)}%
                </span>
              )}
            </div>
            {masteryChanges.length > 0 && (
              <div className="row wrap small muted" style={{ gap: 6, marginBottom: 6 }}>
                {masteryChanges.map((m: any, mi: number) => (
                  <span key={m.kpId} className="chip tiny">
                    {cur.kpNames?.[mi] || m.kpId} {m.delta >= 0 ? '↑' : '↓'} {Math.abs(Math.round(m.delta * 100))}%
                  </span>
                ))}
              </div>
            )}
            <div className="fb-answer">
              <span className="strong">正确答案：</span>
              {(cur.type === 'choice' || cur.type === 'multi')
                ? <span className="strong" style={{ color: 'var(--green-dark)' }}>{result.correctAnswer}</span>
                : <span><Markdown>{String(result.correctAnswer)}</Markdown></span>}
            </div>
            {result.explanation && <Markdown>{result.explanation}</Markdown>}
            {result.figureNote && <div className="small muted mt-1">图形说明：{result.figureNote}</div>}
            {result.achievements?.length > 0 && (
              <div className="row mt-2 wrap">
                {result.achievements.map((a: any) => <span key={a.id} className="badge badge-amber">{a.icon} 解锁成就：{a.name}</span>)}
              </div>
            )}

            {!result.isCorrect && (
              <div className="error-tag-box">
                <div className="row wrap" style={{ gap: 6 }}>
                  <span className="small strong" style={{ flex: 'none' }}>错因（选一个，周报会汇总）</span>
                  {['concept', 'computation', 'reading', 'strategy', 'time'].map((tid) => (
                    <button key={tid} className={`chip chip-btn ${errorTag === tid ? 'chip-on' : ''}`} onClick={() => tagError(tid)}>
                      {({ concept: '概念不清', computation: '计算失误', reading: '审题偏差', strategy: '思路不会', time: '时间不够' } as any)[tid]}
                    </button>
                  ))}
                  {errorTag && <span className="tiny" style={{ color: 'var(--green-dark)' }}>已记录 ✓</span>}
                </div>
              </div>
            )}

            {reinforce && (
              <div className="reinforce-box">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 6, fontWeight: 650 }}><Swords size={15} color="var(--green)" /> 同源巩固一题 <span className="tiny muted" style={{ fontWeight: 400 }}>· 做对才算真正过关</span></div>
                  {reinforce.result?.isCorrect && <span className="badge badge-green">已巩固 ✓</span>}
                </div>
                <div className="mt-2"><Markdown>{reinforce.q.stem}</Markdown></div>
                <div className="mt-1">
                  {(reinforce.q.options || []).map((o: string, i: number) => {
                    const key = 'ABCD'[i];
                    const done = !!reinforce.result;
                    const picked = reinforce.selected === key;
                    const isRight = String(reinforce.result?.correctAnswer || '').trim().toUpperCase().slice(0, 1) === key;
                    const cls = `option-btn ${picked ? 'selected' : ''} ${done && isRight ? 'opt-right' : ''} ${done && picked && !isRight ? 'opt-wrong' : ''}`;
                    return (
                      <button key={i} className={cls} onClick={() => submitReinforce(key)} disabled={done || reinforceBusy}>
                        <span className="opt-key">{key}</span>
                        <span style={{ flex: 1, minWidth: 0 }}><Markdown>{o}</Markdown></span>
                      </button>
                    );
                  })}
                </div>
                {reinforce.result && (
                  <div className={`small mt-2 ${reinforce.result.isCorrect ? 'strong' : ''}`} style={{ color: reinforce.result.isCorrect ? 'var(--green-dark)' : 'var(--red)' }}>
                    {reinforce.result.isCorrect
                      ? '漂亮！这道变式你已经拿下。原错题仍会按 1 天 → 3 天 → 7 天回访，确保真正记牢。'
                      : `还差一步：正确答案是 ${reinforce.result.correctAnswer}。看完上面解析，再回错题本做一遍。`}
                  </div>
                )}
              </div>
            )}

            <div className="fb-actions">
              <button className="btn btn-soft" onClick={explainWithAi} disabled={aiLoading && showAi}>
                <Sparkles size={15} /> {aiLoading && showAi ? 'AI 老师正在思考…' : 'AI 老师，讲讲这道题'}
              </button>
              <button className="btn btn-primary" onClick={next}>
                {idx + 1 >= questions.length ? '查看本组结果' : '下一题'} <ArrowRight size={16} />
              </button>
            </div>

            {showAi && <AiBoard text={aiText} loading={aiLoading} error={aiError} />}
          </div>
        )}
      </div>

      <div className="row between mt-2 small muted">
        <Link to="/tutor" className="row" style={{ gap: 5 }}><Sparkles size={13} /> 还有疑问？去 AI 助教追问</Link>
        <span>别急，慢一点想清楚，比快一点做完更值</span>
      </div>
    </div>
  );
}
