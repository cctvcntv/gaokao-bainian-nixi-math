async function handleFail(r: Response, msg?: string): Promise<never> {
  if (r.status === 401 && !r.url?.includes('/api/auth/')) {
    window.dispatchEvent(new Event('auth:unauthorized'));
  }
  throw new Error(msg || `请求失败（${r.status}）`);
}
function notifyLicenseRequired(r: Response, j: any) {
  if (r.status === 403 && j?.code === 'LICENSE_REQUIRED') {
    window.dispatchEvent(new CustomEvent('license:required', { detail: j }));
  }
}
async function parseOrFail<T>(r: Response): Promise<T> {
  if (!r.ok) {
    let msg = '';
    let j: any = null;
    try { j = await r.json(); if (j?.error) msg = j.error; } catch { /* ignore */ }
    notifyLicenseRequired(r, j);
    return handleFail(r, msg);
  }
  return r.json();
}

export async function apiGet<T = any>(path: string): Promise<T> {
  let r: Response;
  try { r = await fetch(path); } catch { throw new Error('无法连接本地服务，请确认服务已启动'); }
  return parseOrFail<T>(r);
}

export async function apiPost<T = any>(path: string, body?: any): Promise<T> {
  let r: Response;
  try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }); } catch { throw new Error('无法连接本地服务，请确认服务已启动'); }
  return parseOrFail<T>(r);
}

export async function apiPut<T = any>(path: string, body?: any): Promise<T> {
  let r: Response;
  try { r = await fetch(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }); } catch { throw new Error('无法连接本地服务，请确认服务已启动'); }
  return parseOrFail<T>(r);
}

export async function apiDelete<T = any>(path: string): Promise<T> {
  let r: Response;
  try { r = await fetch(path, { method: 'DELETE' }); } catch { throw new Error('无法连接本地服务，请确认服务已启动'); }
  return parseOrFail<T>(r);
}

export interface StreamHandlers {
  onDelta?: (text: string) => void;
  onDone?: (full: string) => void;
  onError?: (msg: string) => void;
}

/** POST 并以 SSE 读取流式回答 */
export async function apiStream(path: string, body: any, handlers: StreamHandlers = {}, signal?: AbortSignal): Promise<string> {
  let full = '';
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}), signal });
    if (!r.ok || !r.body) {
      let msg = `请求失败（${r.status}）`;
      let j: any = null;
      try { j = await r.json(); if (j?.error) msg = j.error; } catch { /* ignore */ }
      notifyLicenseRequired(r, j);
      handlers.onError?.(msg);
      return full;
    }
    const reader = r.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';
    const handleLine = (line: string) => {
      const s = line.trim();
      if (!s.startsWith('data:')) return;
      const payload = s.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        const j = JSON.parse(payload);
        if (j.error) {
          if (j.code === 'LICENSE_REQUIRED') {
            window.dispatchEvent(new CustomEvent('license:required', { detail: j }));
          }
          handlers.onError?.(j.error);
          return;
        }
        if (j.delta) { full += j.delta; handlers.onDelta?.(j.delta); }
      } catch { /* 忽略心跳 */ }
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) handleLine(line);
    }
    if (buf) handleLine(buf);
    handlers.onDone?.(full);
    return full;
  } catch (e: any) {
    if (e?.name !== 'AbortError') handlers.onError?.(e?.message || '网络异常');
    return full;
  }
}

export function fmtMinutes(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function todayLabel(): string {
  const d = new Date();
  const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${w}`;
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function pct(p: number): string { return `${Math.round((p || 0) * 100)}%`; }
