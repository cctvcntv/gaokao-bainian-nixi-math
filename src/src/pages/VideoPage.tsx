import { useEffect, useRef, useState } from 'react';
import { Upload, Video, Sparkles, Trash2, Save, FileText, Play, Info, Loader2, BookOpen, Clock3 } from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut } from '../api';
import { Empty, Loading, Markdown, useToast } from '../components/ui';

export default function VideoPage() {
  const toast = useToast();
  const [videos, setVideos] = useState<any[]>([]);
  const [kps, setKps] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [title, setTitle] = useState('');
  const [kpId, setKpId] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [subFile, setSubFile] = useState<File | null>(null);
  const [transcript, setTranscript] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [openEx, setOpenEx] = useState<Record<number, boolean>>({});
  const videoInput = useRef<HTMLInputElement>(null);
  const subInput = useRef<HTMLInputElement>(null);

  const loadList = () => apiGet('/api/videos').then(setVideos).catch(() => {});
  useEffect(() => {
    loadList();
    apiGet('/api/kg').then((d) => setKps(d.kps)).catch(() => {});
  }, []);

  const open = async (id: number) => {
    setSelectedId(id); setDetail(null); setLoadingDetail(true); setOpenEx({});
    try {
      const d = await apiGet(`/api/videos/${id}`);
      setDetail(d); setTranscriptDraft(d.transcript || '');
    } catch (e: any) { toast(e.message); }
    setLoadingDetail(false);
  };

  const uploadVideo = async () => {
    if (!videoFile && !transcript.trim() && !subFile) { toast('请选择视频文件，或提供字幕/文字稿'); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      if (videoFile) fd.append('video', videoFile);
      if (subFile) fd.append('subtitle', subFile);
      fd.append('title', title || videoFile?.name || '未命名课程');
      fd.append('kpId', kpId);
      fd.append('transcript', transcript);
      const r = await fetch('/api/videos', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '上传失败');
      toast('上传成功，可开始生成教材教案', 'success');
      setTitle(''); setKpId(''); setVideoFile(null); setSubFile(null); setTranscript(''); setTranscriptDraft(j.transcript || '');
      if (videoInput.current) videoInput.current.value = '';
      if (subInput.current) subInput.current.value = '';
      await loadList();
      open(j.id);
    } catch (e: any) { toast(e.message); }
    setUploading(false);
  };

  const saveTranscript = async () => {
    if (!detail) return;
    setSavingTranscript(true);
    try {
      await apiPut(`/api/videos/${detail.id}/transcript`, { transcript: transcriptDraft });
      toast('文字稿已保存', 'success');
      setDetail({ ...detail, transcript: transcriptDraft, status: transcriptDraft.trim() ? 'transcribed' : 'uploaded' });
      loadList();
    } catch (e: any) { toast(e.message); }
    setSavingTranscript(false);
  };

  const analyze = async () => {
    if (!detail) return;
    if ((detail.transcript || '').trim().length < 30) { toast('文字稿太短：请先补充字幕或粘贴视频文字稿'); return; }
    setAnalyzing(true);
    try {
      const a = await apiPost('/api/ai/video-analyze', { videoId: detail.id });
      setDetail({ ...detail, analysis: a, status: 'analyzed' });
      toast('教材与教案已生成', 'success');
      loadList();
    } catch (e: any) { toast(e.message); }
    setAnalyzing(false);
  };

  const remove = async (id: number) => {
    if (!window.confirm('删除这个视频及其分析结果？')) return;
    try {
      await apiDelete(`/api/videos/${id}`);
      if (selectedId === id) { setSelectedId(null); setDetail(null); }
      loadList();
    } catch (e: any) { toast(e.message); }
  };

  const a = detail?.analysis;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="page-title">视频转教材</div>
          <div className="page-sub">上传教学视频 + 字幕/文字稿，AI 从中提取学习内容，生成教材讲义、分环节教案（含设计意图）和分层练习，直接用于学习闭环。</div>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><Upload size={17} /> 上传教学视频</div>
        <div className="card-sub mb-3">视频保存在本地 <span className="kbd">data/uploads</span>，不上传第三方。若视频没有字幕文件，可在下方粘贴文字稿（或使用剪映/飞书妙记等导出字幕后上传 .srt / .vtt / .txt）。</div>
        <div className="grid cols-2">
          <div className="field">
            <label>课程标题</label>
            <input className="input" placeholder="例如：圆锥曲线定值问题的通法" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>关联知识点（可选）</label>
            <select className="input" value={kpId} onChange={(e) => setKpId(e.target.value)}>
              <option value="">不指定（由 AI 从文字稿中判断）</option>
              {kps.map((k: any) => <option key={k.id} value={k.id}>{k.grade} · {k.module} · {k.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>教学视频（mp4 / mov / webm 等，最大 800MB）</label>
            <div className="dropzone row" style={{ cursor: 'pointer' }} onClick={() => videoInput.current?.click()}>
              <Video size={20} color="var(--green)" />
              <div className="grow small">{videoFile ? <span className="strong">{videoFile.name}</span> : <span className="muted">点击选择视频文件，或把文件拖到这里</span>}</div>
              <input ref={videoInput} type="file" accept="video/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0] || null; setVideoFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '')); }} />
            </div>
          </div>
          <div className="field">
            <label>字幕文件（.srt / .vtt / .txt，可选）</label>
            <div className="dropzone row" style={{ cursor: 'pointer' }} onClick={() => subInput.current?.click()}>
              <FileText size={20} color="var(--green)" />
              <div className="grow small">{subFile ? <span className="strong">{subFile.name}</span> : <span className="muted">点击选择字幕文件，自动提取纯文本</span>}</div>
              <input ref={subInput} type="file" accept=".srt,.vtt,.txt" style={{ display: 'none' }} onChange={(e) => setSubFile(e.target.files?.[0] || null)} />
            </div>
          </div>
        </div>
        <div className="field mt-2">
          <label>视频文字稿（可选；没有字幕时粘贴到这里）</label>
          <textarea className="input" rows={3} placeholder="把老师讲课的文字稿粘贴到这里。AI 将从中提炼知识点、例题、方法与练习，而不是凭空编造。" value={transcript} onChange={(e) => setTranscript(e.target.value)} />
        </div>
        <div className="row between mt-3 wrap">
          <div className="tiny muted"><Info size={13} style={{ verticalAlign: -2 }} /> 当前版本不内置语音识别：无字幕的视频请先补充文字稿；分析完成后可一键生成教材与教案。</div>
          <button className="btn btn-primary" onClick={uploadVideo} disabled={uploading}>
            <Upload size={15} /> {uploading ? '正在上传…' : '上传并进入分析'}
          </button>
        </div>
      </div>

      <div className="grid mt-4" style={{ gridTemplateColumns: selectedId ? 'minmax(240px, 320px) 1fr' : '1fr', gap: 16, alignItems: 'start' }}>
        <div>
          <div className="card-title mb-2"><Video size={17} /> 我的视频课程 <span className="small muted" style={{ fontWeight: 400 }}>（{videos.length}）</span></div>
          {videos.length === 0 ? (
            <div className="card"><Empty title="还没有视频课程" desc="上传第一个教学视频后，它会出现在这里。" /></div>
          ) : (
            <div className="link-list">
              {videos.map((v: any) => (
                <div key={v.id} className={`video-item ${selectedId === v.id ? 'active' : ''}`} onClick={() => open(v.id)}>
                  <div className="lr-icon" style={{ width: 36, height: 36, borderRadius: 11, display: 'grid', placeItems: 'center', background: 'var(--green-soft)', color: 'var(--green)', flex: 'none' }}><Play size={16} /></div>
                  <div className="grow">
                    <div className="strong" style={{ fontSize: 14 }}>{v.title}</div>
                    <div className="tiny muted">{v.status === 'analyzed' ? '已生成教材教案' : v.transcriptLen > 30 ? '已有文字稿 · 待生成' : '待补充文字稿'} · {new Date(v.createdAt).toLocaleDateString('zh-CN')}</div>
                  </div>
                  <button className="icon-btn" onClick={(e) => { e.stopPropagation(); remove(v.id); }}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {selectedId && (
          <div className="card">
            {loadingDetail || !detail ? <Loading text="正在读取课程…" /> : (
              <>
                <div className="row between wrap">
                  <div>
                    <div className="card-title"><BookOpen size={17} /> {detail.title}</div>
                    <div className="card-sub">{detail.kpId ? `关联知识点：${kps.find((k) => k.id === detail.kpId)?.name || detail.kpId}` : '未指定知识点'} · 上传于 {new Date(detail.createdAt).toLocaleString('zh-CN')}</div>
                  </div>
                  <span className={`badge ${detail.status === 'analyzed' ? 'badge-green' : detail.transcript ? 'badge-amber' : ''}`}>{detail.status === 'analyzed' ? '已生成教材教案' : detail.transcript ? '已有文字稿' : '待补充文字稿'}</span>
                </div>

                {detail.url && <video className="video-player mt-3" controls src={detail.url} />}

                <div className="mt-3">
                  <div className="row between">
                    <span className="strong small">视频文字稿（{detail.transcript?.length || 0} 字）</span>
                    <button className="btn btn-ghost btn-sm" onClick={saveTranscript} disabled={savingTranscript}><Save size={13} /> {savingTranscript ? '保存中…' : '保存文字稿'}</button>
                  </div>
                  <textarea className="input mt-1" rows={5} placeholder="粘贴或修改视频文字稿，AI 将据此提炼教材内容…" value={transcriptDraft} onChange={(e) => setTranscriptDraft(e.target.value)} />
                </div>

                <div className="row between mt-3 wrap">
                  <div className="tiny muted">生成内容：教材要点 · 教案（分环节、时长、设计意图）· 例题 · 分层练习 · 板书提纲</div>
                  <button className="btn btn-primary" onClick={analyze} disabled={analyzing}>
                    <Sparkles size={15} /> {analyzing ? 'AI 正在研读文字稿并编写教材教案…' : a ? '重新生成教材与教案' : '生成教材与教案'}
                  </button>
                </div>

                {analyzing && <div className="loading"><Loader2 size={16} className="spin" /> 通常需要 20–60 秒，请稍候…</div>}

                {a && (
                  <div className="mt-4">
                    <div className="sep" />
                    <div className="serif strong" style={{ fontSize: 19 }}>{a.title || detail.title}</div>
                    {a.summary && <div className="mt-1"><Markdown>{a.summary}</Markdown></div>}
                    {Array.isArray(a.objectives) && a.objectives.length > 0 && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 学习目标</div>
                        {a.objectives.map((o: string, i: number) => <div key={i} className="objective-item"><span className="badge badge-green">{i + 1}</span><Markdown className="grow">{o}</Markdown></div>)}
                      </div>
                    )}
                    {Array.isArray(a.keyPoints) && a.keyPoints.length > 0 && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 教材要点</div>
                        {a.keyPoints.map((k: any, i: number) => (
                          <div key={i} className="concept-card">
                            <div className="concept-title">{k.title}</div>
                            <Markdown>{k.content}</Markdown>
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(a.lessonPlan) && a.lessonPlan.length > 0 && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 教案设计 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 环节 / 时长 / 设计意图</span></div>
                        <div style={{ overflowX: 'auto' }}>
                          <table className="lesson-plan-table">
                            <thead><tr><th>环节</th><th>时长</th><th>教学内容与活动</th><th>设计意图</th></tr></thead>
                            <tbody>
                              {a.lessonPlan.map((p: any, i: number) => (
                                <tr key={i}>
                                  <td className="strong">{p.stage}</td>
                                  <td><Clock3 size={12} style={{ verticalAlign: -2 }} /> {p.minutes} 分钟</td>
                                  <td><Markdown>{p.content}</Markdown></td>
                                  <td className="muted">{p.intent}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    {Array.isArray(a.examples) && a.examples.length > 0 && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 课堂例题</div>
                        {a.examples.map((ex: any, i: number) => (
                          <div key={i} className="example-card">
                            <div className="example-head"><span className="badge badge-amber">例题 {i + 1}</span><div className="mt-1"><Markdown>{ex.problem}</Markdown></div></div>
                            <div className="example-body">
                              <button className="btn btn-soft btn-sm mt-1" onClick={() => setOpenEx((s) => ({ ...s, [i]: !s[i] }))}>{openEx[i] ? '收起解答' : '查看解答'}</button>
                              {openEx[i] && <div className="example-solution"><Markdown>{ex.solution}</Markdown></div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(a.exercises) && a.exercises.length > 0 && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 配套练习 <span className="small muted" style={{ fontFamily: 'var(--font)', fontWeight: 400 }}>· 难度递进，标题写明出处「视频配套·AI 生成」</span></div>
                        {a.exercises.map((ex: any, i: number) => (
                          <div key={i} className="check-q">
                            <div className="row between" style={{ marginBottom: 6 }}>
                              <span className="badge badge-violet">练习 {i + 1} · {'★'.repeat(Number(ex.difficulty) || 2)}</span>
                              <span className="tiny muted">出处：视频配套练习（AI 根据《{detail.title}》生成）</span>
                            </div>
                            <Markdown>{ex.stem}</Markdown>
                            {Array.isArray(ex.options) && ex.options.length > 0 && (
                              <div className="mt-1">
                                {ex.options.map((o: string, j: number) => <div key={j} className="small" style={{ margin: '3px 0' }}><span className="strong">{'ABCD'[j]}.</span> <Markdown>{o}</Markdown></div>)}
                              </div>
                            )}
                            <details className="mt-2">
                              <summary className="small strong" style={{ cursor: 'pointer', color: 'var(--green-dark)' }}>查看答案与解析</summary>
                              <div className="fb-answer mt-2"><span className="strong">答案：</span><Markdown>{String(ex.answer)}</Markdown></div>
                              <Markdown>{ex.explanation}</Markdown>
                            </details>
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(a.homework) && a.homework.length > 0 && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 分层作业建议</div>
                        {a.homework.map((h: string, i: number) => <div key={i} className="objective-item"><span className="badge">{i + 1}</span><Markdown className="grow">{h}</Markdown></div>)}
                      </div>
                    )}
                    {a.mindMap && (
                      <div className="mt-3">
                        <div className="lesson-section-title"><span className="bar-mark" /> 板书 / 思维导图提纲</div>
                        <pre className="card card-soft" style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font)', fontSize: 13.5, margin: 0 }}>{a.mindMap}</pre>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
