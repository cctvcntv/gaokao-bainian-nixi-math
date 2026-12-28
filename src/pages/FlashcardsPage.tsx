import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, Layers, RotateCcw, XCircle } from 'lucide-react';
import { apiGet, apiPost } from '../api';
import { Bar, Empty, Loading, Markdown, useToast } from '../components/ui';

const TYPE_LABEL: Record<string, string> = { method: '核心方法', concept: '概念要点', pitfall: '易错点', memory: '记忆口诀', misconception: '辨析' };

export default function FlashcardsPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [remaining, setRemaining] = useState(10);
  const [busy, setBusy] = useState(false);
  const [knownCount, setKnownCount] = useState(0);
  const [unknownCount, setUnknownCount] = useState(0);
  const [done, setDone] = useState(false);
  const timerRef = useRef<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiGet('/api/flashcards/today');
      setCards(d.cards || []); setStats(d);
      setIdx(0); setFlipped(false); setRemaining(10); setKnownCount(0); setUnknownCount(0); setDone(!d.cards?.length);
    } catch (e: any) { toast(e.message); }
    setLoading(false);
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const cur = cards[idx];

  // 10 秒回忆倒计时：到点自动翻面，不自动判分
  useEffect(() => {
    if (loading || done || !cur || flipped) return undefined;
    setRemaining(10);
    timerRef.current = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(timerRef.current);
          setFlipped(true);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [idx, flipped, loading, done, cur]);

  const review = async (known: boolean) => {
    if (!cur || busy) return;
    setBusy(true);
    try {
      await apiPost('/api/flashcards/review', { cardId: cur.id, known });
      if (known) setKnownCount((c) => c + 1); else setUnknownCount((c) => c + 1);
      if (idx + 1 >= cards.length) {
        setDone(true);
        apiGet('/api/flashcards/today').then((d) => setStats(d)).catch(() => {});
      } else {
        setIdx((i) => i + 1); setFlipped(false); setRemaining(10);
      }
    } catch (e: any) { toast(e.message); }
    setBusy(false);
  };

  if (loading) return <div className="card"><Loading text="正在整理今天的 5 张闪卡…" /></div>;

  if (!cards.length) {
    return (
      <div className="card">
        <Empty title="闪卡还没准备好" desc="请稍后刷新，或在设置中重新导入题库。">
          <button className="btn btn-primary mt-2" onClick={load}><RotateCcw size={15} /> 重新加载</button>
        </Empty>
      </div>
    );
  }

  const total = stats?.total || 0; const learned = stats?.learned || 0;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">公式 · 定理 · 易错点闪卡</div>
          <div className="page-sub">每天 5 张，10 秒回忆一张：先在心里说出答案，再看反面核对。答对的卡片按 1 → 3 → 7 → 15 天间隔回访；答错明天再来。</div>
        </div>
        <div className="page-actions">
          <span className="badge badge-green">已覆盖 {learned} / {total} 张</span>
          {stats?.today?.reviewed > 0 && <span className="badge badge-amber">今日已复习 {stats.today.reviewed} 张 · 记住 {stats.today.known} 张</span>}
        </div>
      </div>

      {done ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 20px' }}>
          <div style={{ width: 56, height: 56, borderRadius: 18, background: 'var(--green-soft)', color: 'var(--green)', display: 'grid', placeItems: 'center', margin: '0 auto 10px' }}><CheckCircle2 size={28} /></div>
          <div className="serif strong" style={{ fontSize: 22 }}>今天的 5 张闪卡完成啦</div>
          <div className="small muted mt-1">记住了 <span className="strong" style={{ color: 'var(--green-dark)' }}>{knownCount}</span> 张 · 需要再巩固 <span className="strong" style={{ color: '#b7802a' }}>{unknownCount}</span> 张（明天会再次出现）</div>
          <div className="row mt-3 wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={load}><RotateCcw size={15} /> 再来一组</button>
            <button className="btn btn-soft" onClick={() => nav('/quick10')}>去 10 分钟小测 <ArrowRight size={15} /></button>
            <button className="btn btn-ghost" onClick={() => nav('/')}>返回今日</button>
          </div>
        </div>
      ) : cur && (
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <div className="row between small muted mb-2">
            <span>第 {idx + 1} / {cards.length} 张</span>
            <span className="row" style={{ gap: 6 }}><Clock3 size={13} /> {flipped ? '已翻面 · 核对后选择「记住了 / 没记住」' : `思考时间 ${remaining}s（到点自动翻面）`}</span>
          </div>
          <Bar value={(idx + 1) / cards.length} height={6} color="var(--green)" />
          <div className="row between wrap mt-3" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 6 }}>
              <span className="badge badge-violet">{TYPE_LABEL[cur.type] || '闪卡'}</span>
              <span className="chip tiny">{cur.grade} · {cur.kpName}</span>
              {cur.isNew && <span className="badge badge-amber">新卡</span>}
              {!cur.isNew && <span className="badge">复习卡</span>}
            </div>
            {cur.kpId && <button className="btn btn-ghost btn-sm" onClick={() => nav(`/learn/${cur.kpId}`)}>回到知识点 <ArrowRight size={13} /></button>}
          </div>

          <div className={`flashcard-wrap mt-3 ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped((f) => !f)} role="button" aria-label="点击翻面">
            <div className="flashcard-inner">
              <div className="flashcard-face flashcard-front">
                <div className="tiny muted mb-2">先回忆，再看答案</div>
                <div className="flashcard-q"><Markdown>{cur.front}</Markdown></div>
                {!flipped && <div className="flashcard-hint"><Clock3 size={13} /> 点击卡片翻面（{remaining}s）</div>}
              </div>
              <div className="flashcard-face flashcard-back">
                <div className="tiny muted mb-2">参考答案</div>
                <div className="flashcard-a"><Markdown>{cur.back}</Markdown></div>
              </div>
            </div>
          </div>
          <div className="flashcard-timer-bar mt-2">
            <div className="bar" style={{ height: 6 }}>
              <div className="bar-fill" style={{ width: `${flipped ? 100 : (remaining / 10) * 100}%`, background: remaining <= 3 && !flipped ? '#d9a041' : 'var(--green)', transition: 'width 1s linear' }} />
            </div>
          </div>

          <div className="row mt-3 wrap" style={{ justifyContent: 'center', gap: 10 }}>
            {!flipped ? (
              <>
                <button className="btn btn-primary btn-lg" onClick={(e) => { e.stopPropagation(); setFlipped(true); }}><Layers size={17} /> 显示答案</button>
                <button className="btn btn-ghost btn-lg" onClick={() => setFlipped(true)}>想不起来，直接看</button>
              </>
            ) : (
              <>
                <button className="btn btn-primary btn-lg" onClick={(e) => { e.stopPropagation(); review(true); }} disabled={busy}><CheckCircle2 size={17} /> 记住了（1 → 3 → 7 天后回访）</button>
                <button className="btn btn-amber-soft btn-lg" onClick={(e) => { e.stopPropagation(); review(false); }} disabled={busy}><XCircle size={17} /> 没记住（明天再来）</button>
              </>
            )}
          </div>
          <div className="tiny muted mt-2" style={{ textAlign: 'center' }}>本轮：记住 {knownCount} 张 · 没记住 {unknownCount} 张</div>
        </div>
      )}
    </div>
  );
}
