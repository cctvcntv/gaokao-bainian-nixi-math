import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, Info, Play, RotateCcw, Swords, Timer, XCircle } from 'lucide-react';
import { apiGet, apiPost, fmtMinutes } from '../api';
import { useAuth } from '../auth';
import { Bar, Empty, Loading, Markdown, Ring, SourceBadge, Stars, useToast } from '../components/ui';

type Phase = 'loading' | 'intro' | 'taking' | 'result';

export default function Quick10Page() {
  const nav = useNavigate();
  const toast = useToast();
  const { regionLabel } = useAuth();
  const [phase, setPhase] = useState<Phase>('loading');
  const [history, setHistory] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [idx, setIdx] = useState(0);
  const [duration, setDuration] = useState(600);
  const [remaining, setRemaining] = useState(600);
  const endRef = useRef(0);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [openExp, setOpenExp] = useState<Record<string, boolean>>({});

  useEffect(() => {
    Promise.all([apiGet('/api/quick10/history').catch(() => []), apiGet('/api/today').catch(() => null)]).then(([h]) => {
      setHistory(h || []);
      setPhase('intro');
    });
  }, []);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const d = await apiPost('/api/quick10/start', {});
      if (!d.questions?.length) { toast('暂时没有可用题目，请稍后再试'); setStarting(false); return; }
      setQuestions(d.questions); setAnswers({}); setIdx(0); setResult(null); setOpenExp({});
      const dur = Number(d.durationSec) || 600;
      setDuration(dur); setRemaining(dur); endRef.current = Date.now() + dur * 1000;
      setPhase('taking');
    } catch (e: any) { toast(e.message); }
    setStarting(false);
  };

  const submit = useCallback(async () => {
    if (submitting || !questions.length) return;
    setSubmitting(true);
    try {
      const dur = duration - Math.max(0, remaining);
      const r = await apiPost('/api/quick10/submit', {
        answers: questions.map((q) => ({ questionId: q.id, answer: answers[q.id] || '' })),
        durationSec: dur,
      });
      setResult(r); setPhase('result');
      toast(`小测完成：答对 ${r.correctCount} / ${r.count} 题`, 'success');
      apiGet('/api/quick10/history').then(setHistory).catch(() => {});
    } catch (e: any) { toast(e.message); }
    setSubmitting(false);
  }, [submitting, questions, answers, duration, remaining, toast]);

  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    if (phase !== 'taking') return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) { clearInterval(t); submitRef.current(); }
    }, 500);
    return () => clearInterval(t);
  }, [phase]);

  const toggleOption = (q: any, key: string) => {
    setAnswers((a) => {
      if (q.type === 'multi') {
        const s = new Set((a[q.id] || '').split(''));
        if (s.has(key)) s.delete(key); else s.add(key);
        return { ...a, [q.id]: [...s].sort().join('') };
      }
      return { ...a, [q.id]: key };
    });
  };

  if (phase === 'loading') return <div className="card"><Loading /></div>;
  if (phase === 'intro') {
    const best = history.reduce((m, h) => Math.max(m, h.count ? h.correctCount / h.count : 0), 0);
    return (
      <div>
        <div className="page-head">
          <div>
            <div className="page-title">10 分钟限时小测</div>
            <div className="page-sub">{regionLabel}客观题（单选 + 多选）10 道限时 10 分钟：交卷即得得分位正确率，并自动生成「今日薄弱点处方」。适合碎片时间快速定位漏洞。</div>
          </div>
        </div>
        <div className="card quick10-hero">
          <div className="row between wrap" style={{ gap: 16 }}>
            <div>
              <div className="card-title"><Timer size={18} /> 规则说明</div>
              <ul className="quick10-rules">
                <li>共 10 道客观题（8 单选 + 2 多选，按{regionLabel}命题风格与你当前薄弱点智能挑选）；</li>
                <li>限时 10 分钟，倒计时结束自动交卷；多选按规则给部分分（全对满分、选对不全按比例、错选 0 分）；</li>
                <li>交卷后给出得分位表现、逐题解析，以及 1–2 个「今日薄弱点处方」（看教程 → 专项 3 题 → 闪卡巩固）。</li>
              </ul>
            </div>
            <div className="quick10-best">
              <div className="tiny muted">历史最佳正确率</div>
              <div className="serif strong" style={{ fontSize: 34 }}>{best ? `${Math.round(best * 100)}%` : '—'}</div>
              <div className="tiny muted">已完成 {history.length} 次</div>
            </div>
          </div>
          <div className="row mt-3 wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary btn-lg" onClick={start} disabled={starting}><Play size={17} /> {starting ? '正在挑题…' : '开始 10 分钟小测'}</button>
            <button className="btn btn-ghost" onClick={() => nav('/flashcards')}><Swords size={15} /> 先去闪卡热身</button>
          </div>
        </div>
        {history.length > 0 && (
          <div className="card mt-3">
            <div className="card-title">最近成绩</div>
            <div className="mt-2">
              {history.slice(0, 5).map((h) => (
                <div key={h.id} className="weak-item">
                  <div><span className="strong">答对 {h.correctCount} / {h.count}</span><span className="small muted" style={{ marginLeft: 8 }}>得分 {Math.round(h.score)} / {Math.round(h.total)}</span></div>
                  <span className="tiny muted">{new Date(h.createdAt).toLocaleString('zh-CN')}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (phase === 'taking') {
    const cur = questions[idx];
    if (!cur) return <div className="card"><Loading /></div>;
    const selected = answers[cur.id] || '';
    const answered = questions.filter((q) => (answers[q.id] || '').trim() !== '').length;
    return (
      <div className="quiz-wrap">
        <div className="exam-bar">
          <div className="row" style={{ gap: 12 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => { if (window.confirm('退出小测吗？本次作答不会保存。')) setPhase('intro'); }}>退出</button>
            <div>
              <div className="strong">10 分钟限时小测 · {regionLabel}</div>
              <div className="tiny muted">已答 {answered} / {questions.length} 题</div>
            </div>
          </div>
          <span className={`exam-timer ${remaining <= 90 ? 'warn' : ''}`}><Clock3 size={17} style={{ verticalAlign: -3 }} /> {fmtMinutes(remaining)}</span>
        </div>
        <div className="card">
          <div className="quiz-meta">
            <span className="badge badge-ink">第 {idx + 1} / {questions.length} 题</span>
            <SourceBadge sourceType={cur.sourceType} />
            <span className="badge">{cur.type === 'choice' ? '单选' : '多选'}</span>
            <span className="badge badge-amber">{cur.score} 分</span>
            <Stars n={cur.difficulty} />
            {cur.kpNames?.slice(0, 2).map((n: string) => <span key={n} className="chip tiny">{n}</span>)}
          </div>
          <div className="tiny muted mb-2">{cur.source}</div>
          <div className="quiz-stem"><Markdown>{cur.stem}</Markdown></div>
          <div className="quiz-answer-area">
            {(cur.options || []).map((o: string, i: number) => {
              const key = 'ABCD'[i];
              const active = cur.type === 'multi' ? selected.includes(key) : selected === key;
              return (
                <button key={i} className={`option-btn ${active ? 'selected' : ''}`} onClick={() => toggleOption(cur, key)}>
                  <span className="opt-key">{key}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><Markdown>{o}</Markdown></span>
                </button>
              );
            })}
            {cur.type === 'multi' && <div className="tiny muted mt-1">多选题：可点选多个选项；全部选对得满分，选对但不全得部分分，有错选得 0 分</div>}
          </div>
          <div className="exam-nav mt-3">
            {questions.map((q, i) => (
              <button key={q.id} className={`${(answers[q.id] || '').trim() ? 'answered' : ''} ${i === idx ? 'current' : ''}`} onClick={() => setIdx(i)} title={`第 ${i + 1} 题`}>{i + 1}</button>
            ))}
          </div>
          <div className="row between mt-3 wrap">
            <button className="btn btn-ghost" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>上一题</button>
            <div className="row">
              {idx + 1 < questions.length ? (
                <button className="btn btn-primary" onClick={() => setIdx((i) => Math.min(questions.length - 1, i + 1))}>下一题 <ArrowRight size={15} /></button>
              ) : (
                <button className="btn btn-primary" onClick={submit} disabled={submitting}>{submitting ? '正在判分…' : '交卷看诊断'} <CheckCircle2 size={15} /></button>
              )}
              {idx + 1 < questions.length && <button className="btn btn-soft" onClick={submit} disabled={submitting}>{submitting ? '判分中…' : '提前交卷'}</button>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 结果页
  if (!result) return <div className="card"><Empty title="暂无结果" desc="请重新开始一组小测。"><button className="btn btn-primary mt-2" onClick={() => setPhase('intro')}>返回</button></Empty></div>;
  const rate = result.count ? result.correctCount / result.count : 0;
  return (
    <div>
      <div className="card">
        <div className="quiz-summary">
          <Ring value={rate} size={124} stroke={10} color={rate >= 0.8 ? 'var(--green)' : '#dfa143'}>
            <div>
              <div className="serif strong" style={{ fontSize: 25 }}>{Math.round(rate * 100)}%</div>
              <div className="tiny muted">正确率</div>
            </div>
          </Ring>
          <div className="qs-title">{rate >= 0.8 ? '太稳了！客观题手感在线' : rate >= 0.5 ? '过半答对，错的那几道就是今天的提分点' : '别急，先按下面的薄弱点处方补一补'}</div>
          <div className="qs-sub">答对 {result.correctCount} / {result.count} 题 · 得分 {Math.round(result.score)} / {Math.round(result.maxScore)} · 用时 {fmtMinutes(result.durationSec)} · 当前预估 {result.estimated} 分（{result.scoreLabel}）</div>
          <div className="row mt-4 wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={start}><RotateCcw size={15} /> 再来一组</button>
            <button className="btn btn-soft" onClick={() => nav('/flashcards')}><Swords size={15} /> 去闪卡巩固</button>
            <button className="btn btn-ghost" onClick={() => nav('/')}>返回今日</button>
          </div>
        </div>
      </div>

      {result.slots?.length > 0 && (
        <div className="card mt-3">
          <div className="card-title">得分位表现</div>
          <div className="mt-2">
            {result.slots.map((s: any) => (
              <div key={s.id} className="slot-row">
                <span className="muted">{s.name} <span className="tiny">({s.short})</span></span>
                <Bar value={s.rate} color={s.rate >= 0.85 ? 'var(--green)' : s.rate >= 0.5 ? '#d9a041' : '#d58a6a'} />
                <span className="sr-num">{s.correct} / {s.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card mt-3" style={{ background: 'linear-gradient(135deg,#f2f8f4,#fffefb)' }}>
        <div className="card-title"><Info size={17} /> 今日薄弱点处方</div>
        <div className="card-sub">按“先看懂 → 再练 3 题 → 闪卡记牢”的顺序，约 15 分钟补掉最值得补的漏洞。</div>
        {result.prescription?.length === 0 && <div className="small muted mt-2">全部知识点都掌握得不错，保持节奏即可。</div>}
        <div className="prescription-grid mt-2">
          {(result.prescription || []).map((p: any) => (
            <div key={p.kpId} className="prescription-card">
              <div className="row between">
                <span className="strong">{p.kpName}</span>
                <span className="badge badge-amber">掌握度 {Math.round((p.mastery || 0) * 100)}%</span>
              </div>
              <div className="tiny muted mt-1">{p.reason}</div>
              <div className="row wrap mt-2" style={{ gap: 6 }}>
                {(p.actions || []).map((a: any) => (
                  <button key={a.label} className="btn btn-soft btn-sm" onClick={() => nav(a.href)}>{a.label} <ArrowRight size={13} /></button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card mt-3">
        <div className="card-title">逐题解析 <span className="small muted" style={{ fontWeight: 400 }}>· 点击题目展开</span></div>
        <div className="mt-2">
          {result.items.map((it: any, i: number) => (
            <div key={it.id} className="exam-subjective-card" style={{ padding: '12px 15px', cursor: 'pointer' }} onClick={() => setOpenExp((o) => ({ ...o, [it.id]: !o[it.id] }))}>
              <div className="row between">
                <div className="row" style={{ gap: 7 }}>
                  <span className="badge badge-ink">第 {i + 1} 题</span>
                  <span className="badge">{it.type === 'choice' ? '单选' : '多选'}</span>
                  <span className="chip tiny">{it.score} 分</span>
                </div>
                <div className="row">
                  {it.correct ? <span className="badge badge-green"><CheckCircle2 size={12} /> 正确 +{it.earned}</span> : it.partial ? <span className="badge badge-amber"><Info size={12} /> 部分 +{it.earned}</span> : <span className="badge badge-amber"><XCircle size={12} /> 失分</span>}
                  <span className="muted small">{openExp[it.id] ? '收起' : '展开'}</span>
                </div>
              </div>
              {openExp[it.id] && (
                <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                  <Markdown>{it.stem}</Markdown>
                  {it.options && <div className="mt-1 small muted">{it.options.map((o: string, j: number) => <div key={j}><span className="strong">{'ABCD'[j]}.</span> <Markdown>{o}</Markdown></div>)}</div>}
                  <div className="fb-answer mt-2"><span className="strong">你的作答：</span>{it.userAnswer || <span className="muted">未作答</span>}</div>
                  <div className="fb-answer"><span className="strong">正确答案：</span><span className="strong">{it.correctAnswer}</span></div>
                  {it.explanation && <div className="mt-1"><Markdown>{it.explanation}</Markdown></div>}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
