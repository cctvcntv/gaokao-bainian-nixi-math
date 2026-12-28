// 为 49 个知识点生成生动、数学准确的 SVG 示意图 → data/diagrams/{kpId}.svg + manifest.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'diagrams');
fs.mkdirSync(OUT, { recursive: true });

const W = 720, H = 400;
const P = {
  ink: '#24332B', sub: '#5F7067', line: '#DAD3C1', grid: '#EBE6D9', paper: '#FFFDF8', white: '#FFFFFF',
  blue: '#3F7FB5', blueD: '#2B5C86', blueL: '#E4EFF9', coral: '#E0705A', coralL: '#FBE7E1',
  amber: '#D4932A', amberD: '#9A6A18', amberL: '#FBF0D7', green: '#3E9B6D', greenD: '#2A6C4B', greenL: '#DFF1E8',
  violet: '#7462D0', violetD: '#5444A6', violetL: '#ECE8FB', pink: '#F3C7CF',
};
const FONT = `'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tw = (s, size = 15) => { let w = 0; for (const ch of String(s)) w += /[\u2E80-\uFFFD]/.test(ch) ? size : size * 0.56; return w; };
function t(x, y, s, o = {}) {
  const { size = 15, fill = P.ink, anchor = 'start', weight = 500, opacity = 1, italic = false } = o;
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" opacity="${opacity}"${italic ? ' font-style="italic"' : ''}>${esc(s)}</text>`;
}
function r(x, y, w, h, o = {}) {
  const { fill = P.white, rx = 14, stroke = '', sw = 1.6, dash = '', opacity = 1 } = o;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''} opacity="${opacity}"/>`;
}
function c(cx, cy, rr, o = {}) {
  const { fill = 'none', stroke = '', sw = 2, dash = '', opacity = 1 } = o;
  return `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''} opacity="${opacity}"/>`;
}
function arrowHead(x1, y1, x2, y2, color, size = 9) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = (ang) => `${(x2 - size * Math.cos(a + ang)).toFixed(1)},${(y2 - size * Math.sin(a + ang)).toFixed(1)}`;
  return `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${p(0.42)} ${p(-0.42)}" fill="${color}"/>`;
}
function ln(x1, y1, x2, y2, o = {}) {
  const { stroke = P.ink, sw = 2.2, dash = '', head = false, opacity = 1, headSize = 9 } = o;
  let out = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''} opacity="${opacity}"/>`;
  if (head) out += arrowHead(x1, y1, x2, y2, stroke, headSize);
  return out;
}
const arrow = (x1, y1, x2, y2, o = {}) => ln(x1, y1, x2, y2, { ...o, head: true });
function poly(points, o = {}) {
  const { fill = 'none', stroke = '', sw = 2, dash = '', opacity = 1, strokeLinejoin = 'round' } = o;
  return `<polygon points="${points.map((p) => p.join(',')).join(' ')}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="${strokeLinejoin}"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''} opacity="${opacity}"/>`;
}
function pathEl(d, o = {}) {
  const { fill = 'none', stroke = P.ink, sw = 2.4, dash = '', opacity = 1, clip = false } = o;
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''} opacity="${opacity}"${clip ? ' clip-path="url(#plotclip)"' : ''}/>`;
}
const dot = (x, y, rr = 5, fill = P.coral, stroke = '#fff', sw = 2) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
function pill(x, y, text, o = {}) {
  const { bg = P.blue, fg = '#fff', size = 13.5, pad = 11, h = 30, weight = 650, border = '', opacity = 1 } = o;
  const w = Math.round(tw(text, size) + pad * 2);
  const svg = `<g opacity="${opacity}">${r(x, y, w, h, { fill: bg, rx: h / 2, stroke: border, sw: 1.5 })}${t(x + w / 2, y + h / 2 + size * 0.36, text, { size, fill: fg, anchor: 'middle', weight })}</g>`;
  // 既可当字符串拼接（s += pill(...)），也可取 .svg / .w
  const obj = { w, svg };
  obj.toString = () => svg;
  return obj;
}
function pillC(cx, y, text, o = {}) { const w = Math.round(tw(text, o.size || 13.5) + (o.pad ?? 11) * 2); return pill(cx - w / 2, y, text, o).svg; }
function numBadge(x, y, n, bg = P.coral) {
  return c(x, y, 11, { fill: bg, stroke: '#fff', sw: 2 }) + t(x, y + 4.5, String(n), { size: 12.5, fill: '#fff', anchor: 'middle', weight: 700 });
}

function wrap(title, inner, accent) {
  const pw = Math.round(tw(title, 16) + 32);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)} 示意图">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFDF8"/><stop offset="1" stop-color="#F1F7F3"/></linearGradient>
  <clipPath id="plotclip"><rect x="24" y="58" width="672" height="330" rx="16"/></clipPath>
</defs>
<rect width="${W}" height="${H}" rx="24" fill="url(#bg)"/>
<circle cx="668" cy="18" r="92" fill="${P.greenL}" opacity=".65"/>
<circle cx="26" cy="398" r="78" fill="${P.blueL}" opacity=".7"/>
<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="23.25" fill="none" stroke="${P.line}" stroke-width="1.5"/>
${r(26, 18, pw, 34, { fill: accent, rx: 17 })}
${t(42, 40.5, title, { size: 16, fill: '#fff', weight: 700 })}
${t(694, 40, '数学图解', { size: 12, fill: P.sub, anchor: 'end', opacity: 0.65 })}
${inner}
</svg>`;
}

// 直角坐标系：box = {l, r, b, t}；xr / yr 为数据范围
function coord(box, xr, yr, o = {}) {
  const { l = 100, r = 640, b = 330, t: top = 84 } = box;
  const [xa, xb] = xr; const [ya, yb] = yr;
  const sx = (x) => l + ((x - xa) / (xb - xa)) * (r - l);
  const sy = (y) => b - ((y - ya) / (yb - ya)) * (b - top);
  const ay = sy(Math.min(Math.max(0, ya), yb)); // x 轴所在 y 像素
  const ax = sx(Math.min(Math.max(0, xa), xb)); // y 轴所在 x 像素
  let s = '';
  if (o.grid) {
    for (let gx = Math.ceil(xa); gx <= xb; gx++) { if (gx === 0) continue; s += ln(sx(gx), top, sx(gx), b, { stroke: P.grid, sw: 1, dash: '3 5' }); }
    for (let gy = Math.ceil(ya); gy <= yb; gy++) { if (gy === 0) continue; s += ln(l, sy(gy), r, sy(gy), { stroke: P.grid, sw: 1, dash: '3 5' }); }
  }
  s += arrow(l - 4, ay, r + 10, ay, { stroke: P.sub, sw: 1.8, headSize: 8 });
  s += arrow(ax, b + 6, ax, top - 8, { stroke: P.sub, sw: 1.8, headSize: 8 });
  s += t(r + 14, ay + 5, o.xLabel || 'x', { size: 14, fill: P.sub, italic: true });
  s += t(ax + 7, top - 10, o.yLabel || 'y', { size: 14, fill: P.sub, italic: true });
  s += t(ax - 10, ay + 18, 'O', { size: 13, fill: P.sub });
  const pathOf = (fn, a = xa, bb = xb, steps = 170) => {
    let d = ''; let pen = false;
    for (let i = 0; i <= steps; i++) {
      const x = a + ((bb - a) * i) / steps; const y = fn(x);
      if (!isFinite(y) || y < ya - 1 || y > yb + 1) { pen = false; continue; }
      d += (pen ? ' L' : ' M') + sx(x).toFixed(1) + ',' + sy(Math.min(yb, Math.max(ya, y))).toFixed(1); pen = true;
    }
    return d;
  };
  return { sx, sy, ax, ay, pathOf, axes: s, l, r, b, t: top };
}
function tickLabel(x, y, text, o = {}) { return t(x, y, text, { size: 12.5, fill: P.sub, anchor: 'middle', ...o }); }
function check(x, y, color = P.green, size = 14) {
  return `<path d="M${x},${y} l${size * 0.35},${size * 0.38} l${size * 0.62},${-size * 0.72}" fill="none" stroke="${color}" stroke-width="${size * 0.22}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

const DEFS = new Map();
function put(id, accent, caption, inner) {
  DEFS.set(id, { accent, caption, svg: wrap(caption.title, inner, accent) });
}
const T = (caption, accent = P.blue) => ({ caption, accent }); // 占位（不使用）

// ======================= 1. 高一 =======================
put('kp-set', P.blue, { title: '集合的概念与运算', caption: '两个圈重叠的部分就是 A∩B，两个圈合起来就是 A∪B' },
  r(44, 82, 632, 282, { fill: '#FFFFFF', rx: 20, stroke: P.line })
  + `<g opacity=".9">` + c(285, 222, 104, { fill: P.blueL, stroke: P.blue, sw: 3, opacity: 0.82 }) + c(425, 222, 104, { fill: P.amberL, stroke: P.amber, sw: 3, opacity: 0.82 }) + `</g>`
  + t(190, 132, '集合 A', { size: 18, fill: P.blueD, weight: 700, anchor: 'middle' })
  + t(520, 132, '集合 B', { size: 18, fill: P.amberD, weight: 700, anchor: 'middle' })
  + t(225, 232, '-1', { size: 21, fill: P.blueD, weight: 700, anchor: 'middle' })
  + t(352, 200, '0', { size: 21, fill: P.ink, weight: 700, anchor: 'middle' })
  + t(352, 250, '1、2', { size: 20, fill: P.ink, weight: 700, anchor: 'middle' })
  + t(495, 232, '3', { size: 21, fill: P.amberD, weight: 700, anchor: 'middle' })
  + pillC(352, 322, 'A ∩ B = {0, 1, 2}（公共部分）', { bg: P.green, size: 13.5 })
  + pillC(580, 86, 'A ∪ B = {-1, 0, 1, 2, 3}', { bg: P.blue, size: 12.5 })
  + t(90, 100, 'A = {-1, 0, 1, 2}    B = {0, 1, 2, 3}', { size: 13, fill: P.sub })
);

put('kp-logic', P.green, { title: '充分条件与必要条件', caption: '小圈 P 在大圈 Q 里面：P 能推出 Q，Q 推不出 P' },
  c(205, 232, 112, { fill: P.greenL, stroke: P.green, sw: 3 })
  + c(188, 250, 56, { fill: P.blueL, stroke: P.blue, sw: 3 })
  + t(188, 246, 'P', { size: 20, fill: P.blueD, weight: 700, anchor: 'middle' })
  + t(188, 266, 'x > 2', { size: 13, fill: P.blueD, anchor: 'middle' })
  + t(258, 150, 'Q：x > 1（大圈）', { size: 15, fill: P.greenD, weight: 700, anchor: 'middle' })
  + arrow(250, 250, 322, 210, { stroke: P.green, sw: 3, headSize: 11 })
  + t(292, 268, '能推出 ⇒ 充分', { size: 13.5, fill: P.greenD, weight: 700, anchor: 'middle' })
  + arrow(130, 190, 60, 160, { stroke: P.coral, sw: 2.4, dash: '6 5', headSize: 10 })
  + t(74, 148, '推不出 ⇏', { size: 12.5, fill: P.coral, weight: 700, anchor: 'middle' })
  + r(410, 96, 268, 248, { fill: P.white, rx: 18, stroke: P.line })
  + t(544, 130, '小范围 ⇒ 大范围', { size: 16, fill: P.ink, weight: 700, anchor: 'middle' })
  + t(432, 172, '✓ x > 2 一定能推出 x > 1', { size: 14, fill: P.greenD })
  + t(432, 206, '✗ x > 1 不一定推出 x > 2', { size: 14, fill: P.coral })
  + t(432, 232, '   （比如 x = 1.5）', { size: 13, fill: P.sub })
  + pill(432, 262, 'P 是 Q 的充分条件', { bg: P.blue, size: 13 })
  + pill(432, 300, 'Q 是 P 的必要条件', { bg: P.green, size: 13 })
);

put('kp-ineq', P.amber, { title: '基本不等式', caption: '两个正数：算术平均 (a+b)/2 永远不小于几何平均 √(ab)' },
  r(46, 98, 230, 206, { fill: P.white, rx: 16, stroke: P.line })
  + r(80, 128, 160, 110, { fill: P.blueL, stroke: P.blue, sw: 2.5 })
  + t(160, 190, '面积 = ab', { size: 15, fill: P.blueD, weight: 700, anchor: 'middle' })
  + t(80, 122, 'a', { size: 14, fill: P.sub })
  + t(246, 190, 'b', { size: 14, fill: P.sub })
  + t(160, 284, '两个正数 a、b', { size: 14, fill: P.sub, anchor: 'middle' })
  + t(322, 190, '≥', { size: 44, fill: P.ink, weight: 700, anchor: 'middle' })
  + t(438, 130, '(a + b) / 2', { size: 17, fill: P.blueD, weight: 700, anchor: 'middle' })
  + r(360, 142, 300, 26, { fill: P.blue, rx: 13 })
  + t(438, 186, '算术平均（大）', { size: 12.5, fill: P.blueD, anchor: 'middle' })
  + t(438, 236, '√(a·b)', { size: 17, fill: P.amberD, weight: 700, anchor: 'middle' })
  + r(360, 248, 280, 26, { fill: P.amber, rx: 13 })
  + t(438, 292, '几何平均（小）', { size: 12.5, fill: P.amberD, anchor: 'middle' })
  + pill(360, 318, '口诀：一正、二定、三相等', { bg: P.green, size: 13 })
  + t(64, 342, '当且仅当 a = b 时，两边相等', { size: 13, fill: P.sub })
);

put('kp-quad-ineq', P.coral, { title: '一元二次不等式', caption: '开口向上的抛物线：大于 0 取两边，小于 0 取中间' },
  (() => {
    const co = coord({ l: 88, r: 640, b: 328, t: 92 }, [-3, 5.2], [-5, 6], { grid: true });
    const f = (x) => x * x - 2 * x - 3;
    let s = co.axes;
    s += pathEl(co.pathOf(f, -2.35, 4.3), { stroke: P.blue, sw: 3, clip: true });
    s += ln(co.sx(-1), 92, co.sx(-1), 328, { stroke: P.green, sw: 1.6, dash: '5 5' });
    s += ln(co.sx(3), 92, co.sx(3), 328, { stroke: P.green, sw: 1.6, dash: '5 5' });
    s += dot(co.sx(-1), co.sy(0)) + dot(co.sx(3), co.sy(0));
    s += t(co.sx(-1) - 4, co.sy(0) + 22, 'x₁ = -1', { size: 13, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(co.sx(3) + 4, co.sy(0) + 22, 'x₂ = 3', { size: 13, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(co.sx(1), 118, 'y = x² - 2x - 3', { size: 14, fill: P.blueD, weight: 700, anchor: 'middle' });
    s += pill(90, 334, 'y > 0：x < -1 或 x > 3（取两边）', { bg: P.green, size: 13 });
    s += t(470, 356, 'y < 0：-1 < x < 3（取中间）', { size: 13, fill: P.coral, weight: 700 });
    s += t(470, 122, 'a > 0 开口向上', { size: 13, fill: P.sub, anchor: 'start' });
    return s;
  })()
);

put('kp-func-concept', P.blue, { title: '函数的概念', caption: '函数就像一台机器：放进一个 x，按规则加工，只出来一个 y' },
  r(50, 150, 118, 78, { fill: P.blueL, rx: 16, stroke: P.blue, sw: 2.5 })
  + t(109, 184, '输入 x', { size: 15, fill: P.blueD, weight: 700, anchor: 'middle' })
  + t(109, 208, '比如 x = 2', { size: 12.5, fill: P.sub, anchor: 'middle' })
  + arrow(176, 189, 248, 189, { stroke: P.sub, sw: 2.5, headSize: 10 })
  + r(258, 130, 206, 118, { fill: '#FFFFFF', rx: 22, stroke: P.ink, sw: 2.8 })
  + c(292, 164, 13, { fill: P.amberL, stroke: P.amber, sw: 2.2 }) + c(330, 158, 10, { fill: P.amberL, stroke: P.amber, sw: 2.2 })
  + t(361, 182, '加工机器 f', { size: 18, fill: P.ink, weight: 700, anchor: 'middle' })
  + t(361, 210, '每个 x 只出一个 y', { size: 12.5, fill: P.sub, anchor: 'middle' })
  + t(361, 232, '规则：y = 2x + 1', { size: 13, fill: P.blueD, weight: 600, anchor: 'middle' })
  + arrow(472, 189, 544, 189, { stroke: P.sub, sw: 2.5, headSize: 10 })
  + r(552, 150, 118, 78, { fill: P.greenL, rx: 16, stroke: P.green, sw: 2.5 })
  + t(611, 184, '输出 y', { size: 15, fill: P.greenD, weight: 700, anchor: 'middle' })
  + t(611, 208, '得到 y = 5', { size: 12.5, fill: P.sub, anchor: 'middle' })
  + t(70, 282, '你可以把它想成“榨汁机”：苹果进 → 苹果汁出；一个输入，只能对应一个输出。', { size: 14, fill: P.ink })
  + pill(70, 304, 'x = 1 → y = 3', { bg: P.blue, size: 13 })
  + pill(212, 304, 'x = 2 → y = 5', { bg: P.green, size: 13 })
  + pill(354, 304, 'x = 3 → y = 7', { bg: P.amber, size: 13 })
  + t(530, 324, '定义域：x 能取的所有值', { size: 12.5, fill: P.sub })
);

put('kp-func-props', P.green, { title: '函数的单调性与奇偶性', caption: '上坡是增、下坡是减；偶函数左右照镜子，奇函数绕原点转半圈' },
  (() => {
    let s = '';
    // 面板 1：单调增
    s += r(40, 84, 202, 272, { fill: '#fff', rx: 18, stroke: P.line });
    s += pill(58, 98, '增函数', { bg: P.green, size: 13 });
    s += ln(70, 300, 220, 300, { stroke: P.sub, sw: 1.6, head: true }) + ln(70, 300, 70, 136, { stroke: P.sub, sw: 1.6, head: true });
    s += pathEl('M84,280 C120,262 150,220 196,160', { stroke: P.green, sw: 3.4 });
    s += arrow(112, 262, 150, 232, { stroke: P.green, sw: 2, headSize: 8 });
    s += t(145, 336, 'x 变大 → y 也变大', { size: 13, fill: P.greenD, weight: 600, anchor: 'middle' });
    // 面板 2：偶函数
    s += r(258, 84, 202, 272, { fill: '#fff', rx: 18, stroke: P.line });
    s += pill(276, 98, '偶函数', { bg: P.blue, size: 13 });
    s += ln(276, 300, 444, 300, { stroke: P.sub, sw: 1.6, head: true }) + ln(360, 300, 360, 136, { stroke: P.sub, sw: 1.6, head: true });
    s += pathEl('M292,174 C316,246 330,280 360,280 C390,280 404,246 428,174', { stroke: P.blue, sw: 3.4 });
    s += ln(360, 144, 360, 292, { stroke: P.blue, sw: 1.4, dash: '4 5' });
    s += t(360, 336, '关于 y 轴左右对称', { size: 13, fill: P.blueD, weight: 600, anchor: 'middle' });
    // 面板 3：奇函数
    s += r(476, 84, 202, 272, { fill: '#fff', rx: 18, stroke: P.line });
    s += pill(494, 98, '奇函数', { bg: P.violet, size: 13 });
    s += ln(494, 300, 662, 300, { stroke: P.sub, sw: 1.6, head: true }) + ln(578, 300, 578, 136, { stroke: P.sub, sw: 1.6, head: true });
    s += pathEl('M508,262 C540,248 560,220 578,210 C596,200 616,168 648,150', { stroke: P.violet, sw: 3.4 });
    s += dot(578, 210, 4.5, P.violet);
    s += t(578, 336, '关于原点中心对称', { size: 13, fill: P.violetD, weight: 600, anchor: 'middle' });
    return s;
  })()
);

put('kp-power', P.green, { title: '幂函数与对勾函数', caption: '幂函数先看第一象限；对勾函数 y = x + a/x 在 √a 处降到最低' },
  (() => {
    const co = coord({ l: 96, r: 640, b: 330, t: 88 }, [-3.6, 3.6], [-1, 6.2], { grid: true });
    let s = co.axes;
    s += pathEl(co.pathOf((x) => x * x, -2.45, 2.45), { stroke: P.blue, sw: 3, clip: true });
    s += pathEl(co.pathOf((x) => x, -3.2, 3.2), { stroke: P.sub, sw: 1.8, dash: '6 5', clip: true });
    s += pathEl(co.pathOf((x) => x + 1 / x, 0.22, 3.4), { stroke: P.coral, sw: 3, clip: true });
    s += dot(co.sx(1), co.sy(2), 5.5, P.coral);
    s += t(co.sx(2.55), co.sy(5.2), 'y = x²', { size: 14, fill: P.blueD, weight: 700 });
    s += t(co.sx(2.25), co.sy(1.72), 'y = x', { size: 13, fill: P.sub, weight: 600 });
    s += t(co.sx(2.15), co.sy(3.72), 'y = x + 1/x', { size: 14, fill: P.coral, weight: 700 });
    s += t(co.sx(1), co.sy(2) + 20, '最低点 (1, 2)', { size: 12.5, fill: P.coral, weight: 700, anchor: 'middle' });
    s += pill(110, 98, 'x > 0 时：x + 1/x ≥ 2', { bg: P.coral, size: 13 });
    return s;
  })()
);

put('kp-exp-log', P.blue, { title: '指数与对数：互为镜子', caption: 'y = 2ˣ 和 y = log₂x 的图像关于直线 y = x 对称，像照镜子' },
  (() => {
    const co = coord({ l: 104, r: 632, b: 326, t: 88 }, [-1.4, 4.6], [-1.2, 4.8], { grid: true });
    let s = co.axes;
    s += pathEl(co.pathOf((x) => Math.pow(2, x), -1.35, 2.2), { stroke: P.blue, sw: 3.2, clip: true });
    s += pathEl(co.pathOf((x) => Math.log2(x), 0.2, 4.55), { stroke: P.green, sw: 3.2, clip: true });
    s += pathEl(co.pathOf((x) => x, -1.2, 4.5), { stroke: P.sub, sw: 1.6, dash: '7 5', clip: true });
    s += dot(co.sx(0), co.sy(1), 5, P.blue) + dot(co.sx(1), co.sy(0), 5, P.green);
    s += t(co.sx(0) - 10, co.sy(1) - 8, '(0, 1)', { size: 12.5, fill: P.blueD, weight: 700 });
    s += t(co.sx(1) + 8, co.sy(0) + 20, '(1, 0)', { size: 12.5, fill: P.greenD, weight: 700 });
    s += t(co.sx(2.05), co.sy(4.1), 'y = 2ˣ', { size: 14.5, fill: P.blueD, weight: 700 });
    s += t(co.sx(3.1), co.sy(1.35), 'y = log₂x', { size: 14.5, fill: P.greenD, weight: 700 });
    s += t(co.sx(2.4), co.sy(2.45), 'y = x（镜面）', { size: 12.5, fill: P.sub });
    s += t(co.sx(0) + 6, co.sy(0) - 8, '1', { size: 12, fill: P.sub });
    return s;
  })()
);

put('kp-func-zero', P.violet, { title: '函数零点 = 图像交点', caption: '零点不是“点”，是让函数等于 0 的那个 x；水平线来回扫，数交点就知道有几个解' },
  (() => {
    const co = coord({ l: 96, r: 644, b: 328, t: 88 }, [-2.8, 2.8], [-1.6, 2.8], { grid: true });
    const f = (x) => 0.5 * x * x * x - 1.5 * x + 1;
    let s = co.axes;
    s += pathEl(co.pathOf(f, -2.6, 2.6), { stroke: P.blue, sw: 3, clip: true });
    s += ln(co.l, co.sy(0.5), co.r, co.sy(0.5), { stroke: P.amber, sw: 2.2, dash: '7 5' });
    s += t(co.r - 6, co.sy(0.5) - 9, 'y = k（水平线）', { size: 12.5, fill: P.amberD, weight: 700, anchor: 'end' });
    const roots = [-1.879, 0.347, 1.532];
    roots.forEach((x, i) => { s += dot(co.sx(x), co.sy(0.5), 6, P.coral); s += numBadge(co.sx(x), co.sy(0.5) - 20, i + 1); });
    s += t(co.sx(1.98), co.sy(2.05), 'y = f(x)', { size: 14, fill: P.blueD, weight: 700 });
    s += pill(96, 334, '三个交点 → 方程 f(x) = 0.5 有三个解', { bg: P.violet, size: 13 });
    s += t(468, 356, '零点的个数 = 交点的个数', { size: 13.5, fill: P.violetD, weight: 700 });
    return s;
  })()
);

put('kp-vector', P.blue, { title: '平面向量：箭头会相加', caption: '向量既有大小又有方向；首尾相接，从起点指向终点就是和' },
  (() => {
    const O = [140, 318], A = [410, 286], B = [236, 158], Pp = [506, 126];
    let s = '';
    s += poly([A, Pp, B], { fill: P.blueL, opacity: 0.45 });
    s += ln(O[0], O[1], A[0], A[1], { stroke: P.blue, sw: 4, head: true, headSize: 12 });
    s += ln(O[0], O[1], B[0], B[1], { stroke: P.coral, sw: 4, head: true, headSize: 12 });
    s += ln(O[0], O[1], Pp[0], Pp[1], { stroke: P.green, sw: 4.4, head: true, headSize: 13 });
    s += ln(A[0], A[1], Pp[0], Pp[1], { stroke: P.coral, sw: 2, dash: '6 5', opacity: 0.75 });
    s += ln(B[0], B[1], Pp[0], Pp[1], { stroke: P.blue, sw: 2, dash: '6 5', opacity: 0.75 });
    s += dot(O[0], O[1], 5, P.ink, '#fff', 2);
    s += t(O[0] - 16, O[1] + 6, 'O', { size: 15, fill: P.ink, weight: 700 });
    s += t(290, 320, 'a', { size: 20, fill: P.blueD, weight: 700, anchor: 'middle' });
    s += t(172, 226, 'b', { size: 20, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(320, 196, 'a + b', { size: 18, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += dot(A[0], A[1], 5, P.blue) + dot(B[0], B[1], 5, P.coral) + dot(Pp[0], Pp[1], 5, P.green);
    s += r(410, 92, 258, 122, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(428, 122, '数量积（算夹角/垂直）', { size: 13.5, fill: P.ink, weight: 700 });
    s += t(428, 150, 'a · b = |a||b|cos θ', { size: 15, fill: P.blueD, weight: 600 });
    s += t(428, 178, '坐标：x₁x₂ + y₁y₂', { size: 14, fill: P.blueD, weight: 600 });
    s += t(428, 202, '垂直 ⇔ a · b = 0', { size: 13, fill: P.greenD, weight: 600 });
    s += pill(52, 92, '三角形法则：首尾相接', { bg: P.green, size: 13 });
    return s;
  })()
);

put('kp-complex', P.violet, { title: '复数：平面上的点', caption: '复数 z = a + bi 就是平面上的点 (a, b)；共轭 z̄ 是它关于 x 轴的对称点' },
  (() => {
    const co = coord({ l: 150, r: 610, b: 316, t: 92 }, [-1, 5], [-3, 3], { grid: true });
    let s = co.axes;
    s += ln(co.sx(0), co.sy(0), co.sx(3), co.sy(2), { stroke: P.blue, sw: 3, head: true, headSize: 10 });
    s += ln(co.sx(3), co.sy(2), co.sx(3), co.sy(0), { stroke: P.blue, sw: 1.8, dash: '5 5' });
    s += ln(co.sx(3), co.sy(2), co.sx(0), co.sy(2), { stroke: P.blue, sw: 1.8, dash: '5 5' });
    s += dot(co.sx(3), co.sy(2), 7, P.blue);
    s += dot(co.sx(3), co.sy(-2), 7, P.coral);
    s += t(co.sx(3) + 14, co.sy(2) + 4, 'z = 3 + 2i', { size: 15, fill: P.blueD, weight: 700 });
    s += t(co.sx(3) + 14, co.sy(-2) + 5, 'z̄ = 3 − 2i（共轭）', { size: 14, fill: P.coral, weight: 700 });
    s += t(co.sx(3), co.sy(0) + 22, '实部 a = 3', { size: 12.5, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(0) - 12, co.sy(2) + 5, '虚部 b = 2', { size: 12.5, fill: P.sub, anchor: 'end' });
    s += ln(co.sx(3), co.sy(2), co.sx(3), co.sy(-2), { stroke: P.violet, sw: 1.6, dash: '4 5' });
    s += t(co.sx(1.55), co.sy(1.55), '|z| = √(3² + 2²) = √13', { size: 13.5, fill: P.violetD, weight: 700 });
    s += pill(64, 336, 'i² = −1；分母实数化：上下同乘共轭', { bg: P.violet, size: 13 });
    return s;
  })()
);

put('kp-trig-def', P.blue, { title: '三角函数：单位圆上找坐标', caption: '在半径是 1 的圆上，角 α 对应点 P：横坐标是 cos α，纵坐标是 sin α' },
  (() => {
    const O = [238, 236], rr = 122, deg = 42, rad = (deg * Math.PI) / 180;
    const px = O[0] + rr * Math.cos(rad), py = O[1] - rr * Math.sin(rad);
    let s = '';
    s += ln(70, O[1], 420, O[1], { stroke: P.sub, sw: 1.8, head: true, headSize: 8 });
    s += ln(O[0], 356, O[0], 86, { stroke: P.sub, sw: 1.8, head: true, headSize: 8 });
    s += t(428, O[1] + 5, 'x', { size: 14, fill: P.sub, italic: true }) + t(O[0] + 8, 94, 'y', { size: 14, fill: P.sub, italic: true });
    s += c(O[0], O[1], rr, { fill: P.blueL, stroke: P.blue, sw: 3, opacity: 0.8 });
    // 角弧
    const arc = `M ${O[0] + 44} ${O[1]} A 44 44 0 0 0 ${(O[0] + 44 * Math.cos(rad)).toFixed(1)} ${(O[1] - 44 * Math.sin(rad)).toFixed(1)}`;
    s += pathEl(arc, { stroke: P.amber, sw: 3 });
    s += t(O[0] + 58, O[1] - 14, 'α', { size: 16, fill: P.amberD, weight: 700 });
    s += ln(O[0], O[1], px, py, { stroke: P.ink, sw: 2.6 });
    s += ln(O[0], O[1], px, O[1], { stroke: P.green, sw: 6, opacity: 0.85 });
    s += ln(px, O[1], px, py, { stroke: P.coral, sw: 6, opacity: 0.85 });
    s += dot(px, py, 6.5, P.ink);
    s += t(px + 10, py - 8, 'P', { size: 15, fill: P.ink, weight: 700 });
    s += t((O[0] + px) / 2, O[1] + 24, 'cos α（横坐标）', { size: 13, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += t(px + 12, (O[1] + py) / 2 + 5, 'sin α（纵坐标）', { size: 13, fill: P.coral, weight: 700 });
    s += t(O[0] - 8, O[1] + 20, 'O', { size: 13, fill: P.sub });
    s += t(O[0] - 10, O[1] - rr + 20, '1', { size: 12, fill: P.sub, anchor: 'end' });
    s += r(452, 96, 226, 148, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(470, 128, '把角放进单位圆', { size: 15, fill: P.ink, weight: 700 });
    s += t(470, 158, 'P 的横坐标 = cos α', { size: 13.5, fill: P.greenD, weight: 600 });
    s += t(470, 186, 'P 的纵坐标 = sin α', { size: 13.5, fill: P.coral, weight: 600 });
    s += t(470, 214, 'sin²α + cos²α = 1', { size: 14, fill: P.blueD, weight: 700 });
    s += t(470, 234, '（勾股定理：两条直角边）', { size: 11.5, fill: P.sub });
    s += pill(452, 278, '口诀：奇变偶不变，符号看象限', { bg: P.blue, size: 13 });
    return s;
  })()
);

put('kp-trig-graph', P.green, { title: '三角函数的图像与性质', caption: 'y = A sin(ωx + φ)：A 管高低，ω 管胖瘦，φ 管左右平移' },
  (() => {
    const co = coord({ l: 90, r: 640, b: 300, t: 96 }, [-0.3, 6.9], [-1.6, 1.7], {});
    let s = co.axes;
    s += pathEl(co.pathOf((x) => Math.sin(x), 0, 6.5), { stroke: P.blue, sw: 3.2, clip: true });
    s += ln(co.sx(0), co.sy(0), co.sx(6.283), co.sy(0), { stroke: P.sub, sw: 1.4, dash: '3 5', opacity: 0.6 });
    // 最高点
    s += dot(co.sx(Math.PI / 2), co.sy(1), 5.5, P.coral);
    s += ln(co.sx(Math.PI / 2), co.sy(0), co.sx(Math.PI / 2), co.sy(1), { stroke: P.coral, sw: 1.8, dash: '4 4' });
    s += t(co.sx(Math.PI / 2) + 8, co.sy(0.55), 'A = 1（振幅）', { size: 13, fill: P.coral, weight: 700 });
    s += dot(co.sx(3 * Math.PI / 2), co.sy(-1), 5.5, P.coral);
    // 周期括号
    s += ln(co.sx(0), co.sy(-1.38), co.sx(2 * Math.PI), co.sy(-1.38), { stroke: P.green, sw: 2 });
    s += ln(co.sx(0), co.sy(-1.38), co.sx(0), co.sy(-1.25), { stroke: P.green, sw: 2 });
    s += ln(co.sx(2 * Math.PI), co.sy(-1.38), co.sx(2 * Math.PI), co.sy(-1.25), { stroke: P.green, sw: 2 });
    s += t(co.sx(Math.PI), co.sy(-1.38) - 8, '一个周期 T = 2π / ω', { size: 13, fill: P.greenD, weight: 700, anchor: 'middle' });
    // x 关键点
    s += t(co.sx(Math.PI), co.sy(0) + 20, 'π', { size: 12.5, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(2 * Math.PI), co.sy(0) + 20, '2π', { size: 12.5, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(Math.PI / 2), co.sy(1) - 12, '最高点', { size: 12, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(3 * Math.PI / 2), co.sy(-1) + 22, '最低点', { size: 12, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(4.3), co.sy(0.72), 'y = sin x', { size: 14.5, fill: P.blueD, weight: 700 });
    s += pill(94, 340, '周期 T = 2π/ω；整体代换求单调区间', { bg: P.green, size: 13 });
    s += t(462, 360, 'sin(ωx+φ) 把 ωx+φ 看成一个整体', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-triangle', P.coral, { title: '解三角形：正弦定理与余弦定理', caption: '知两角一边用正弦；知两边夹角或三边用余弦；面积别忘了 1/2·ab·sinC' },
  (() => {
    const A = [148, 86], B = [398, 252], C = [88, 306];
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let s = '';
    s += poly([A, B, C], { fill: P.coralL, stroke: P.coral, sw: 3.2, opacity: 0.96 });
    s += dot(A[0], A[1], 5.5, P.ink) + dot(B[0], B[1], 5.5, P.ink) + dot(C[0], C[1], 5.5, P.ink);
    s += t(A[0] - 16, A[1] - 4, 'A', { size: 16, fill: P.ink, weight: 700 });
    s += t(B[0] + 10, B[1] + 6, 'B', { size: 16, fill: P.ink, weight: 700 });
    s += t(C[0] - 20, C[1] + 8, 'C', { size: 16, fill: P.ink, weight: 700 });
    const ab = mid(A, B), bc = mid(B, C), ca = mid(C, A);
    s += t(ab[0] - 14, ab[1] - 10, 'c', { size: 17, fill: P.blueD, weight: 700 });
    s += t(bc[0] + 10, bc[1] + 26, 'a', { size: 17, fill: P.blueD, weight: 700 });
    s += t(ca[0] - 22, ca[1] - 2, 'b', { size: 17, fill: P.blueD, weight: 700 });
    // 高
    const foot = [A[0], C[1]];
    s += ln(A[0], A[1], foot[0], foot[1], { stroke: P.sub, sw: 1.8, dash: '5 5' });
    s += r(148, 294, 12, 12, { fill: 'none', stroke: P.sub, rx: 2, sw: 1.6 });
    s += t(A[0] + 10, (A[1] + foot[1]) / 2, '高', { size: 12, fill: P.sub });
    // 公式卡片（放在右侧，避免遮挡三角形与边标签）
    s += r(428, 96, 264, 150, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(444, 124, '正弦定理', { size: 13.5, fill: P.greenD, weight: 700 });
    s += t(512, 124, 'a/sin A = b/sin B = c/sin C = 2R', { size: 11.5, fill: P.ink });
    s += ln(442, 137, 678, 137, { stroke: P.line, sw: 1.2 });
    s += t(444, 162, '余弦定理', { size: 13.5, fill: P.blueD, weight: 700 });
    s += t(512, 162, 'a² = b² + c² − 2bc·cos A', { size: 11.5, fill: P.ink });
    s += ln(442, 175, 678, 175, { stroke: P.line, sw: 1.2 });
    s += t(444, 200, '面积公式', { size: 13.5, fill: P.coral, weight: 700 });
    s += t(512, 200, 'S = ½ ab·sin C', { size: 11.5, fill: P.ink });
    s += ln(442, 213, 678, 213, { stroke: P.line, sw: 1.2 });
    s += t(444, 235, '小提醒：已知两边一对角，可能两解', { size: 11.5, fill: P.sub });
    s += pill(60, 344, '边越大，对着它的角越大', { bg: P.coral, size: 13 });
    s += t(452, 280, '面积公式别忘了 ½', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-solid-basic', P.blue, { title: '空间几何体：表面积与体积', caption: '柱体是“底面积 × 高”，锥体是它的 1/3，球是 4/3·πr³' },
  (() => {
    let s = '';
    // 正方体
    const ox = 64, oy = 142, a = 122, dx = 40, dy = -30;
    s += poly([[ox, oy], [ox + a, oy], [ox + a + dx, oy + dy], [ox + dx, oy + dy]], { fill: P.blueL, stroke: P.blue, sw: 2.6 });
    s += poly([[ox, oy + a], [ox + a, oy + a], [ox + a + dx, oy + a + dy], [ox + dx, oy + a + dy]], { fill: P.blueL, stroke: P.blue, sw: 2.6, opacity: 0.85 });
    s += r(ox, oy, a, a, { fill: '#fff', stroke: P.blue, sw: 2.8 });
    s += ln(ox + a, oy, ox + a, oy + a, { stroke: P.blue, sw: 2.8 });
    s += t(ox + a / 2, oy + a + 26, '棱长 a', { size: 12.5, fill: P.sub, anchor: 'middle' });
    s += pill(ox - 6, 100, '正方体 V = a³', { bg: P.blue, size: 12.5 });
    // 圆柱
    const cx = 330, top = 150, bot = 290;
    s += `<ellipse cx="${cx}" cy="${top}" rx="58" ry="17" fill="${P.greenL}" stroke="${P.green}" stroke-width="2.6"/>`;
    s += ln(cx - 58, top, cx - 58, bot, { stroke: P.green, sw: 2.6 }) + ln(cx + 58, top, cx + 58, bot, { stroke: P.green, sw: 2.6 });
    s += `<path d="M ${cx - 58} ${bot} A 58 17 0 0 0 ${cx + 58} ${bot}" fill="${P.greenL}" stroke="${P.green}" stroke-width="2.6"/>`;
    s += ln(cx, top, cx, bot, { stroke: P.sub, sw: 1.6, dash: '5 5' });
    s += t(cx + 8, (top + bot) / 2, 'h', { size: 14, fill: P.sub, italic: true });
    s += t(cx - 30, top + 4, 'r', { size: 13, fill: P.sub, italic: true });
    s += pill(cx - 74, 100, '圆柱 V = πr²h', { bg: P.green, size: 12.5 });
    // 球
    const sx2 = 560, sy2 = 226, sr = 78;
    s += c(sx2, sy2, sr, { fill: P.coralL, stroke: P.coral, sw: 2.8 });
    s += `<ellipse cx="${sx2}" cy="${sy2}" rx="${sr}" ry="22" fill="none" stroke="${P.coral}" stroke-width="1.8" stroke-dasharray="5 4"/>`;
    s += ln(sx2, sy2, sx2 + sr * 0.72, sy2 - sr * 0.7, { stroke: P.coral, sw: 2 });
    s += t(sx2 + 24, sy2 - 22, 'r', { size: 14, fill: P.coral, italic: true, weight: 700 });
    s += pill(sx2 - 78, 100, '球 V = 4/3·πr³', { bg: P.coral, size: 12.5 });
    s += t(sx2, 344, '表面积：正方体 6a² · 圆柱 2πr²+2πrh · 球 4πr²', { size: 12.5, fill: P.sub, anchor: 'middle' });
    return s;
  })()
);

put('kp-solid-par', P.green, { title: '线面平行：线线平行推线面平行', caption: '平面外一条线，只要和平面内一条线平行，它就平行于这个平面' },
  (() => {
    let s = '';
    s += poly([[110, 292], [610, 268], [648, 338], [150, 352]], { fill: P.blueL, stroke: P.blue, sw: 2.4, opacity: 0.85 });
    s += t(602, 322, '平面 α', { size: 14, fill: P.blueD, weight: 700 });
    s += ln(220, 318, 520, 303, { stroke: P.blue, sw: 3.6, head: true, headSize: 10 });
    s += t(370, 342, 'l ⊂ α（面内的线）', { size: 13, fill: P.blueD, weight: 700, anchor: 'middle' });
    s += ln(240, 176, 540, 161, { stroke: P.coral, sw: 3.8, head: true, headSize: 10 });
    s += t(392, 132, 'l′ ⊄ α（面外的线）', { size: 13.5, fill: P.coral, weight: 700, anchor: 'middle' });
    s += ln(300, 190, 300, 296, { stroke: P.sub, sw: 1.5, dash: '3 6', opacity: 0.7 });
    s += ln(480, 180, 480, 286, { stroke: P.sub, sw: 1.5, dash: '3 6', opacity: 0.7 });
    // 平行标记
    s += ln(360, 175, 370, 167, { stroke: P.coral, sw: 2 }) + ln(360, 184, 370, 176, { stroke: P.coral, sw: 2 });
    s += ln(342, 317, 352, 309, { stroke: P.blue, sw: 2 }) + ln(342, 326, 352, 318, { stroke: P.blue, sw: 2 });
    s += t(256, 240, 'l′ ∥ l', { size: 16, fill: P.ink, weight: 700 });
    s += pill(380, 96, '判定：l′ ∥ l，l ⊂ α，l′ ⊄ α  ⇒  l′ ∥ α', { bg: P.green, size: 13.5 });
    s += t(70, 110, '证明书写三件套：面内、面外、平行', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-solid-perp', P.violet, { title: '线面垂直：一根柱子立稳了', caption: '一条直线垂直于平面内两条相交直线，它就垂直于整个平面，也就垂直于面内所有直线' },
  (() => {
    let s = '';
    s += poly([[90, 288], [620, 262], [664, 336], [140, 356]], { fill: P.violetL, stroke: P.violet, sw: 2.4, opacity: 0.9 });
    s += t(608, 314, '平面 α', { size: 14, fill: P.violetD, weight: 700 });
    const O = [340, 306];
    s += ln(O[0], 108, O[0], O[1], { stroke: P.coral, sw: 4, head: true, headSize: 11 });
    s += ln(176, 274, 548, 330, { stroke: P.blue, sw: 3 });
    s += ln(490, 272, 200, 336, { stroke: P.green, sw: 3 });
    s += dot(O[0], O[1], 5.5, P.ink);
    s += t(O[0] + 16, 132, 'P', { size: 15, fill: P.coral, weight: 700 });
    s += t(O[0] - 20, O[1] + 20, 'O', { size: 14, fill: P.ink, weight: 700 });
    // 直角标记
    s += poly([[340, 286], [360, 286], [360, 306]], { fill: 'none', stroke: P.coral, sw: 2 });
    s += poly([[340, 306], [340, 314], [332, 314]], { fill: 'none', stroke: P.blue, sw: 1.8 });
    s += t(360, 252, 'PO ⊥ α', { size: 16, fill: P.coral, weight: 700 });
    s += r(438, 92, 238, 98, { fill: '#fff', rx: 15, stroke: P.line });
    s += t(456, 122, '判定：PO⊥OA，PO⊥OB', { size: 13, fill: P.ink, weight: 600 });
    s += t(456, 148, 'OA、OB 相交于 O', { size: 12.5, fill: P.sub });
    s += t(456, 174, '⇒ PO ⊥ 面内所有直线', { size: 12.5, fill: P.greenD, weight: 700 });
    s += pill(64, 98, '线线垂直 ⇄ 线面垂直', { bg: P.violet, size: 13 });
    return s;
  })()
);

put('kp-stats-basic', P.green, { title: '平均数与方差：谁更稳？', caption: '两组数据平均数一样，柱子忽高忽低的那个波动大、方差大，也就更不稳定' },
  (() => {
    const draw = (bx, title, vals, color, colorL, mean, spreadLabel) => {
      let s = '';
      s += r(bx, 92, 286, 252, { fill: '#fff', rx: 18, stroke: P.line });
      s += t(bx + 18, 122, title, { size: 15, fill: P.ink, weight: 700 });
      const base = 288, maxH = 112;
      vals.forEach((v, i) => {
        const h = (v / 10) * maxH;
        s += r(bx + 28 + i * 48, base - h, 32, h, { fill: colorL, rx: 8, stroke: color, sw: 2 });
        s += t(bx + 44 + i * 48, base - h - 6, String(v), { size: 11, fill: P.sub, anchor: 'middle' });
      });
      const my = base - (mean / 10) * maxH;
      s += ln(bx + 16, my, bx + 270, my, { stroke: color, sw: 2, dash: '6 5' });
      s += t(bx + 270, my - 8, `平均数 = ${mean}`, { size: 12.5, fill: color, weight: 700, anchor: 'end' });
      s += t(bx + 143, 322, spreadLabel, { size: 13, fill: P.ink, weight: 600, anchor: 'middle' });
      return s;
    };
    let s = '';
    s += draw(44, 'A 组：忽高忽低', [2, 9, 3, 10, 6], P.coral, P.coralL, 6, '波动大 → 方差大');
    s += draw(390, 'B 组：整整齐齐', [5, 7, 6, 7, 5], P.green, P.greenL, 6, '波动小 → 方差小，更稳定');
    s += pill(220, 96, '平均数 = 总分 ÷ 个数', { bg: P.blue, size: 13 });
    s += t(486, 88, '方差 = 每个数与平均数差的平方的平均', { size: 12.5, fill: P.sub, anchor: 'middle' });
    return s;
  })()
);

put('kp-prob-basic', P.amber, { title: '古典概型：数一数就出来的概率', caption: '掷两枚骰子一共 36 种等可能结果，点数和为 7 的有 6 种，所以概率是 6/36 = 1/6' },
  (() => {
    let s = '';
    const x0 = 78, y0 = 104, cell = 34;
    s += t(x0 + cell * 3, 92, '第二个骰子', { size: 12, fill: P.sub, anchor: 'middle' });
    for (let i = 1; i <= 6; i++) {
      s += t(x0 - 16, y0 + (i - 1) * cell + 22, String(i), { size: 12.5, fill: P.sub, anchor: 'middle' });
      s += t(x0 + (i - 1) * cell + 17, y0 - 10, String(i), { size: 12.5, fill: P.sub, anchor: 'middle' });
      for (let j = 1; j <= 6; j++) {
        const hit = i + j === 7;
        s += r(x0 + (j - 1) * cell + 2, y0 + (i - 1) * cell + 2, cell - 4, cell - 4, { fill: hit ? P.coral : (i + j) % 2 ? '#FBFAF6' : P.amberL, rx: 6, stroke: hit ? P.coral : P.line, sw: 1.2, opacity: hit ? 1 : 0.85 });
        if (hit) s += t(x0 + (j - 1) * cell + 17, y0 + (i - 1) * cell + 23, String(i + j), { size: 13, fill: '#fff', weight: 700, anchor: 'middle' });
      }
    }
    s += ln(x0 - 34, y0, x0 - 34, y0 + cell * 6 + 4, { stroke: P.sub, sw: 1.6, head: true, headSize: 7 });
    s += ln(x0, y0 + cell * 6 + 10, x0 + cell * 6 + 4, y0 + cell * 6 + 10, { stroke: P.sub, sw: 1.6, head: true, headSize: 7 });
    s += t(x0 + cell * 3, y0 + cell * 6 + 30, '第一个骰子', { size: 12, fill: P.sub, anchor: 'middle' });
    s += r(392, 106, 268, 206, { fill: '#fff', rx: 18, stroke: P.line });
    s += t(526, 142, '有利结果：和为 7', { size: 15, fill: P.ink, weight: 700, anchor: 'middle' });
    s += t(526, 180, '1+6  2+5  3+4', { size: 15, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(526, 208, '4+3  5+2  6+1', { size: 15, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(526, 248, '共 6 种 / 36 种', { size: 14, fill: P.sub, anchor: 'middle' });
    s += pillC(526, 268, 'P = 6 / 36 = 1/6', { bg: P.amber, size: 14 });
    s += t(392, 342, '概率 = 满足条件的结果数 ÷ 所有等可能结果数', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-line', P.blue, { title: '直线的斜率：走一步，升多少', caption: '斜率 k 就是“每向右走 1 格，向上走几格”；k = Δy / Δx = tan α' },
  (() => {
    const co = coord({ l: 104, r: 636, b: 326, t: 92 }, [-3.4, 5], [-2, 5], { grid: true });
    let s = co.axes;
    s += pathEl(co.pathOf((x) => x + 1, -3.2, 3.9), { stroke: P.blue, sw: 3.2, clip: true });
    // 斜率三角形
    s += ln(co.sx(0), co.sy(1), co.sx(2), co.sy(1), { stroke: P.amber, sw: 3 });
    s += ln(co.sx(2), co.sy(1), co.sx(2), co.sy(3), { stroke: P.coral, sw: 3 });
    s += t(co.sx(1), co.sy(1) + 20, 'Δx = 2', { size: 13, fill: P.amberD, weight: 700, anchor: 'middle' });
    s += t(co.sx(2) + 8, co.sy(2), 'Δy = 2', { size: 13, fill: P.coral, weight: 700 });
    s += dot(co.sx(0), co.sy(1), 5, P.blue) + dot(co.sx(2), co.sy(3), 5.5, P.blue);
    s += t(co.sx(2) + 12, co.sy(3) - 4, '点 (2, 3) 在线上', { size: 13, fill: P.blueD, weight: 600 });
    s += t(co.sx(2.9), co.sy(3.2), 'y = x + 1', { size: 14.5, fill: P.blueD, weight: 700 });
    s += pill(110, 98, 'k = Δy / Δx = 2 / 2 = 1', { bg: P.blue, size: 13.5 });
    s += t(110, 350, '截距 b = 1：与 y 轴交于 (0, 1)', { size: 13, fill: P.sub });
    s += pill(432, 350, 'k > 0 上坡 · k < 0 下坡', { bg: P.amber, size: 12.5 });
    return s;
  })()
);

put('kp-circle', P.green, { title: '圆与弦：垂径定理 + 勾股', caption: '从圆心向弦作垂线，一半弦、距离、半径构成直角三角形，用完勾股定理就出来了' },
  (() => {
    const C = [330, 232], rr = 122, d = 74;
    const half = Math.sqrt(rr * rr - d * d);
    const y = C[1] - d, A = [C[0] - half, y], B = [C[0] + half, y];
    let s = '';
    s += c(C[0], C[1], rr, { fill: P.greenL, stroke: P.green, sw: 3, opacity: 0.75 });
    s += ln(A[0], A[1], B[0], B[1], { stroke: P.coral, sw: 3.6 });
    s += ln(C[0], C[1], A[0], A[1], { stroke: P.blue, sw: 2.8 });
    s += ln(C[0], C[1], C[0], y, { stroke: P.violet, sw: 2.8 });
    s += r(C[0], y, 13, 13, { fill: 'none', stroke: P.violet, rx: 2, sw: 1.8 });
    s += dot(C[0], C[1], 5.5, P.ink) + dot(A[0], A[1], 5.5, P.coral) + dot(B[0], B[1], 5.5, P.coral);
    s += t(C[0] + 8, C[1] + 18, 'C（圆心）', { size: 13, fill: P.ink, weight: 600 });
    s += t(A[0] - 12, A[1] - 8, 'A', { size: 14, fill: P.coral, weight: 700 }) + t(B[0] + 8, B[1] - 8, 'B', { size: 14, fill: P.coral, weight: 700 });
    s += t((C[0] + A[0]) / 2 - 8, (C[1] + A[1]) / 2 + 2, 'r', { size: 15, fill: P.blueD, weight: 700, italic: true });
    s += t(C[0] + 10, (C[1] + y) / 2, 'd', { size: 15, fill: P.violetD, weight: 700 });
    s += t((C[0] + A[0]) / 2 - 2, y - 10, '半弦', { size: 12.5, fill: P.coral, weight: 600, anchor: 'middle' });
    s += r(470, 92, 212, 152, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(488, 124, '垂径定理 + 勾股', { size: 14.5, fill: P.ink, weight: 700 });
    s += t(488, 156, 'r² = d² + (弦长/2)²', { size: 14.5, fill: P.greenD, weight: 700 });
    s += t(488, 186, 'd：圆心到弦的距离', { size: 12.5, fill: P.sub });
    s += t(488, 210, '切线：d = r 时相切', { size: 12.5, fill: P.sub });
    s += pill(80, 350, '几何法优先：能画图就不硬算', { bg: P.green, size: 13 });
    return s;
  })()
);

// ======================= 2. 高二 =======================
put('kp-space-vec', P.violet, { title: '空间向量：给立体几何装上坐标', caption: '找到两两垂直的三条棱建系，写出点坐标，夹角和距离就变成算公式' },
  (() => {
    const O = [206, 318], ex = [128, 14], ey = [-72, -48], ez = [0, -128];
    const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
    const X = add(O, ex), Y = add(O, ey), Z = add(O, ez);
    const XY = add(X, ey), XZ = add(X, ez), YZ = add(Y, ez), XYZ = add(XY, ez);
    let s = '';
    s += poly([X, XY, XYZ, XZ], { fill: P.violetL, stroke: P.violet, sw: 2, opacity: 0.85 });
    const edges = [[O, X], [O, Y], [O, Z], [X, XY], [XY, Y], [XY, XYZ], [X, XZ], [XZ, XYZ], [Y, YZ], [YZ, XYZ], [Z, XZ], [Z, YZ]];
    for (const [a, b] of edges) s += ln(a[0], a[1], b[0], b[1], { stroke: P.ink, sw: 2 });
    for (const p of [O, X, Y, Z, XY, XZ, YZ, XYZ]) s += dot(p[0], p[1], 3.6, P.ink, '#fff', 1.2);
    s += arrow(O[0], O[1], O[0] + ex[0] * 1.62, O[1] + ex[1] * 1.62, { stroke: P.coral, sw: 2.6, headSize: 9 });
    s += arrow(O[0], O[1], O[0] + ey[0] * 1.7, O[1] + ey[1] * 1.7, { stroke: P.green, sw: 2.6, headSize: 9 });
    s += arrow(O[0], O[1], O[0] + ez[0], O[1] + ez[1] * 1.22, { stroke: P.blue, sw: 2.6, headSize: 9 });
    s += t(O[0] + ex[0] * 1.62 + 8, O[1] + ex[1] * 1.62 + 4, 'x', { size: 14, fill: P.coral, italic: true, weight: 700 });
    s += t(O[0] + ey[0] * 1.7 - 14, O[1] + ey[1] * 1.7 - 2, 'y', { size: 14, fill: P.green, italic: true, weight: 700 });
    s += t(O[0] - 16, O[1] + ez[1] * 1.22 - 2, 'z', { size: 14, fill: P.blue, italic: true, weight: 700 });
    s += t(O[0] - 16, O[1] + 18, 'O', { size: 13, fill: P.ink, weight: 700 });
    // 法向量
    const ctr = [(X[0] + XZ[0] + XYZ[0] + XY[0]) / 4, (X[1] + XZ[1] + XYZ[1] + XY[1]) / 4];
    s += arrow(ctr[0], ctr[1], ctr[0] + 118, ctr[1] + 13, { stroke: P.violet, sw: 3.4, headSize: 11 });
    s += t(ctr[0] + 76, ctr[1] - 12, 'n（法向量）', { size: 13.5, fill: P.violetD, weight: 700 });
    s += r(444, 90, 238, 92, { fill: '#fff', rx: 15, stroke: P.line });
    s += t(460, 118, '① 找两两垂直的三条棱建系', { size: 13, fill: P.ink, weight: 600 });
    s += t(460, 142, '② 写点坐标 → 求法向量 n', { size: 13, fill: P.ink, weight: 600 });
    s += t(460, 166, '③ cos θ = |a·n| / (|a||n|)', { size: 13, fill: P.violetD, weight: 700 });
    s += pill(70, 348, '建系前先证明垂直，否则白算', { bg: P.violet, size: 12.5 });
    return s;
  })()
);

put('kp-ellipse', P.blue, { title: '椭圆：到两个焦点的距离之和不变', caption: '把一根绳子两端固定在两个焦点上，用笔绷紧画一圈就是椭圆：到两焦点距离之和永远是 2a' },
  (() => {
    const co = coord({ l: 92, r: 640, b: 330, t: 86 }, [-3.2, 3.2], [-2.1, 2.3], { grid: true });
    const a = 2.4, b = 1.42, c = Math.sqrt(a * a - b * b); // c ≈ 1.934
    let d = '';
    for (let i = 0; i <= 160; i++) { const th = (i / 160) * Math.PI * 2; const x = a * Math.cos(th), y = b * Math.sin(th); d += (i ? ' L' : 'M') + co.sx(x).toFixed(1) + ',' + co.sy(y).toFixed(1); }
    let s = co.axes;
    s += pathEl(d, { stroke: P.blue, sw: 3.2 });
    // 焦点
    s += dot(co.sx(-c), co.sy(0), 5.5, P.coral) + dot(co.sx(c), co.sy(0), 5.5, P.coral);
    s += t(co.sx(-c) - 4, co.sy(0) + 22, 'F₁', { size: 13, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(co.sx(c) + 4, co.sy(0) + 22, 'F₂', { size: 13, fill: P.coral, weight: 700, anchor: 'middle' });
    // P
    const th = 1.08; const Px = a * Math.cos(th), Py = b * Math.sin(th);
    s += ln(co.sx(-c), co.sy(0), co.sx(Px), co.sy(Py), { stroke: P.green, sw: 2.6 });
    s += ln(co.sx(c), co.sy(0), co.sx(Px), co.sy(Py), { stroke: P.green, sw: 2.6 });
    s += dot(co.sx(Px), co.sy(Py), 6, P.ink);
    s += t(co.sx(Px) + 10, co.sy(Py) - 8, 'P', { size: 14, fill: P.ink, weight: 700 });
    // a,b,c 三角形
    s += ln(co.sx(0), co.sy(b), co.sx(c), co.sy(0), { stroke: P.amber, sw: 2, dash: '5 4' });
    s += t(co.sx(c / 2) + 4, co.sy(b / 2) - 6, 'a', { size: 14, fill: P.amberD, weight: 700, italic: true });
    s += t(co.sx(0) - 12, co.sy(b / 2), 'b', { size: 14, fill: P.amberD, weight: 700, italic: true });
    s += t(co.sx(c / 2), co.sy(0) + 18, 'c', { size: 14, fill: P.amberD, weight: 700, italic: true, anchor: 'middle' });
    s += pill(94, 98, '|PF₁| + |PF₂| = 2a（永远不变）', { bg: P.blue, size: 13.5 });
    s += t(392, 356, 'a² = b² + c²；离心率 e = c/a，越接近 1 越扁', { size: 13, fill: P.sub });
    return s;
  })()
);

put('kp-hyperbola', P.coral, { title: '双曲线：到两个焦点的距离之差不变', caption: '两支曲线像两把张开的弓：到两焦点的距离之差的绝对值等于 2a，渐近线是它越走越近的方向' },
  (() => {
    const co = coord({ l: 94, r: 640, b: 330, t: 86 }, [-3.4, 3.4], [-2.5, 2.5], { grid: true });
    const a = 1.25, b = 1.0, c = Math.sqrt(a * a + b * b);
    const mk = (sign) => { let d = ''; for (let i = 0; i <= 80; i++) { const tt = -1.45 + (2.9 * i) / 80; const x = sign * a * Math.cosh(tt), y = b * Math.sinh(tt); d += (i ? ' L' : 'M') + co.sx(x).toFixed(1) + ',' + co.sy(y).toFixed(1); } return d; };
    let s = co.axes;
    s += pathEl(co.pathOf((x) => 0.8 * x, -3.2, 3.2), { stroke: P.amber, sw: 1.8, dash: '6 5', clip: true });
    s += pathEl(co.pathOf((x) => -0.8 * x, -3.2, 3.2), { stroke: P.amber, sw: 1.8, dash: '6 5', clip: true });
    s += pathEl(mk(1), { stroke: P.coral, sw: 3.2, clip: true }) + pathEl(mk(-1), { stroke: P.coral, sw: 3.2, clip: true });
    s += dot(co.sx(-c), co.sy(0), 5.5, P.ink) + dot(co.sx(c), co.sy(0), 5.5, P.ink);
    s += t(co.sx(-c) - 2, co.sy(0) + 20, 'F₁', { size: 12.5, fill: P.ink, weight: 700, anchor: 'middle' });
    s += t(co.sx(c) + 2, co.sy(0) + 20, 'F₂', { size: 12.5, fill: P.ink, weight: 700, anchor: 'middle' });
    const tt = 0.78; const Px = a * Math.cosh(tt), Py = b * Math.sinh(tt);
    s += ln(co.sx(-c), co.sy(0), co.sx(Px), co.sy(Py), { stroke: P.green, sw: 2.2 });
    s += ln(co.sx(c), co.sy(0), co.sx(Px), co.sy(Py), { stroke: P.green, sw: 2.2 });
    s += dot(co.sx(Px), co.sy(Py), 5.5, P.ink);
    s += t(co.sx(Px) + 8, co.sy(Py) - 6, 'P', { size: 14, fill: P.ink, weight: 700 });
    s += t(co.sx(2.05), co.sy(1.9), '渐近线 y = ±(b/a)x', { size: 12.5, fill: P.amberD, weight: 700 });
    s += pill(96, 98, '||PF₁| − |PF₂|| = 2a', { bg: P.coral, size: 13.5 });
    s += t(430, 356, 'x²/a² − y²/b² = 1（焦点在 x 轴）', { size: 13, fill: P.sub });
    return s;
  })()
);

put('kp-parabola', P.green, { title: '抛物线：到焦点和准线一样远', caption: '抛物线上任意一点 P：到焦点的距离 = 到准线的距离，这就是它最核心的定义' },
  (() => {
    const co = coord({ l: 92, r: 636, b: 330, t: 86 }, [-3.0, 5.0], [-3.3, 3.3], { grid: true });
    let s = co.axes;
    // 准线 x = -1
    s += ln(co.sx(-1), co.t, co.sx(-1), co.b, { stroke: P.coral, sw: 2.4, dash: '7 5' });
    s += t(co.sx(-1) - 8, co.t + 10, '准线 x = -1', { size: 12.5, fill: P.coral, weight: 700, anchor: 'end' });
    s += dot(co.sx(1), co.sy(0), 5.8, P.coral);
    s += t(co.sx(1) + 4, co.sy(0) + 22, 'F(1, 0)', { size: 13, fill: P.coral, weight: 700 });
    // 曲线 x = y^2/4
    const d = co.pathOf((y) => y * y / 4, -3.3, 3.3, 200);
    // 由于 pathOf 按 x 参数，这里直接用坐标变换：交换 x/y 手工生成
    let dd = '';
    for (let i = 0; i <= 160; i++) { const y = -3.25 + (6.5 * i) / 160; const x = (y * y) / 4; dd += (i ? ' L' : 'M') + co.sx(x).toFixed(1) + ',' + co.sy(y).toFixed(1); }
    s += pathEl(dd, { stroke: P.green, sw: 3.2, clip: true });
    // P(1,2)
    s += ln(co.sx(1), co.sy(2), co.sx(1), co.sy(0), { stroke: P.blue, sw: 3 });
    s += ln(co.sx(1), co.sy(2), co.sx(-1), co.sy(2), { stroke: P.blue, sw: 3 });
    s += dot(co.sx(1), co.sy(2), 6, P.ink) + dot(co.sx(-1), co.sy(2), 5.5, P.blue);
    s += t(co.sx(1) + 10, co.sy(2) - 8, 'P', { size: 14, fill: P.ink, weight: 700 });
    s += t(co.sx(-1) - 6, co.sy(2) - 10, 'Q', { size: 14, fill: P.blueD, weight: 700, anchor: 'end' });
    s += t(co.sx(1.08), co.sy(1.0), '|PF| = 2', { size: 12.5, fill: P.blueD, weight: 700 });
    s += t(co.sx(-0.9), co.sy(2) + 22, '|PQ| = 2', { size: 12.5, fill: P.blueD, weight: 700 });
    s += pill(96, 348, '|PF| = |PQ| ：到焦点的距离 = 到准线的距离', { bg: P.green, size: 13 });
    s += t(486, 352, 'y² = 2px，焦点 (p/2, 0)', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-conic-line', P.blue, { title: '直线与圆锥曲线：联立 → 韦达', caption: '把直线代进椭圆得到一个一元二次方程；两根之和、两根之积就是弦长与面积的钥匙' },
  (() => {
    const cx = 262, cy = 222, rx = 158, ry = 100;
    const A = [cx + rx * Math.cos((152 * Math.PI) / 180), cy - ry * Math.sin((152 * Math.PI) / 180)];
    const B = [cx + rx * Math.cos((14 * Math.PI) / 180), cy - ry * Math.sin((14 * Math.PI) / 180)];
    let s = '';
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${P.blueL}" stroke="${P.blue}" stroke-width="3" opacity=".85"/>`;
    s += ln(A[0], A[1], B[0], B[1], { stroke: P.coral, sw: 3.4 });
    s += dot(A[0], A[1], 6, P.coral) + dot(B[0], B[1], 6, P.coral);
    s += t(A[0] - 16, A[1] - 6, 'A(x₁, y₁)', { size: 12.5, fill: P.coral, weight: 700 });
    s += t(B[0] - 36, B[1] + 24, 'B(x₂, y₂)', { size: 12.5, fill: P.coral, weight: 700 });
    s += t((A[0] + B[0]) / 2 - 20, (A[1] + B[1]) / 2 - 12, '弦 AB', { size: 14, fill: P.coral, weight: 700 });
    // 右卡片
    s += r(452, 90, 236, 238, { fill: '#fff', rx: 18, stroke: P.line });
    s += t(470, 120, '固定四步套路', { size: 15, fill: P.ink, weight: 700 });
    const steps = ['① 设直线 y = kx + m', '② 代入曲线 → 一元二次方程', '③ 韦达：x₁+x₂、x₁x₂', '④ 弦长 / 中点 / 面积 / 斜率'];
    steps.forEach((st, i) => {
      s += r(468, 136 + i * 44, 8, 28, { fill: i % 2 ? P.amber : P.blue, rx: 4 });
      s += t(486, 156 + i * 44, st, { size: 13, fill: P.ink, weight: 550 });
    });
    s += t(470, 318, '判别式 Δ > 0 才有两个交点', { size: 12, fill: P.sub });
    s += pill(58, 346, '算不下去时问自己：韦达代进了吗？', { bg: P.blue, size: 13 });
    return s;
  })()
);

put('kp-conic-fixed', P.violet, { title: '定点定值：先猜后证', caption: '不管直线怎么转，都经过同一个点（定点）；或者某个乘积、斜率和永远不变（定值）' },
  (() => {
    const co = coord({ l: 96, r: 610, b: 322, t: 90 }, [-1, 4.6], [-1.4, 3.4], { grid: true });
    let s = co.axes;
    const F = [1.4, 0.9];
    const lines = [[-0.5, 2.6, P.blue], [0.1, 2.9, P.green], [0.6, 2.4, P.amber]];
    for (const [slope, xr, color] of lines) {
      const y1 = F[1] + slope * (0 - F[0]); const y2 = F[1] + slope * (xr - F[0]);
      if (y1 < -1.3 || y2 < -1.3) continue;
      s += pathEl(co.pathOf((x) => F[1] + slope * (x - F[0]), 0.05, xr), { stroke: color, sw: 2.4, clip: true, dash: '7 4' });
    }
    s += c(co.sx(F[0]), co.sy(F[1]), 13, { fill: 'none', stroke: P.violet, sw: 2.4 });
    s += dot(co.sx(F[0]), co.sy(F[1]), 6.5, P.violet);
    s += t(co.sx(F[0]) + 16, co.sy(F[1]) - 12, '定点 F', { size: 15, fill: P.violetD, weight: 700 });
    s += r(432, 96, 252, 138, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(450, 126, '先猜后证', { size: 15, fill: P.ink, weight: 700 });
    s += t(450, 154, '① 取特殊直线（如水平/垂直）', { size: 12.5, fill: P.ink });
    s += t(450, 178, '   先算出定点/定值是多少', { size: 12.5, fill: P.ink });
    s += t(450, 202, '② 一般情况用韦达定理消参证明', { size: 12.5, fill: P.ink });
    s += t(450, 224, '   所有参数刚好消掉 = 定值', { size: 12.5, fill: P.greenD, weight: 700 });
    s += pill(96, 344, '定值问题：把目标写成关于 m 的式子，看参数能否消掉', { bg: P.violet, size: 13 });
    return s;
  })()
);

put('kp-conic-range', P.amber, { title: '范围与最值：把目标变成一个变量的函数', caption: '动点在曲线上跑，要求距离/面积的最大最小值：把它写成只含一个变量的式子，再看它的高低' },
  (() => {
    const cx = 270, cy = 214, rx = 168, ry = 100;
    let s = '';
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${P.amberL}" stroke="${P.amber}" stroke-width="3" opacity=".9"/>`;
    const Pt = [cx + rx * Math.cos(0.75), cy - ry * Math.sin(0.75)];
    const Q = [520, 128];
    s += ln(Pt[0], Pt[1], Q[0], Q[1], { stroke: P.coral, sw: 3.2 });
    s += dot(Pt[0], Pt[1], 6.5, P.coral) + dot(Q[0], Q[1], 6, P.ink);
    s += t(Pt[0] + 8, Pt[1] - 10, '动点 P', { size: 13.5, fill: P.coral, weight: 700 });
    s += t(Q[0] + 10, Q[1] - 8, '定点 Q', { size: 13.5, fill: P.ink, weight: 700 });
    s += t((Pt[0] + Q[0]) / 2, (Pt[1] + Q[1]) / 2 - 12, '|PQ| = ?', { size: 15, fill: P.coral, weight: 700, anchor: 'middle' });
    // 运动方向弧箭头
    const arc = `M ${cx + rx * Math.cos(1.02)} ${cy - ry * Math.sin(1.02)} A ${rx} ${ry} 0 0 1 ${cx + rx * Math.cos(0.42)} ${cy - ry * Math.sin(0.42)}`;
    s += pathEl(arc, { stroke: P.violet, sw: 2.6, dash: '6 4' }) + arrowHead(cx + rx * Math.cos(0.5), cy - ry * Math.sin(0.5), cx + rx * Math.cos(0.42), cy - ry * Math.sin(0.42), P.violet, 10);
    s += r(60, 88, 246, 88, { fill: '#fff', rx: 15, stroke: P.line });
    s += t(76, 116, '目标：|PQ| 的最大值和最小值', { size: 13.5, fill: P.ink, weight: 700 });
    s += t(76, 142, '方法：设 P(坐标) → 写出 |PQ|', { size: 12.5, fill: P.ink });
    s += t(76, 164, '→ 变成一个变量的函数 → 求最值', { size: 12.5, fill: P.greenD, weight: 700 });
    s += pill(60, 350, '常用工具：判别式、基本不等式、导数、几何意义', { bg: P.amber, size: 13 });
    return s;
  })()
);

put('kp-arith', P.blue, { title: '等差数列：每步都跨同样大的一步', caption: '相邻两项的差固定不变（公差 d）：aₙ = a₁ + (n−1)d，知道三个就能求另外两个' },
  (() => {
    let s = '';
    const vals = [-2, 0, 2, 4, 6];
    const x0 = 78, y0 = 316, dx = 114, dy = 40;
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * dx, y = y0 - i * dy;
      const nx = x + dx, ny = y - dy;
      if (i < 4) {
        s += ln(x, y, nx - 12, y, { stroke: P.line, sw: 2 });
        s += arrow(nx - 12, y, nx - 12, ny, { stroke: P.sub, sw: 1.6, headSize: 7, dash: '3 4' });
        s += c(nx - 12, y, 17, { fill: P.amberL, stroke: P.amber, sw: 2 });
        s += t(nx - 12, y + 5, '+d', { size: 12.5, fill: P.amberD, weight: 700, anchor: 'middle' });
      }
      s += dot(x, y, 8, P.blue);
      s += t(x, y - 16, `a${'₁₂₃₄₅'[i]} = ${vals[i]}`, { size: 14, fill: P.blueD, weight: 700, anchor: 'middle' });
    }
    s += t(78, 362, 'aₙ = a₁ + (n − 1)d', { size: 16, fill: P.ink, weight: 700 });
    s += pill(300, 340, '知三求二：a₁、d、n、aₙ、Sₙ', { bg: P.blue, size: 13 });
    s += t(520, 362, '下标和相等 ⇒ 对应项和相等', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-geo', P.green, { title: '等比数列：每一步都乘同一个倍数', caption: '后一项 ÷ 前一项 = q（公比，固定倍数）：1 → 2 → 4 → 8，越滚越大（或越缩越小）' },
  (() => {
    let s = '';
    const vals = [1, 2, 4, 8]; const hs = [22, 42, 82, 156]; const base = 316; const colors = [P.blue, P.green, P.amber, P.coral]; const cols = [P.blueL, P.greenL, P.amberL, P.coralL];
    vals.forEach((v, i) => {
      const x = 80 + i * 132; const h = hs[i];
      s += r(x, base - h, 82, h, { fill: cols[i], rx: 12, stroke: colors[i], sw: 2.4 });
      s += t(x + 41, base - h - 10, String(v), { size: 15, fill: colors[i], weight: 700, anchor: 'middle' });
      if (i < 3) { s += t(x + 106, base - 24, '×2', { size: 15, fill: P.sub, weight: 700, anchor: 'middle' }); s += arrow(x + 88, base - 24, x + 126, base - 24, { stroke: P.sub, sw: 1.8, headSize: 7 }); }
    });
    s += t(80, 356, 'aₙ = a₁·qⁿ⁻¹', { size: 16, fill: P.ink, weight: 700 });
    s += pill(232, 336, 'q = 后一项 ÷ 前一项', { bg: P.green, size: 13 });
    s += t(468, 360, 'q = 1 时是常数列，别忘了分类', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-seq-sum', P.amber, { title: '数列求和：错位相减与裂项相消', caption: '错位相减：乘一个 q 把队列错开一格，再相减，中间全抵消；裂项：一项拆成两项，前后相消' },
  (() => {
    let s = '';
    const labels1 = ['a₁', 'a₂', 'a₃', 'a₄', 'a₅'];
    const labels2 = ['q·a₁', 'q·a₂', 'q·a₃', 'q·a₄', 'q·a₅'];
    labels1.forEach((l, i) => {
      s += r(60 + i * 96, 104, 86, 48, { fill: P.blueL, rx: 11, stroke: P.blue, sw: 2 });
      s += t(103 + i * 96, 134, l, { size: 14, fill: P.blueD, weight: 700, anchor: 'middle' });
    });
    s += t(60, 94, 'S = a₁ + a₂ + a₃ + a₄ + a₅', { size: 13.5, fill: P.blueD, weight: 700 });
    labels2.forEach((l, i) => {
      s += r(120 + i * 96, 186, 86, 48, { fill: P.amberL, rx: 11, stroke: P.amber, sw: 2 });
      s += t(163 + i * 96, 216, l, { size: 14, fill: P.amberD, weight: 700, anchor: 'middle' });
    });
    s += t(60, 176, 'qS =       q·a₁ + q·a₂ + q·a₃ + q·a₄ + q·a₅', { size: 13.5, fill: P.amberD, weight: 700 });
    // 中间抵消区
    s += ln(156, 152, 596, 186, { stroke: P.green, sw: 1.6, dash: '4 5', opacity: 0.8 });
    s += r(160, 246, 420, 44, { fill: P.greenL, rx: 12, stroke: P.green, sw: 2 });
    s += t(370, 274, '(1 − q)S = a₁ − q·a₅  ← 中间全部抵消，只剩头尾', { size: 13.5, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += pill(60, 314, '错位相减：等差 × 等比', { bg: P.blue, size: 13 });
    s += pill(302, 314, '裂项相消：1/(n(n+1)) = 1/n − 1/(n+1)', { bg: P.amber, size: 12.5 });
    s += t(60, 372, '算完记得检查：第一项对不对？n = 1 时成不成立？', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-seq-recur', P.green, { title: '递推数列：多米诺骨牌', caption: '知道前一项，按固定规则推出后一项；遇到陌生递推，就构造一个熟悉的等差或等比数列' },
  (() => {
    let s = '';
    const xs = [62, 232, 402, 572]; const names = ['a₁', 'a₂', 'a₃', 'a₄'];
    xs.forEach((x, i) => {
      s += r(x, 128, 88, 62, { fill: i % 2 ? P.greenL : P.blueL, rx: 14, stroke: i % 2 ? P.green : P.blue, sw: 2.4 });
      s += t(x + 44, 166, names[i], { size: 17, fill: i % 2 ? P.greenD : P.blueD, weight: 700, anchor: 'middle' });
      if (i < 3) {
        s += arrow(x + 92, 159, x + 162, 159, { stroke: P.sub, sw: 2.4, headSize: 9 });
        s += c(x + 127, 131, 18, { fill: P.amberL, stroke: P.amber, sw: 2 });
        s += t(x + 127, 136, '+3', { size: 12.5, fill: P.amberD, weight: 700, anchor: 'middle' });
      }
    });
    s += t(562, 172, '…', { size: 22, fill: P.sub, weight: 700 });
    s += r(60, 232, 600, 96, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(80, 262, '遇到 aₙ₊₁ = p·aₙ + q（陌生时）：', { size: 14, fill: P.ink, weight: 700 });
    s += t(80, 290, '设 bₙ = aₙ + c，让 bₙ 变成等比数列（待定系数求 c）', { size: 13, fill: P.ink });
    s += t(80, 314, '先求 bₙ 的通项，再减回 c，就得到 aₙ', { size: 13, fill: P.greenD, weight: 700 });
    s += pill(60, 344, '递推 = 多米诺骨牌：前一块倒了，下一块才会倒', { bg: P.green, size: 13 });
    return s;
  })()
);

put('kp-deriv-basic', P.blue, { title: '导数的几何意义：切线的斜率', caption: '函数图像上某一点切线的斜率，就是这一点的导数 f′(x₀)；也等于这一瞬间的变化快慢' },
  (() => {
    const co = coord({ l: 94, r: 636, b: 326, t: 88 }, [-0.4, 4.4], [-1.6, 5.2], { grid: true });
    let s = co.axes;
    s += pathEl(co.pathOf((x) => 0.5 * x * x, -0.2, 3.22), { stroke: P.blue, sw: 3.2, clip: true });
    s += pathEl(co.pathOf((x) => 2 * x - 2, 0.3, 4.2), { stroke: P.amber, sw: 2.6, clip: true });
    // 斜率三角形
    s += ln(co.sx(2), co.sy(2), co.sx(2.8), co.sy(2), { stroke: P.green, sw: 3 });
    s += ln(co.sx(2.8), co.sy(2), co.sx(2.8), co.sy(3.6), { stroke: P.coral, sw: 3 });
    s += t(co.sx(2.4), co.sy(2) + 20, 'Δx', { size: 13, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += t(co.sx(2.8) + 8, co.sy(2.85), 'Δy', { size: 13, fill: P.coral, weight: 700 });
    s += dot(co.sx(2), co.sy(2), 6.5, P.ink);
    s += t(co.sx(2) - 12, co.sy(2) - 10, '切点 (x₀, y₀)', { size: 13, fill: P.ink, weight: 700, anchor: 'end' });
    s += t(co.sx(3.25), co.sy(3.35), '切线：y − y₀ = f′(x₀)(x − x₀)', { size: 12.5, fill: P.amberD, weight: 700, anchor: 'end' });
    s += t(co.sx(2.75), co.sy(4.9), 'y = ½x²', { size: 14, fill: P.blueD, weight: 700 });
    s += pill(96, 350, '导数 = 切线斜率 = 瞬时变化率（陡不陡）', { bg: P.blue, size: 13 });
    return s;
  })()
);

put('kp-deriv-mono', P.green, { title: '导数判断单调：上坡与下坡', caption: '导数大于 0 是上坡（增），小于 0 是下坡（减）；从增变减的地方是极大值，从减变增的地方是极小值' },
  (() => {
    const co = coord({ l: 94, r: 634, b: 310, t: 88 }, [-2.4, 2.9], [-2.4, 2.9], { grid: true });
    const f = (x) => (x * x * x) / 3 - x;
    let s = co.axes;
    s += pathEl(co.pathOf(f, -2.3, 2.3), { stroke: P.blue, sw: 3.2, clip: true });
    s += dot(co.sx(-1), co.sy(2 / 3), 6.5, P.coral) + dot(co.sx(1), co.sy(-2 / 3), 6.5, P.green);
    s += t(co.sx(-1) - 10, co.sy(2 / 3) - 14, '极大值', { size: 13, fill: P.coral, weight: 700, anchor: 'end' });
    s += t(co.sx(1) + 12, co.sy(-2 / 3) + 22, '极小值', { size: 13, fill: P.greenD, weight: 700 });
    s += t(co.sx(-1.95), co.sy(1.6), '上坡 ↗', { size: 13, fill: P.greenD, weight: 700 });
    s += t(co.sx(-0.15), co.sy(1.0), '下坡 ↘', { size: 13, fill: P.coral, weight: 700 });
    s += t(co.sx(1.3), co.sy(2.2), '又上坡 ↗', { size: 13, fill: P.greenD, weight: 700 });
    // 符号条
    let x = 54;
    const chips = [['f′ > 0 增', P.green], ['f′ = 0', P.amber], ['f′ < 0 减', P.coral], ['f′ = 0', P.amber], ['f′ > 0 增', P.green]];
    for (const [txt, bg] of chips) { const p = pill(x, 336, txt, { bg, size: 12.5 }); s += p.svg; x += p.w + 7; }
    return s;
  })()
);

put('kp-deriv-zero', P.violet, { title: '参数与零点：水平线上下移动', caption: '把参数 k 看成一条水平线的高度：它和曲线有几个交点，方程就有几个解' },
  (() => {
    const co = coord({ l: 94, r: 640, b: 326, t: 86 }, [-2.8, 2.8], [-1.8, 2.9], { grid: true });
    const f = (x) => 0.5 * x * x * x - 1.5 * x + 1;
    let s = co.axes;
    s += pathEl(co.pathOf(f, -2.6, 2.6), { stroke: P.blue, sw: 3.1, clip: true });
    s += ln(co.l, co.sy(0.9), co.r, co.sy(0.9), { stroke: P.amber, sw: 2.2, dash: '7 5' });
    s += ln(co.l, co.sy(2.3), co.r, co.sy(2.3), { stroke: P.coral, sw: 2.2, dash: '7 5' });
    const roots = [-1.765, 0.066, 1.705];
    roots.forEach((x, i) => { s += dot(co.sx(x), co.sy(0.9), 6, P.coral); s += numBadge(co.sx(x), co.sy(0.9) - 18, i + 1); });
    s += dot(co.sx(2.06), co.sy(2.3), 6, P.coral);
    s += t(co.r - 4, co.sy(0.9) - 8, 'k = 0.9 → 3 个零点', { size: 12.5, fill: P.amberD, weight: 700, anchor: 'end' });
    s += t(co.r - 4, co.sy(2.3) - 8, 'k = 2.3 → 1 个零点', { size: 12.5, fill: P.coral, weight: 700, anchor: 'end' });
    s += arrow(co.sx(-2.3), co.sy(1.15), co.sx(-2.3), co.sy(2.1), { stroke: P.sub, sw: 2.2, headSize: 9 });
    s += t(co.sx(-2.55), co.sy(1.6), 'k 变大', { size: 12.5, fill: P.sub, weight: 600 });
    s += pill(96, 346, '分离参数：让 k 单独在一边，画“水平线 + 曲线”', { bg: P.violet, size: 13 });
    return s;
  })()
);

put('kp-deriv-proof', P.coral, { title: '导数证明不等式：切线是最好的“替身”', caption: '很多复杂不等式，都来自一条熟悉的切线：eˣ 的图像永远在直线 y = x + 1 的上方（只在 x = 0 处碰到）' },
  (() => {
    const co = coord({ l: 96, r: 634, b: 326, t: 88 }, [-2.1, 2.1], [-1.3, 4.3], { grid: true });
    let s = co.axes;
    s += pathEl(co.pathOf((x) => Math.exp(x), -2.05, 1.44), { stroke: P.blue, sw: 3.3, clip: true });
    s += pathEl(co.pathOf((x) => x + 1, -2.05, 2.05), { stroke: P.amber, sw: 2.8, clip: true });
    s += dot(co.sx(0), co.sy(1), 6.5, P.coral);
    s += t(co.sx(0) + 12, co.sy(1) - 12, '切点 (0, 1)', { size: 13, fill: P.coral, weight: 700 });
    s += t(co.sx(1.42), co.sy(3.75), 'y = eˣ', { size: 14.5, fill: P.blueD, weight: 700, anchor: 'end' });
    s += t(co.sx(-1.9), co.sy(-0.45), 'y = x + 1', { size: 13.5, fill: P.amberD, weight: 700 });
    s += pill(196, 338, 'eˣ ≥ x + 1（x = 0 时取等号）', { bg: P.coral, size: 13.5 });
    s += t(470, 360, '证明不等式：移项构造函数 → 求导找最小值 ≥ 0', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-counting', P.amber, { title: '计数原理：分步用乘法，分类用加法', caption: '完成一件事要经过几个步骤，每步有若干种选择，总数就把每步的选择数乘起来' },
  (() => {
    let s = '';
    const boxes = [
      { x: 56, title: '选颜色', n: '3 种', dots: [P.coral, P.blue, P.green] },
      { x: 266, title: '选图案', n: '2 种', dots: [P.violet, P.amber] },
      { x: 476, title: '选字母', n: '4 种', dots: [P.blue, P.green, P.coral, P.violet] },
    ];
    boxes.forEach((b, i) => {
      s += r(b.x, 146, 158, 106, { fill: '#fff', rx: 16, stroke: [P.blue, P.amber, P.green][i], sw: 2.6 });
      s += t(b.x + 79, 178, b.title, { size: 15, fill: P.ink, weight: 700, anchor: 'middle' });
      s += t(b.x + 79, 204, b.n, { size: 14, fill: [P.blueD, P.amberD, P.greenD][i], weight: 700, anchor: 'middle' });
      b.dots.forEach((col, j) => { s += c(b.x + 79 - ((b.dots.length - 1) * 16) / 2 + j * 16, 228, 6, { fill: col }); });
      if (i < 2) {
        s += t(b.x + 183, 194, '×', { size: 26, fill: P.sub, weight: 700, anchor: 'middle' });
        s += arrow(b.x + 168, 200, b.x + 198, 200, { stroke: P.sub, sw: 2, headSize: 8 });
      }
    });
    s += r(56, 284, 578, 54, { fill: P.greenL, rx: 15, stroke: P.green, sw: 2 });
    s += t(345, 318, '总数 = 3 × 2 × 4 = 24 种不同的搭配', { size: 17, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += pill(56, 98, '分步完成 → 用乘法', { bg: P.blue, size: 13 });
    s += t(434, 118, '分类完成（要么…要么…）→ 用加法', { size: 13, fill: P.sub, weight: 600 });
    return s;
  })()
);

put('kp-cond-prob', P.blue, { title: '条件概率：在“已经发生”的圈子里看', caption: '条件概率就是在 A 已经发生的前提下，B 发生的概率；画一棵概率树，把路径上的概率相乘' },
  (() => {
    let s = '';
    const root = [70, 226], nA = [296, 146], nAb = [296, 310];
    const lB = [560, 92], lBb = [560, 176], lB2 = [560, 276], lB2b = [560, 352];
    const edge = (a, b, label, hi, lx, ly) => ln(a[0], a[1], b[0], b[1], { stroke: hi ? P.coral : P.sub, sw: hi ? 3.8 : 2, opacity: hi ? 1 : 0.65 }) + t(lx, ly, label, { size: 13, fill: hi ? P.coral : P.sub, weight: 700, anchor: 'middle' });
    s += edge(root, nA, 'A：0.6', true, 178, 160) + edge(root, nAb, 'Ā：0.4', false, 176, 296);
    s += edge(nA, lB, 'B｜A：0.5', true, 426, 104) + edge(nA, lBb, 'B̄｜A：0.5', false, 426, 178);
    s += edge(nAb, lB2, 'B｜Ā：0.3', false, 426, 280) + edge(nAb, lB2b, 'B̄｜Ā：0.7', false, 426, 344);
    s += c(root[0], root[1], 9, { fill: P.ink }) + c(nA[0], nA[1], 22, { fill: P.coralL, stroke: P.coral, sw: 2.4 }) + c(nAb[0], nAb[1], 22, { fill: P.blueL, stroke: P.blue, sw: 2.4 });
    s += t(nA[0], nA[1] + 5, 'A', { size: 15, fill: P.coral, weight: 700, anchor: 'middle' });
    s += t(nAb[0], nAb[1] + 5, 'Ā', { size: 15, fill: P.blueD, weight: 700, anchor: 'middle' });
    [[lB, 'B'], [lBb, 'B̄'], [lB2, 'B'], [lB2b, 'B̄']].forEach(([p, lab], i) => {
      s += c(p[0], p[1], 20, { fill: i < 2 ? P.greenL : '#F4F1E8', stroke: i < 2 ? P.green : P.sub, sw: 2 });
      s += t(p[0], p[1] + 5, lab, { size: 14, fill: P.ink, weight: 700, anchor: 'middle' });
    });
    s += r(96, 342, 440, 44, { fill: P.coralL, rx: 13, stroke: P.coral, sw: 1.8 });
    s += t(316, 370, 'P(AB) = P(A) × P(B|A) = 0.6 × 0.5 = 0.3', { size: 14, fill: P.coral, weight: 700, anchor: 'middle' });
    return s;
  })()
);

put('kp-dist', P.green, { title: '分布列与数学期望：概率的“重心”', caption: '把每个可能取值和它的概率列成表，就是分布列；期望 E(X) 是按概率加权的平均，相当于重心' },
  (() => {
    let s = '';
    const base = 306, maxH = 190;
    const data = [[0, 0.15], [1, 0.35], [2, 0.35], [3, 0.15]];
    const xc = [150, 292, 434, 576];
    s += ln(88, base, 640, base, { stroke: P.sub, sw: 2, head: true, headSize: 8 });
    data.forEach(([x, p], i) => {
      const h = p * maxH * 1.9;
      s += r(xc[i] - 44, base - h, 88, h, { fill: P.greenL, rx: 10, stroke: P.green, sw: 2.4 });
      s += t(xc[i], base - h - 10, `p = ${p}`, { size: 13, fill: P.greenD, weight: 700, anchor: 'middle' });
      s += t(xc[i], base + 24, `X = ${x}`, { size: 14, fill: P.ink, weight: 600, anchor: 'middle' });
    });
    const ex = (150 + 292) / 2 + 71; // 1.5 的位置：在 1 与 2 中间
    s += ln(361, 96, 361, base - 8, { stroke: P.coral, sw: 2.4, dash: '6 5' });
    s += dot(361, base - 4, 6, P.coral);
    s += pillC(361, 88, 'E(X) = 1.5（重心）', { bg: P.coral, size: 13 });
    s += pill(96, 344, 'E(X) = Σ xᵢpᵢ = 0×0.15 + 1×0.35 + 2×0.35 + 3×0.15 = 1.5', { bg: P.green, size: 12.5 });
    return s;
  })()
);

put('kp-normal', P.violet, { title: '正态分布：中间高、两边低、左右对称', caption: '钟形曲线以 μ 为中心左右对称；约 68% 的数据落在 μ±σ 内，约 95% 落在 μ±2σ 内' },
  (() => {
    const co = coord({ l: 90, r: 636, b: 314, t: 96 }, [-3.4, 3.4], [0, 0.47], {});
    const f = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
    let s = co.axes;
    // 阴影 ±1
    let d = '';
    for (let i = 0; i <= 80; i++) { const x = -1 + (2 * i) / 80; d += (i ? ' L' : 'M') + co.sx(x).toFixed(1) + ',' + co.sy(f(x)).toFixed(1); }
    d += ` L ${co.sx(1).toFixed(1)},${co.sy(0)} L ${co.sx(-1).toFixed(1)},${co.sy(0)} Z`;
    s += pathEl(d, { fill: P.greenL, stroke: 'none', sw: 0, opacity: 0.95 });
    s += pathEl(co.pathOf(f, -3.3, 3.3), { stroke: P.violet, sw: 3.2, clip: true });
    [-2, -1, 0, 1, 2].forEach((k) => { s += ln(co.sx(k), co.sy(0.02), co.sx(k), co.sy(0.42), { stroke: P.sub, sw: 1.2, dash: '3 5', opacity: 0.5 }); });
    s += t(co.sx(0), co.sy(0.022) + 18, 'μ', { size: 14, fill: P.ink, weight: 700, anchor: 'middle' });
    s += t(co.sx(-1), co.sy(0.022) + 18, 'μ−σ', { size: 12.5, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(1), co.sy(0.022) + 18, 'μ+σ', { size: 12.5, fill: P.sub, anchor: 'middle' });
    s += t(co.sx(0), co.sy(0.44), '68.3%', { size: 14, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += pill(96, 98, 'μ±2σ 内约 95.4%', { bg: P.violet, size: 13 });
    s += pill(350, 344, '中间高、两边低、左右对称', { bg: P.green, size: 13 });
    s += t(560, 364, '3σ 原则：超过 3σ 几乎不可能', { size: 12, fill: P.sub, anchor: 'middle' });
    return s;
  })()
);

// ======================= 3. 高三 =======================
put('kp-new-def-seq', P.violet, { title: '数列新定义：把定义逐条翻译成式子', caption: '别被新符号吓到：逐条翻译定义，第(1)问代入验证就能拿分，第(2)问构造，第(3)问反证' },
  (() => {
    let s = '';
    s += r(44, 86, 250, 246, { fill: '#fff', rx: 18, stroke: P.violet, sw: 2.4 });
    s += pill(60, 100, '定义：数列具有性质 P(m)', { bg: P.violet, size: 13 });
    const lines = [['① 每一项都是正数', 'aₙ > 0'], ['② 有上界（不会无限大）', '存在 T，aₙ ≤ T'], ['③ 递推关系', 'aₙ + aₙ₊₁ = m·aₙ₊₂']];
    lines.forEach((l, i) => {
      s += t(62, 164 + i * 52, l[0], { size: 12.5, fill: P.sub });
      s += t(62, 186 + i * 52, l[1], { size: 14.5, fill: P.ink, weight: 700 });
    });
    s += t(62, 316, '把“性质”翻译成 3 个可以计算的式子', { size: 12, fill: P.violetD, weight: 600 });
    s += arrow(304, 208, 348, 208, { stroke: P.sub, sw: 2.6, headSize: 10 });
    s += t(326, 192, '翻译', { size: 12.5, fill: P.sub, weight: 700, anchor: 'middle' });
    const rows = [['第(1)问', '代入验证 → 直接写出 m、T', P.green, P.greenL], ['第(2)问', '构造等比 / 特征方程求通项', P.amber, P.amberL], ['第(3)问', '反证、归纳、有界性分析', P.coral, P.coralL]];
    rows.forEach(([a, b, col, colL], i) => {
      s += r(362, 92 + i * 76, 310, 60, { fill: colL, rx: 14, stroke: col, sw: 2 });
      s += pill(374, 108 + i * 76, a, { bg: col, size: 12.5 });
      s += t(464, 140 + i * 76, b, { size: 13.5, fill: P.ink, weight: 650 });
    });
    // 底部数列小条
    const tiles = ['3', '2', '3.5', '3.25', '3.125'];
    tiles.forEach((v, i) => {
      s += r(60 + i * 86, 344, 72, 34, { fill: i % 2 ? P.violetL : P.blueL, rx: 10, stroke: i % 2 ? P.violet : P.blue, sw: 1.8 });
      s += t(96 + i * 86, 367, v, { size: 13.5, fill: P.ink, weight: 700, anchor: 'middle' });
    });
    s += t(500, 366, '越来越靠近 3（有上界）', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-new-def-set', P.blue, { title: '集合新定义：用一把尺子量集合的宽度', caption: 'Δ(X) 就是集合里最大元素减最小元素；交集为空时没有最大最小，Delta 也就不存在' },
  (() => {
    let s = '';
    const y = 222, X = (v) => 120 + (v + 2) * 80; // -2..4 → 120..600
    s += ln(70, y, 668, y, { stroke: P.sub, sw: 2.4, head: true, headSize: 9 });
    for (let v = -2; v <= 4; v++) { s += ln(X(v), y - 6, X(v), y + 6, { stroke: P.sub, sw: 2 }); s += t(X(v), y + 26, String(v), { size: 13, fill: P.sub, anchor: 'middle' }); }
    // X = [-1, 1]
    s += r(X(-1), y - 32, X(1) - X(-1), 24, { fill: P.blueL, rx: 8, stroke: P.blue, sw: 2.2 });
    s += t((X(-1) + X(1)) / 2, y - 15, 'X = [-1, 1]', { size: 13, fill: P.blueD, weight: 700, anchor: 'middle' });
    // Y = [0.5, 2.5]
    s += r(X(0.5), y - 66, X(2.5) - X(0.5), 24, { fill: P.amberL, rx: 8, stroke: P.amber, sw: 2.2, opacity: 0.95 });
    s += t((X(0.5) + X(2.5)) / 2, y - 49, 'Y = [b, b+3]', { size: 13, fill: P.amberD, weight: 700, anchor: 'middle' });
    // 刻度标注
    s += arrow(X(-1), y + 48, X(1), y + 48, { stroke: P.green, sw: 2.4, headSize: 8 });
    s += ln(X(-1), y + 48, X(-1), y - 2, { stroke: P.green, sw: 1.6, dash: '3 4' }) + ln(X(1), y + 48, X(1), y - 2, { stroke: P.green, sw: 1.6, dash: '3 4' });
    s += t((X(-1) + X(1)) / 2, y + 68, 'Δ(X) = M − m = 1 − (−1) = 2', { size: 14, fill: P.greenD, weight: 700, anchor: 'middle' });
    s += pill(74, 92, '先看懂新符号：Δ(X) = 最大值 − 最小值', { bg: P.blue, size: 13 });
    s += pill(410, 100, '交集为空 ⇒ Δ 不存在', { bg: P.coral, size: 12.5 });
    s += t(450, 350, '特值排除：代入具体区间算一算，再构造反例', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-innovation', P.violet, { title: '创新压轴：分问拿分，别交白卷', caption: '第(1)问看懂定义就能拿；第(2)问从特殊到一般找规律；第(3)问量力而行，写出构造和结论也有分' },
  (() => {
    let s = '';
    const steps = [
      { x: 58, y: 258, w: 168, h: 90, title: '第(1)问', sub: '稳拿基础分', bg: P.green, bgL: P.greenL, flag: '①' },
      { x: 258, y: 212, w: 168, h: 136, title: '第(2)问', sub: '抢中档分', bg: P.amber, bgL: P.amberL, flag: '②' },
      { x: 458, y: 156, w: 168, h: 192, title: '第(3)问', sub: '量力冲分', bg: P.violet, bgL: P.violetL, flag: '③' },
    ];
    for (const st of steps) {
      s += r(st.x, st.y, st.w, st.h, { fill: st.bgL, rx: 16, stroke: st.bg, sw: 2.6 });
      s += ln(st.x + st.w / 2, st.y, st.x + st.w / 2, st.y - 36, { stroke: st.bg, sw: 2.4 });
      s += poly([[st.x + st.w / 2, st.y - 36], [st.x + st.w / 2 + 40, st.y - 24], [st.x + st.w / 2, st.y - 12]], { fill: st.bg, opacity: 0.95 });
      s += t(st.x + 18, st.y + 36, st.title, { size: 18, fill: st.bg, weight: 700 });
      s += t(st.x + 18, st.y + 64, st.sub, { size: 13.5, fill: P.ink, weight: 600 });
    }
    s += t(74, 320, '代入特例，写出结论', { size: 12, fill: P.sub });
    s += t(274, 320, '算 n = 1, 2, 3 → 找规律 → 猜想', { size: 12, fill: P.sub });
    s += t(474, 320, '构造 / 反证 / 归纳，写清思路', { size: 12, fill: P.sub });
    s += arrow(232, 300, 252, 290, { stroke: P.sub, sw: 2.4, headSize: 9 }) + arrow(432, 290, 452, 280, { stroke: P.sub, sw: 2.4, headSize: 9 });
    s += pill(470, 92, '读定义三遍，逐字翻译成数学式子', { bg: P.violet, size: 13 });
    s += t(58, 372, '压轴题也是分步给分：写对一步，就有一分的收获', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-app-model', P.green, { title: '数学建模：把生活翻译成数学', caption: '读题圈出变量 → 设字母写关系 → 用工具求解 → 回到实际检查单位和范围' },
  (() => {
    let s = '';
    const chips = [['⭐ 天体星等', P.blue, 58], ['🚀 火箭速度', P.amber, 232], ['🛡 保险理赔', P.green, 406]];
    for (const [txt, col, x] of chips) {
      const p = pill(x, 92, txt, { bg: col, size: 13 });
      s += p.svg;
    }
    s += t(600, 112, '北京卷真实情境', { size: 12.5, fill: P.sub });
    const steps = [
      ['①', '读题找变量', '圈出“谁在变”', P.blue, P.blueL],
      ['②', '设量写关系', '用字母列式子', P.green, P.greenL],
      ['③', '选择工具求解', '函数 / 概率 / 数列', P.amber, P.amberL],
      ['④', '检验并作答', '单位、范围、实际意义', P.violet, P.violetL],
    ];
    steps.forEach(([n, title, sub, col, colL], i) => {
      const x = 44 + i * 160;
      s += r(x, 158, 142, 128, { fill: colL, rx: 16, stroke: col, sw: 2.4 });
      s += c(x + 32, 186, 16, { fill: col }) + t(x + 32, 191, n, { size: 15, fill: '#fff', weight: 700, anchor: 'middle' });
      s += t(x + 16, 232, title, { size: 14.5, fill: P.ink, weight: 700 });
      s += t(x + 16, 262, sub, { size: 12, fill: P.sub });
      if (i < 3) s += arrow(x + 146, 222, x + 158, 222, { stroke: P.sub, sw: 2.2, headSize: 8 });
    });
    s += pill(56, 318, '别急着算：先弄清楚每个字母在现实里代表什么', { bg: P.green, size: 13 });
    s += t(56, 374, '答案要符合实际：人数是整数、概率在 0–1、长度为正', { size: 12.5, fill: P.sub });
    return s;
  })()
);

put('kp-math-culture', P.amber, { title: '数学文化：古人的几何智慧', caption: '刘徽说：一个正方体可以切成 3 个阳马、6 个鳖臑；读古文先翻译成图形，再套体积公式' },
  (() => {
    const O = [86, 300], ex = [140, 18], ey = [-62, -40], ez = [0, -140];
    const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
    const X = add(O, ex), Y = add(O, ey), Z = add(O, ez), XY = add(X, ey), XZ = add(X, ez), YZ = add(Y, ez), XYZ = add(XY, ez);
    let s = '';
    s += poly([X, XY, XYZ, XZ], { fill: P.amberL, opacity: 0.7 });
    s += poly([Z, XZ, XYZ], { fill: P.blueL, opacity: 0.7 });
    const edges = [[O, X], [O, Y], [O, Z], [X, XY], [XY, Y], [XY, XYZ], [X, XZ], [XZ, XYZ], [Y, YZ], [YZ, XYZ], [Z, XZ], [Z, YZ]];
    for (const [a, b] of edges) s += ln(a[0], a[1], b[0], b[1], { stroke: P.ink, sw: 2 });
    // 内部切割线
    s += ln(Z[0], Z[1], XY[0], XY[1], { stroke: P.coral, sw: 2, dash: '5 4' });
    s += ln(X[0], X[1], YZ[0], YZ[1], { stroke: P.coral, sw: 2, dash: '5 4' });
    s += dot(Z[0], Z[1], 4, P.ink) + dot(X[0], X[1], 4, P.ink) + dot(XY[0], XY[1], 4, P.ink) + dot(YZ[0], YZ[1], 4, P.ink);
    s += t(118, 246, '鳖臑', { size: 15, fill: P.coral, weight: 700 });
    s += t(210, 210, '阳马', { size: 15, fill: P.amberD, weight: 700 });
    s += r(380, 96, 292, 164, { fill: '#fff', rx: 17, stroke: P.line });
    s += t(398, 126, '刘徽《九章算术注》', { size: 14, fill: P.ink, weight: 700 });
    s += t(398, 156, '斜解立方 → 得两堑堵', { size: 13, fill: P.ink });
    s += t(398, 182, '堑堵斜解 → 一阳马、一鳖臑', { size: 13, fill: P.ink });
    s += t(398, 208, '1 个正方体 = 3 阳马 = 6 鳖臑', { size: 13.5, fill: P.amberD, weight: 700 });
    s += t(398, 236, '所以 6 个鳖臑的体积和 = 1 个正方体', { size: 12.5, fill: P.greenD, weight: 600 });
    s += pill(60, 346, '读古文 → 翻译成图形 → 套体积公式', { bg: P.amber, size: 13 });
    return s;
  })()
);

put('kp-methods', P.blue, { title: '四大思想方法：解题的四把钥匙', caption: '遇到陌生题先问三句：能画图吗？要分类吗？能化成熟悉的吗？' },
  (() => {
    const cards = [
      { x: 50, y: 88, title: '数形结合', desc: '画个图，答案自己会说话', col: P.blue, colL: P.blueL, icon: 'graph' },
      { x: 368, y: 88, title: '分类讨论', desc: '拿不准就分情况，一类一类写', col: P.amber, colL: P.amberL, icon: 'branch' },
      { x: 50, y: 214, title: '化归转化', desc: '把陌生的变成熟悉的', col: P.green, colL: P.greenL, icon: 'transform' },
      { x: 368, y: 214, title: '函数方程', desc: '把等量关系写成 f(x) = 0', col: P.violet, colL: P.violetL, icon: 'fx' },
    ];
    let s = '';
    for (const cd of cards) {
      s += r(cd.x, cd.y, 300, 112, { fill: '#fff', rx: 17, stroke: P.line });
      s += r(cd.x, cd.y, 10, 112, { fill: cd.col, rx: 5 });
      s += t(cd.x + 28, cd.y + 40, cd.title, { size: 18, fill: cd.col, weight: 700 });
      s += t(cd.x + 28, cd.y + 72, cd.desc, { size: 13, fill: P.sub });
      const ix = cd.x + 236, iy = cd.y + 56;
      s += c(ix, iy, 30, { fill: cd.colL });
      if (cd.icon === 'graph') s += pathEl(`M ${ix - 18} ${iy + 12} L ${ix - 18} ${iy - 14} M ${ix - 18} ${iy + 12} L ${ix + 16} ${iy + 12}`, { stroke: cd.col, sw: 2 }) + pathEl(`M ${ix - 12} ${iy + 6} Q ${ix} ${iy - 16} ${ix + 14} ${iy - 4}`, { stroke: cd.col, sw: 2.6 });
      if (cd.icon === 'branch') s += ln(ix, iy - 12, ix, iy + 14, { stroke: cd.col, sw: 2.4 }) + ln(ix, iy - 2, ix - 14, iy + 10, { stroke: cd.col, sw: 2.4 }) + ln(ix, iy - 2, ix + 14, iy + 10, { stroke: cd.col, sw: 2.4 });
      if (cd.icon === 'transform') s += arrow(ix - 16, iy, ix + 14, iy, { stroke: cd.col, sw: 2.6, headSize: 8 }) + c(ix - 16, iy, 5, { fill: cd.col });
      if (cd.icon === 'fx') s += t(ix, iy + 7, 'f(x)', { size: 16, fill: cd.col, weight: 700, anchor: 'middle', italic: true });
    }
    s += t(360, 360, '遇到陌生题，先问三句：能画图吗？要分类吗？能化成熟悉的吗？', { size: 13, fill: P.sub, anchor: 'middle' });
    return s;
  })()
);

put('kp-exam-strategy', P.orange || P.amber, { title: '北京卷应试策略：120 分钟怎么花', caption: '选填 45 分钟、前三道解答 35 分钟、压轴 30 分钟、检查 10 分钟；先易后难，遇阻先跳' },
  (() => {
    let s = '';
    const cx = 190, cy = 218, rr = 92, sw = 34;
    const segs = [[45, P.blue, -45], [35, P.green, -80], [30, P.amber, -110], [10, P.violet, -10]];
    const total = 120;
    let acc = 0;
    segs.forEach(([m, col]) => {
      s += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="${col}" stroke-width="${sw}" pathLength="${total}" stroke-dasharray="${m - 1.5} ${total - m + 1.5}" stroke-dashoffset="${-acc}" transform="rotate(-90 ${cx} ${cy})" stroke-linecap="butt"/>`;
      acc += m;
    });
    s += t(cx, cy - 6, '120', { size: 32, fill: P.ink, weight: 700, anchor: 'middle' });
    s += t(cx, cy + 20, '分钟', { size: 14, fill: P.sub, anchor: 'middle' });
    const legend = [
      ['选填 45′', '前 7 题 + 前 3 空先稳拿，压轴选填别恋战', P.blue],
      ['前三解答 35′', '三角、立体几何、概率统计争取满分', P.green],
      ['压轴 30′', '解析几何 / 导数 / 新定义分问拿分', P.amber],
      ['检查 10′', '看填涂、符号、单位、取舍', P.violet],
    ];
    legend.forEach(([title, desc, col], i) => {
      s += c(372, 126 + i * 62, 9, { fill: col });
      s += t(392, 132 + i * 62, title, { size: 15.5, fill: col, weight: 700 });
      s += t(392, 156 + i * 62, desc, { size: 12.5, fill: P.sub });
    });
    s += pill(334, 344, '先易后难 · 遇阻先跳 · 压轴分问拿分', { bg: P.amber, size: 13 });
    return s;
  })()
);

put('kp-choice-hard', P.violet, { title: '选填压轴：四招搞定“看不懂”的题', caption: '特值排除、数形结合、构造反例、先猜后证；多空题先拿第一空，别和一道题死磕' },
  (() => {
    const cards = [
      ['特值排除', '代 x = 0、1 试试', P.blue, P.blueL, '①'],
      ['数形结合', '画图看交点和趋势', P.green, P.greenL, '②'],
      ['构造反例', '举一个反例就能排除', P.amber, P.amberL, '③'],
      ['先猜后证', '特殊位置先猜出答案', P.violet, P.violetL, '④'],
    ];
    let s = '';
    cards.forEach(([title, desc, col, colL, n], i) => {
      const x = 42 + i * 162;
      s += r(x, 108, 150, 176, { fill: '#fff', rx: 17, stroke: P.line });
      s += c(x + 75, 154, 34, { fill: colL });
      s += t(x + 75, 163, n, { size: 25, fill: col, weight: 700, anchor: 'middle' });
      s += t(x + 75, 218, title, { size: 16, fill: P.ink, weight: 700, anchor: 'middle' });
      s += t(x + 75, 246, desc, { size: 12, fill: P.sub, anchor: 'middle' });
    });
    s += r(42, 308, 636, 50, { fill: P.violetL, rx: 15, stroke: P.violet, sw: 2 });
    s += t(360, 339, '多空题先拿第一空，别和一道选填题死磕超过 5 分钟', { size: 14.5, fill: P.violetD, weight: 700, anchor: 'middle' });
    return s;
  })()
);

put('kp-solution-standard', P.green, { title: '解答题规范：会写 = 多拿 3–5 分', caption: '解答题按步骤给分：写清条件、过程不跳步、最后写结论；建系前先证明垂直' },
  (() => {
    let s = '';
    s += r(56, 90, 420, 262, { fill: '#fff', rx: 16, stroke: P.line, sw: 2 });
    s += t(76, 122, '解：', { size: 15, fill: P.ink, weight: 700 });
    const rows = [
      ['(1) 因为 PA ⊥ 平面 ABC，AB ⊂ 平面 ABC，', 148],
      ['      所以 PA ⊥ AB  ……（写清条件）', 172],
      ['(2) 当 m > 0 时，……；当 m ≤ 0 时，……', 204],
      ['      ……（分类讨论一类一类写）', 228],
      ['(3) 综上，所求范围为 ……', 260],
    ];
    rows.forEach(([txt, y], i) => {
      if (i === 0 || i === 2) s += ln(76, y - 22, 440, y - 22, { stroke: P.grid, sw: 1.2 });
      s += t(76, y, txt, { size: 12.5, fill: i === 4 ? P.greenD : P.ink, weight: i === 4 ? 700 : 500 });
    });
    s += r(76, 286, 118, 32, { fill: P.amberL, rx: 10, stroke: P.amber, sw: 1.8 });
    s += t(96, 308, '+1 分 条件', { size: 12, fill: P.amberD, weight: 700 });
    s += r(208, 286, 118, 32, { fill: P.amberL, rx: 10, stroke: P.amber, sw: 1.8 });
    s += t(228, 308, '+2 分 过程', { size: 12, fill: P.amberD, weight: 700 });
    s += r(340, 286, 118, 32, { fill: P.greenL, rx: 10, stroke: P.green, sw: 1.8 });
    s += t(360, 308, '+2 分 结论', { size: 12, fill: P.greenD, weight: 700 });
    s += r(500, 100, 178, 196, { fill: '#fff', rx: 16, stroke: P.line });
    s += t(518, 130, '规范三件套', { size: 15, fill: P.ink, weight: 700 });
    s += t(518, 162, '① 写条件', { size: 13.5, fill: P.blueD, weight: 650 });
    s += t(518, 188, '② 写过程', { size: 13.5, fill: P.amberD, weight: 650 });
    s += t(518, 214, '③ 写结论', { size: 13.5, fill: P.greenD, weight: 650 });
    s += ln(518, 228, 660, 228, { stroke: P.line, sw: 1.2 });
    s += t(518, 252, '建系先证垂直', { size: 12, fill: P.sub });
    s += t(518, 274, '分类写“当…时”', { size: 12, fill: P.sub });
    s += pill(60, 360, '会做但没写规范 = 把分白白送人', { bg: P.green, size: 13 });
    return s;
  })()
);

// ======================= 输出 =======================
const kgPath = path.join(ROOT, 'data', 'knowledge-graph.json');
const kg = JSON.parse(fs.readFileSync(kgPath, 'utf8'));
const manifest = {};
const missing = [];
for (const k of kg.kps) {
  const d = DEFS.get(k.id);
  if (!d) { missing.push(k.id); continue; }
  fs.writeFileSync(path.join(OUT, `${k.id}.svg`), d.svg, 'utf8');
  manifest[k.id] = { title: d.caption.title, caption: d.caption.caption, accent: d.accent, file: `/diagrams/${k.id}.svg` };
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log(`已生成示意图：${Object.keys(manifest).length}/${kg.kps.length}`);
if (missing.length) console.log('缺少示意图的知识点：', missing.join(', '));

