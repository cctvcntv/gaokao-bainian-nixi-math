import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Share2, X } from 'lucide-react';
import { useToast } from './ui';

interface Props {
  open: boolean;
  onClose: () => void;
  data: {
    userName: string; regionLabel: string; examDate: string; daysLeft: number;
    estimated: number; scoreLabel: string; level: number; xp: number; streakDays: number;
    todayXp: number; todayQuestions: number; greens: number; totalKps: number; accuracy: number;
    weakName?: string; weakP?: number;
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export default function TodayPoster({ open, onClose, data }: Props) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dataUrl, setDataUrl] = useState('');
  const [text, setText] = useState('');

  useEffect(() => {
    if (!open) return;
    const W = 720, H = 960;
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = 2;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    // 背景：暖米色 + 底部墨绿渐变
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f6f1e4'); bg.addColorStop(0.55, '#eef4ec'); bg.addColorStop(1, '#2f6f55');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // 顶部装饰圆
    ctx.globalAlpha = 0.12; ctx.fillStyle = '#2f6f55';
    ctx.beginPath(); ctx.arc(650, 70, 190, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(50, 250, 120, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;

    // 品牌
    ctx.fillStyle = '#2f6f55';
    roundRect(ctx, 48, 46, 62, 62, 18); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 38px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('π', 79, 79);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#24332b'; ctx.font = 'bold 32px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('百日逆袭 · 高考数学', 126, 78);
    ctx.fillStyle = '#6b7a71'; ctx.font = '20px "Microsoft YaHei", sans-serif';
    ctx.fillText(`${data.regionLabel} · 今日战报`, 126, 108);

    const today = new Date();
    const dateText = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
    ctx.textAlign = 'right'; ctx.fillStyle = '#6b7a71'; ctx.font = '20px "Microsoft YaHei", sans-serif';
    ctx.fillText(dateText, 672, 74); ctx.fillStyle = '#2f6f55'; ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillText(`距高考 ${data.daysLeft} 天`, 672, 104); ctx.textAlign = 'left';

    // 主卡：预估分
    ctx.fillStyle = '#ffffff'; roundRect(ctx, 48, 150, 624, 292, 28); ctx.fill();
    ctx.fillStyle = '#6b7a71'; ctx.font = '22px "Microsoft YaHei", sans-serif';
    ctx.fillText(`${data.userName} 的当前预估分`, 84, 196);
    ctx.fillStyle = '#24332b'; ctx.font = 'bold 128px Georgia, "Times New Roman", serif';
    ctx.fillText(String(data.estimated), 82, 330);
    const numW = ctx.measureText(String(data.estimated)).width;
    ctx.fillStyle = '#87958c'; ctx.font = '30px "Microsoft YaHei", sans-serif';
    ctx.fillText('/ 150', 82 + numW + 14, 326);
    ctx.fillStyle = '#2f6f55'; roundRect(ctx, 84, 362, 230, 46, 23); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.fillText(data.scoreLabel, 199, 392);
    ctx.textAlign = 'left'; ctx.fillStyle = '#6b7a71'; ctx.font = '20px "Microsoft YaHei", sans-serif';
    ctx.fillText(`目标 ${data.regionLabel} · 每天一点点`, 340, 392);

    // 数据格子
    const cells = [
      { label: '今日经验', value: `+${data.todayXp}`, unit: 'XP' },
      { label: '今日做题', value: String(data.todayQuestions), unit: '题' },
      { label: '连续学习', value: String(data.streakDays), unit: '天' },
      { label: '已掌握', value: `${data.greens}/${data.totalKps}`, unit: '知识点' },
    ];
    cells.forEach((c, i) => {
      const x = 48 + (i % 2) * 322, y = 472 + Math.floor(i / 2) * 134;
      ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(ctx, x, y, 302, 114, 22); ctx.fill();
      ctx.fillStyle = '#7b8a80'; ctx.font = '20px "Microsoft YaHei", sans-serif'; ctx.fillText(c.label, x + 26, y + 40);
      ctx.fillStyle = '#24332b'; ctx.font = 'bold 46px Georgia, "Microsoft YaHei", serif';
      const vw = ctx.measureText(c.value).width;
      ctx.fillText(c.value, x + 26, y + 92);
      ctx.fillStyle = '#87958c'; ctx.font = '19px "Microsoft YaHei", sans-serif';
      ctx.fillText(c.unit, x + 34 + vw, y + 92);
    });

    // 薄弱点 + 鼓励
    ctx.fillStyle = 'rgba(255,255,255,.16)'; roundRect(ctx, 48, 758, 624, 96, 22); ctx.fill();
    ctx.fillStyle = '#eaf6ee'; ctx.font = '21px "Microsoft YaHei", sans-serif';
    const weak = data.weakName ? `下一步主攻：${data.weakName}` : '完成第一组练习，即可生成你的薄弱点画像';
    ctx.fillText(weak.length > 26 ? `${weak.slice(0, 26)}…` : weak, 76, 796);
    ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.font = '18px "Microsoft YaHei", sans-serif';
    ctx.fillText(`Lv.${data.level} · 累计 ${data.xp} XP · 正确率 ${Math.round(data.accuracy * 100)}% · 把今天的每一环，都变成得分`, 76, 830);

    ctx.fillStyle = 'rgba(255,255,255,.86)'; ctx.font = '19px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('百日逆袭 · 本机高考数学学习系统', 360, 918);
    ctx.textAlign = 'left';

    const url = cv.toDataURL('image/png');
    setDataUrl(url);
    const lines = [
      `【百日逆袭 · 今日战报】${dateText}`,
      `${data.regionLabel} · 距高考 ${data.daysLeft} 天`,
      `当前预估分：${data.estimated}/150（${data.scoreLabel}）`,
      `今日 +${data.todayXp} XP · 做题 ${data.todayQuestions} 道 · 连续学习 ${data.streakDays} 天`,
      `已掌握 ${data.greens}/${data.totalKps} 个知识点 · Lv.${data.level}`,
      data.weakName ? `下一步主攻：${data.weakName}` : '',
      '#高考数学 #百日逆袭',
    ].filter(Boolean);
    setText(lines.join('\n'));
  }, [open, data]);

  if (!open) return null;
  const download = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl; a.download = `百日逆袭-今日战报-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('战报图片已保存到下载目录', 'success');
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast('战报文案已复制，可直接粘贴分享', 'success'); } catch { toast('复制失败，请手动选择文案复制'); }
  };
  const share = async () => {
    try {
      if ((navigator as any).share) await (navigator as any).share({ title: '百日逆袭 · 今日战报', text });
      else await copy();
    } catch { /* 用户取消分享 */ }
  };
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal poster-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-title">今日战报 · 分享图</div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>
        <div className="modal-body">
          <canvas ref={canvasRef} style={{ display: 'none' }} />
          {dataUrl && <img src={dataUrl} alt="今日战报" className="poster-img" />}
          <div className="row mt-3 wrap" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={download}><Download size={15} /> 下载 PNG</button>
            <button className="btn btn-soft" onClick={copy}><Copy size={15} /> 复制文案</button>
            {(navigator as any).share && <button className="btn btn-ghost" onClick={share}><Share2 size={15} /> 分享…</button>}
          </div>
          <div className="tiny muted mt-2" style={{ textAlign: 'center' }}>图片在本机浏览器生成，不会上传到任何服务器。</div>
        </div>
      </div>
    </div>
  );
}
