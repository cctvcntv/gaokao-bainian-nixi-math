import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Sparkles, Square, Volume2 } from 'lucide-react';
import { Markdown } from './ui';

export interface AiStep { title: string; body: string }

/** 把 AI 讲解按二级标题 / 编号小标题切成步骤；切不出来时按段落兜底 */
export function splitAiSteps(text: string): AiStep[] {
  const s = String(text || '').trim();
  if (!s) return [];
  const lines = s.split('\n');
  const steps: { title: string; lines: string[] }[] = [];
  const heading = /^\s*(?:#{1,4}\s*|\*\*)?(?:\d{1,2}[.、．)]\s*|第\s*[一二三四五六七八九十\d]+\s*步[：:]\s*)?(.{1,40}?)(?:\*\*)?\s*$/;
  const isHeading = (line: string) => {
    const t = line.trim();
    if (!t) return false;
    if (/^#{1,4}\s+/.test(t)) return true;
    if (/^\*\*[^*]{2,30}\*\*[：:]?\s*$/.test(t)) return true;
    if (/^\d{1,2}[.、．)]\s*\*\*[^*]{2,30}\*\*/.test(t)) return true;
    return false;
  };
  for (const line of lines) {
    if (isHeading(line)) {
      const raw = line.trim();
      const m = raw.match(heading);
      let title = raw.replace(/^#{1,4}\s*/, '').replace(/\*\*/g, '').trim();
      if (title.length > 36) title = title.slice(0, 36) + '…';
      steps.push({ title: title || (m?.[1] || '步骤'), lines: [] });
    } else if (steps.length) {
      steps[steps.length - 1].lines.push(line);
    } else if (line.trim()) {
      steps.push({ title: '讲解', lines: [line] });
    }
  }
  const clean = steps.map((st) => ({ title: st.title, body: st.lines.join('\n').trim() })).filter((st) => st.title || st.body);
  if (clean.length >= 2) return clean;
  // 兜底：按空行分段
  const paras = s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (paras.length >= 2) return paras.map((p, i) => ({ title: `第 ${i + 1} 步`, body: p }));
  return [{ title: '讲解', body: s }];
}

function toPlain(text: string): string {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\$\$[\s\S]*?\$\$/g, '，这里有一个公式，请看屏幕')
    .replace(/\$[^$\n]*\$/g, ' ')
    .replace(/[#>*_`~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Props {
  text: string;
  loading?: boolean;
  error?: string;
  title?: string;
  compact?: boolean;
}

/** AI 讲解分步白板：一步一屏（先想再展开下一屏）+ 语音朗读当前步骤 */
export default function AiBoard({ text, loading, error, title = 'AI 老师讲解 · 分步白板', compact = false }: Props) {
  const steps = useMemo(() => splitAiSteps(text), [text]);
  const [shown, setShown] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const wasLoading = useRef(false);

  useEffect(() => {
    if (loading) { wasLoading.current = true; setShown(1); return; }
    if (wasLoading.current) { wasLoading.current = false; setShown(1); }
  }, [loading, text]);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    if (!speaking) return;
    const visible = steps.slice(0, shown);
    const plain = visible.map((s) => `${s.title}。${toPlain(s.body)}`).join(' ');
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain);
    u.lang = 'zh-CN';
    u.rate = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const zh = voices.find((v) => /zh[-_]CN|Chinese|中文/i.test(v.lang + v.name));
    if (zh) u.voice = zh;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
    return () => { window.speechSynthesis.cancel(); };
  }, [speaking, shown, steps]);

  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } }, []);

  const stopSpeak = () => { setSpeaking(false); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } };
  const allShown = shown >= steps.length;

  return (
    <div className={`ai-board ${compact ? 'compact' : ''}`}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 7, fontWeight: 650 }}><Sparkles size={15} color="var(--violet)" /> {title}</div>
        <div className="row" style={{ gap: 6 }}>
          {!loading && steps.length > 1 && (
            <div className="ai-board-dots" aria-label={`共 ${steps.length} 步，当前第 ${shown} 步`}>
              {steps.map((_, i) => <span key={i} className={`ai-dot ${i < shown ? 'on' : ''}`} />)}
            </div>
          )}
          {text && 'speechSynthesis' in window && (
            speaking
              ? <button className="btn btn-ghost btn-sm" onClick={stopSpeak}><Square size={13} /> 停止朗读</button>
              : <button className="btn btn-ghost btn-sm" onClick={() => setSpeaking(true)} disabled={loading}><Volume2 size={14} /> 朗读本步</button>
          )}
        </div>
      </div>

      {error && <div className="small mt-2" style={{ color: 'var(--red)' }}>{error}</div>}
      {loading && !text && <div className="small muted mt-2"><Loader2 size={13} className="spin" style={{ verticalAlign: -2 }} /> 正在生成苏格拉底式讲解…</div>}
      {text && (loading || steps.length <= 1 ? (
        <div className="ai-board-full mt-2"><Markdown>{text}</Markdown></div>
      ) : (
        <>
          <div className="ai-board-steps mt-2">
            {steps.slice(0, shown).map((st, i) => (
              <div key={i} className={`ai-step ${i === shown - 1 ? 'active' : ''}`}>
                <div className="ai-step-head"><span className="ai-step-no">{i + 1}</span><span className="ai-step-title">{st.title}</span></div>
                {st.body && <div className="ai-step-body"><Markdown>{st.body}</Markdown></div>}
              </div>
            ))}
          </div>
          <div className="ai-board-foot">
            <button className="btn btn-ghost btn-sm" onClick={() => { stopSpeak(); setShown((n) => Math.max(1, n - 1)); }} disabled={shown <= 1}><ChevronLeft size={14} /> 上一步</button>
            {!allShown ? (
              <button className="btn btn-violet-soft btn-sm" onClick={() => setShown((n) => Math.min(steps.length, n + 1))}>下一步 <ChevronRight size={14} /></button>
            ) : <span className="badge badge-green">已看完 · 共 {steps.length} 步</span>}
            {!allShown && <button className="btn btn-ghost btn-sm" onClick={() => setShown(steps.length)}>全部展开</button>}
          </div>
        </>
      ))}
    </div>
  );
}
