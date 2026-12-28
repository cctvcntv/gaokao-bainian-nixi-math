# 北京高考数学真题语料格式（供采集脚本/人工校验使用）

每个年份一个文件：`data/corpus/beijing-YYYY.json`，UTF-8，严格 JSON。

```json
{
  "year": 2025,
  "paper": "2025年普通高等学校招生全国统一考试（北京卷）数学",
  "sourceUrls": ["https://..."],
  "collectedAt": "2026-12-27",
  "notes": "可选：缺题、图片题说明",
  "questions": [
    {
      "no": 1,
      "type": "choice",
      "score": 4,
      "difficulty": 1,
      "kpIds": ["kp-complex"],
      "slot": "choice-basic",
      "stem": "若复数 $z$ 满足 ...",
      "options": ["$1+i$", "$1-i$", "$-1-i$", "$-1+i$"],
      "answer": "A",
      "explanation": "由 ... 得 ...，故选 A。",
      "figureNote": "可选：原题配图说明"
    }
  ]
}
```

字段约定：

- `type`：`choice`（单选，4 选 1）| `fill`（填空，可能多空）| `solution`（解答）。
- `difficulty`：1–5 星。1=概念直接；2=基础运算；3=中档综合；4=较难（压轴前段/第二问）；5=压轴（新定义/压轴末问）。
- `kpIds`：从下列 48 个知识点编号中选 1–2 个主知识点（必填，只能用下列编号）。
- `slot`（可选）：`choice-basic` `choice-hard` `fill-basic` `fill-hard` `trig` `prob-stat` `solid` `conic` `deriv` `new-def`；缺省时导入器按题号推断（选择 1–7 基础、8–10 压轴；填空 11–13 基础、14–15 压轴；解答 16→trig 17→prob-stat 18→solid 19→conic 20→deriv 21→new-def），若某年题号内容不符请显式填写。
- `stem`：题干，Markdown + `$...$` LaTeX。数学符号用 LaTeX（如 `\frac{1}{2}`、`\sqrt{3}`、`\triangle ABC`），不要用图片。若原题依赖图形，在 `figureNote` 用文字尽量描述；仍能作答的尽量保留。
- `options`：仅 `choice` 需要，4 个字符串（不带 `A.` 前缀，按 A/B/C/D 顺序）。
- `answer`：`choice` 填 `"A"`–`"D"`；`fill` 填参考答案字符串（多空用 `；` 连接，多个等价形式用 ` || ` 分隔）；`solution` 填各问最终答案的简明汇总。
- `explanation`：解析（Markdown + LaTeX），解答题至少给出关键步骤与结论；不要只写“略”。
- 不得编造题目或出处；抓不到完整解析时可写简要关键步骤，但答案必须来自可靠来源（答案卷/权威解析）。无法确认的题目宁可不收录，并在 `notes` 说明。

## 48 个知识点编号

高一：kp-set 集合运算；kp-logic 充要条件与量词；kp-ineq 不等式与基本不等式；kp-quad-ineq 一元二次不等式与恒成立；kp-func-concept 函数概念与表示；kp-func-props 单调性奇偶性周期性；kp-power 幂函数与对勾函数；kp-exp-log 指对运算与比较大小；kp-func-zero 函数图像与零点；kp-vector 平面向量；kp-complex 复数；kp-trig-def 三角函数定义与诱导公式；kp-trig-graph 三角恒等变换与图像性质；kp-triangle 解三角形；kp-solid-basic 几何体表面积体积；kp-solid-par 线面平行；kp-solid-perp 线面垂直；kp-stats-basic 统计数字特征；kp-prob-basic 古典概型。

高二：kp-line 直线方程；kp-circle 圆的方程与位置关系；kp-space-vec 空间向量与立体几何；kp-ellipse 椭圆；kp-hyperbola 双曲线；kp-parabola 抛物线；kp-conic-line 直线与圆锥曲线；kp-conic-fixed 定点定值；kp-conic-range 范围最值；kp-arith 等差数列；kp-geo 等比数列；kp-seq-sum 数列通项与求和；kp-seq-recur 递推与数列不等式；kp-deriv-basic 导数运算与切线；kp-deriv-mono 单调性极值最值；kp-deriv-zero 零点与参数讨论；kp-deriv-proof 不等式证明与构造；kp-counting 计数原理与二项式；kp-cond-prob 条件概率与全概率；kp-dist 分布列期望方差；kp-normal 正态分布与统计案例。

高三：kp-new-def-seq 数列新定义；kp-new-def-set 集合函数新定义；kp-innovation 创新压轴构造证明；kp-app-model 数学建模与跨学科；kp-math-culture 数学文化古籍；kp-methods 四大思想方法；kp-exam-strategy 应试策略；kp-choice-hard 选填压轴综合；kp-solution-standard 解答规范与分步得分。
