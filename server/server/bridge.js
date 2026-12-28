// 初高衔接学习内容（6 个模块：内容 + 例题 + 易错点 + 自测练习 + 用户进度）
import { db } from './db.js';

db.exec(`CREATE TABLE IF NOT EXISTS bridge_progress (
  user_id INTEGER NOT NULL,
  module_id TEXT NOT NULL,
  completed INTEGER DEFAULT 0,
  quiz_score INTEGER DEFAULT 0,
  quiz_total INTEGER DEFAULT 0,
  updated_at TEXT,
  PRIMARY KEY (user_id, module_id)
)`);

export const BRIDGE_MODULES = [
  {
    id: 'bridge-number',
    title: '数与式：高中数学运算的地基',
    subtitle: '乘法公式、因式分解、分式与二次根式',
    minutes: 25,
    difficulty: 1,
    tags: ['运算基本功', '高一预备', '必会'],
    intro: '高中函数、数列、解析几何的每一步变形都离不开数与式。先把初中容易“会算但算错、会做但很慢”的运算练成条件反射，后面学新知识会轻松很多。',
    sections: [
      {
        title: '1. 乘法公式与因式分解',
        body: String.raw`初中最重要的三个乘法公式，高中会反复倒着用：

- 平方差：$(a+b)(a-b)=a^2-b^2$
- 完全平方：$(a\pm b)^2=a^2\pm 2ab+b^2$
- 十字相乘：$x^2+(p+q)x+pq=(x+p)(x+q)$

**因式分解的第一原则是先提公因式，再套公式，最后检查能否继续分解。** 例如
$$2x^3-8x=2x(x^2-4)=2x(x+2)(x-2).$$
高中解方程、判断符号、求最值时，把式子分解成“乘积形式”往往比展开更有用。`,
      },
      {
        title: '2. 分式与二次根式',
        body: String.raw`分式运算的关键是**通分、约分和分母不为零**。化简
$$\frac{x^2-1}{x^2-2x+1}$$
时，先把分子分母分别分解：$\frac{(x-1)(x+1)}{(x-1)^2}=\frac{x+1}{x-1}$，同时要记住隐含条件 $x\neq 1$。

二次根式$\sqrt{a^2}=|a|$，不是直接等于 $a$。例如 $\sqrt{(x-3)^2}=|x-3|$，当 $x<3$ 时等于 $3-x$。分母有理化常利用平方差公式：$\frac{1}{\sqrt{3}+\sqrt{2}}=\sqrt{3}-\sqrt{2}$。`,
      },
    ],
    examples: [
      { problem: '因式分解：$x^3-4x^2+4x$。', solution: '先提公因式 $x$：$x(x^2-4x+4)$，括号内是完全平方式，所以结果为 $x(x-2)^2$。' },
      { problem: '化简：$\frac{x^2-9}{x^2+6x+9}$（$x\neq -3$）。', solution: '分子 $x^2-9=(x-3)(x+3)$，分母 $x^2+6x+9=(x+3)^2$，约去 $x+3$ 得 $\frac{x-3}{x+3}$。' },
    ],
    pitfalls: ['因式分解不彻底：提公因式后忘记继续用平方差/完全平方。', '忽略分式与根式的隐含条件（分母不为零、偶次根式被开方数非负）。'],
    memoryTip: '先提公因式，再看公式；分式先分解，约分要彻底；根号平方先绝对值。',
    exercises: [
      { id: 'bn1', type: 'choice', stem: '下列因式分解正确的是（ ）', options: ['$x^2-4=(x-2)^2$', '$x^2-4=(x+2)(x-2)$', '$x^2+4x+4=(x+2)(x-2)$', '$x^2-2x=x(x-2x)$'], answer: 'B', explanation: '平方差公式：$x^2-4=x^2-2^2=(x+2)(x-2)$。' },
      { id: 'bn2', type: 'fill', stem: '化简：$\\frac{x^2-1}{x^2+x}=$ ______（$x\\neq 0,-1$）。', answer: '\\frac{x-1}{x}', explanation: '分子 $(x-1)(x+1)$，分母 $x(x+1)$，约去 $x+1$ 得 $\\frac{x-1}{x}$。' },
    ],
  },
  {
    id: 'bridge-equation',
    title: '方程与不等式：从“解出来”到“会讨论”',
    subtitle: '一元二次方程、判别式、韦达定理与二次不等式',
    minutes: 30,
    difficulty: 2,
    tags: ['方程', '不等式', '分类讨论'],
    intro: '高中不再只问“方程等于多少”，更常问“参数取什么值时方程有几个解”“不等式在什么范围成立”。判别式和二次函数图像是解决这类问题的两把钥匙。',
    sections: [
      {
        title: '1. 一元二次方程与韦达定理',
        body: String.raw`对一元二次方程 $ax^2+bx+c=0(a\neq 0)$，判别式 $\Delta=b^2-4ac$ 决定实根个数：

- $\Delta>0$：两个不相等的实根；
- $\Delta=0$：两个相等的实根；
- $\Delta<0$：没有实根。

当方程有两根 $x_1,x_2$ 时，**韦达定理**给出
$$x_1+x_2=-\frac{b}{a},\qquad x_1x_2=\frac{c}{a}.$$
它把“求根”转化为“求两根的和与积”，在解析几何、数列和二次函数中非常常用。使用前要确认 $\Delta\geq 0$。`,
      },
      {
        title: '2. 二次不等式与三个二次',
        body: String.raw`解二次不等式 $ax^2+bx+c>0$，不要死记口决，先看对应的二次函数 $y=ax^2+bx+c$ 的图像：

1. 看开口方向（$a>0$ 向上，$a<0$ 向下）；
2. 看与 $x$ 轴交点（先求方程 $ax^2+bx+c=0$ 的根）；
3. 看图像在 $x$ 轴上方/下方对应的 $x$ 范围。

例如 $x^2-3x+2<0$ 的两根是 $1,2$，开口向上，小于 $0$ 的部分在两根之间，所以解集为 $(1,2)$。若 $\Delta<0$，图像与 $x$ 轴无交点，要结合开口方向直接判断恒正或恒负。`,
      },
    ],
    examples: [
      { problem: '已知方程 $x^2-5x+m=0$ 的两根为 $x_1,x_2$，且 $x_1^2+x_2^2=13$，求 $m$。', solution: '由韦达定理 $x_1+x_2=5$，$x_1x_2=m$。于是 $x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2=25-2m=13$，解得 $m=6$。此时 $\\Delta=25-24=1>0$，符合题意。' },
      { problem: '解不等式 $x^2+2x-3\\geq 0$。', solution: '先解 $x^2+2x-3=0$，因式分解 $(x+3)(x-1)=0$，得两根 $-3,1$。二次函数开口向上，图像在 $x$ 轴上方的部分对应 $x\\leq -3$ 或 $x\\geq 1$，解集为 $(-\\infty,-3]\\cup[1,+\\infty)$。' },
    ],
    pitfalls: ['用韦达定理前忘记检验判别式 $\Delta\geq 0$。', '解二次不等式时忽略二次项系数为负，导致解集方向写反。'],
    memoryTip: '方程看判别式，根与系数用韦达；不等式画抛物线，开口、交点、上下方。',
    exercises: [
      { id: 'be1', type: 'choice', stem: '方程 $x^2-4x+5=0$ 的实根个数是（ ）', options: ['2 个', '1 个', '0 个', '无法确定'], answer: 'C', explanation: '$\Delta=(-4)^2-4\\times1\\times5=16-20=-4<0$，没有实根。' },
      { id: 'be2', type: 'fill', stem: '不等式 $x^2-5x+6>0$ 的解集是 ______。', answer: '(-∞,2)∪(3,+∞)', explanation: '方程两根为 $2,3$，二次函数开口向上，大于 $0$ 取两根之外，解集为 $(-\\infty,2)\\cup(3,+\\infty)$。' },
    ],
  },
  {
    id: 'bridge-function',
    title: '函数入门：变量之间的关系',
    subtitle: '定义域、值域、一次函数、反比例函数与二次函数图像',
    minutes: 35,
    difficulty: 2,
    tags: ['函数', '图像', '核心主线'],
    intro: '函数是整个高中数学的主线。高中会把初中熟悉的“一次函数、反比例函数、二次函数”放到更一般的定义下重新认识，并重点关注定义域、单调性和图像变换。',
    sections: [
      {
        title: '1. 函数的概念与定义域',
        body: String.raw`函数描述两个变量之间的确定对应关系：对定义域内每一个 $x$，都有唯一的 $y$ 与之对应。高中要特别重视**定义域**，它常见于：

- 分式：分母不为 $0$；
- 偶次根式：被开方数 $\geq 0$；
- 实际问题：自变量要有实际意义。

先求定义域再研究性质，是高中函数题的固定顺序。例如 $y=\sqrt{x-1}+\frac{1}{x-2}$ 要求 $x\geq 1$ 且 $x\neq 2$。`,
      },
      {
        title: '2. 三类基本函数图像',
        body: String.raw`**一次函数** $y=kx+b(k\neq 0)$ 的图像是直线：$k>0$ 时 $y$ 随 $x$ 增大而增大，$k<0$ 时减小。

**反比例函数** $y=\frac{k}{x}(k\neq 0)$ 的图像是双曲线，两支分别位于第一、三象限（$k>0$）或第二、四象限（$k<0$），定义域为 $x\neq 0$。

**二次函数** $y=ax^2+bx+c(a\neq 0)$ 的图像是抛物线，配方可得
$$y=a\left(x+\frac{b}{2a}\right)^2+\frac{4ac-b^2}{4a}.$$
对称轴为 $x=-\frac{b}{2a}$，顶点坐标为 $\left(-\frac{b}{2a},\frac{4ac-b^2}{4a}\right)$。$a>0$ 开口向上、有最小值；$a<0$ 开口向下、有最大值。`,
      },
    ],
    examples: [
      { problem: '求函数 $y=\\sqrt{3-x}+\\frac{1}{x+1}$ 的定义域。', solution: '根号要求 $3-x\\geq 0$，即 $x\\leq 3$；分母要求 $x+1\\neq 0$，即 $x\\neq -1$。定义域为 $(-\\infty,-1)\\cup(-1,3]$。' },
      { problem: '求二次函数 $y=x^2-4x+1$ 的顶点坐标与最小值。', solution: '配方：$y=(x-2)^2-3$，顶点为 $(2,-3)$。因为 $a=1>0$，开口向上，所以当 $x=2$ 时取得最小值 $-3$。' },
    ],
    pitfalls: ['只写解析式不写定义域，导致后续判断单调性/最值时出错。', '求二次函数最值只看顶点，忽略定义域区间限制。'],
    memoryTip: '函数先看定义域；一次直线、反比双曲线、二次抛物线，开口对称轴顶点三件套。',
    exercises: [
      { id: 'bf1', type: 'choice', stem: '函数 $y=\\frac{1}{\\sqrt{x-2}}$ 的定义域是（ ）', options: ['$x\\geq 2$', '$x>2$', '$x\\neq 2$', '$x\\leq 2$'], answer: 'B', explanation: '根号内被开方数需 $>0$ 且作分母不为 $0$，故 $x-2>0$，即 $x>2$。' },
      { id: 'bf2', type: 'fill', stem: '二次函数 $y=x^2-6x+5$ 的对称轴是 ______。', answer: 'x=3', explanation: '对称轴 $x=-\\frac{b}{2a}=-\\frac{-6}{2}=3$（也可配方得 $(x-3)^2-4$）。' },
    ],
  },
  {
    id: 'bridge-geometry',
    title: '平面几何基础：证明与计算的起点',
    subtitle: '三角形全等相似、勾股定理与圆的基本性质',
    minutes: 25,
    difficulty: 2,
    tags: ['几何', '证明', '初中回顾'],
    intro: '高中立体几何、解析几何和向量都会反复用到初中几何中的三角形、圆和相似关系。把基本定理和常用模型梳理清楚，能从“凭感觉”转向“有依据地推理”。',
    sections: [
      {
        title: '1. 三角形：全等、相似与勾股',
        body: String.raw`**勾股定理**：直角三角形两条直角边 $a,b$ 与斜边 $c$ 满足 $a^2+b^2=c^2$。常见勾股数 $(3,4,5)$、$(5,12,13)$、$(8,15,17)$ 可以加快计算。

**相似三角形**：两个角分别相等即可判定相似；相似三角形对应边成比例、对应角相等、周长比等于相似比、面积比等于相似比的平方。证明线段成比例时，先找“平行线”或“等角”，再找对应边。

**全等三角形**：SSS、SAS、ASA、AAS、HL 是常用判定；全等主要用于证明线段相等或角相等。`,
      },
      {
        title: '2. 圆的核心性质',
        body: String.raw`圆是平面几何的综合载体，高中解析几何会把圆放在坐标系中研究。先记牢四条：

1. **垂径定理**：垂直于弦的直径平分弦，并且平分弦所对的两条弧；
2. **圆周角定理**：同弧所对的圆周角相等，且等于它所对圆心角的一半；直径所对的圆周角是直角；
3. **切线性质**：圆的切线垂直于过切点的半径；
4. **弦切角/相交弦**：高中更多用坐标与向量处理，但初中定理有助于建立几何直观。

证明切线时，常见思路是“连半径，证垂直”。`,
      },
    ],
    examples: [
      { problem: '在 $\\triangle ABC$ 中，$DE\\parallel BC$，$D,E$ 分别在 $AB,AC$ 上，若 $AD:DB=2:3$，$BC=10$，求 $DE$。', solution: '由 $DE\\parallel BC$ 得 $\\triangle ADE\\sim\\triangle ABC$，相似比为 $AD:AB=2:(2+3)=2:5$，所以 $DE:BC=2:5$，$DE=\\frac{2}{5}\\times10=4$。' },
      { problem: '直角三角形两条直角边为 $6,8$，求斜边及斜边上的高。', solution: '由勾股定理斜边 $c=\\sqrt{6^2+8^2}=10$。面积法：$\\frac12\\times6\\times8=\\frac12\\times10\\times h$，所以 $h=\\frac{48}{10}=\\frac{24}{5}$。' },
    ],
    pitfalls: ['使用相似三角形时对应边找错，把非对应边写成比例。', '证明切线时直接说“它是切线”，缺少“垂直于过切点的半径”这一关键依据。'],
    memoryTip: '相似找等角，比例对应边；圆中见直径想直角，见切点想垂直。',
    exercises: [
      { id: 'bg1', type: 'choice', stem: '直角三角形两边长为 $3,4$，则第三边长为（ ）', options: ['5', '$\\sqrt{7}$', '5 或 $\\sqrt{7}$', '7'], answer: 'C', explanation: '若 $3,4$ 都是直角边，第三边为 $5$；若 $4$ 是斜边，第三边为 $\\sqrt{4^2-3^2}=\\sqrt7$。分类讨论不能漏。' },
      { id: 'bg2', type: 'fill', stem: '半径为 $5$ 的圆中，一条弦长为 $8$，圆心到这条弦的距离为 ______。', answer: '3', explanation: '由垂径定理，半弦长为 $4$，圆心到弦的距离 $d=\\sqrt{5^2-4^2}=3$。' },
    ],
  },
  {
    id: 'bridge-set-logic',
    title: '集合与逻辑用语：高中数学的第一课',
    subtitle: '集合表示与运算、充分必要条件、量词',
    minutes: 25,
    difficulty: 1,
    tags: ['集合', '逻辑', '高一必修'],
    intro: '集合和逻辑用语是高中数学的“语言”。很多同学刚上高一不适应，不是不会算，而是读不懂 $\\forall$、$\\exists$、$\\Rightarrow$ 这些符号，以及集合之间的包含关系。',
    sections: [
      {
        title: '1. 集合的表示与运算',
        body: String.raw`集合常用列举法或描述法表示，例如 $A=\{x\mid x^2-1=0\}=\{-1,1\}$。记住几个关系：

- $x\in A$ 表示元素属于集合；子集 $A\subseteq B$ 表示 $A$ 中每个元素都在 $B$ 中；
- 交集 $A\cap B$：同时属于 $A,B$ 的元素；
- 并集 $A\cup B$：属于 $A$ 或属于 $B$ 的元素；
- 补集 $\complement_U A$：在全集 $U$ 中但不在 $A$ 中的元素。

注意空集 $\varnothing$ 是任何集合的子集。讨论 $A\subseteq B$ 且 $A$ 含参数时，必须单独讨论 $A=\varnothing$ 的情况，这是高一最常考的易错点。`,
      },
      {
        title: '2. 充分条件与必要条件',
        body: String.raw`若“$p\Rightarrow q$”成立，则称 $p$ 是 $q$ 的充分条件，$q$ 是 $p$ 的必要条件。判断时先分清谁是条件、谁是结论：

- $p\Rightarrow q$ 且 $q\nRightarrow p$：$p$ 是 $q$ 的充分不必要条件；
- $p\Rightarrow q$ 且 $q\Rightarrow p$：$p$ 是 $q$ 的充要条件。

集合视角很好用：设 $p$ 对应集合 $A$，$q$ 对应集合 $B$，则 $p\Rightarrow q$ 等价于 $A\subseteq B$。小范围能推出大范围，大范围推不出小范围。

量词：$\forall x$ 表示“对任意 $x$”，$\exists x$ 表示“存在 $x$”。否定时“$\forall$”与“$\exists$”互换，同时否定结论。`,
      },
    ],
    examples: [
      { problem: '已知集合 $A=\\{x\\mid -1<x<3\\}$，$B=\\{x\\mid x\\geq 1\\}$，求 $A\\cap B$ 与 $A\\cup B$。', solution: '在数轴上画区间：$A\\cap B=[1,3)$，$A\\cup B=(-1,+\\infty)$。' },
      { problem: '判断：$x>1$ 是 $x>0$ 的什么条件？', solution: '若 $x>1$，则一定有 $x>0$，所以充分性成立；反过来 $x=0.5$ 满足 $x>0$ 但不满足 $x>1$，必要性不成立。因此是充分不必要条件。' },
    ],
    pitfalls: ['把“充分”和“必要”方向弄反：小范围是大范围的充分条件。', '涉及含参集合包含关系时漏掉空集。'],
    memoryTip: '小推大，大不推小；充分条件范围小，必要条件范围大；见空集，先讨论。',
    exercises: [
      { id: 'bs1', type: 'choice', stem: '“$x=2$”是“$x^2=4$”的（ ）', options: ['充分不必要条件', '必要不充分条件', '充要条件', '既不充分也不必要条件'], answer: 'A', explanation: '$x=2\\Rightarrow x^2=4$；但 $x^2=4$ 还有 $x=-2$，推不出 $x=2$，所以是充分不必要条件。' },
      { id: 'bs2', type: 'fill', stem: '命题“$\\forall x\\in\\mathbb{R}, x^2\\geq 0$”的否定是 ______。', answer: '∃x∈R, x²<0', explanation: '全称命题的否定：把 $\\forall$ 改为 $\\exists$，并否定结论 $\\geq 0$ 得 $<0$。' },
    ],
  },
  {
    id: 'bridge-trig',
    title: '三角函数初步：从直角三角形到单位圆',
    subtitle: '锐角三角函数、特殊角与弧度制',
    minutes: 25,
    difficulty: 2,
    tags: ['三角函数', '弧度制', '图像'],
    intro: '初中用直角三角形定义锐角三角函数，高中会把角推广到任意角，并用单位圆统一描述。先掌握特殊角、弧度制和同角关系，后面学图像与恒等变换会顺很多。',
    sections: [
      {
        title: '1. 锐角三角函数与特殊角',
        body: String.raw`在直角三角形中，设锐角 $A$ 的对边为 $a$、邻边为 $b$、斜边为 $c$，则
$$\sin A=\frac{a}{c},\qquad \cos A=\frac{b}{c},\qquad \tan A=\frac{a}{b}.$$
必须熟记特殊角：
| 角 | $30^\circ$ | $45^\circ$ | $60^\circ$ |
|---|---|---|---|
| $\sin$ | $\frac12$ | $\frac{\sqrt2}{2}$ | $\frac{\sqrt3}{2}$ |
| $\cos$ | $\frac{\sqrt3}{2}$ | $\frac{\sqrt2}{2}$ | $\frac12$ |
| $\tan$ | $\frac{\sqrt3}{3}$ | $1$ | $\sqrt3$ |

同角基本关系：$\sin^2\theta+\cos^2\theta=1$，$\tan\theta=\frac{\sin\theta}{\cos\theta}$。`,
      },
      {
        title: '2. 弧度制与任意角',
        body: String.raw`高中用弧度度量角：长度为半径的弧所对的圆心角为 $1$ 弧度。换算关系
$$\pi\ \text{rad}=180^\circ,$$
所以 $30^\circ=\frac{\pi}{6}$，$45^\circ=\frac{\pi}{4}$，$60^\circ=\frac{\pi}{3}$，$90^\circ=\frac{\pi}{2}$。

在平面直角坐标系中，把角顶点放在原点、始边放在 $x$ 轴正半轴，终边落在第几象限就称为第几象限角。终边相同的角相差 $2k\pi$（$k\in\mathbb{Z}$）。例如与 $\frac{\pi}{3}$ 终边相同的角可写成 $2k\pi+\frac{\pi}{3}$。`,
      },
    ],
    examples: [
      { problem: '在 $\\triangle ABC$ 中，$\\angle C=90^\\circ$，$\\sin A=\\frac{3}{5}$，求 $\\cos A$ 与 $\\tan A$。', solution: '设 $A$ 的对边为 $3k$，斜边为 $5k$，则邻边为 $4k$。所以 $\\cos A=\\frac{4}{5}$，$\\tan A=\\frac{3}{4}$。' },
      { problem: '把 $150^\\circ$ 化成弧度，并判断它是第几象限角。', solution: '$150^\\circ=150\\times\\frac{\\pi}{180}=\\frac{5\\pi}{6}$。因为 $\\frac{\\pi}{2}<\\frac{5\\pi}{6}<\\pi$，终边在第二象限，所以是第二象限角。' },
    ],
    pitfalls: ['角度制与弧度制混用：算式中角度必须统一。', '特殊角三角函数值记混，可用“正弦对边比斜边、余弦邻边比斜边”重新画图推导。'],
    memoryTip: '三十、四五、六十度，正弦二分之一、二分之根二、二分之根三；弧度制里 $\\pi$ 就是 $180^\\circ$。',
    exercises: [
      { id: 'bt1', type: 'choice', stem: '$\sin 30^\circ+\cos 60^\circ=$（ ）', options: ['0', '$\\frac12$', '1', '$\\frac{\\sqrt3}{2}$'], answer: 'C', explanation: '$\sin30^\circ=\\frac12$，$\cos60^\circ=\\frac12$，和为 $1$。' },
      { id: 'bt2', type: 'fill', stem: '$120^\circ$ 化为弧度是 ______。', answer: '\\frac{2\\pi}{3}', explanation: '$120\\times\\frac{\\pi}{180}=\\frac{2\\pi}{3}$。' },
    ],
  },
];

function progressMap(uid) {
  const rows = db.prepare('SELECT module_id, completed, quiz_score, quiz_total, updated_at FROM bridge_progress WHERE user_id=?').all(uid);
  const map = new Map();
  for (const r of rows) map.set(r.module_id, { completed: !!r.completed, quizScore: r.quiz_score || 0, quizTotal: r.quiz_total || 0, updatedAt: r.updated_at || '' });
  return map;
}

function progressOf(uid, moduleId) {
  const r = db.prepare('SELECT completed, quiz_score, quiz_total, updated_at FROM bridge_progress WHERE user_id=? AND module_id=?').get(uid, moduleId);
  return r ? { completed: !!r.completed, quizScore: r.quiz_score || 0, quizTotal: r.quiz_total || 0, updatedAt: r.updated_at || '' } : { completed: false, quizScore: 0, quizTotal: 0, updatedAt: '' };
}

export function getBridgeModules(uid) {
  const pm = progressMap(uid);
  const modules = BRIDGE_MODULES.map((m) => ({
    id: m.id, title: m.title, subtitle: m.subtitle, minutes: m.minutes, difficulty: m.difficulty, tags: m.tags, intro: m.intro,
    sectionCount: m.sections.length, exerciseCount: m.exercises.length,
    progress: pm.get(m.id) || { completed: false, quizScore: 0, quizTotal: 0, updatedAt: '' },
  }));
  const completed = modules.filter((m) => m.progress.completed).length;
  return {
    modules,
    stats: {
      totalModules: modules.length,
      completedModules: completed,
      totalMinutes: modules.reduce((s, m) => s + m.minutes, 0),
      completedMinutes: modules.filter((m) => m.progress.completed).reduce((s, m) => s + m.minutes, 0),
    },
  };
}

export function getBridgeModule(uid, id) {
  const m = BRIDGE_MODULES.find((x) => x.id === id);
  if (!m) return null;
  return { ...m, progress: progressOf(uid, id) };
}

export function saveBridgeProgress(uid, id, body = {}) {
  const m = BRIDGE_MODULES.find((x) => x.id === id);
  if (!m) { const e = new Error('初高衔接模块不存在'); e.status = 404; throw e; }
  const cur = progressOf(uid, id);
  const completed = body.completed !== undefined ? (body.completed ? 1 : 0) : (cur.completed ? 1 : 0);
  const total = Math.min(m.exercises.length, Math.max(0, Number(body.quizTotal) || cur.quizTotal || m.exercises.length));
  const score = Math.min(total, Math.max(0, Number(body.quizScore) || (completed ? cur.quizScore : 0)));
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO bridge_progress(user_id,module_id,completed,quiz_score,quiz_total,updated_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id,module_id) DO UPDATE SET completed=excluded.completed,quiz_score=excluded.quiz_score,quiz_total=excluded.quiz_total,updated_at=excluded.updated_at`)
    .run(uid, id, completed, score, total, now);
  return { ok: true, moduleId: id, progress: progressOf(uid, id) };
}
