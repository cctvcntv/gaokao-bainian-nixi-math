import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarCheck, Plus, Sparkles, Wand2, CheckCircle2, Circle, Trash2, Clock3, BookOpen, Swords, RotateCcw, Timer, Target, ChevronRight, ArrowRight, Loader2, X,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut } from '../api';
import { Bar, Empty, Loading, Modal, useToast } from '../components/ui';

const TYPE_META: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  learn: { label: '核心精学', icon: BookOpen, color: '#2b5c86', bg: 'var(--green-soft)' },
  practice: { label: '变式闯关', icon: Swords, color: '#3f6aa8', bg: '#e8eef8' },
  review: { label: '间隔复习', icon: RotateCcw, color: '#94621a', bg: 'var(--amber-soft)' },
  daily: { label: '每日真题', icon: Target, color: '#5444a6', bg: 'var(--violet-soft)' },
  exam: { label: '全真模拟', icon: Timer, color: '#b9543a', bg: 'var(--red-soft)' },
  custom: { label: '自定义', icon: Circle, color: '#5f7067', bg: 'var(--surface-3)' },
};
const SOURCE_LABEL: Record<string, string> = { template: '模板生成', ai: 'AI 规划', manual: '手动添加' };
const PRIORITY_LABEL: Record<number, string> = { 3: '重要', 2: '常规', 1: '选做' };

function fmtDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addDays(ds: string, n: number): string {
  const d = new Date(`${ds}T00:00:00`); d.setDate(d.getDate() + n); return fmtDate(d);
}
function weekdayLabel(ds: string): string {
  const w = new Date(`${ds}T00:00:00`).getDay();
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][w];
}

export default function PlanPage() {
  const nav = useNavigate();
  const toast = useToast();
  const today = useMemo(() => fmtDate(new Date()), []);
  const [data, setData] = useState<any>(null);
  const [kps, setKps] = useState<any[]>([]);
  const [selected, setSelected] = useState(today);
  const [busy, setBusy] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [confirmGen, setConfirmGen] = useState<null | 'template' | 'ai'>(null);
  const [form, setForm] = useState<any>({ title: '', type: 'custom', kpId: '', minutes: 15, targetCount: 1, priority: 2, note: '', date: today });

  const load = useCallback(async (from?: string, to?: string) => {
    const f = from || today; const t = to || addDays(f, 6);
    try { const d = await apiGet(`/api/plan?from=${f}&to=${t}`); setData(d); } catch (e: any) { toast(e.message); }
  }, [today, toast]);

  useEffect(() => { load(today, addDays(today, 6)); apiGet('/api/kg').then((d) => setKps(d.kps)).catch(() => {}); }, [load, today]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i)), [today]);
  const tasksOfDay = (ds: string) => (data?.byDate?.[ds] || []);
  const selectedTasks = tasksOfDay(selected);
  const selectedInfo = (() => {
    const total = selectedTasks.length; const done = selectedTasks.filter((t: any) => t.done).length;
    const minutes = selectedTasks.filter((t: any) => !t.done).reduce((s: number, t: any) => s + t.minutes, 0);
    return { total, done, minutes };
  })();

  const toggleTask = async (t: any) => {
    try {
      const updated = await apiPut(`/api/plan/tasks/${t.id}`, { done: !t.done });
      setData((d: any) => {
        if (!d) return d;
        const byDate = { ...d.byDate }; byDate[t.date] = (byDate[t.date] || []).map((x: any) => (x.id === t.id ? updated : x));
        const tasks = d.tasks.map((x: any) => (x.id === t.id ? updated : x));
        const todayTasks = byDate[today] || [];
        const rangeDone = tasks.filter((x: any) => x.done).length;
        return { ...d, byDate, tasks, summary: { ...d.summary, rangeDone, todayDone: todayTasks.filter((x: any) => x.done).length } };
      });
      if (updated.done) {
        toast('完成一项，很棒！', 'success');
        window.dispatchEvent(new CustomEvent('pet:cheer'));
      }
    } catch (e: any) { toast(e.message); }
  };

  const postpone = async (t: any, nextDate: string) => {
    try {
      await apiPut(`/api/plan/tasks/${t.id}`, { date: nextDate });
      toast('已顺延一天');
      load(today, addDays(today, 6));
    } catch (e: any) { toast(e.message); }
  };

  const removeTask = async (t: any) => {
    if (!window.confirm(`删除任务「${t.title}」？`)) return;
    try { await apiDelete(`/api/plan/tasks/${t.id}`); setData((d: any) => d ? { ...d, byDate: { ...d.byDate, [t.date]: (d.byDate[t.date] || []).filter((x: any) => x.id !== t.id) }, tasks: d.tasks.filter((x: any) => x.id !== t.id) } : d); toast('已删除'); }
    catch (e: any) { toast(e.message); }
  };

  const addTask = async () => {
    if (!form.title.trim()) { toast('请填写任务标题'); return; }
    try {
      await apiPost('/api/plan/tasks', { ...form, date: form.date || selected, kpId: form.kpId || null });
      toast('任务已添加', 'success');
      setShowAdd(false);
      setForm({ title: '', type: 'custom', kpId: '', minutes: 15, targetCount: 1, priority: 2, note: '', date: selected });
      setSelected(form.date || selected);
      load(today, addDays(today, 6));
    } catch (e: any) { toast(e.message); }
  };

  const generate = async (mode: 'template' | 'ai') => {
    setConfirmGen(null);
    setBusy(mode);
    try {
      const r = await apiPost('/api/plan/generate', { mode, days: 7, startDate: today, replace: true });
      toast(mode === 'ai' ? `AI 已生成 ${r.created} 个任务` : `已按推荐顺序生成 ${r.created} 个任务`, 'success');
      await load(today, addDays(today, 6));
    } catch (e: any) { toast(e.message); }
    setBusy('');
  };

  // 仅计算跳转地址，不能在渲染期间直接调用 nav()
  const taskHref = (t: any): string | null => {
    if (t.type === 'learn' && t.kpId) return `/learn/${t.kpId}`;
    if (t.type === 'practice') return t.kpId ? `/quiz?mode=practice&kp=${t.kpId}` : '/quiz?mode=practice';
    if (t.type === 'review') return '/quiz?mode=review';
    if (t.type === 'daily') return '/quiz?mode=daily-real';
    if (t.type === 'exam') return '/exam';
    if (t.kpId) return `/learn/${t.kpId}`;
    return null;
  };

  if (!data) return <div className="card"><Loading text="正在读取学习计划…" /></div>;

  const s = data.summary;
  const weekTotal = days.reduce((sum, ds) => sum + tasksOfDay(ds).length, 0);
  const weekDone = days.reduce((sum, ds) => sum + tasksOfDay(ds).filter((t: any) => t.done).length, 0);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">学习计划</div>
          <div className="page-sub">把“要学好数学”拆成每天能完成的小事：勾选完成、顺延、增删都可以；模板与 AI 规划只覆盖自动生成的任务，手动任务会保留。</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-ghost" onClick={() => setConfirmGen('template')} disabled={!!busy}><Wand2 size={15} /> 一键生成 7 天模板</button>
          <button className="btn btn-violet" onClick={() => setConfirmGen('ai')} disabled={!!busy}>
            {busy === 'ai' ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />} {busy === 'ai' ? 'AI 正在规划…' : 'AI 生成 7 天计划'}
          </button>
        </div>
      </div>

      <div className="stat-strip" style={{ marginTop: 0 }}>
        <div className="stat-card">
          <div className="stat-label"><CalendarCheck size={13} /> 今日任务</div>
          <div className="stat-value">{s.todayDone}<small>/ {s.todayTotal} 项</small></div>
          <div className="mt-1"><Bar value={s.todayTotal ? s.todayDone / s.todayTotal : 0} height={6} /></div>
          <div className="stat-foot">{s.todayTotal ? (s.todayDone >= s.todayTotal ? '今日计划全部完成 🎉' : `还剩 ${s.todayTotal - s.todayDone} 项，加油` ) : '今天还没有安排任务'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 未来 7 天</div>
          <div className="stat-value">{weekDone}<small>/ {weekTotal} 项</small></div>
          <div className="mt-1"><Bar value={weekTotal ? weekDone / weekTotal : 0} height={6} color="#d9a041" /></div>
          <div className="stat-foot">日均 {Math.round(weekTotal / 7)} 项 · 重在每天都能完成</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Clock3 size={13} /> 今日预计用时</div>
          <div className="stat-value">{selected === today ? selectedInfo.minutes : '—'}<small>{selected === today ? ' 分钟' : ''}</small></div>
          <div className="stat-foot">{selected === today ? '配合右侧番茄钟，一次专注 25 分钟' : `查看 ${selected} 的安排`}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Timer size={13} /> 逾期未完成</div>
          <div className="stat-value" style={{ color: s.overdue ? 'var(--amber)' : 'var(--green-dark)' }}>{s.overdue}<small> 项</small></div>
          <div className="stat-foot">{s.overdue ? '可以顺延到今天或直接删除' : '过去的日子没有欠账，很好'}</div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between wrap mb-2">
          <div>
            <div className="card-title"><CalendarCheck size={17} /> 本周日历</div>
            <div className="card-sub">点一天查看/安排任务；绿点表示全部完成，橙点表示还有未完成</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => { setForm((f: any) => ({ ...f, date: selected })); setShowAdd(true); }}><Plus size={15} /> 添加任务</button>
        </div>
        <div className="plan-week">
          {days.map((ds) => {
            const list = tasksOfDay(ds);
            const done = list.filter((t: any) => t.done).length;
            const isToday = ds === today;
            return (
              <button key={ds} className={`plan-day ${selected === ds ? 'active' : ''} ${isToday ? 'today' : ''}`} onClick={() => setSelected(ds)}>
                <div className="pd-week">{isToday ? '今天' : weekdayLabel(ds)}</div>
                <div className="pd-date">{ds.slice(5)}</div>
                <div className="pd-count">{list.length === 0 ? '—' : `${done}/${list.length}`}</div>
                <div className="pd-dots">
                  {list.length === 0 ? <span className="pd-dot empty" /> : list.slice(0, 5).map((t: any) => <span key={t.id} className={`pd-dot ${t.done ? 'done' : 'todo'}`} />)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card mt-3">
        <div className="row between wrap">
          <div>
            <div className="card-title">{selected === today ? '今天' : `${selected.slice(5)} ${weekdayLabel(selected)}`} 的任务
              <span className="small muted" style={{ fontWeight: 400 }}> · {selectedInfo.done}/{selectedInfo.total} 完成</span>
            </div>
            <div className="card-sub">{selected === today ? '完成一项就勾一项；点「去完成」直达对应学习页面' : '提前安排，或者把没做完的任务顺延到这一天'}</div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {selectedInfo.total > 0 && <div style={{ width: 120 }}><Bar value={selectedInfo.done / selectedInfo.total} color="var(--green)" height={7} /></div>}
          </div>
        </div>

        {selectedTasks.length === 0 ? (
          <Empty title="这一天还没有安排" desc="可以手动添加一个小任务（比如“重做 3 道错题”），或者用上方的模板 / AI 一键生成 7 天计划。">
            <div className="row mt-2" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => { setForm((f: any) => ({ ...f, date: selected })); setShowAdd(true); }}><Plus size={15} /> 添加任务</button>
              <button className="btn btn-soft" onClick={() => setConfirmGen('template')}><Wand2 size={15} /> 一键生成模板</button>
            </div>
          </Empty>
        ) : (
          <div className="plan-list">
            {selectedTasks.map((t: any) => {
              const meta = TYPE_META[t.type] || TYPE_META.custom;
              const Icon = meta.icon;
              const go = taskHref(t);
              return (
                <div key={t.id} className={`plan-task ${t.done ? 'done' : ''}`}>
                  <button className="plan-check" onClick={() => toggleTask(t)} aria-label={t.done ? '标记未完成' : '标记完成'}>
                    {t.done ? <CheckCircle2 size={22} color="var(--green)" /> : <Circle size={22} color="#c9c3b3" />}
                  </button>
                  <div className="plan-task-icon" style={{ background: meta.bg, color: meta.color }}><Icon size={17} /></div>
                  <div className="grow">
                    <div className="plan-task-title">
                      <span className={t.done ? 'plan-done-text' : ''}>{t.title}</span>
                      <span className="badge" style={{ background: meta.bg, color: meta.color }}>{meta.label}</span>
                      {t.priority === 3 && <span className="badge badge-amber">重要</span>}
                      {t.source !== 'manual' && <span className="badge badge-violet">{SOURCE_LABEL[t.source] || t.source}</span>}
                    </div>
                    {t.note && <div className="plan-task-note">{t.note}</div>}
                    <div className="plan-task-meta">
                      <span><Clock3 size={12} style={{ verticalAlign: -2 }} /> {t.minutes} 分钟</span>
                      {t.targetCount > 1 && <span><Target size={12} style={{ verticalAlign: -2 }} /> {t.targetCount} 题</span>}
                      {t.kpName && <span className="plan-kp" onClick={() => nav(`/learn/${t.kpId}`)}><BookOpen size={12} style={{ verticalAlign: -2 }} /> {t.kpName} <ChevronRight size={12} style={{ verticalAlign: -2 }} /></span>}
                      <span className="muted">{PRIORITY_LABEL[t.priority]}</span>
                    </div>
                  </div>
                  <div className="plan-task-actions">
                    {go && !t.done && <button className="btn btn-soft btn-sm" onClick={() => nav(go)}>去完成 <ArrowRight size={13} /></button>}
                    {t.date < today && !t.done && <button className="btn btn-ghost btn-sm" onClick={() => postpone(t, today)}>顺延到今天</button>}
                    <button className="icon-btn" title="删除任务" onClick={() => removeTask(t)}><Trash2 size={15} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="tiny muted mt-3" style={{ textAlign: 'center' }}>
        小提示：计划不是越满越好。每天 3 件能完成的小事，比一张永远做不完的清单更能带来进步。
      </div>

      {/* 添加任务弹窗 */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="添加学习任务" width={560}>
        <div className="field mb-2">
          <label>任务标题</label>
          <input className="input" placeholder="例如：重做 3 道错题 / 背一遍基本不等式" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus />
        </div>
        <div className="grid cols-2" style={{ gap: 12 }}>
          <div className="field">
            <label>日期</label>
            <input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div className="field">
            <label>任务类型</label>
            <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label>关联知识点（可选）</label>
            <select className="input" value={form.kpId} onChange={(e) => setForm({ ...form, kpId: e.target.value })}>
              <option value="">不关联</option>
              {kps.map((k: any) => <option key={k.id} value={k.id}>{k.grade} · {k.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>预计时长（分钟）</label>
            <input className="input" type="number" min={5} max={240} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />
          </div>
          <div className="field">
            <label>目标题数</label>
            <input className="input" type="number" min={1} max={200} value={form.targetCount} onChange={(e) => setForm({ ...form, targetCount: e.target.value })} />
          </div>
          <div className="field">
            <label>优先级</label>
            <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}>
              <option value={3}>重要（先做）</option><option value={2}>常规</option><option value={1}>选做</option>
            </select>
          </div>
        </div>
        <div className="field mt-2">
          <label>备注（可选）</label>
          <input className="input" placeholder="比如：先看通俗教程，再做入门三题" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        <div className="row mt-3" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setShowAdd(false)}><X size={15} /> 取消</button>
          <button className="btn btn-primary" onClick={addTask}><Plus size={15} /> 添加任务</button>
        </div>
      </Modal>

      {/* 生成确认弹窗 */}
      <Modal open={!!confirmGen} onClose={() => setConfirmGen(null)} title={confirmGen === 'ai' ? 'AI 生成 7 天学习计划' : '一键生成 7 天学习模板'} width={480}>
        <div className="small" style={{ lineHeight: 1.85 }}>
          {confirmGen === 'ai'
            ? 'AI 会结合你的预估分、薄弱知识点与推荐学习顺序，为未来 7 天生成每天 3–4 个具体任务（含核心精学、变式闯关、间隔复习等），大约需要 20–40 秒。'
            : '按“先修关系 + 年级顺序”取出接下来 7 个最该学的知识点，每天安排：核心精学 1 个、间隔复习、变式闯关 5 题、每日真题 1 道，最后一天加一套全真模拟。'}
          {(s.rangeTotal > 0) && <div className="lock-note mt-2" style={{ marginTop: 12 }}>未来 7 天已有 {s.rangeTotal} 个任务；继续会<strong>替换之前由模板/AI 生成的任务</strong>，你手动添加的任务不会受影响。</div>}
        </div>
        <div className="row mt-3" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setConfirmGen(null)}>取消</button>
          <button className={`btn ${confirmGen === 'ai' ? 'btn-violet' : 'btn-primary'}`} onClick={() => confirmGen && generate(confirmGen)}>
            {confirmGen === 'ai' ? <><Sparkles size={15} /> 开始生成</> : <><Wand2 size={15} /> 生成模板</>}
          </button>
        </div>
      </Modal>
    </div>
  );
}
