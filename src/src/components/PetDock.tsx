import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, SkipForward, X, Timer, Volume2, VolumeX, Pencil, Check } from 'lucide-react';
import { apiGet, apiPost, apiPut, fmtMinutes } from '../api';
import { useAuth } from '../auth';
import { useToast } from './ui';

type Mode = 'focus' | 'short' | 'long';
const MODES: Record<Mode, { label: string; minutes: number; color: string }> = {
  focus: { label: '专注', minutes: 25, color: '#2f7a59' },
  short: { label: '小憩', minutes: 5, color: '#3f7fb5' },
  long: { label: '长休', minutes: 15, color: '#7462d0' },
};
const CHEERS = [
  '答对啦！我就知道你可以，继续～',
  '漂亮！这一分稳稳落袋，我给你记着呢。',
  '思路很清晰嘛，奖励你一个我的月亮眼笑容！',
  '又对了一道，我的成长值也在悄悄上涨哦～',
  '稳住，就是这个节奏，我们一题一题拿分。',
];

export function PetAvatar({ stage = 0, mood = 'study', size = 96, animate = true }: { stage?: number; mood?: string; size?: number; animate?: boolean }) {
  const cap = stage >= 3;
  const glasses = stage >= 2;
  const sprout = stage <= 1;
  const happy = mood === 'happy';
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={animate ? 'pet-svg' : ''} aria-hidden="true">
      <defs>
        <radialGradient id="petBody" cx="38%" cy="30%" r="82%">
          <stop offset="0" stopColor="#EEFBF2" /><stop offset=".55" stopColor="#B9E7C8" /><stop offset="1" stopColor="#8CD2A7" />
        </radialGradient>
        <linearGradient id="petCap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3C4C6E" /><stop offset="1" stopColor="#232E47" /></linearGradient>
        <linearGradient id="petCape" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8170DA" /><stop offset="1" stopColor="#5A49B0" /></linearGradient>
      </defs>
      <ellipse cx="60" cy="109" rx="30" ry="5.5" fill="#24332B" opacity=".1" />
      {cap && <path d="M26 78 Q18 102 30 107 L90 107 Q102 102 94 78 Z" fill="url(#petCape)" opacity=".95" />}
      <g className="pet-body">
        {sprout && (
          <g>
            <path d="M60 44 Q60 32 58 23" stroke="#3E8F68" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M58 27 Q44 14 35 22 Q45 33 58 29 Z" fill="#6FBF8E" stroke="#3E8F68" strokeWidth="2.4" />
            <path d="M59 25 Q72 12 83 18 Q75 31 60 29 Z" fill="#8ED3A8" stroke="#3E8F68" strokeWidth="2.4" />
          </g>
        )}
        <ellipse cx="27" cy="76" rx="7" ry="10" fill="#A9E0BC" stroke="#3E8F68" strokeWidth="2.4" transform="rotate(-24 27 76)" />
        <ellipse cx="93" cy="76" rx="7" ry="10" fill="#A9E0BC" stroke="#3E8F68" strokeWidth="2.4" transform="rotate(24 93 76)" />
        <ellipse cx="60" cy="73" rx={stage === 0 ? 30 : 34} ry={stage === 0 ? 27 : 31} fill="url(#petBody)" stroke="#3E8F68" strokeWidth="3" />
        <ellipse cx="40" cy="82" rx="6.5" ry="4" fill="#F7B5B5" opacity=".72" />
        <ellipse cx="80" cy="82" rx="6.5" ry="4" fill="#F7B5B5" opacity=".72" />
        {happy ? (
          <g stroke="#24332B" strokeWidth="3.2" fill="none" strokeLinecap="round">
            <path d="M42 71 Q47 65 52 71" /><path d="M68 71 Q73 65 78 71" />
          </g>
        ) : (
          <g>
            <ellipse cx="47" cy="71" rx="4.2" ry="5.4" fill="#24332B" /><ellipse cx="73" cy="71" rx="4.2" ry="5.4" fill="#24332B" />
            <circle cx="48.4" cy="69" r="1.5" fill="#fff" /><circle cx="74.4" cy="69" r="1.5" fill="#fff" />
          </g>
        )}
        {happy ? <path d="M52 83 Q60 93 68 83" stroke="#24332B" strokeWidth="3" fill="none" strokeLinecap="round" /> : <path d="M54 84 Q60 89 66 84" stroke="#24332B" strokeWidth="2.8" fill="none" strokeLinecap="round" />}
        {glasses && (
          <g stroke="#3B4A6B" strokeWidth="2.4" fill="rgba(255,255,255,.32)">
            <circle cx="47" cy="71" r="9.5" /><circle cx="73" cy="71" r="9.5" /><path d="M56.5 71 L63.5 71" fill="none" />
          </g>
        )}
        {stage >= 2 && (
          <g>
            <path d="M41 98 Q60 92 79 98 L79 105 Q60 99 41 105 Z" fill="#FFF7E6" stroke="#C99B4A" strokeWidth="2" />
            <path d="M60 95 L60 102" stroke="#C99B4A" strokeWidth="2" />
          </g>
        )}
      </g>
      {cap && (
        <g>
          <polygon points="60,17 97,32 60,46 23,32" fill="url(#petCap)" />
          <rect x="46" y="42" width="28" height="10" rx="4" fill="#2B3752" />
          <path d="M93 34 L93 53" stroke="#E0A83C" strokeWidth="3" strokeLinecap="round" />
          <circle cx="93" cy="56" r="3.6" fill="#E0A83C" />
        </g>
      )}
    </svg>
  );
}

function chime() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [[523.25, 0], [659.25, 0.16], [783.99, 0.32]];
    notes.forEach(([freq, delay]) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + delay + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.55);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay); osc.stop(ctx.currentTime + delay + 0.6);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch { /* 音频不可用时静默 */ }
}

export default function PetDock() {
  const toast = useToast();
  const { user } = useAuth();
  // 番茄钟计时状态按账号隔离保存，切换用户不会带入上一位用户的计时
  const storeKey = `pet_timer_v2_${user?.username || 'guest'}`;
  const [open, setOpen] = useState(false);
  const [pet, setPet] = useState<any>(null);
  const [mode, setMode] = useState<Mode>('focus');
  const [remaining, setRemaining] = useState(MODES.focus.minutes * 60);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [kps, setKps] = useState<any[]>([]);
  const [kpId, setKpId] = useState('');
  const [cheer, setCheer] = useState('');
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const endRef = useRef(0);
  const finishingRef = useRef(false);
  const cheerTimer = useRef<any>(null);

  // 初始化：读取宠物 + 恢复计时器
  useEffect(() => {
    apiGet('/api/pet').then((p) => { setPet(p); setNameDraft(p.name); }).catch(() => {});
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || 'null');
      if (saved && saved.mode && MODES[saved.mode as Mode]) {
        const m = saved.mode as Mode;
        setMode(m);
        if (saved.running && saved.endAt > Date.now()) {
          endRef.current = saved.endAt;
          setRemaining(Math.max(1, Math.round((saved.endAt - Date.now()) / 1000)));
          setRunning(true);
        } else {
          setRemaining(MODES[m].minutes * 60);
        }
        if (saved.kpId) setKpId(saved.kpId);
      }
    } catch { /* ignore */ }
  }, []);

  // 关联知识点列表（按当前用户地区过滤，贵州卷不含北京专属知识点）
  useEffect(() => {
    apiGet('/api/bank/meta').then((m) => setKps(m.kps || [])).catch(() => {});
  }, []);

  // 持久化计时器
  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify({ mode, running, endAt: endRef.current, remaining, kpId })); } catch { /* ignore */ }
  }, [mode, running, remaining, kpId, storeKey]);

  const refreshPet = useCallback(() => { apiGet('/api/pet').then(setPet).catch(() => {}); }, []);

  const complete = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const finishedMode = mode;
    setRunning(false);
    endRef.current = 0;
    if (soundOn) chime();
    try {
      const mins = MODES[finishedMode].minutes;
      const r = await apiPost('/api/pet/focus', { minutes: mins, mode: finishedMode, kpId: finishedMode === 'focus' && kpId ? kpId : undefined });
      setPet(r.pet);
      if (finishedMode === 'focus') toast(r.message, 'success'); else toast('休息结束，准备好就开始下一轮专注吧', 'info');
    } catch (e: any) { toast(e.message); }
    if (finishedMode === 'focus') { setMode('short'); setRemaining(MODES.short.minutes * 60); }
    else { setMode('focus'); setRemaining(MODES.focus.minutes * 60); }
    finishingRef.current = false;
  }, [mode, soundOn, kpId, toast]);

  // 倒计时
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) { clearInterval(t); complete(); }
    }, 500);
    return () => clearInterval(t);
  }, [running, complete]);

  // 答题答对时宠物欢呼
  useEffect(() => {
    const fn = () => {
      setCheer(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
      if (cheerTimer.current) clearTimeout(cheerTimer.current);
      cheerTimer.current = setTimeout(() => setCheer(''), 4200);
    };
    window.addEventListener('pet:cheer', fn);
    return () => window.removeEventListener('pet:cheer', fn);
  }, []);

  const switchMode = (m: Mode) => {
    if (running && !window.confirm('正在计时中，切换模式会重置本次计时，确定吗？')) return;
    setMode(m); setRunning(false); endRef.current = 0; setRemaining(MODES[m].minutes * 60);
  };
  const toggle = () => {
    if (running) { setRunning(false); endRef.current = 0; }
    else { endRef.current = Date.now() + remaining * 1000; setRunning(true); }
  };
  const reset = () => { setRunning(false); endRef.current = 0; setRemaining(MODES[mode].minutes * 60); };
  const skip = async () => {
    if (mode === 'focus') {
      if (!window.confirm('跳过本次专注不会获得成长值，确定跳过吗？')) return;
      setRunning(false); endRef.current = 0; setMode('short'); setRemaining(MODES.short.minutes * 60);
    } else { setRunning(false); endRef.current = 0; setMode('focus'); setRemaining(MODES.focus.minutes * 60); }
  };
  const saveName = async () => {
    const n = nameDraft.trim();
    if (!n) { setEditing(false); return; }
    try { const p = await apiPut('/api/pet', { name: n }); setPet(p); setEditing(false); toast('名字已更新', 'success'); } catch (e: any) { toast(e.message); }
  };

  const stageIdx = pet?.stage?.index ?? 0;
  const mood = cheer ? 'happy' : (pet?.mood || 'study');
  const total = MODES[mode].minutes * 60;
  const pct = Math.max(0, Math.min(1, 1 - remaining / total));
  const R = 50; const C = 2 * Math.PI * R;
  const m = Math.floor(remaining / 60); const s = remaining % 60;

  return (
    <>
      {!open && (
        <button className={`pet-fab ${running ? 'running' : ''}`} onClick={() => { setOpen(true); refreshPet(); }} title="番茄时钟 · 陪学宠物" aria-label="打开番茄时钟与陪学宠物">
          <PetAvatar stage={stageIdx} mood={mood} size={42} animate={false} />
          {running
            ? <span className="pet-fab-time">{fmtMinutes(remaining)}</span>
            : <span className="pet-fab-dot" />}
        </button>
      )}
      {open && (
        <div className="pet-panel" role="dialog" aria-label="番茄时钟与陪学宠物">
          <div className="pet-head">
            <div className="row" style={{ gap: 8, minWidth: 0 }}>
              {editing ? (
                <>
                  <input className="input pet-name-input" value={nameDraft} maxLength={10} onChange={(e) => setNameDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveName(); }} autoFocus />
                  <button className="icon-btn" onClick={saveName} aria-label="保存名字"><Check size={15} /></button>
                </>
              ) : (
                <>
                  <span className="pet-name">{pet?.name || '小π'}</span>
                  <span className="badge badge-green">{pet?.stage?.emoji} {pet?.stage?.name || '萌芽小π'}</span>
                  <button className="icon-btn" onClick={() => setEditing(true)} title="给宠物改名" aria-label="改名"><Pencil size={13} /></button>
                </>
              )}
            </div>
            <div className="row" style={{ gap: 2 }}>
              <button className="icon-btn" onClick={() => setSoundOn((v) => !v)} title={soundOn ? '关闭提示音' : '开启提示音'} aria-label="提示音开关">{soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
              <button className="icon-btn" onClick={() => setOpen(false)} title="收起" aria-label="收起"><X size={17} /></button>
            </div>
          </div>

          <div className="pet-stage-row">
            <div className="pet-stage-avatar"><PetAvatar stage={stageIdx} mood={mood} size={92} /></div>
            <div className="pet-speech">
              <div className="pet-bubble">{cheer || pet?.line || '今天也一起加油吧～'}</div>
              <div className="pet-xp-row">
                <span className="tiny muted">成长值 {pet?.xp ?? 0}{pet?.nextStage ? ` / ${pet.nextStage.minXp}` : '（已满级）'}</span>
                <span className="tiny strong" style={{ color: 'var(--green-dark)' }}>Lv.{pet?.level ?? 1}</span>
              </div>
              <div className="mt-1"><div className="bar" style={{ height: 6 }}><div className="bar-fill" style={{ width: `${Math.round((pet?.progress || 0) * 100)}%`, background: 'linear-gradient(90deg,#57b184,#2f7a59)' }} /></div></div>
              {pet?.nextStage && <div className="tiny muted" style={{ marginTop: 4 }}>再专注 {pet.xpToNext} 分钟，进化为「{pet.nextStage.name}」</div>}
            </div>
          </div>

          <div className="pet-timer-card">
            <div className="pet-modes">
              {(Object.keys(MODES) as Mode[]).map((k) => (
                <button key={k} className={`pet-mode ${mode === k ? 'active' : ''}`} onClick={() => switchMode(k)}>
                  {MODES[k].label} {MODES[k].minutes}′
                </button>
              ))}
            </div>
            <div className="pet-kp-row">
              <span className="tiny muted">本次专注关联</span>
              <select className="input pet-kp-select" value={kpId} onChange={(e) => setKpId(e.target.value)} aria-label="专注关联的知识点">
                <option value="">不关联（自由专注）</option>
                {kps.map((k: any) => <option key={k.id} value={k.id}>{k.grade} · {k.name}</option>)}
              </select>
            </div>
            <div className="pet-timer-body">
              <div className="pet-ring">
                <svg width="118" height="118" viewBox="0 0 118 118">
                  <circle cx="59" cy="59" r={R} fill="none" stroke="#ece7da" strokeWidth="9" />
                  <circle cx="59" cy="59" r={R} fill="none" stroke={MODES[mode].color} strokeWidth="9" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 59 59)" style={{ transition: 'stroke-dashoffset .5s linear' }} />
                </svg>
                <div className="pet-time">
                  <div className="pet-time-num">{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}</div>
                  <div className="tiny muted">{running ? (mode === 'focus' ? '专注中…' : '休息中…') : '准备开始'}</div>
                </div>
              </div>
              <div className="pet-controls">
                <button className={`btn ${running ? 'btn-ghost' : 'btn-primary'} btn-sm`} onClick={toggle} style={{ minWidth: 84, justifyContent: 'center' }}>
                  {running ? <><Pause size={14} /> 暂停</> : <><Play size={14} /> 开始</>}
                </button>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn btn-ghost btn-sm" onClick={reset} title="重置"><RotateCcw size={14} /> 重置</button>
                  <button className="btn btn-ghost btn-sm" onClick={skip} title="跳过当前阶段"><SkipForward size={14} /> 跳过</button>
                </div>
              </div>
            </div>
            <div className="pet-foot">
              <span><Timer size={12} style={{ verticalAlign: -2 }} /> 今日专注 {pet?.todaySessions ?? 0} 次 · {pet?.todayMinutes ?? 0} 分钟</span>
              <span>每专注 1 分钟，宠物 +1 成长值</span>
            </div>
            {pet?.todayKpFocus?.length > 0 && (
              <div className="pet-kp-today tiny muted">
                今日已记入：
                {pet.todayKpFocus.map((x: any) => <span key={x.kpId} className="chip tiny">{x.name} {x.minutes}′</span>)}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
