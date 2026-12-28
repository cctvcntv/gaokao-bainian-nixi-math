import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import { Star, CheckCircle2, X, Loader2 } from 'lucide-react';

/* ---------------- Markdown ---------------- */
export function Markdown({ children, className = '', inline = false }: { children: string; className?: string; inline?: boolean }) {
  if (inline) {
    return (
      <span className={`md md-inline ${className}`}>
        <ReactMarkdown
          remarkPlugins={[remarkMath, remarkGfm]}
          rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
          components={{ p: ({ children: c }) => <>{c}</> }}
        >
          {children || ''}
        </ReactMarkdown>
      </span>
    );
  }
  return (
    <div className={`md ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
      >
        {children || ''}
      </ReactMarkdown>
    </div>
  );
}

/* ---------------- 星级 ---------------- */
export function Stars({ n, size = 13 }: { n: number; size?: number }) {
  return (
    <span className="stars" title={`难度 ${n} / 5`} aria-label={`难度 ${n} 星`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= n ? 'star on' : 'star'} fill={i <= n ? 'currentColor' : 'none'} strokeWidth={1.8} />
      ))}
    </span>
  );
}

/* ---------------- 进度环 ---------------- */
export function Ring({ value, size = 104, stroke = 9, color = 'var(--green)', track = '#e9e4d6', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .7s cubic-bezier(.22,.8,.3,1)' }}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

/* ---------------- 状态点 / 徽标 ---------------- */
export function StatusDot({ status, size = 8 }: { status: string; size?: number }) {
  const cls = status === 'green' ? 'dot-green' : status === 'amber' ? 'dot-amber' : 'dot-gray';
  return <span className={`dot ${cls}`} style={{ width: size, height: size }} />;
}

export function Badge({ children, tone = 'neutral', className = '' }: { children: React.ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'violet' | 'red' | 'ink'; className?: string }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>;
}

export function SourceBadge({ sourceType }: { sourceType: string }) {
  if (sourceType === 'beijing_gaokao') return <Badge tone="green">北京真题</Badge>;
  if (sourceType === 'guizhou_gaokao') return <Badge tone="green">贵州真题</Badge>;
  if (sourceType === 'xkb1_gaokao') return <Badge tone="green">新课标Ⅰ真题</Badge>;
  if (sourceType === 'tianjin_gaokao') return <Badge tone="green">天津真题</Badge>;
  if (sourceType === 'shanghai_gaokao') return <Badge tone="green">上海真题</Badge>;
  if (sourceType === 'chapter_practice') return <Badge tone="amber">章节配套</Badge>;
  if (sourceType === 'ai_variant') return <Badge tone="violet">AI 变式</Badge>;
  return <Badge>题目</Badge>;
}

/* ---------------- 加载 / 空态 ---------------- */
export function Loading({ text = '加载中…' }: { text?: string }) {
  return <div className="loading"><Loader2 size={18} className="spin" /> {text}</div>;
}

export function Empty({ title, desc, children }: { title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {desc && <div className="empty-desc">{desc}</div>}
      {children}
    </div>
  );
}

/* ---------------- 弹窗 ---------------- */
export function Modal({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" style={{ maxWidth: width }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Toast ---------------- */
type Toast = { id: number; text: string; tone?: 'default' | 'success' | 'info' };
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export function useToast() { return useContext(ToastCtx); }

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'default') => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 2800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        {list.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.tone === 'success' && <CheckCircle2 size={16} />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- 进度条 ---------------- */
export function Bar({ value, color = 'var(--green)', height = 8 }: { value: number; color?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className="bar" style={{ height }}>
      <div className="bar-fill" style={{ width: `${v * 100}%`, background: color }} />
    </div>
  );
}
