// 只在本地用的功能：放在 app/local/ 里（不上传 GitHub），local/apps.js 登记要在首页加的格子：
//   window.LOCAL_APPS = [{ page: 'local/xxx.html', icon: '字', name: { zh: '中文名', en: 'English name' } }]
// 首页把这些格子加在五十音后面；没有 local/apps.js（比如从 GitHub 下载的）就只有五十音。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openHome } = require('./fake_page.js');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const BOOK = { page: 'local/book.html', icon: '本', name: { zh: '课本', en: 'Textbook' } };
const tiles = home => home.marked.filter(el => el.dataset.page);

test('local/ 不上传 GitHub', () => {
  assert.match(read('.gitignore'), /^\/local\/$/m);
});

test('首页在主脚本前面载 local/apps.js', () => {
  const html = read('index.html');
  const at = html.indexOf('<script src="local/apps.js"></script>');
  assert.ok(at > html.indexOf('<body>'), '在 <body> 里');
  assert.ok(at < html.lastIndexOf('<script>'), '在主脚本前面');
});

test('没有 local/apps.js：首页只有五十音一个格子', () => {
  const home = openHome();
  assert.deepEqual(tiles(home).map(el => el.dataset.page), ['gojuon.html']);
});

test('local/apps.js 登记的功能：格子加在五十音后面，图标和名字照登记的写', () => {
  const home = openHome({ localApps: [BOOK] });
  assert.deepEqual(tiles(home).map(el => el.dataset.page), ['gojuon.html', 'local/book.html']);
  const html = home.one('.apps').insertedHTML.join('');
  assert.match(html, /<li><a class="app" href="[^"]*" data-page="local\/book\.html"><span class="icon" lang="ja" aria-hidden="true">本<\/span><span class="name" data-local-name="0">[^<]*<\/span><\/a><\/li>/);
  assert.equal(home.marked.find(el => el.dataset.localName === '0').textContent, '课本');
});

test('本地功能的网址和五十音一样带上语言、风格、声音；英文界面用英文名', () => {
  const home = openHome({ localApps: [BOOK], stored: 'en', style: 'apple', voice: 'female' });
  const book = tiles(home).find(el => el.dataset.page === 'local/book.html');
  assert.equal(book.attributes.href, 'local/book.html?from=home&lang=en&style=apple&voice=female');
  assert.equal(home.marked.find(el => el.dataset.localName === '0').textContent, 'Textbook');
});

test('在设置里换语言：本地功能的名字跟着换', () => {
  const home = openHome({ localApps: [BOOK] });
  home.one('#lang').value = 'en';
  home.one('#lang').fire('change');
  assert.equal(home.marked.find(el => el.dataset.localName === '0').textContent, 'Textbook');
  assert.equal(tiles(home).find(el => el.dataset.page === 'local/book.html').attributes.href, 'local/book.html?from=home&lang=en');
});

test('名字只给一种写法（字符串）：中英文都用它；登记得不对的跳过', () => {
  const home = openHome({ localApps: [{ page: 'local/a.html', icon: 'A', name: 'Notes' }, { icon: 'x' }, null], stored: 'en' });
  assert.deepEqual(tiles(home).map(el => el.dataset.page), ['gojuon.html', 'local/a.html']);
  assert.equal(home.marked.find(el => el.dataset.localName === '0').textContent, 'Notes');
});

test('登记了图片（image）的：格子里放这张图（铺满、圆角跟着格子），不放字', () => {
  const home = openHome({ localApps: [{ page: 'local/book.html', image: 'local/book/cover.png', name: '课本' }] });
  assert.deepEqual(tiles(home).map(el => el.dataset.page), ['gojuon.html', 'local/book.html']);
  const html = home.one('.apps').insertedHTML.join('');
  assert.match(html, /<span class="icon icon-img" aria-hidden="true"><img src="local\/book\/cover\.png" alt=""><\/span>/);
  const css = /<style>([\s\S]*?)<\/style>/.exec(read('index.html'))[1];
  assert.match(css, /\.icon\.icon-img \{[^}]*overflow: hidden;[^}]*\}/);
  assert.match(css, /\.icon-img img \{[^}]*object-fit: cover;[^}]*\}/);
});
