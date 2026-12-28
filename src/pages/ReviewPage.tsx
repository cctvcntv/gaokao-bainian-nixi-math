import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw, Clock3, CalendarClock, ArrowRight, Brain, CheckCircle2 } from 'lucide-react';
import { apiGet } from '../api';
import { Empty, Loading, Markdown, SourceBadge, Stars } from '../components/ui';

function fmtDue(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  if (diff <= 0) return '现在到期';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `${mins} 分钟后`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} 小时后`;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export default function ReviewPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);

  useEffect(() => { apiGet('/api/review').then(setData).catch(() => {}); }, []);

  if (!data) return <div className="card"><Loading /></div>;
  const { due, upcoming, totalWrong } = data;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">错题本</div>
          <div className="page-sub">错题不是“看过答案”就算会了。系统按 1天 → 3天 → 7天 → 15天 的间隔安排复测，连续答对后才逐渐拉长间隔。</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-ghost" onClick={() => nav('/export?type=review')}>打印 / 导出错题本</button>
          <button className="btn btn-primary" onClick={() => nav('/quiz?mode=review')} disabled={due.length === 0}>
            <RotateCcw size={16} /> 开始复习（{due.length}）
          </button>
        </div>
      </div>

      <div className="stat-strip" style={{ marginTop: 0 }}>
        <div className="stat-card">
          <div className="stat-label"><Clock3 size={13} /> 现在到期</div>
          <div className="stat-value" style={{ color: due.length ? 'var(--amber)' : 'var(--green-dark)' }}>{due.length}<small>题</small></div>
          <div className="stat-foot">{due.length ? '优先清掉，记忆留存率最高' : '今天已清空'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Brain size={13} /> 错题总量</div>
          <div className="stat-value">{totalWrong}<small>题</small></div>
          <div className="stat-foot">做错自动收录，答对后进入更长间隔</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><CalendarClock size={13} /> 下次到期</div>
          <div className="stat-value" style={{ fontSize: 20 }}>{upcoming.length ? fmtDue(upcoming[0].dueAt) : '—'}</div>
          <div className="stat-foot">{upcoming.length ? `${upcoming.length} 题排队中` : '暂无后续安排'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><CheckCircle2 size={13} /> 复习策略</div>
          <div className="stat-value" style={{ fontSize: 18 }}>先错题，后新题</div>
          <div className="stat-foot">每次答对都让下次间隔更长</div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="card-title"><Clock3 size={17} /> 现在到期（{due.length}）</div>
        {due.length === 0 ? (
          <Empty title="目前没有到期的错题" desc="可以随机闯关保持手感，或者去学习地图推进下一个知识点。">
            <button className="btn btn-soft mt-2" onClick={() => nav('/quiz?mode=practice')}>随机闯关 5 题 <ArrowRight size={15} /></button>
          </Empty>
        ) : (
          <div className="q-list mt-2">
            {due.map((q: any) => (
              <div key={q.id} className="q-card" onClick={() => nav(`/question/${q.id}`)}>
                <div className="q-card-top">
                  <SourceBadge sourceType={q.sourceType} />
                  <span className="badge badge-amber">错 {q.wrongCount} 次</span>
                  <Stars n={q.difficulty} />
                  <span className="q-mark" style={{ color: 'var(--amber)' }}>已到期</span>
                </div>
                <div className="q-card-stem"><Markdown>{q.stem}</Markdown></div>
                <div className="q-card-foot"><span className="source">{q.source}</span></div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card mt-3">
        <div className="card-title"><CalendarClock size={17} /> 后续复习安排（{upcoming.length}）</div>
        <div className="card-sub mb-2">这些题目会在到期后自动出现在“今日计划 · 间隔复习”里，也可以提前点开重做。</div>
        {upcoming.length === 0 ? (
          <div className="muted small">暂无排期。</div>
        ) : (
          <div className="q-list">
            {upcoming.map((q: any) => (
              <div key={q.id} className="q-card" onClick={() => nav(`/question/${q.id}`)} style={{ padding: '12px 16px' }}>
                <div className="q-card-top" style={{ marginBottom: 3 }}>
                  <SourceBadge sourceType={q.sourceType} />
                  <span className="badge">已连续答对 {q.lastResult === 1 ? '✓' : '0'} · 间隔 {q.intervalDays} 天</span>
                  <span className="q-mark" style={{ color: 'var(--muted)' }}>{fmtDue(q.dueAt)}</span>
                </div>
                <div className="q-card-stem"><Markdown>{q.stem}</Markdown></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
