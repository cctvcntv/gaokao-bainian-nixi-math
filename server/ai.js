// DeepSeek（OpenAI 兼容）大模型接入：授权配置读取、流式对话、JSON 生成、提示词模板
import { getLicenseStatus } from './licenseService.js';
import { LICENSE_REQUIRED_MESSAGE } from './license.js';

// AI 功能统一使用 DeepSeek，API Key 只能来自有效的系统注册码（不再读取设置页/数据库明文 Key 配置）
export function getLlmConfig() {
  const st = getLicenseStatus();
  return {
    provider: 'deepseek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    apiKey: st.active ? st.apiKey : '',
  };
}

function endpoint(baseUrl) {
  if (baseUrl.endsWith('/chat/completions')) return baseUrl;
  return `${baseUrl}/chat/completions`;
}

async function chatWithConfig(cfg, messages, { json = false, maxTokens = 3000, temperature = 0.4, timeoutMs = 180000 } = {}) {
  if (!cfg.apiKey) throw new Error(`尚未授权：${LICENSE_REQUIRED_MESSAGE}`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const body = { model: cfg.model, messages, temperature, max_tokens: maxTokens, stream: false };
    if (json) body.response_format = { type: 'json_object' };
    const r = await fetch(endpoint(cfg.baseUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(`大模型接口返回 ${r.status}：${t.slice(0, 200)}`);
    }
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? '';
  } finally { clearTimeout(timer); }
}

export async function llmChat(messages, opts = {}) {
  return chatWithConfig(getLlmConfig(), messages, opts);
}

export function parseJsonLoose(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const s = t.indexOf('{'); const e = t.lastIndexOf('}');
  let body = s >= 0 && e > s ? t.slice(s, e + 1) : t;
  try { return JSON.parse(body); } catch {}
  const fixed = body.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
  try { return JSON.parse(fixed); } catch {}
  throw new Error('大模型返回的不是合法 JSON');
}

export async function llmJson(messages, opts = {}) {
  return parseJsonLoose(await llmChat(messages, { ...opts, json: true }));
}

export async function llmStream(res, messages, { maxTokens = 2048, temperature = 0.5 } = {}) {
  const cfg = getLlmConfig();
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  if (!cfg.apiKey) { send({ error: LICENSE_REQUIRED_MESSAGE, code: 'LICENSE_REQUIRED' }); res.write('data: [DONE]\n\n'); res.end(); return; }
  const ctrl = new AbortController();
  res.on('close', () => ctrl.abort());
  try {
    const r = await fetch(endpoint(cfg.baseUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, messages, temperature, max_tokens: maxTokens, stream: true }),
      signal: ctrl.signal,
    });
    if (!r.ok || !r.body) {
      const t = await r.text().catch(() => '');
      send({ error: `大模型接口返回 ${r.status}：${t.slice(0, 200)}` });
      res.write('data: [DONE]\n\n'); res.end(); return;
    }
    const reader = r.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('data:')) continue;
        const payload = s.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const delta = j.choices?.[0]?.delta?.content;
          if (delta) send({ delta });
        } catch { /* 忽略无法解析的心跳行 */ }
      }
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (e) {
    if (!ctrl.signal.aborted) send({ error: e.message || '流式请求失败' });
    res.write('data: [DONE]\n\n');
    res.end();
  }
}

/** 用指定的 API Key 测试 DeepSeek 连接（激活注册码前调用，不依赖数据库配置） */
export async function testConnectionWithKey(apiKey) {
  const cfg = { provider: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: String(apiKey || '').trim() };
  const started = Date.now();
  const text = await chatWithConfig(cfg, [{ role: 'user', content: '只回复四个字：连接成功' }], { maxTokens: 16, temperature: 0, timeoutMs: 30000 });
  return { ok: true, reply: text.trim(), latencyMs: Date.now() - started, model: cfg.model };
}

export async function testConnection() {
  const cfg = getLlmConfig();
  const started = Date.now();
  const text = await chatWithConfig(cfg, [{ role: 'user', content: '只回复四个字：连接成功' }], { maxTokens: 16, temperature: 0, timeoutMs: 30000 });
  return { ok: true, reply: text.trim(), latencyMs: Date.now() - started, model: cfg.model };
}

// ---------- 提示词模板 ----------
export function promptExplain(question, regionLabel = '高考卷') {
  const opts = question.options ? `\n选项：\n${question.options.map((o, i) => `${'ABCD'[i]}. ${o}`).join('\n')}` : '';
  return [
    {
      role: 'system',
      content: '你是高考数学特级教师，擅长用苏格拉底式提问引导学生自己想明白，而不是直接灌答案。语气温和、具体、简洁，善用 Markdown 与 $LaTeX$。',
    },
    {
      role: 'user',
      content: `请讲解下面这道题（${question.source}，难度 ${'★'.repeat(question.difficulty)}，学生所在地区：${regionLabel}）：\n\n【题干】\n${question.stem}${opts}\n\n【参考答案】${question.answer}\n【已有解析】${question.explanation || '（无）'}\n\n请严格按以下 5 个二级标题分段输出（每段用 “## 1. 一眼看穿” 这样的标题开头，方便学生一步一步看）：\n## 1. 一眼看穿\n这道题在考什么、题眼在哪（2–3 句）。\n## 2. 思路导航\n用 2–4 个递进的小问题引导思考（每问后给出参考答案要点）。\n## 3. 规范解答\n分步写清关键推理（公式用 LaTeX）。\n## 4. ${regionLabel}视角\n这类题在${regionLabel}的地位、常见变式、易错点。\n## 5. 一句话带走\n可迁移的方法总结。\n最后用一句具体、不空洞的话肯定学习者的努力。`,
    },
  ];
}

export function promptJudge(question, userAnswer) {
  return [
    { role: 'system', content: '你是严谨的高考数学阅卷老师，按步骤给分、指出扣分点，只输出严格 JSON。' },
    {
      role: 'user',
      content: `题目：${question.stem}\n${question.options ? '选项：' + question.options.map((o, i) => `${'ABCD'[i]}. ${o}`).join('；') + '\n' : ''}参考答案：${question.answer}\n参考解析：${question.explanation || '（无）'}\n\n学生作答：${userAnswer || '（未作答）'}\n\n请按高考阅卷标准判断（解答题按关键结论与核心步骤是否等价给分），只输出 JSON：{"correct": true/false, "confidence": 0-1, "score": 0-100 的得分率百分比整数, "deductions": ["每条 ≤30 字的扣分点，如：缺少对 k 范围的讨论（扣 3 分）；没有该问题则为空数组"], "standard": "不超过 120 字的标准写法/规范表述要点", "feedback": "不超过 120 字的针对性反馈：先肯定做对的部分，再指出缺失或错误，给一句下一步建议"}`,
    },
  ];
}

export function promptVariants(question, count = 2, regionLabel = '北京卷') {
  const opts = question.options ? `\n原题选项：${question.options.map((o, i) => `${'ABCD'[i]}. ${o}`).join('；')}` : '';
  return [
    { role: 'system', content: `你是${regionLabel}高考数学命题专家，擅长命制同源变式题，只输出严格 JSON。` },
    {
      role: 'user',
      content: `请基于下面这道题命制 ${count} 道同源变式题（保持同一知识点与核心方法，改变情境、数字或设问角度，难度与原题相当或略高，符合${regionLabel}题型风格）。\n\n原题（${question.source}，难度 ${question.difficulty}/5）：\n${question.stem}${opts}\n答案：${question.answer}\n\n只输出 JSON：{"questions":[{"type":"choice|fill|solution","difficulty":1-5,"stem":"...","options":["...","...","...","..."]（仅 choice 需要，不带 A. 前缀）,"answer":"A-D 或填空题答案","explanation":"含关键步骤的解析"}]}\n要求：数学正确、条件充分、选择题只有一个正确选项、解析完整；公式用 $...$ LaTeX。`,
    },
  ];
}

export function promptLesson(kp, regionLabel = '北京卷') {
  return [
    { role: 'system', content: `你是${regionLabel}高考数学教研专家，正在为自学系统撰写知识点精讲讲义，只输出严格 JSON。` },
    {
      role: 'user',
      content: `请为知识点「${kp.name}」（${kp.grade}${kp.term}，${kp.module}，${kp.textbook}，难度 ${kp.difficulty}/5，高考权重 ${kp.weight}/5）撰写讲义。\n核心方法：${kp.core}\n${regionLabel}考法：${kp.examNote}\n\n只输出 JSON：{"kpId":"${kp.id}","summary":"2–3 句导语","objectives":["能……","能……"],"concepts":[{"title":"...","body":"Markdown+LaTeX，200字内"}],"methods":[{"title":"...","steps":["...","..."]}],"examples":[{"problem":"典型例题（含 LaTeX，末尾标注星级）","hint":"思路提示","solution":"完整规范解答","sourceNote":"改编自……"}],"pitfalls":["不要……，要……"],"examLink":"${regionLabel}怎么考（题号、分值、常见设问）","memoryHook":"口诀或记忆锚点","checkQuestions":[{"stem":"...","type":"fill","answer":"...","explanation":"...","difficulty":2}]}\n要求：concepts 3–5 条、methods 2–3 条、examples 1–2 道、pitfalls 2–3 条、checkQuestions 2 道；数学必须正确，公式用 LaTeX；所有考法表述必须站在${regionLabel}视角。`,
    },
  ];
}

export function promptVideoLesson(video, transcript, kp, regionLabel = '北京卷') {
  return [
    { role: 'system', content: '你是顶级教研员与教学设计专家，擅长把教学视频的文字稿转化为结构化教材、教案与针对性练习，只输出严格 JSON。' },
    {
      role: 'user',
      content: `下面是一段教学视频《${video.title}》的文字稿${kp ? `，对应知识点「${kp.name}」` : ''}。请完成「视频 → 教材 + 教案 + 练习」的提炼。\n\n【文字稿】\n${transcript.slice(0, 12000)}\n\n只输出 JSON：\n{\n "title": "课程标题",\n "summary": "3 句内容概述",\n "objectives": ["2–4 条可检测目标"],\n "keyPoints": [{"title": "要点", "content": "Markdown+LaTeX 讲解，200 字内"}],\n "lessonPlan": [{"stage": "导入/探究/例题/练习/总结", "minutes": 5, "content": "教师活动与学生活动", "intent": "设计意图（对应认知负荷/动机/记忆规律）"}],\n "examples": [{"problem": "例题", "solution": "规范解答"}],\n "exercises": [{"type": "choice|fill|solution", "difficulty": 1-5, "stem": "题目", "options": ["仅 choice 需要 4 项"], "answer": "答案", "explanation": "解析"}],\n "homework": ["分层作业建议"],\n "mindMap": "用缩进文本表示的板书/思维导图提纲"\n}\n要求：keyPoints 3–6 条，examples 1–3 道，exercises 4–6 道（难度由 1 到 4 递进，贴近北京卷），内容必须忠于文字稿并补全数学细节；练习贴近${regionLabel}；公式用 LaTeX。`,
    },
  ];
}

export function promptTaskPlan(stats, queue, days, startDate, regionLabel = '北京卷') {
  const weak = stats.weak.map((k) => `${k.name}(${Math.round(k.p * 100)}%)`).join('、') || '暂无';
  const q = queue.map((k, i) => `${i + 1}. ${k.name}（${k.grade}，难度 ${k.difficulty}/5，kpId=${k.id}）`).join('\n');
  return [
    { role: 'system', content: `你是懂${regionLabel}命题与教育心理学的备考规划师，负责把学习目标拆成每天可完成的小任务，只输出严格 JSON。` },
    {
      role: 'user',
      content: `请为一名${regionLabel}高考数学考生制定从 ${startDate} 开始、共 ${days} 天的详细每日学习计划清单。\n学生数据：预估分 ${stats.boost.estimated}/150（${stats.boost.scoreLabel}），已掌握 ${stats.greens}/${stats.kps.length} 个知识点，累计答题 ${stats.totalQuestions}，连续学习 ${stats.streakDays} 天，距高考 ${stats.daysLeft} 天，薄弱点：${weak}。\n推荐学习顺序（按先修关系排好）：\n${q}\n\n要求：\n1. 每天 3–4 个任务，总时长 30–50 分钟（周末可 60 分钟）；每天必须包含：1 个「核心精学」新知识点（从推荐顺序里依次取，写清 kpId）、1 个「变式闯关」练习、1 个「间隔复习」，可穿插「每日真题」或「全真模拟」。\n2. 任务类型 type 只能是 learn / practice / review / exam / daily / custom；title 具体可执行（如“核心精学：基本不等式”“变式闯关 5 题”），note 用一句话说明怎么做（≤40 字）。\n3. 任务日期必须在 ${startDate} 起连续 ${days} 天内；每个任务给 minutes（5–120 的整数）、targetCount（正整数）、priority（1–3）。\n4. 难度循序渐进，量不要贪多：基础差的学生每天 3 个任务也完全足够，重点在“每天都能完成”。\n\n只输出 JSON：{"tasks":[{"date":"YYYY-MM-DD","title":"...","note":"...","type":"learn","kpId":"kp-xxx","minutes":15,"targetCount":1,"priority":3}]}`,
    },
  ];
}

export function promptStudyPlan(stats, boost, today, regionLabel = '北京卷') {
  const weak = stats.weak.map((k) => `${k.name}(${Math.round(k.p * 100)}%)`).join('、') || '暂无';
  return [
    { role: 'system', content: `你是懂教育心理学与${regionLabel}命题的备考教练，回答具体、可执行、不空洞。` },
    {
      role: 'user',
      content: `学生当前数据：预估分 ${boost.estimated}/150（${boost.scoreLabel}），知识点绿色掌握 ${stats.greens}/${stats.kps.length}，累计答题 ${stats.totalQuestions}，正确率 ${(stats.accuracy * 100).toFixed(0)}%，连续学习 ${stats.streakDays} 天，薄弱点：${weak}。今天 ${today}，距高考 ${stats.daysLeft} 天。\n\n请给出：\n1. **本周最值得做的三件事**（按投入产出比排序，每条说明为什么、怎么做、每天大约多久）。\n2. **今日 30 分钟微计划**（具体到学哪个知识点、练几题）。\n3. **给学习者的一句鼓励**（具体、真诚，避免空泛口号）。\n控制在 380 字以内，用 Markdown。`,
    },
  ];
}
