// 在 Node 里跑网页的脚本（测试用）：没有浏览器，就给它一个刚好够用的假页面，
// 记下脚本往页面上写的每一段字（innerHTML / textContent / 属性），给测试检查。
//   runPage()  五十音页（gojuon.html）：五十音表、播放、随机测试（平假名、片假名、全部各做一整轮，再点一次「看详情」「标记复习」）、
//              「全部」里每格右上角的 ⓘ（104 个字的详情全打开一遍）都点一遍
//   openHome() 首页（index.html）
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..');
const camel = key => key.replace(/-(\w)/g, (_, c) => c.toUpperCase());

function fakeDocument(html) {
  const written = []; // [哪个元素, 写了什么（html / text / 属性名）, 内容]
  const screen = { y: 0 }; // 页面滚到哪儿了。假的屏幕高 800，页面高 2000
  const marked = []; // 页面里带 data-* 属性的元素（写死在页面里的，加上脚本用 insertAdjacentHTML 插进去的）

  function makeElement(name, dataset = {}) {
    let inner = '';
    let text = '';
    const el = {
      name, dataset, hidden: false, value: '', checked: false, style: {}, scrollTop: 0, offsetWidth: 0,
      attributes: {}, listeners: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      get innerHTML() { return inner; },
      set innerHTML(v) { inner = String(v); written.push([name, 'html', inner]); },
      get textContent() { return text; },
      set textContent(v) { text = String(v); written.push([name, 'text', text]); },
      setAttribute(k, v) { el.attributes[k] = String(v); written.push([name, k, String(v)]); },
      getAttribute: k => (k in el.attributes ? el.attributes[k] : null),
      removeAttribute(k) { delete el.attributes[k]; },
      addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
      fire(type, event = {}) { (el.listeners[type] || []).forEach(fn => fn({ target: el, ...event })); },
      querySelector: () => null, querySelectorAll: () => [], closest: () => null,
      blur() {}, focus() {}, getAnimations: () => [], animate: () => ({ cancel() {} }),
      insertedHTML: [], // insertAdjacentHTML 插进来的每一段
      insertAdjacentHTML(where, part) { el.insertedHTML.push(String(part)); written.push([name, where, String(part)]); marked.push(...markedIn(part)); },
    };
    return el;
  }

  // 一段 html 里带 data-* 属性的元素，按 [data-xxx] 查得到；属性原样放在 attributes 里
  function markedIn(part) {
    return [...String(part).matchAll(/<\w+\b[^>]*\sdata-[\w-]+="[^"]*"[^>]*>/g)].map(([tag]) => {
      const dataset = {};
      for (const [, key, value] of tag.matchAll(/\sdata-([\w-]+)="([^"]*)"/g)) dataset[camel(key)] = value;
      const el = makeElement(`[${Object.entries(dataset).map(([k, v]) => `${k}=${v}`).join(' ')}]`, dataset);
      for (const [, key, value] of tag.matchAll(/\s([\w-]+)="([^"]*)"/g)) el.attributes[key] = value;
      return el;
    });
  }

  // 写在页面里、带 data-* 属性的元素（data-tab、data-t……）
  const start = html.indexOf('<body');
  marked.push(...markedIn(html.slice(start, html.indexOf('<script', start)))); // <head> 里也可能有脚本（换风格的），从 <body> 后面找

  const elements = new Map();
  const one = sel => {
    if (!elements.has(sel)) elements.set(sel, makeElement(sel));
    return elements.get(sel);
  };
  const all = sel => {
    const attr = /^(?:\w+)?\[data-([\w-]+)\]$/.exec(sel);
    if (attr) return marked.filter(el => camel(attr[1]) in el.dataset);
    if (sel === '#chart .cell[data-kana]') { // 五十音表的格子：从脚本画出来的表里找。当成每 5 个一排，每排高 70，第一排离页面顶上 200
      return [...one('#chart').innerHTML.matchAll(/data-kana="([^"]+)"/g)].map(([, kana], i) => Object.assign(
        makeElement(`cell ${kana}`, { kana }),
        { getBoundingClientRect: () => ({ top: 200 + 70 * Math.floor(i / 5) - screen.y, height: 70 }) },
      ));
    }
    return [];
  };

  let title = '';
  const appended = []; // 脚本往 <head> 里加的元素（网页版载声音包的 <script src="audio/voices/…js">）
  const listeners = {}; // 整个页面上的事件（按键）：document.fire('keydown', { key: ' ' }) 就是在电脑上按了一下空格
  const document = {
    documentElement: Object.assign(makeElement('html'), { scrollHeight: 2000 }),
    body: makeElement('body'),
    head: { append: (...els) => appended.push(...els) },
    createElement: name => makeElement(name),
    querySelector: one,
    querySelectorAll: all,
    getElementById: id => one('#' + id),
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    fire(type, event = {}) { (listeners[type] || []).forEach(fn => fn({ target: document.body, preventDefault() {}, ...event })); },
    get title() { return title; },
    set title(v) { title = String(v); written.push(['document', 'title', title]); },
  };
  return { document, written, marked, one, screen, appended };
}

// 按页面里的顺序跑脚本：<script src="…"> 读同目录的文件，其余是写在页面里的。
// sources：指定某个 src 的内容（null 是没有这个文件）；文件不存在的和浏览器一样跳过（比如只在本地的 local/apps.js）
function runScripts(html, sandbox, filename, sources = {}) {
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  // 洗牌用固定的随机数，每次跑出来的题目顺序一样，前后两次可以逐条比较
  vm.runInContext('Math.random = (() => { let s = 42; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();', sandbox);
  for (const [, src, code] of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) {
    const file = src && path.join(APP, src);
    const source = !src ? code : src in sources ? sources[src] : fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (source !== null) vm.runInContext(source, sandbox, { filename: src || filename });
  }
}

function fakeStorage(store) {
  return { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
}

// 打开五十音页，什么都不点。search：网址 ? 后面那段（比如 '?from=home&lang=en'）；saved：页面存在手机里的设置；
// html：换成别的页面内容（比如 tools/make_artifact.js 做的网页版）。返回的 appended 是脚本往 <head> 里加的元素，
// run(代码) 在这个页面里跑一段代码（比如声音包载完了）
// speech: 'silent' = 有系统语音，但不念也不报完（iPhone 上不是点了才念的、没有日语声音时会这样）；不给就是没有系统语音
function loadPage({ search = '', saved = { dakuten: true, youon: true }, html = fs.readFileSync(path.join(APP, 'gojuon.html'), 'utf8'), speech } = {}) {
  const { document, written, marked, one, screen, appended } = fakeDocument(html);
  const store = { 'gojuon:v1': JSON.stringify(saved) }; // 页面存进 localStorage 的东西
  const plays = []; // 放过的音频文件，按顺序
  const players = []; // 每次放用的 <audio>：players.at(-1).onended() 就是这个音放完了
  const scrolls = []; // 脚本每次让页面滚到哪儿。平滑滚动要一会儿才到，所以只记下来，真正滚到哪儿由 moveTo 来定
  const onScroll = [];
  // 页面滚到了 y（自动滚动走到那儿，或者用户拖到那儿），告诉脚本
  const moveTo = y => { screen.y = y; onScroll.forEach(fn => fn({})); };
  class Audio {
    play() { plays.push(this.src); players.push(this); return Promise.resolve(); }
    pause() {}
  }
  const sandbox = {
    document, Audio, URLSearchParams, setTimeout, clearTimeout, console,
    location: { search, href: `file:///app/gojuon.html${search}`, replace() {} },
    history: { length: 2, back() {} },
    localStorage: fakeStorage(store),
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    innerHeight: 800,
    get scrollY() { return screen.y; },
    scrollTo(x, y) { scrolls.push(typeof x === 'object' ? x.top : y); },
    addEventListener(type, fn) { if (type === 'scroll') onScroll.push(fn); },
    Element: function Element() {}, // 没有 animate：笔顺直接显示写好的字
  };
  if (speech === 'silent') {
    sandbox.speechSynthesis = { speaking: false, pending: false, spoken: [], speak(u) { this.spoken.push(u.text); }, cancel() {}, getVoices: () => [] };
    sandbox.SpeechSynthesisUtterance = function SpeechSynthesisUtterance(text) { this.text = text; };
  }
  runScripts(html, sandbox, 'gojuon.html');
  const run = code => vm.runInContext(code, sandbox);
  return { written, marked, one, document, store, plays, players, scrolls, moveTo, appended, run };
}

// 点五十音表里的东西：假的点击目标。脚本问 closest(选择器) 时，只有问到 sel 这一种才给 el
function tapChart(one, sel, el) {
  one('#chart').fire('click', { target: { closest: s => (s === sel ? el : null) } });
}
const tapCell = (one, kana) => tapChart(one, '.cell[data-kana]', { dataset: { kana }, classList: { add() {}, remove() {} } });
const tapInfo = (one, kana) => tapChart(one, '.cell-info', { dataset: { detail: kana } }); // 「全部」里格子右上角的 ⓘ
const tapAbout = (one, about) => tapChart(one, '.about-btn', { dataset: { about }, setAttribute() {} }); // 标题右边的 ⓘ

// 点随机测试字卡里的按钮（「听发音」「看详情」）：先是按钮自己的 click，再冒泡到整张字卡（点字卡 = 显示读音 / 下一个）。
// 假的点击目标：脚本问 closest(选择器) 时，选择器里有这个按钮、或包着它的那几层，就当找到了
function tapQuiz(one, id) {
  const inside = [id, 'button', '.speak', '.answer-actions', '#quiz-answer', '.answer', '.answer-box', '#quiz-card', '.card'];
  const target = { closest: sel => (sel.split(',').some(s => inside.includes(s.trim())) ? target : null) };
  one(id).fire('click', { target });
  one('#quiz-card').fire('click', { target });
}

// 打开五十音页，每个功能都点一遍
function runPage(options) {
  const { written, marked, one, document } = loadPage(options);
  const pick = (key, value) => marked.find(el => el.dataset[key] === value);

  // 五十音表：点「播放」再点「停止」，点一个格子，三个标题的 ⓘ 各点开一次
  one('#play-all').fire('click');
  one('#play-all').fire('click');
  tapCell(one, 'あ');
  for (const about of ['basic', 'dakuten', 'youon']) tapAbout(one, about);
  // 排列换成「清浊对照」，合成的那块也点开 ⓘ（后面切平/片假名时，表都按这个排法画）
  one('#chart-layout').value = 'paired';
  one('#chart-layout').fire('change');
  tapAbout(one, 'paired');

  // 随机测试：平假名、片假名各把一整轮（104 个字）做完，「全部」做一整轮（平假名、片假名一起，208 个），
  // 每个字都看一次答案，再进第二轮
  for (const [script, total] of [['hira', 104], ['kata', 104], ['all', 208]]) {
    pick('script', script).fire('click');
    for (let i = 0; i < 2 * total + 2; i++) one('#quiz-btn').fire('click');
  }
  // 「全部」停在第 2 轮第 2 题（还没揭晓）：显示读音，点「听发音」右边的「看详情」，再关掉；再点「标记复习」
  one('#quiz-btn').fire('click');
  tapQuiz(one, '#quiz-detail');
  one('#detail-close').fire('click');
  tapQuiz(one, '#quiz-mark');

  // 底部两个 tab
  for (const tab of ['quiz', 'chart']) pick('tab', tab).fire('click');

  // 「全部」：点一个格子听发音；104 个字右上角的 ⓘ 一个个点开详情，再点「下一个」「上一个」
  pick('script', 'all').fire('click');
  tapCell(one, 'か');
  const kanaList = [...one('#chart').innerHTML.matchAll(/data-detail="([^"]+)"/g)].map(([, kana]) => kana);
  for (const kana of kanaList) tapInfo(one, kana);
  one('#detail-next').fire('click');
  one('#detail-prev').fire('click');
  one('#detail').fire('click', { target: { closest: s => (s === '.stroke-replay' ? {} : null) } }); // 笔顺卡片右上角的「重放」

  return { written, marked, kanaList, document };
}

// stored：上次在设置里选的语言，style：上次选的风格，voice：上次选的声音（都是 localStorage 里存的）；返回的 store 是脚本存进去的东西，
// plays 是页面放过的音频（设置里选了声音，马上读一声「あ」）。
// state：这一页在浏览器历史里记的东西（在设置里刷新了页面就是 { view: 'settings' }）；noHistory：记不了历史（pushState 报错）。
// appIcon：在 iPhone App 里打开，App 给页面开的换图标的口子（window.webkit.messageHandlers.appIcon）；不给就是网页版。
// localApps：只在本地的 local/apps.js 登记的功能（window.LOCAL_APPS）；不给就当没有这个文件（不管本机有没有）。
// 返回的 history 是假的浏览器历史：entries 是记过的每一笔，back() 就是 iPhone 上从左边往右滑、浏览器的后退
function openHome({ stored, style, voice, state = null, noHistory = false, appIcon, localApps } = {}) {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const { document, written, marked, one } = fakeDocument(html);
  const store = {};
  if (stored) store['app:lang'] = stored;
  if (style) store['app:style'] = style;
  if (voice) store['app:voice'] = voice;
  const plays = [];
  class Audio {
    constructor(src) { this.src = src; }
    play() { plays.push(this.src); return Promise.resolve(); }
    pause() {}
  }
  const popstate = [];
  const entries = state ? [null, state] : [null]; // 在设置里刷新的话，前一笔是首页
  let at = entries.length - 1;
  const history = {
    entries,
    get state() { return entries[at]; },
    get length() { return entries.length; },
    pushState(s) {
      if (noHistory) throw new Error('SecurityError');
      entries.splice(at + 1, Infinity, s);
      at += 1;
    },
    back() {
      if (at === 0) return;
      at -= 1;
      popstate.forEach(fn => fn({ state: entries[at] }));
    },
  };
  runScripts(html, {
    document, history, Audio, localStorage: fakeStorage(store),
    addEventListener(type, fn) { if (type === 'popstate') popstate.push(fn); },
    ...(appIcon && { webkit: { messageHandlers: { appIcon } } }),
  }, 'index.html', { 'local/apps.js': localApps ? `window.LOCAL_APPS = ${JSON.stringify(localApps)};` : null });
  return { document, written, marked, one, store, history, plays };
}

module.exports = { runPage, loadPage, openHome, tapCell, tapInfo, tapQuiz };
