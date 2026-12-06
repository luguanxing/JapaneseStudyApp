// 首页（index.html）和五十音页（gojuon.html）左上角「‹」（回首页）的测试。网页版和 App 打开的是同一套页面。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('首页（index.html）：现在只有一个格子「五十音学习」，点进去是五十音页（gojuon.html）', () => {
  const links = [...read('index.html').matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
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

// ---- 首页右上角的语言切换 ----
const { openHome } = require('./fake_page.js');
const shown = home => Object.fromEntries(home.marked.filter(el => el.dataset.t).map(el => [el.dataset.t, el.textContent]));
const pressed = home => home.marked.filter(el => el.dataset.lang && el.attributes['aria-pressed'] === 'true').map(el => el.dataset.lang);
const link = home => home.marked.find(el => el.dataset.page).attributes.href;

test('首页右上角有「中文 / English」切换', () => {
  const home = read('index.html');
  assert.match(home, /<button\b[^>]*\bdata-lang="zh"[^>]*>中文<\/button>/);
  assert.match(home, /<button\b[^>]*\bdata-lang="en"[^>]*>English<\/button>/);
});

test('首页默认中文，点进五十音学习也是中文', () => {
  const home = openHome();
  assert.deepEqual(shown(home), { title: '日语学习', gojuon: '五十音学习', style: '风格', styleDefault: '默认', styleApple: '苹果' });
  assert.deepEqual(pressed(home), ['zh']);
  assert.equal(link(home), 'gojuon.html?from=home');
});

test('切到 English：首页变英文，点进去的五十音页也是英文（网址带 lang=en），下次打开还是英文', () => {
  const home = openHome();
  home.marked.find(el => el.dataset.lang === 'en').fire('click');
  assert.deepEqual(shown(home), { title: 'Japanese Study', gojuon: 'Kana', style: 'Style', styleDefault: 'Default', styleApple: 'Apple' });
  assert.deepEqual(pressed(home), ['en']);
  assert.equal(link(home), 'gojuon.html?from=home&lang=en');
  assert.equal(home.document.documentElement.lang, 'en');
  assert.equal(home.store['app:lang'], 'en');
  const again = openHome({ stored: 'en' });
  assert.deepEqual(shown(again), { title: 'Japanese Study', gojuon: 'Kana', style: 'Style', styleDefault: 'Default', styleApple: 'Apple' });
  assert.equal(link(again), 'gojuon.html?from=home&lang=en');
});

test('切回中文：全部变回来', () => {
  const home = openHome({ stored: 'en' });
  home.marked.find(el => el.dataset.lang === 'zh').fire('click');
  assert.deepEqual(shown(home), { title: '日语学习', gojuon: '五十音学习', style: '风格', styleDefault: '默认', styleApple: '苹果' });
  assert.deepEqual(pressed(home), ['zh']);
  assert.equal(link(home), 'gojuon.html?from=home');
  assert.equal(home.store['app:lang'], 'zh');
});
