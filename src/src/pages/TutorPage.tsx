import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Send, Sparkles, Eraser, Square, Lightbulb } from 'lucide-react';
import { apiGet, apiStream } from '../api';
import { useAuth } from '../auth';
import { Markdown, useToast } from '../components/ui';

interface Msg { role: 'user' | 'assistant'; content: string }

export default function TutorPage() {
  const toast = useToast();
  const { user, regionLabel } = useAuth();
  // 对话记录按登录用户隔离保存（同一浏览器切换账号不会看到别人的对话）
  const storeKey = `tutor_messages_v2_${user?.username || 'guest'}`;
  const quick = [
    '帮我制定今天的学习计划',
    '函数零点与参数讨论的通用套路是什么？',
    `${regionLabel}新定义压轴题怎么拿分？`,
    '导数不等式证明有哪些构造技巧？',
    '解三角形最值和范围问题怎么做？',
  ];
  const [params, setParams] = useSearchParams();
  const [messages, setMessages] = useState<Msg[]>(() => {
    try { const raw = localStorage.getItem(storeKey); if (raw) return JSON.parse(raw); } catch { /* ignore */ }
    return [];
  });
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [model, setModel] = useState('');
  const [showTip, setShowTip] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);

  useEffect(() => {
    apiGet('/api/settings').then((s) => setModel(s.llm_model)).catch(() => {});
  }, []);

  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(messages.slice(-30))); } catch { /* ignore */ }
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, storeKey]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || streaming) return;
    const next = [...messages, { role: 'user' as const, content }];
    setMessages([...next, { role: 'assistant', content: '' }]);
    setInput('');
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let acc = '';
    await apiStream('/api/ai/chat', { messages: next }, {
      onDelta: (delta) => {
        acc += delta;
        setMessages((ms) => {
          const copy = [...ms];
          copy[copy.length - 1] = { role: 'assistant', content: acc };
          return copy;
        });
      },
      onError: (msg) => {
        toast(msg);
        setMessages((ms) => {
          const copy = [...ms];
          if (!copy[copy.length - 1].content) copy[copy.length - 1] = { role: 'assistant', content: `> ⚠️ ${msg}` };
          return copy;
        });
      },
    }, ctrl.signal);
    setStreaming(false);
    abortRef.current = null;
  };

  useEffect(() => {
    const q = params.get('q');
    if (q && !autoSent.current) {
      autoSent.current = true;
      send(q);
      const next = new URLSearchParams(params);
      next.delete('q');
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = () => { abortRef.current?.abort(); setStreaming(false); };
  const clear = () => {
    if (streaming) return;
    if (messages.length && !window.confirm('清空当前对话记录？')) return;
    setMessages([]); localStorage.removeItem(storeKey);
  };

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 12 }}>
        <div>
          <div className="page-title">AI 助教</div>
          <div className="page-sub">苏格拉底式引导 + {regionLabel}视角讲解，由 {model || 'DeepSeek'} 驱动。对话记录仅保存在当前账号（{user?.username}）下，回答仅供启发，关键结论请自己验算。</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => setShowTip((v) => !v)}><Lightbulb size={14} /> 怎么问效果最好</button>
          <button className="btn btn-ghost btn-sm" onClick={clear} disabled={streaming}><Eraser size={14} /> 清空对话</button>
        </div>
      </div>

      {showTip && (
        <div className="card card-soft mb-3 small" style={{ padding: '12px 16px' }}>
          好的提问 = 说明卡在哪一步 + 附上你的尝试。例如：“我做到余弦定理这一步卡住了：已得 b²+c²−bc=3，求面积最大值，我不知道要不要用基本不等式。” 也可以直接点下方快捷问题，或在题目页点「AI 老师，讲讲这道题」。
        </div>
      )}

      <div className="card chat-wrap">
        <div className="chat-scroll" ref={scrollRef}>
          {messages.length === 0 && (
            <div style={{ textAlign: 'center', padding: '26px 10px' }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--green-soft)', color: 'var(--green)', display: 'grid', placeItems: 'center', margin: '0 auto 10px' }}><Sparkles size={24} /></div>
              <div className="serif strong" style={{ fontSize: 19 }}>今天想问点什么？</div>
              <div className="small muted mt-1">可以让我讲解一个知识点、分析一道错题，或者帮你看看下一步该怎么学。</div>
              <div className="quick-prompts mt-3" style={{ justifyContent: 'center' }}>
                {quick.map((q) => <button key={q} className="chip chip-btn" onClick={() => send(q)}>{q}</button>)}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              <div className="msg-avatar">{m.role === 'user' ? '我' : 'π'}</div>
              <div className="msg-bubble">
                {m.content ? <Markdown>{m.content}</Markdown> : <span className="muted typing-dots">正在组织语言</span>}
              </div>
            </div>
          ))}
        </div>

        {messages.length > 0 && (
          <div className="quick-prompts" style={{ marginTop: 8 }}>
            {quick.slice(0, 3).map((q) => <button key={q} className="chip chip-btn" onClick={() => send(q)} disabled={streaming}>{q}</button>)}
          </div>
        )}

        <div className="chat-input-row">
          <textarea
            className="input"
            rows={1}
            placeholder="输入问题，Enter 发送，Shift+Enter 换行…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
            disabled={streaming}
          />
          {streaming ? (
            <button className="btn btn-ghost" onClick={stop}><Square size={14} /> 停止</button>
          ) : (
            <button className="btn btn-primary" onClick={() => send(input)} disabled={!input.trim()}><Send size={15} /> 发送</button>
          )}
        </div>
      </div>
    </div>
  );
}
