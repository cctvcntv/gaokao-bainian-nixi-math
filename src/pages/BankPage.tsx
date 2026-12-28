import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, SlidersHorizontal, Library, RefreshCw } from 'lucide-react';
import { apiGet, apiPost } from '../api';
import { useAuth } from '../auth';
import { regionInfo } from '../regions';
import { Empty, Loading, Markdown, SourceBadge, Stars, useToast } from '../components/ui';

const PAGE_SIZE = 30;

export default function BankPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { region } = useAuth();
  const ri = regionInfo(region);
  const regionFull = ri.bankFull;
  const realSource = ri.realSource;
  const [meta, setMeta] = useState<any>(null);
  const [f, setF] = useState({ q: '', year: '', kp: '', type: '', difficulty: '', sourceType: '', status: '' });
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [debouncedQ, setDebouncedQ] = useState('');

  useEffect(() => { apiGet('/api/bank/meta').then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(f.q), 320);
    return () => clearTimeout(t);
  }, [f.q]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (debouncedQ) p.set('q', debouncedQ);
    if (f.year) p.set('year', f.year);
    if (f.kp) p.set('kp', f.kp);
    if (f.type) p.set('type', f.type);
    if (f.difficulty) p.set('difficulty', f.difficulty);
    if (f.sourceType) p.set('sourceType', f.sourceType);
    if (f.status) p.set('status', f.status);
    p.set('limit', String(limit));
    return p.toString();
  }, [debouncedQ, f.year, f.kp, f.type, f.difficulty, f.sourceType, f.status, limit]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiGet(`/api/questions?${query}`).then((d) => { if (alive) { setItems(d.items); setTotal(d.total); } }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [query]);

  const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setLimit(PAGE_SIZE); };

  const reimport = async () => {
    try { const r = await apiPost('/api/admin/reimport'); toast(`题库已刷新：共 ${r.bank.total} 题`, 'success'); window.location.reload(); } catch (e: any) { toast(e.message); }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">智能题库</div>
          <div className="page-sub">{regionFull}高考真题（{meta?.years?.length ? `${[...meta.years].map((y: any) => y.year).sort().join('、')}，共 ${meta.years.reduce((s: number, y: any) => s + y.c, 0)} 题` : '仅本地区'}）+ 按知识点命制的章节配套练习；只展示你所在地区（{regionFull}）的真题，不混入其他地区试卷。</div>
        </div>
        <div className="page-actions">
          {meta && (
            <>
              <span className="badge badge-green">{regionFull}真题 {meta.counts[ri.countsKey] ?? 0}</span>
              <span className="badge badge-amber">章节配套 {meta.counts.practice}</span>
              {meta.counts.variant > 0 && <span className="badge badge-violet">AI 变式 {meta.counts.variant}</span>}
            </>
          )}
          <button className="btn btn-ghost btn-sm" onClick={reimport} title="重新导入 data/corpus 与种子文件"><RefreshCw size={14} /> 刷新题库</button>
        </div>
      </div>

      <div className="card mb-3">
        <div className="filter-bar">
          <div className="row grow" style={{ minWidth: 220 }}>
            <Search size={16} color="var(--muted)" style={{ flex: 'none', marginLeft: 4 }} />
            <input className="input search" placeholder="搜索题干关键词或出处，如：椭圆、2025、星等…" value={f.q} onChange={(e) => set('q', e.target.value)} />
          </div>
          <select className="input" value={f.year} onChange={(e) => set('year', e.target.value)}>
            <option value="">全部年份</option>
            {meta?.years?.map((y: any) => <option key={y.year} value={y.year}>{y.year} {regionFull}（{y.c} 题）</option>)}
          </select>
          <select className="input" value={f.kp} onChange={(e) => set('kp', e.target.value)}>
            <option value="">全部知识点</option>
            {meta?.kps?.filter((k: any) => k.count > 0).map((k: any) => <option key={k.id} value={k.id}>{k.grade} · {k.name}（{k.count}）</option>)}
          </select>
          <select className="input" value={f.type} onChange={(e) => set('type', e.target.value)}>
            <option value="">全部题型</option>
            <option value="choice">单选</option><option value="multi">多选</option><option value="fill">填空</option><option value="solution">解答</option>
          </select>
          <select className="input" value={f.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
            <option value="">全部难度</option>
            {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{'★'.repeat(d)}（{d} 星）</option>)}
          </select>
          <select className="input" value={f.sourceType} onChange={(e) => set('sourceType', e.target.value)}>
            <option value="">全部来源</option>
            <option value={realSource}>{regionFull}高考真题</option>
            <option value="chapter_practice">章节配套练习</option>
            <option value="ai_variant">AI 变式题</option>
          </select>
          <select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">全部状态</option>
            <option value="unseen">未做过</option>
            <option value="wrong">上次做错</option>
            <option value="done">做过的</option>
          </select>
          {(f.q || f.year || f.kp || f.type || f.difficulty || f.sourceType || f.status) && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setF({ q: '', year: '', kp: '', type: '', difficulty: '', sourceType: '', status: '' }); setLimit(PAGE_SIZE); }}>清空筛选</button>
          )}
        </div>
        <div className="row between mt-2 small muted">
          <span><SlidersHorizontal size={13} style={{ verticalAlign: -2 }} /> 共筛出 <span className="strong" style={{ color: 'var(--ink)' }}>{total}</span> 道题，当前显示 {items.length} 道</span>
          <span>提示：点击题目卡片可查看答案、解析、AI 讲解并生成同源变式</span>
        </div>
      </div>

      {loading && items.length === 0 ? <div className="card"><Loading /></div> : items.length === 0 ? (
        <div className="card"><Empty title="没有符合条件的题目" desc="试试放宽筛选条件，或清空搜索关键词。" /></div>
      ) : (
        <>
          <div className="q-list">
            {items.map((q: any) => (
              <div key={q.id} className="q-card" onClick={() => nav(`/question/${q.id}`)}>
                <div className="q-card-top">
                  <SourceBadge sourceType={q.sourceType} />
                  {q.year > 0 && <span className="badge">{q.year}</span>}
                  <span className="badge">{q.type === 'choice' ? '单选' : q.type === 'multi' ? '多选' : q.type === 'fill' ? '填空' : '解答'}</span>
                  <Stars n={q.difficulty} />
                  {q.kpNames?.slice(0, 2).map((n: string) => <span key={n} className="chip tiny">{n}</span>)}
                  <span className={`q-mark ${q.lastCorrect === true ? 'ok' : q.lastCorrect === false ? 'bad' : ''}`} style={{ color: q.lastCorrect === true ? 'var(--green)' : q.lastCorrect === false ? 'var(--amber)' : 'var(--muted)' }}>
                    {q.lastCorrect === true ? '上次答对' : q.lastCorrect === false ? '上次答错' : '未做'}
                  </span>
                </div>
                <div className="q-card-stem"><Markdown>{q.stem}</Markdown></div>
                <div className="q-card-foot">
                  <span className="source">{q.source}</span>
                </div>
              </div>
            ))}
          </div>
          {items.length < total && (
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <button className="btn btn-soft" onClick={() => setLimit((l) => l + PAGE_SIZE)}>加载更多（还有 {total - items.length} 道）</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
