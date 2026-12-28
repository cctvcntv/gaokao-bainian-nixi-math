import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileText, Printer } from 'lucide-react';
import { apiGet } from '../api';
import { Loading, Markdown, SourceBadge, Stars, useToast } from '../components/ui';

function buildMarkdown(d: any): string {
  const lines: string[] = [];
  lines.push(`# 百日逆袭 · 错题本与学情报告`);
  lines.push('');
  lines.push(`- 学生：${d.user.displayName}`);
  lines.push(`- 试卷地区：${d.user.regionLabel}`);
  lines.push(`- 生成时间：${new Date(d.generatedAt).toLocaleString('zh-CN')}`);
  lines.push(`- 预估分：${d.summary.estimated} / 150（${d.summary.scoreLabel}）`);
  lines.push(`- 已掌握知识点：${d.summary.greens} / ${d.summary.totalKps}；累计答题 ${d.summary.totalQuestions} 道；正确率 ${Math.round(d.summary.accuracy * 100)}%；连续学习 ${d.summary.streakDays} 天`);
  lines.push('');
  lines.push(`## 一、学情周报`);
  lines.push(`- 预估分变化：${d.weekly.estimated.before} → ${d.weekly.estimated.current}（${d.weekly.estimated.delta >= 0 ? '+' : ''}${d.weekly.estimated.delta}）`);
  lines.push(`- 近 7 天：做题 ${d.weekly.activity.questions} 道，正确率 ${Math.round(d.weekly.activity.accuracy * 100)}%，专注 ${d.weekly.activity.focusMinutes} 分钟，学习 ${d.weekly.activity.activeDays} 天`);
  lines.push('');
  lines.push('| 得分位 | 上周 | 本周 | 变化 |');
  lines.push('|---|---|---|---|');
  for (const s of d.weekly.slots) lines.push(`| ${s.name} | ${s.before} | ${s.after} | ${s.delta >= 0 ? '+' : ''}${s.delta} |`);
  lines.push('');
  lines.push(`## 二、下周最值得做的三件事`);
  d.weekly.actions.forEach((a: any, i: number) => lines.push(`${i + 1}. **${a.title}**：${a.desc}`));
  lines.push('');
  lines.push(`## 三、错因画像（已标注 ${d.errorProfile.total} 次）`);
  d.errorProfile.tags.filter((t: any) => t.count > 0).forEach((t: any) => lines.push(`- **${t.label}**：${t.count} 次（${t.share}%）—— ${t.hint}`));
  lines.push('');
  lines.push(`## 四、错题本（共 ${d.wrong.length} 题）`);
  d.wrong.forEach((q: any, i: number) => {
    lines.push('');
    lines.push(`### ${i + 1}. ${q.source}（${q.type === 'choice' ? '单选' : q.type === 'multi' ? '多选' : q.type === 'fill' ? '填空' : '解答'} · ${'★'.repeat(q.difficulty || 1)}${q.errorTagLabel ? ` · 错因：${q.errorTagLabel}` : ''}）`);
    lines.push('');
    lines.push(q.stem);
    if (q.options?.length) { lines.push(''); q.options.forEach((o: string, j: number) => lines.push(`${'ABCD'[j]}. ${o}`)); }
    lines.push('');
    lines.push(`- 我的作答：${q.lastAnswer || '（未作答）'}`);
    lines.push(`- 正确答案：${q.answer}`);
    lines.push('');
    lines.push(`**解析：** ${q.explanation || ''}`);
  });
  return lines.join('\n');
}

export default function ExportPage() {
  const [params] = useSearchParams();
  const type = params.get('type') || 'all';
  const toast = useToast();
  const [data, setData] = useState<any>(null);

  useEffect(() => { apiGet('/api/export/notebook').then(setData).catch((e) => toast(e.message)); }, [toast]);
  if (!data) return <div className="card"><Loading text="正在整理错题本与学情报告…" /></div>;

  const downloadMd = () => {
    const md = buildMarkdown(data);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `百日逆袭-错题本与学情报告-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Markdown 已下载，可用任意笔记软件打开', 'success');
  };

  return (
    <div className="export-page">
      <div className="page-head print-hide">
        <div>
          <div className="page-title">导出错题本 / 学习报告</div>
          <div className="page-sub">一键打印为纸质错题本，或在打印对话框选择「另存为 PDF」；也可以下载 Markdown 放进自己的笔记软件。</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> 打印 / 另存为 PDF</button>
          <button className="btn btn-soft" onClick={downloadMd}><Download size={15} /> 下载 Markdown</button>
        </div>
      </div>

      <div className="export-doc">
        <div className="export-title">
          <div className="serif strong" style={{ fontSize: 24 }}><FileText size={22} style={{ verticalAlign: -4 }} /> 百日逆袭 · 错题本与学情报告</div>
          <div className="small muted mt-1">{data.user.displayName} · {data.user.regionLabel} · 生成于 {new Date(data.generatedAt).toLocaleString('zh-CN')}</div>
        </div>

        <div className="export-section">
          <h2>一、学习概览</h2>
          <div className="export-grid">
            <div><span className="muted">预估分</span><div className="strong">{data.summary.estimated} / 150 · {data.summary.scoreLabel}</div></div>
            <div><span className="muted">已掌握知识点</span><div className="strong">{data.summary.greens} / {data.summary.totalKps}</div></div>
            <div><span className="muted">累计答题</span><div className="strong">{data.summary.totalQuestions} 道 · 正确率 {Math.round(data.summary.accuracy * 100)}%</div></div>
            <div><span className="muted">连续学习</span><div className="strong">{data.summary.streakDays} 天</div></div>
          </div>
        </div>

        <div className="export-section">
          <h2>二、学情周报（{data.weekly.range.from} → {data.weekly.range.to}）</h2>
          <div className="small" style={{ marginBottom: 8 }}>
            预估分 {data.weekly.estimated.before} → {data.weekly.estimated.current}（
            <span className="strong" style={{ color: data.weekly.estimated.delta >= 0 ? 'var(--green-dark)' : 'var(--red)' }}>{data.weekly.estimated.delta >= 0 ? '+' : ''}{data.weekly.estimated.delta}</span>）
            · 本周做题 {data.weekly.activity.questions} 道 · 学习 {data.weekly.activity.activeDays} 天 · 专注 {data.weekly.activity.focusMinutes} 分钟
          </div>
          <table className="export-table">
            <thead><tr><th>得分位</th><th>上周</th><th>本周</th><th>变化</th></tr></thead>
            <tbody>
              {data.weekly.slots.map((s: any) => (
                <tr key={s.id}><td>{s.name}</td><td>{s.before}</td><td>{s.after}</td><td style={{ color: s.delta > 0 ? 'var(--green-dark)' : s.delta < 0 ? 'var(--red)' : 'inherit' }}>{s.delta >= 0 ? '+' : ''}{s.delta}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2">
            <div className="strong small">下周最值得做的三件事</div>
            <ol className="export-list">
              {data.weekly.actions.map((a: any, i: number) => <li key={i}><span className="strong">{a.title}</span>：{a.desc}</li>)}
            </ol>
          </div>
        </div>

        {type !== 'review' && (
          <div className="export-section">
            <h2>三、错因画像（已标注 {data.errorProfile.total} 次）</h2>
            {data.errorProfile.tags.filter((t: any) => t.count > 0).length === 0 ? <div className="small muted">暂无错因标注。</div> : (
              <ul className="export-list">
                {data.errorProfile.tags.filter((t: any) => t.count > 0).map((t: any) => (
                  <li key={t.id}><span className="strong">{t.label}</span>：{t.count} 次（{t.share}%）—— {t.hint}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="export-section">
          <h2>错题本（共 {data.wrong.length} 题）</h2>
          {data.wrong.length === 0 ? <div className="small muted">当前没有错题，继续保持！</div> : data.wrong.map((q: any, i: number) => (
            <div key={q.id} className="export-q">
              <div className="export-q-head">
                <span className="strong">{i + 1}. {q.source}</span>
                <span className="row" style={{ gap: 6 }}>
                  <SourceBadge sourceType={q.sourceType} />
                  <Stars n={q.difficulty} size={12} />
                  {q.errorTagLabel && <span className="badge badge-amber">错因：{q.errorTagLabel}</span>}
                </span>
              </div>
              <div className="mt-1"><Markdown>{q.stem}</Markdown></div>
              {q.options?.length > 0 && <div className="small mt-1">{q.options.map((o: string, j: number) => <div key={j}><span className="strong">{'ABCD'[j]}.</span> <Markdown>{o}</Markdown></div>)}</div>}
              <div className="small mt-2"><span className="strong">我的作答：</span>{q.lastAnswer || '（未作答）'}</div>
              <div className="small"><span className="strong">正确答案：</span><Markdown>{String(q.answer)}</Markdown></div>
              <div className="small mt-1"><span className="strong">解析：</span><Markdown>{q.explanation || ''}</Markdown></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
