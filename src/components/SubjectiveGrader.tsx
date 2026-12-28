import { useMemo, useState } from 'react';
import { Brain, CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { apiPost } from '../api';
import { Markdown, useToast } from './ui';

/** 把参考答案按（1）(1)（Ⅰ）①② 等分问标记切成小问；少于 2 段则返回整体 */
export function splitParts(text: string): string[] {
  const s = String(text || '').replace(/\r/g, '').trim();
  if (!s) return [''];
  const re = /(?:^|[\s；;])((?:[（(]\s*(?:\d{1,2}|[ⅠⅡⅢⅣⅤ])\s*[）)])|[①②③④⑤])/g;
  const idxs: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const marker = m[1];
    const pos = m.index + m[0].lastIndexOf(marker);
    const next = s[pos + marker.length] || '';
    if (/[0-9,，.]/.test(next)) continue; // 排除坐标 (1,2) 之类
    idxs.push(pos);
  }
  if (idxs.length < 2) return [s];
  return idxs.map((p, i) => s.slice(p, idxs[i + 1] ?? s.length).trim()).filter(Boolean);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

interface GraderProps {
  question: any;
  referenceAnswer: string;
  busy?: boolean;
  onSubmit: (earned: number, correct: boolean) => Promise<void> | void;
}

/** 主观题分问自评：按参考答案的小问逐项打勾/填分，合计部分分 */
export function SubjectiveGrader({ question, referenceAnswer, busy, onSubmit }: GraderProps) {
  const parts = useMemo(() => splitParts(referenceAnswer), [referenceAnswer]);
  const fullScore = Number(question?.score) || 0;
  const [scores, setScores] = useState<number[]>(() => parts.map(() => 0));
  const [submitting, setSubmitting] = useState(false);
  if (parts.length < 2 || fullScore <= 0) return null;
  const approx = round1(fullScore / parts.length);
  const totals = parts.map((_, i) => (i === parts.length - 1 ? round1(fullScore - approx * (parts.length - 1)) : approx));
  const earned = round1(scores.reduce((s, x, i) => s + Math.max(0, Math.min(totals[i], x || 0)), 0));
  const allRight = earned >= fullScore - 0.01;
  const setScore = (i: number, v: number) => setScores((arr) => arr.map((x, j) => (j === i ? v : x)));
  const commit = async () => {
    if (submitting || busy) return;
    setSubmitting(true);
    try { await onSubmit(earned, allRight); } finally { setSubmitting(false); }
  };
  return (
    <div className="subparts-box">
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 6, fontWeight: 650 }}><Brain size={15} color="var(--green)" /> 分问自评（按小问给分）</div>
        <span className="tiny muted">对照参考答案，每一问实际拿到多少分就填多少；小问默认均分，可手动改成老师给的分数</span>
      </div>
      <div className="mt-2">
        {parts.map((p, i) => (
          <div key={i} className="subpart-row">
            <div className="subpart-text"><Markdown>{p}</Markdown></div>
            <div className="subpart-score">
              <input
                className="input subpart-input" type="number" min={0} max={totals[i]} step={0.5}
                value={scores[i]} onChange={(e) => setScore(i, Number(e.target.value))} aria-label={`第 ${i + 1} 问得分`}
              />
              <span className="tiny muted">/ {totals[i]} 分</span>
            </div>
          </div>
        ))}
      </div>
      <div className="row between wrap mt-2" style={{ gap: 8 }}>
        <span className="small">
          合计 <span className="strong" style={{ color: earned >= fullScore ? 'var(--green-dark)' : earned > 0 ? '#b7802a' : 'var(--red)' }}>{earned}</span> / {fullScore} 分
          {earned > 0 && !allRight && <span className="badge badge-amber" style={{ marginLeft: 8 }}>部分得分（进入错题本）</span>}
        </span>
        <button className="btn btn-soft btn-sm" onClick={commit} disabled={submitting || busy}>
          <CheckCircle2 size={14} /> {submitting ? '提交中…' : allRight ? `按分问自评提交（+${earned} 分）` : `按分问自评提交（得 ${earned} 分）`}
        </button>
      </div>
    </div>
  );
}

interface JudgeResult {
  correct: boolean; confidence: number; percent: number; deductions: string[]; standard: string; feedback: string;
}

interface JudgeProps {
  questionId: string;
  questionScore: number;
  userAnswer: string;
  busy?: boolean;
  onAdopt?: (earned: number, correct: boolean) => Promise<void> | void;
}

/** AI 阅卷：按高考阅卷标准给得分率、扣分点与规范写法，可选择采用 AI 评分 */
export function AiJudgePanel({ questionId, questionScore, userAnswer, busy, onAdopt }: JudgeProps) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<JudgeResult | null>(null);
  const [adopting, setAdopting] = useState(false);
  const run = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const r = await apiPost('/api/ai/judge', { questionId, userAnswer });
      setRes(r);
    } catch (e: any) { toast(e.message); }
    setLoading(false);
  };
  const earned = res ? Math.round((Number(res.percent) || 0) * questionScore) / 100 : 0;
  const adopt = async () => {
    if (!res || !onAdopt || adopting) return;
    setAdopting(true);
    try {
      const e = Math.round(Math.max(0, Math.min(questionScore, earned)) * 10) / 10;
      await onAdopt(e, e >= questionScore - 0.01);
    } finally { setAdopting(false); }
  };
  return (
    <div className="ai-judge-box">
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 6, fontWeight: 650 }}><Sparkles size={15} color="var(--violet)" /> AI 阅卷</div>
        {!res ? (
          <button className="btn btn-violet-soft btn-sm" onClick={run} disabled={loading || busy}>
            {loading ? <><Loader2 size={14} className="spin" /> 阅卷老师正在批改…</> : <><Brain size={14} /> 让 AI 按阅卷标准批改</>}
          </button>
        ) : (
          <span className={`badge ${res.percent >= 100 && res.correct ? 'badge-green' : res.percent > 0 ? 'badge-amber' : 'badge-red'}`}>得分率 {res.percent}%{questionScore > 0 ? ` · 约 ${earned} / ${questionScore} 分` : ''}</span>
        )}
      </div>
      {res && (
        <div className="mt-2">
          <div className="small" style={{ lineHeight: 1.8 }}>{res.feedback}</div>
          {res.deductions?.length > 0 && (
            <div className="mt-1 small">
              <span className="strong" style={{ color: 'var(--red)' }}>扣分点：</span>
              <span>{res.deductions.join('；')}</span>
            </div>
          )}
          {res.standard && <div className="hook-box mt-1 small"><span className="strong">规范表述：</span><Markdown>{res.standard}</Markdown></div>}
          {onAdopt && (
            <div className="row mt-2 wrap" style={{ gap: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={adopt} disabled={adopting}><CheckCircle2 size={14} /> {adopting ? '提交中…' : `采用 AI 评分（${earned} 分）`}</button>
              <span className="tiny muted">采用后按该得分计入掌握度与错题本；也可以先自己订正，再回上面分问自评</span>
            </div>
          )}
        </div>
      )}
      {!res && (
        <div className="tiny muted mt-1"><XCircle size={12} style={{ verticalAlign: -2 }} /> 按高考阅卷标准给得分率、扣分点与规范写法；AI 评分仅供参考，可结合分问自评使用。</div>
      )}
    </div>
  );
}
