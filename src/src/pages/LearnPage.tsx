import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Compass, Eye, EyeOff, Lightbulb, ListChecks, Sparkles, Target, TriangleAlert, Swords, RotateCcw, GraduationCap,
} from 'lucide-react';
import { apiGet, apiPost, pct } from '../api';
import { useAuth } from '../auth';
import { regionInfo } from '../regions';
import { Bar, Loading, Markdown, Stars, StatusDot, useToast } from '../components/ui';

function CheckQuestion({ q, index }: { q: any; index: number }) {
  const [picked, setPicked] = useState('');
  const [done, setDone] = useState(false);
  const isChoice = q.type === 'choice' && Array.isArray(q.options);
  const check = () => {
    if (isChoice) setDone(true);
    else setDone(true);
  };
  const correct = isChoice ? picked.toUpperCase() === String(q.answer).trim().toUpperCase().slice(0, 1) : null;
  return (
    <div className="check-q">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="badge badge-green">随堂检测 {index + 1}</span>
        <Stars n={q.difficulty || 2} />
      </div>
      <Markdown>{q.stem}</Markdown>
      {isChoice ? (
        <div className="mt-2">
          {q.options.map((o: string, i: number) => {
            const key = 'ABCD'[i];
            let cls = 'option-btn';
            if (done && key === String(q.answer).trim().toUpperCase().slice(0, 1)) cls += ' right';
            else if (done && picked === key) cls += ' wrong';
            else if (!done && picked === key) cls += ' selected';
            return (
              <button key={i} className={cls} disabled={done} onClick={() => setPicked(key)}>
                <span className="opt-key">{key}</span><span className="md" style={{ flex: 1 }}>{<Markdown>{o}</Markdown>}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-2">
          <textarea className="input" rows={2} placeholder="写下你的答案（可只写关键结果，空白则在心里默答）" value={picked} onChange={(e) => setPicked(e.target.value)} disabled={done} />
        </div>
      )}
      {!done ? (
        <button className="btn btn-soft btn-sm mt-2" onClick={check} disabled={isChoice && !picked}>核对答案</button>
      ) : (
        <div className="quiz-feedback good mt-2" style={{ padding: '12px 14px' }}>
          <div className="fb-head good">
            {correct === false ? '再看一眼答案，这个点就补上了' : '核对完成，和你想的一样吗？'}
          </div>
          <div className="fb-answer"><span className="strong">答案：</span><Markdown>{String(q.answer)}</Markdown></div>
          <Markdown>{q.explanation}</Markdown>
        </div>
      )}
    </div>
  );
}

export default function LearnPage() {
  const { kpId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { region, regionLabel } = useAuth();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [generating, setGenerating] = useState(false);
  const [showSolution, setShowSolution] = useState<Record<number, boolean>>({});
  const [showHint, setShowHint] = useState<Record<number, boolean>>({});

  const load = () => {
    apiGet(`/api/kp/${kpId}`).then(setData).catch((e) => setErr(e.message));
  };
  useEffect(() => { setData(null); setErr(''); load(); }, [kpId]);

  const genLesson = async () => {
    setGenerating(true);
    try {
      await apiPost('/api/ai/lesson', { kpId });
      toast('AI 讲义已生成并保存', 'success');
      load();
    } catch (e: any) { toast(e.message, 'default'); }
    setGenerating(false);
  };

  if (err) return <div className="card">{err}</div>;
  if (!data) return <div className="card"><Loading /></div>;

  const { kp, mastery, lesson, prerequisites } = data;
  const tut = data.tutorial;
  const diagram = data.diagram;
  const m = mastery;

  return (
    <div>
      <div className="row between mb-3">
        <button className="btn btn-ghost btn-sm" onClick={() => nav(-1)}><ArrowLeft size={15} /> 返回</button>
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn btn-ghost btn-sm" to="/map"><Compass size={14} /> 学习地图</Link>
          <button className="btn btn-ghost btn-sm" onClick={genLesson} disabled={generating}>
            <Sparkles size={14} /> {generating ? 'AI 正在写讲义…' : lesson ? '让 AI 重写这份讲义' : 'AI 生成讲义'}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="learn-head">
          <div className="grow">
            <div className="learn-meta">
              <span className="badge badge-green">{kp.grade} · {kp.term}</span>
              <span className="badge">{kp.module}</span>
              <span className="badge">{kp.textbook}</span>
            </div>
            <div className="learn-title mt-1">{kp.name}</div>
            <div className="learn-meta">
              <Stars n={kp.difficulty} size={15} />
              <span className="small muted">高考权重 {'★'.repeat(kp.weight)}</span>
              {kp.slots.map((s: string) => <span key={s} className="chip tiny">{s}</span>)}
            </div>
            {prerequisites.length > 0 && (
              <div className="row mt-2 wrap small muted">
                先修：
                {prerequisites.map((p: any) => (
                  <Link key={p.id} to={`/learn/${p.id}`} className="chip chip-btn"><StatusDot status={p.p >= 0.85 ? 'green' : p.p >= 0.35 ? 'amber' : 'gray'} /> {p.name} {pct(p.p)}</Link>
                ))}
              </div>
            )}
          </div>
          <div className="learn-mastery card card-soft card-flat" style={{ padding: '14px 16px' }}>
            <div className="row between">
              <span className="small muted">当前掌握度</span>
              <span className="strong" style={{ color: m.status === 'green' ? 'var(--green-dark)' : m.status === 'amber' ? 'var(--amber)' : 'var(--muted)' }}>{pct(m.p)}</span>
            </div>
            <div className="mt-1"><Bar value={m.p} color={m.status === 'green' ? 'var(--green)' : m.status === 'amber' ? '#dfa143' : '#d9d4c6'} /></div>
            <div className="row between mt-2">
              <span className="tiny muted">{m.status === 'green' ? (m.sealed ? '已闭合 · 计入得分仓' : '接近掌握，再巩固一次') : m.status === 'amber' ? '学习中 · 继续巩固' : '尚未开始'}</span>
              {m.attempts > 0 && <span className="tiny muted">已练 {m.attempts} 题</span>}
            </div>
          </div>
        </div>
        <div className="sep" />
        <div className="row wrap" style={{ gap: 10 }}>
          <button className="btn btn-primary" onClick={() => nav(`/quiz?mode=learn&kp=${kp.id}&count=3`)}>
            <Target size={16} /> 开始入门三题（学完即测）
          </button>
          <button className="btn btn-soft" onClick={() => nav(`/quiz?mode=practice&kp=${kp.id}&count=5`)}>
            <Swords size={16} /> 专项闯关 5 题
          </button>
          <button className="btn btn-ghost" onClick={() => nav(`/question/${data.firstQuestionId || ''}`)} style={{ display: 'none' }}>例题</button>
          <button className="btn btn-ghost" onClick={() => nav(`/tutor?q=${encodeURIComponent(`请用通俗易懂的方式，配合一个典型例题，帮我理解「${kp.name}」这个知识点，并告诉我高考卷（${regionLabel}）里怎么考。`)}`)}>
            <Sparkles size={15} /> 让 AI 老师换个讲法
          </button>
          {lesson?.source === 'ai' && <span className="badge badge-violet">AI 生成讲义</span>}
        </div>
      </div>

      {tut && (
        <div className="mt-3">
          <div className="tut-banner">
            <div className="tut-kicker">零基础 · 先看人话版</div>
            <div className="tut-headline">{tut.headline}</div>
            <div className="tut-hook">{tut.hook}</div>
            <div className="tut-bigidea"><Lightbulb size={18} /> <span><span className="strong">一句话讲明白：</span>{tut.bigIdea}</span></div>
          </div>

          {diagram && (
            <div className="card mt-3" style={{ padding: 16 }}>
              <div className="row between wrap" style={{ marginBottom: 8 }}>
                <div className="lesson-section-title" style={{ marginBottom: 0 }}><span className="bar-mark" /> 一张图看懂</div>
                <span className="tiny muted">先看图，再读下面的文字，会轻松很多</span>
              </div>
              <figure className="diagram-fig">
                <img src={diagram.file} alt={`${kp.name} 示意图`} loading="lazy" />
                <figcaption><span className="badge badge-amber">看图指南</span> <Markdown className="fig-cap-md">{tut.diagramRead || diagram.caption}</Markdown></figcaption>
              </figure>
            </div>
          )}

          <div className="card mt-3">
            <div className="lesson-section-title"><span className="bar-mark" style={{ background: 'var(--amber)' }} /> 打个比方 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· {tut.analogy?.title}</span></div>
            <div className="tut-analogy">
              <div className="tut-scene"><Markdown>{tut.analogy?.scene || ''}</Markdown></div>
              <div className="tut-map">
                {(tut.analogy?.mapping || []).map((mp: any, i: number) => (
                  <div key={i} className="tut-map-row">
                    <span className="tut-life">{mp.life}</span>
                    <ArrowRight size={15} color="var(--muted)" style={{ flex: 'none' }} />
                    <span className="tut-math"><Markdown>{mp.math}</Markdown></span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card mt-3">
            <div className="lesson-section-title"><span className="bar-mark" /> 慢动作拆解 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 一步一步来，不跳步</span></div>
            <div className="tut-steps">
              {(tut.steps || []).map((st: any, i: number) => (
                <div key={i} className="tut-step">
                  <div className="tut-step-no">{i + 1}</div>
                  <div className="grow">
                    <div className="tut-step-title">{st.title}</div>
                    <Markdown>{st.text}</Markdown>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid cols-2 mt-3">
            <div className="card">
              <div className="lesson-section-title"><span className="bar-mark" style={{ background: 'var(--blue)' }} /> 手把手小例题</div>
              <div className="tut-mini-q"><Markdown>{tut.worked?.problem || ''}</Markdown></div>
              <div className="hook-box mt-2"><span className="strong">先这样想：</span><Markdown>{tut.worked?.thinking || ''}</Markdown></div>
              <div className="example-solution"><Markdown>{tut.worked?.solution || ''}</Markdown></div>
            </div>
            <div className="grid" style={{ gap: 16, alignContent: 'start' }}>
              <div className="tut-trick">
                <div className="tut-trick-title"><GraduationCap size={18} /> 记忆口诀</div>
                <Markdown>{tut.memoryTrick}</Markdown>
              </div>
              <div className="card card-soft card-flat" style={{ padding: 16 }}>
                <div className="row" style={{ gap: 7, fontWeight: 650, marginBottom: 8 }}><TriangleAlert size={16} color="var(--amber)" /> 初学者最容易踩的坑</div>
                <div className="tut-mis-wrong"><span className="badge badge-red">容易这样想</span><div className="mt-1"><Markdown>{tut.misconception?.wrong || ''}</Markdown></div></div>
                <div className="tut-mis-right mt-2"><span className="badge badge-green">其实应该</span><div className="mt-1"><Markdown>{tut.misconception?.right || ''}</Markdown></div></div>
              </div>
              <div className="exam-link-box">
                <div className="row" style={{ gap: 7, fontWeight: 650, marginBottom: 5 }}><Compass size={16} color="var(--green)" /> 基础差时的保底策略</div>
                <Markdown>{tut.ifStuck || ''}</Markdown>
              </div>
              {Array.isArray(tut.realLife) && tut.realLife.length > 0 && (
                <div className="row wrap" style={{ gap: 6 }}>{tut.realLife.map((r: string, i: number) => <span key={i} className="chip tiny">📍 {r}</span>)}</div>
              )}
            </div>
          </div>

          <div className="tut-divider mt-4"><span>看懂之后，进入「系统讲义 · 提分版」</span></div>
        </div>
      )}

      {!lesson ? (
        <div className="card mt-3" style={{ textAlign: 'center', padding: 36 }}>
          <BookOpen size={28} color="var(--green)" />
          <div className="card-title mt-2" style={{ justifyContent: 'center' }}>这份讲义还没有准备好</div>
          <div className="card-sub">点击下方按钮，让 DeepSeek 按{regionLabel}要求生成完整讲义（导语、概念、方法、例题、易错点、随堂检测），生成后会自动保存。</div>
          <button className="btn btn-primary mt-3" onClick={genLesson} disabled={generating}>
            <Sparkles size={16} /> {generating ? 'AI 正在撰写，请稍候…' : '生成 AI 讲义'}
          </button>
        </div>
      ) : (
        <>
          {lesson.summary && (
            <div className="card mt-3" style={{ background: 'linear-gradient(135deg, #f2f8f4, #fffefb)' }}>
              <div className="row" style={{ gap: 9 }}>
                <Lightbulb size={18} color="var(--green)" style={{ flex: 'none', marginTop: 2 }} />
                <Markdown className="grow">{lesson.summary}</Markdown>
              </div>
            </div>
          )}

          {Array.isArray(lesson.objectives) && lesson.objectives.length > 0 && (
            <div className="card lesson-section">
              <div className="lesson-section-title"><span className="bar-mark" /> 学习目标 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 学完可自测</span></div>
              <div className="objective-list">
                {lesson.objectives.map((o: string, i: number) => <div key={i} className="objective-item"><CheckCircle2 size={16} /><Markdown className="grow">{o}</Markdown></div>)}
              </div>
            </div>
          )}

          {Array.isArray(lesson.concepts) && lesson.concepts.length > 0 && (
            <div className="card lesson-section">
              <div className="lesson-section-title"><span className="bar-mark" /> 核心概念与公式</div>
              {lesson.concepts.map((c: any, i: number) => (
                <div key={i} className="concept-card">
                  <div className="concept-title">{c.title}</div>
                  <Markdown>{c.body}</Markdown>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(lesson.methods) && lesson.methods.length > 0 && (
            <div className="card lesson-section">
              <div className="lesson-section-title"><span className="bar-mark" /> 方法模型 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 解题时按步骤调用</span></div>
              {lesson.methods.map((mth: any, i: number) => (
                <div key={i} className="method-card">
                  <div className="strong" style={{ color: 'var(--green-dark)' }}>{i + 1}. {mth.title}</div>
                  <ol className="method-steps">
                    {(mth.steps || []).map((s: string, j: number) => <li key={j}><Markdown>{s}</Markdown></li>)}
                  </ol>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(lesson.examples) && lesson.examples.length > 0 && (
            <div className="card lesson-section">
              <div className="lesson-section-title"><span className="bar-mark" /> 典型例题 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 先自己动笔，再看解答</span></div>
              {lesson.examples.map((ex: any, i: number) => (
                <div key={i} className="example-card">
                  <div className="example-head">
                    <div className="row between">
                      <span className="badge badge-amber">例题 {i + 1}</span>
                      {ex.sourceNote && <span className="tiny muted">{ex.sourceNote}</span>}
                    </div>
                    <div className="mt-1"><Markdown>{ex.problem}</Markdown></div>
                  </div>
                  <div className="example-body">
                    {ex.hint && (
                      <div className="mt-1">
                        <button className="btn btn-ghost btn-sm" onClick={() => setShowHint((s) => ({ ...s, [i]: !s[i] }))}>
                          {showHint[i] ? <EyeOff size={14} /> : <Lightbulb size={14} />} {showHint[i] ? '收起提示' : '给我一点提示'}
                        </button>
                        {showHint[i] && <div className="hook-box mt-1"><Markdown>{ex.hint}</Markdown></div>}
                      </div>
                    )}
                    <div className="mt-2">
                      <button className="btn btn-soft btn-sm" onClick={() => setShowSolution((s) => ({ ...s, [i]: !s[i] }))}>
                        <BookOpen size={14} /> {showSolution[i] ? '收起规范解答' : '查看规范解答'}
                      </button>
                    </div>
                    {showSolution[i] && <div className="example-solution"><Markdown>{ex.solution}</Markdown></div>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(lesson.pitfalls) && lesson.pitfalls.length > 0 && (
            <div className="card lesson-section">
              <div className="lesson-section-title"><span className="bar-mark" style={{ background: 'var(--amber)' }} /> 易错点提醒</div>
              {lesson.pitfalls.map((p: string, i: number) => (
                <div key={i} className="pitfall-item"><TriangleAlert size={15} /><Markdown className="grow">{p}</Markdown></div>
              ))}
            </div>
          )}

          <div className="grid cols-2 mt-3">
            {lesson.examLink && (
              <div className="exam-link-box">
                <div className="row" style={{ gap: 7, fontWeight: 650, marginBottom: 5 }}><Compass size={16} color="var(--green)" /> {regionInfo(region).paperTitle}怎么考</div>
                <Markdown>{lesson.examLink}</Markdown>
              </div>
            )}
            {lesson.memoryHook && (
              <div className="hook-box">
                <div className="row" style={{ gap: 7, fontWeight: 650, marginBottom: 5 }}><GraduationCap size={16} color="var(--amber)" /> 记忆锚点</div>
                <Markdown>{lesson.memoryHook}</Markdown>
              </div>
            )}
          </div>

          {Array.isArray(lesson.checkQuestions) && lesson.checkQuestions.length > 0 && (
            <div className="card lesson-section">
              <div className="lesson-section-title"><span className="bar-mark" /> 随堂检测 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 立刻提取一次记忆，比再读一遍有效得多</span></div>
              {lesson.checkQuestions.map((q: any, i: number) => <CheckQuestion key={i} q={q} index={i} />)}
            </div>
          )}

          <div className="card mt-3" style={{ textAlign: 'center', background: 'linear-gradient(135deg, #f2f8f4, #fffefb)' }}>
            <div className="card-title" style={{ justifyContent: 'center' }}><ListChecks size={18} /> 学完就练，才算真的学会</div>
            <div className="card-sub">入门三题检测概念 → 专项闯关 5 题形成手感 → 错题自动进入间隔复习队列</div>
            <div className="row mt-3" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-lg" onClick={() => nav(`/quiz?mode=learn&kp=${kp.id}&count=3`)}><Target size={17} /> 开始入门三题</button>
              <button className="btn btn-soft btn-lg" onClick={() => nav(`/quiz?mode=practice&kp=${kp.id}&count=5`)}><Swords size={17} /> 专项闯关 5 题</button>
              <button className="btn btn-ghost btn-lg" onClick={() => nav('/map')}><RotateCcw size={16} /> 回到地图</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
