// 首页（index.html）和五十音页（gojuon.html）左上角「‹」（回首页）的测试。网页版和 App 打开的是同一套页面。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('首页（index.html）：写死的格子只有「五十音学习」，点进去是五十音页（gojuon.html）（只在本地的功能另外加，见 local_apps.test.js）', () => {
  const apps = /<ul class="apps">([\s\S]*?)<\/ul>/.exec(read('index.html'))[1];
  const links = [...apps.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
  assert.equal(links.length, 1);
  const [, attrs, inner] = links[0];
  assert.match(attrs, /\bhref="gojuon\.html\?from=home"/);
  assert.equal(inner.replace(/<[^>]+>/g, '').trim(), 'あ五十音学习'); // 红底白「あ」图标 + 名字
});

test('首页不连网也能打开：不引用外面的文件', () => {
  assert.doesNotMatch(read('index.html'), /\b(?:src|href)="(?:https?:)?\/\//);
});

test('五十音页的「‹」默认藏着', () => {
  assert.match(read('gojuon.html'), /<button\b[^>]*\bid="back-home"[^>]*\bhidden\b[^>]*>/);
});

// 把五十音页里管「‹」的那段脚本放进一个假的页面里跑：search 是网址里 ? 后面那段，historyLength 是能退几页
function openGojuon(search, historyLength) {
  const scripts = [...read('gojuon.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const script = scripts.find(s => s.includes('back-home'));
  assert.ok(script, 'gojuon.html 里要有管 #back-home 的脚本');
  const button = { hidden: true, onclick: null, addEventListener(type, fn) { if (type === 'click') this.onclick = fn; } };
  const went = [];
  vm.runInNewContext(script, {
    URLSearchParams,
    document: { getElementById: id => (id === 'back-home' ? button : null) },
    location: { search, replace: url => went.push(`replace ${url}`) },
    history: { length: historyLength, back: () => went.push('back') },
  });
  return { button, went };
}

test('直接打开五十音页（不是从首页点进来）：不显示「‹」', () => {
  assert.equal(openGojuon('', 1).button.hidden, true);
});

test('从首页点进来：显示「‹」，点它退回首页', () => {
  const { button, went } = openGojuon('?from=home', 2);
  assert.equal(button.hidden, false);
  button.onclick();
  assert.deepEqual(went, ['back']);
});

test('前面没有页面可退时，点「‹」直接打开首页', () => {
  const { button, went } = openGojuon('?from=home', 1);
  button.onclick();
  assert.deepEqual(went, ['replace index.html']);
});

// ---- 首页右上角的齿轮 → 设置（风格、语言）----
const { openHome } = require('./fake_page.js');
const shown = home => Object.fromEntries(home.marked.filter(el => el.dataset.t).map(el => [el.dataset.t, el.textContent]));
const labels = home => Object.fromEntries(home.marked.filter(el => el.dataset.tLabel).map(el => [el.dataset.tLabel, el.attributes['aria-label']]));
const link = home => home.marked.find(el => el.dataset.page).attributes.href;
const screen = home => (home.one('#settings').hidden ? 'home' : 'settings'); // 现在看到的是哪一屏
function choose(home, id, value) {
  home.one(`#${id}`).value = value;
  home.one(`#${id}`).fire('change');
}
const ZH = { title: '日语学习', gojuon: '五十音学习', settings: '设置', style: '风格', lang: '语言', styleDefault: '默认', styleApple: '苹果', icon: 'App 图标',
  voice: '声音', voiceGenki: 'GENKI 原声', voiceFemale: '温和女声', voiceMale: '标准男声', voiceElder: '老年男声', voiceAnime: '动漫女声', voiceChild: '小孩' };
const EN = { title: 'Japanese Study', gojuon: 'Kana', settings: 'Settings', style: 'Style', lang: 'Language', styleDefault: 'Default', styleApple: 'Apple', icon: 'App Icon',
  voice: 'Voice', voiceGenki: 'GENKI original', voiceFemale: 'Gentle female', voiceMale: 'Standard male', voiceElder: 'Elderly male', voiceAnime: 'Anime girl', voiceChild: 'Child' };
const ZH_LABELS = { settings: '设置', back: '返回', style: '风格', lang: '语言', icon: 'App 图标', voice: '声音' };
const EN_LABELS = { settings: 'Settings', back: 'Back', style: 'Style', lang: 'Language', icon: 'App Icon', voice: 'Voice' };

const homeScreen = () => /<main id="home">([\s\S]*?)<\/main>/.exec(read('index.html'));
const settingsScreen = () => /<main id="settings" hidden>([\s\S]*?)<\/main>/.exec(read('index.html'));

test('首页最上面一行：左边大标题「日语学习」，右边只有一个齿轮；风格、语言都不在首页上', () => {
  const home = homeScreen();
  assert.ok(home, '首页那一屏是 <main id="home">');
  assert.match(home[1], /<h1 data-t="title">日语学习<\/h1>\s*<button type="button" class="gear" id="open-settings" aria-label="设置" data-t-label="settings">\s*<svg\b/);
  assert.doesNotMatch(home[1], /<select|data-lang/);
});

test('设置是另一屏，一开始藏着：左上角「‹」，标题「设置」，下面几行：风格、语言、声音（iPhone App 里语言下面还有「App 图标」，见 icons.test.js；声音见 voice.test.js）', () => {
  const settings = settingsScreen();
  assert.ok(settings, '设置那一屏是 <main id="settings" hidden>');
  assert.match(settings[1], /^\s*<button type="button" class="back" id="close-settings" aria-label="返回" data-t-label="back">/);
  assert.match(settings[1], /<h1 data-t="settings">设置<\/h1>/);
  const rows = [...settings[1].matchAll(/<li class="row">([\s\S]*?)<\/li>/g)].map(m => m[1]);
  assert.equal(rows.length, 3);
  // 每行：左边名字，右边现在选的（脚本填）和上下小箭头；整行盖着一个看不见的下拉框，点哪儿都弹出系统的选项菜单
  for (const [row, key, name] of [[rows[0], 'style', '风格'], [rows[1], 'lang', '语言']]) {
    assert.match(row, new RegExp(`<span class="label" data-t="${key}" aria-hidden="true">${name}</span>`));
    assert.match(row, new RegExp(`<span class="value" id="${key}-value" aria-hidden="true"></span>`));
    assert.match(row, new RegExp(`<select id="${key}" aria-label="${name}" data-t-label="${key}">`));
  }
  const options = [...rows[1].matchAll(/<option value="(\w+)">([^<]*)<\/option>/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(options, [['zh', '中文'], ['en', 'English']]); // 语言名总用它自己的写法
});

test('首页、设置上写死的中文都标了要翻译：文字标 data-t，读屏标签标 data-t-label', () => {
  const html = read('index.html');
  const body = html.slice(html.indexOf('<body'), html.indexOf('<script', html.indexOf('<body')));
  for (const [, key, inner] of body.matchAll(/<(?:\w+)\b[^>]*\sdata-t="([^"]+)"[^>]*>([^<]*)</g)) assert.equal(inner, ZH[key], key);
  for (const [tag] of body.matchAll(/<\w+\b[^>]*\saria-label="[^"]*[㐀-鿿][^"]*"[^>]*>/g)) {
    const key = /\sdata-t-label="([^"]+)"/.exec(tag);
    assert.ok(key, `读屏标签没标 data-t-label：${tag}`);
    assert.equal(/\saria-label="([^"]*)"/.exec(tag)[1], ZH_LABELS[key[1]], tag);
  }
  const rest = body
    .replace(/<(\w+)\b[^>]*\sdata-t="[^"]+"[^>]*>[^<]*<\/\1>/g, '')
    .replace(/\saria-label="[^"]*"/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace('<option value="zh">中文</option>', '');
  assert.doesNotMatch(rest, /[㐀-鿿]/);
});

test('点齿轮进设置，记一笔历史；点「‹」回首页', () => {
  const home = openHome();
  assert.equal(screen(home), 'home');
  assert.equal(home.one('#home').hidden, false);
  home.one('#open-settings').fire('click');
  assert.equal(screen(home), 'settings');
  assert.equal(home.one('#home').hidden, true);
  assert.deepEqual(home.history.entries.map(e => e && { ...e }), [null, { view: 'settings' }]); // { ...e }：页面脚本里造的对象换成这边的
  home.one('#close-settings').fire('click');
  assert.equal(screen(home), 'home');
  assert.equal(home.one('#home').hidden, false);
  assert.equal(home.history.state, null);
});

test('在设置里从左边往右滑（浏览器的后退）：也回首页', () => {
  const home = openHome();
  home.one('#open-settings').fire('click');
  home.history.back();
  assert.equal(screen(home), 'home');
});

test('记不了历史（pushState 报错）：照样进设置，点「‹」照样回首页', () => {
  const home = openHome({ noHistory: true });
  home.one('#open-settings').fire('click');
  assert.equal(screen(home), 'settings');
  home.one('#close-settings').fire('click');
  assert.equal(screen(home), 'home');
});

test('在设置里刷新页面：还停在设置', () => {
  const home = openHome({ state: { view: 'settings' } });
  assert.equal(screen(home), 'settings');
  home.one('#close-settings').fire('click');
  assert.equal(screen(home), 'home');
});

test('首页默认中文；设置里「语言」是中文，点进五十音学习也是中文', () => {
  const home = openHome();
  assert.deepEqual(shown(home), ZH);
  assert.deepEqual(labels(home), ZH_LABELS);
  assert.equal(home.one('#lang').value, 'zh');
  assert.equal(home.one('#lang-value').textContent, '中文');
  assert.equal(home.one('#style-value').textContent, '默认');
  assert.equal(link(home), 'gojuon.html?from=home');
});

test('设置里「语言」选 English：设置、首页都变英文，点进去的五十音页也是英文（网址带 lang=en），下次打开还是英文', () => {
  const home = openHome();
  home.one('#open-settings').fire('click');
  choose(home, 'lang', 'en');
  assert.equal(screen(home), 'settings'); // 换完还在设置里
  assert.deepEqual(shown(home), EN);
  assert.deepEqual(labels(home), EN_LABELS);
  assert.equal(home.one('#lang-value').textContent, 'English');
  assert.equal(home.one('#style-value').textContent, 'Default');
  assert.equal(link(home), 'gojuon.html?from=home&lang=en');
  assert.equal(home.document.documentElement.lang, 'en');
  assert.equal(home.document.title, 'Japanese Study');
  assert.equal(home.store['app:lang'], 'en');
  const again = openHome({ stored: 'en' });
  assert.deepEqual(shown(again), EN);
  assert.deepEqual(labels(again), EN_LABELS);
  assert.equal(again.one('#lang').value, 'en');
  assert.equal(again.one('#lang-value').textContent, 'English');
  assert.equal(link(again), 'gojuon.html?from=home&lang=en');
});

test('切回中文：全部变回来', () => {
  const home = openHome({ stored: 'en' });
  choose(home, 'lang', 'zh');
  assert.deepEqual(shown(home), ZH);
  assert.deepEqual(labels(home), ZH_LABELS);
  assert.equal(home.one('#lang-value').textContent, '中文');
  assert.equal(link(home), 'gojuon.html?from=home');
  assert.equal(home.store['app:lang'], 'zh');
});
