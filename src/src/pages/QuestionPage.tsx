import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info, Sparkles, XCircle, Wand2, Loader2, RotateCcw, Library, Swords } from 'lucide-react';
import { apiGet, apiPost, apiStream } from '../api';
import { Empty, Loading, Markdown, SourceBadge, Stars, useToast } from '../components/ui';
import { AiJudgePanel, SubjectiveGrader } from '../components/SubjectiveGrader';
import AiBoard from '../components/AiBoard';

export default function QuestionPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState<any>(null);
  const [err, setErr] = useState('');
  const [selected, setSelected] = useState('');
  const [text, setText] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [variants, setVariants] = useState<any[]>([]);
  const [vLoading, setVLoading] = useState(false);
  const [errorTag, setErrorTag] = useState('');
  const [reinforce, setReinforce] = useState<any>(null);
  const [reinforceBusy, setReinforceBusy] = useState(false);
  const startRef = useRef(Date.now());

  const load = () => {
    setQ(null); setErr(''); setSelected(''); setText(''); setRevealed(false); setResult(null); setAiText(''); setAiError(''); setVariants([]); setErrorTag(''); setReinforce(null); startRef.current = Date.now();
    apiGet(`/api/questions/${id}`).then(setQ).catch((e) => setErr(e.message));
  };
  useEffect(load, [id]);

  if (err) return <div className="card"><Empty title="题目不存在" desc={err}><Link className="btn btn-primary mt-2" to="/bank">返回题库</Link></Empty></div>;
  if (!q) return <div className="card"><Loading /></div>;

  const isChoice = q.type === 'choice' && Array.isArray(q.options) && q.options.length > 0;
  const isMulti = q.type === 'multi' && Array.isArray(q.options) && q.options.length > 0;
  const toggleMulti = (key: string) => {
    if (result || busy) return;
    setSelected((prev) => { const s = new Set(prev.split('')); if (s.has(key)) s.delete(key); else s.add(key); return [...s].sort().join(''); });
  };

  const afterResult = (res: any) => {
    setResult(res);
    setErrorTag('');
    setReinforce(null);
    if (res.isCorrect) window.dispatchEvent(new CustomEvent('pet:cheer'));
    else apiGet(`/api/practice/reinforce?questionId=${encodeURIComponent(q.id)}`).then((d) => { if (d.question) setReinforce({ q: d.question, selected: '', result: null }); }).catch(() => {});
  };

  const submitChoice = async (key: string) => {
    if (result || busy) return;
    setBusy(true); setSelected(key);
    try {
      const res = await apiPost('/api/answer', { questionId: q.id, answer: key, timeMs: Date.now() - startRef.current, mode: 'practice' });
      afterResult(res);
    } catch (e: any) { toast(e.message); setSelected(''); }
    setBusy(false);
  };

  const selfJudge = async (isCorrect: boolean, earned?: number) => {
    if (result || busy) return;
    setBusy(true);
    try {
      const body: any = { questionId: q.id, answer: text, timeMs: Date.now() - startRef.current, mode: 'practice' };
      if (earned !== undefined) body.earned = earned; else body.isCorrect = isCorrect;
      const res = await apiPost('/api/answer', body);
      afterResult(res);
    } catch (e: any) { toast(e.message); }
    setBusy(false);
  };

  const submitReinforce = async (key: string) => {
    if (!reinforce?.q || reinforceBusy || reinforce.result) return;
    setReinforceBusy(true);
    try {
      const res = await apiPost('/api/answer', { questionId: reinforce.q.id, answer: key, timeMs: 0, mode: 'reinforce' });
      setReinforce((r: any) => ({ ...r, selected: key, result: res }));
      if (res.isCorrect) { window.dispatchEvent(new CustomEvent('pet:cheer')); toast(`巩固成功！+${res.xpGained || 0} XP`, 'success'); }
    } catch (e: any) { toast(e.message); }
    setReinforceBusy(false);
  };

  const tagError = async (tag: string) => {
    if (!result?.attemptId) return;
    try { await apiPost(`/api/attempts/${result.attemptId}/error-tag`, { tag }); setErrorTag(tag); toast('已记录错因，周报会帮你归因', 'success'); } catch (e: any) { toast(e.message); }
  };

  const explain = () => {
    setAiText(''); setAiError(''); setAiLoading(true);
    apiStream('/api/ai/explain', { questionId: q.id }, {
      onDelta: (t) => setAiText((p) => p + t),
      onError: (m) => setAiError(m),
      onDone: () => setAiLoading(false),
    }).finally(() => setAiLoading(false));
  };

  const makeVariants = async () => {
    setVLoading(true);
    try {
      const d = await apiPost('/api/ai/variants', { questionId: q.id, count: 2 });
      setVariants((v) => [...v, ...d.questions]);
      toast(`已生成 ${d.questions.length} 道同源变式题，并存入题库`, 'success');
    } catch (e: any) { toast(e.message); }
    setVLoading(false);
  };

  const correctKey = result ? String(result.correctAnswer || '').trim().toUpperCase().slice(0, 1) : '';

  return (
    <div style={{ maxWidth: 840, margin: '0 auto' }}>
      <div className="row between mb-3">
        <button className="btn btn-ghost btn-sm" onClick={() => nav(-1)}><ArrowLeft size={15} /> 返回</button>
        <Link className="btn btn-ghost btn-sm" to="/bank"><Library size={14} /> 题库</Link>
      </div>

      <div className="card">
        <div className="quiz-meta">
          <SourceBadge sourceType={q.sourceType} />
          {q.year > 0 && <span className="badge">{q.year}</span>}
          <span className="badge">{q.type === 'choice' ? '单选题' : q.type === 'multi' ? '多选题' : q.type === 'fill' ? '填空题' : '解答题'}</span>
          <Stars n={q.difficulty} />
          {q.score > 0 && <span className="badge badge-amber">{q.score} 分</span>}
          {q.kpNames?.map((n: string) => <span key={n} className="chip tiny">{n}</span>)}
        </div>
        <div className="tiny muted mb-2">
          出处：{q.source}
          {q.answerSource === 'ai_solved' && ' · 原卷来源未附答案，答案由 AI 求解'}
          {q.answerSource === 'ai_generated' && ' · 本题由 AI 命制'}
          {q.sourceUrl && <> · <a href={q.sourceUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--green)' }}>来源链接</a></>}
        </div>
        <div className="quiz-stem"><Markdown>{q.stem}</Markdown></div>
        {q.figureNote && <div className="hook-box mt-2 small"><span className="strong">图形说明：</span>{q.figureNote}</div>}

        {!result && (
          <div className="quiz-answer-area">
            {(isChoice || isMulti) ? (
              <div>
                {q.options.map((o: string, i: number) => {
                  const key = 'ABCD'[i];
                  const active = isMulti ? selected.includes(key) : selected === key;
                  return (
                    <button key={i} className={`option-btn ${active ? 'selected' : ''}`} onClick={() => (isMulti ? toggleMulti(key) : submitChoice(key))} disabled={busy}>
                      <span className="opt-key">{key}</span>
                      <span style={{ flex: 1, minWidth: 0 }}><Markdown>{o}</Markdown></span>
                    </button>
                  );
                })}
                {isMulti && (
                  <div className="row mt-2 wrap">
                    <button className="btn btn-primary" onClick={() => submitChoice(selected)} disabled={busy || !selected}><CheckCircle2 size={16} /> {busy ? '提交中…' : '提交答案（多选）'}</button>
                    <span className="tiny muted">全部选对得满分；选对但不全得部分分；有错选得 0 分</span>
                  </div>
                )}
              </div>
            ) : !revealed ? (
              <div>
                <textarea className="input" rows={q.type === 'solution' ? 7 : 2} placeholder={q.type === 'solution' ? '写下你的关键步骤与结论' : '填写答案（多空请写全）'} value={text} onChange={(e) => setText(e.target.value)} />
                <div className="row mt-2 wrap">
                  <button className="btn btn-primary" onClick={() => setRevealed(true)}><CheckCircle2 size={16} /> 提交并核对参考答案</button>
                  <span className="tiny muted">对照参考答案后诚实自评</span>
                </div>
              </div>
            ) : (
              <div className="quiz-feedback" style={{ marginTop: 4 }}>
                <div className="row between">
                  <div className="strong">参考答案与解析</div>
                  <span className="badge badge-violet">请诚实自评</span>
                </div>
                <div className="fb-answer"><span className="strong">答案：</span><Markdown>{String(q.answer)}</Markdown></div>
                <Markdown>{q.explanation}</Markdown>
                <SubjectiveGrader question={q} referenceAnswer={String(q.answer || '')} busy={busy} onSubmit={(earned, correct) => selfJudge(correct, earned)} />
                <AiJudgePanel questionId={q.id} questionScore={Number(q.score) || 0} userAnswer={text} busy={busy} onAdopt={(earned, correct) => selfJudge(correct, earned)} />
                <div className="fb-actions">
                  <button className="btn btn-primary" onClick={() => selfJudge(true)} disabled={busy}><CheckCircle2 size={16} /> 我答对了</button>
                  <button className="btn btn-amber-soft" onClick={() => selfJudge(false)} disabled={busy}><XCircle size={16} /> 没做对，加入错题本</button>
                </div>
              </div>
            )}
          </div>
        )}

        {result && (
          <div className={`quiz-feedback ${result.isCorrect ? 'good' : 'retry'}`}>
            <div className={`fb-head ${result.isCorrect ? 'good' : 'retry'}`}>
              {result.isCorrect ? <CheckCircle2 size={19} /> : <Info size={19} />}
              {result.isCorrect ? `答对了！+${result.xpGained} XP` : result.isPartial ? ((isChoice || isMulti) ? '部分正确：选对了一部分，还差一点' : `部分正确：拿到 ${result.earned ?? 0} / ${q.score || 0} 分，已加入错题本`) : '这一步正是提分点'}
              {result.mastery?.[0] && (
                <span className="badge" style={{ marginLeft: 'auto' }}>掌握度 {Math.round((result.mastery[0].before || 0) * 100)}% → {Math.round((result.mastery[0].p || 0) * 100)}%</span>
              )}
            </div>
            <div className="fb-answer">
              <span className="strong">正确答案：</span>
              {(isChoice || isMulti) ? <span className="strong" style={{ color: 'var(--green-dark)' }}>{result.correctAnswer}</span> : <Markdown>{String(result.correctAnswer)}</Markdown>}
            </div>
            {result.explanation && <Markdown>{result.explanation}</Markdown>}
            {result.achievements?.length > 0 && (
              <div className="row mt-2 wrap">{result.achievements.map((a: any) => <span key={a.id} className="badge badge-amber">{a.icon} 解锁成就：{a.name}</span>)}</div>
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
                  <div className="small mt-2" style={{ color: reinforce.result.isCorrect ? 'var(--green-dark)' : 'var(--red)' }}>
                    {reinforce.result.isCorrect ? '漂亮！这道变式你已经拿下。原错题仍会按 1 天 → 3 天 → 7 天回访，确保真正记牢。' : `还差一步：正确答案是 ${reinforce.result.correctAnswer}。看完上面解析，再回错题本做一遍。`}
                  </div>
                )}
              </div>
            )}
            <div className="fb-actions">
              <button className="btn btn-soft" onClick={explain} disabled={aiLoading}><Sparkles size={15} /> {aiLoading ? 'AI 老师正在思考…' : 'AI 老师，讲讲这道题'}</button>
              <button className="btn btn-violet-soft" onClick={makeVariants} disabled={vLoading}><Wand2 size={15} /> {vLoading ? '正在命制变式题…' : '生成 2 道同源变式'}</button>
              <button className="btn btn-ghost" onClick={load}><RotateCcw size={14} /> 重做一遍</button>
            </div>
            {(aiText || aiError || aiLoading) && <AiBoard text={aiText} loading={aiLoading} error={aiError} />}
          </div>
        )}
      </div>

      {variants.length > 0 && (
        <div className="mt-4">
          <div className="card-title mb-2"><Wand2 size={17} /> 同源变式题 <span className="small muted" style={{ fontWeight: 400 }}>· 已存入题库，可反复练</span></div>
          <div className="q-list">
            {variants.map((v: any) => (
              <div key={v.id} className="q-card" onClick={() => nav(`/question/${v.id}`)}>
                <div className="q-card-top">
                  <SourceBadge sourceType={v.sourceType} />
                  <span className="badge">{v.type === 'choice' ? '单选' : v.type === 'fill' ? '填空' : '解答'}</span>
                  <Stars n={v.difficulty} />
                  <span className="q-mark" style={{ color: 'var(--violet)' }}>点击作答 →</span>
                </div>
                <div className="q-card-stem"><Markdown>{v.stem}</Markdown></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
