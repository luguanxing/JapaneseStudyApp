// 网页版（claude.ai 上的私人链接）打包：和 App 是同一套页面，只按网页版的规矩改几处。运行：node --test
//   首页 index.html 是主页面，发布时外面会套上 <!doctype html><head>…<body>；
//   五十音页 gojuon.html、kana.js、strokes.js、录音放在它旁边。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { buildArtifact, localFiles } = require('../tools/make_artifact.js');

const APP = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(APP, name), 'utf8');
const pages = buildArtifact(APP);
const INLINE_HANDLER = /\son[a-z]+="/; // 网页版不让跑写在标签上的 onload / ontouchstart

test('主页面就是首页：去掉自己的 doctype/html/head/body（发布时会套上），标题放最前面，样式、内容、脚本原样都在', () => {
  const main = pages['index.html'];
  assert.doesNotMatch(main, /<!doctype|<\/?html\b|<\/?head>|<\/?body\b|<meta charset|<meta name="viewport"/i);
  assert.match(main, /^<title>日语学习<\/title>\n<meta name="claude:search" content="[^"<>]+">\n<meta name="claude:viewport-fit-sides" content="cover">\n/);
  const home = read('index.html');
  for (const block of [/<style>[\s\S]*?<\/style>/g, /<main\b[\s\S]*?<\/main>/g, /<script>[\s\S]*?<\/script>/g]) {
    const found = [...home.matchAll(block)].map(m => m[0]);
    assert.ok(found.length > 0, String(block));
    for (const part of found) assert.ok(main.includes(part), `${block}：${part.slice(0, 60)}`);
  }
  assert.doesNotMatch(main, INLINE_HANDLER);
});

test('网页版首页：标题后面一句话说明这一页（claude.ai 搜索用），不超过 600 个字', () => {
  const search = /<meta name="claude:search" content="([^"]+)">/.exec(pages['index.html'])[1];
  assert.ok(search.length < 600, search.length);
  assert.match(search, /五十音/);
  assert.match(search, /设置/);
});

test('网页版首页：外壳已经按刘海、底部横条留了上下白，首页自己不再留一遍', () => {
  assert.ok(pages['index.html'].includes('<style>main { padding-top: 8px; padding-bottom: 24px; }</style>'));
});

test('首页跟着 claude.ai 里手动选的深浅色（data-theme），写法和五十音页一样', () => {
  const home = read('index.html');
  const dark = /:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/.exec(home);
  assert.ok(dark, '深色模式要写成 :root:not([data-theme="light"])');
  assert.ok(home.includes(`:root[data-theme="dark"] {${dark[1]}}`), '手动选深色时用同一套颜色');
});

test('网页版五十音页：跟 gojuon.html 一样，只是 Google 字体换成普通链接，AI 声音用打包的（VOICE_PACKS）', () => {
  const page = pages['gojuon.html'];
  assert.doesNotMatch(page, INLINE_HANDLER);
  assert.ok(page.includes('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Klee+One:wght@600&display=swap">'));
  const withoutFont = html => html.replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/, '');
  const app = read('gojuon.html');
  assert.equal((app.match(/const VOICE_PACKS = false;/g) || []).length, 1);
  assert.equal(withoutFont(page), withoutFont(app).replace('const VOICE_PACKS = false;', 'const VOICE_PACKS = true;'));
});

// 只在本地用的功能（app/local/，不上传 GitHub）：网页版也带上
function tempApp(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

test('只在本地的功能（local/）：网页、脚本都发布，网页里的 Google 字体换成普通链接；工具、测试、说明文档不发', () => {
  const font = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Klee+One:wght@600&display=swap"';
  const dir = tempApp({
    'local/apps.js': 'window.LOCAL_APPS = [];',
    'local/book.html': `${font} media="print" onload="this.media='all'">\n<p>本</p>`,
    'local/book/ch1.js': 'x',
    'local/book/tools/make.py': 'py',
    'local/book/design.md': 'md',
    'local/tests/book.test.js': 't',
    'local/.DS_Store': '',
    'gojuon.html': 'not local',
  });
  try {
    const files = localFiles(dir);
    assert.deepEqual(Object.keys(files).sort(), ['local/apps.js', 'local/book.html', 'local/book/ch1.js']);
    assert.equal(String(files['local/book.html']), `${font}>\n<p>本</p>`); // 没有录音包：网页不加东西
    assert.doesNotMatch(String(files['local/book.html']), INLINE_HANDLER);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('本地录音打包（网页版一个链接最多 511 个文件）：叫 audio 的文件夹里直接放的 mp3 合成一个 pack.js，键是相对 local/ 的路径；子文件夹里的照旧一个个发；网页里 defer 载它', () => {
  const dir = tempApp({
    'local/book.html': '<head>\n<title>本</title>\n</head>\n<body></body>',
    'local/book/audio/3042.mp3': 'mp3',
    'local/book/audio/3044.mp3': 'mp3-2',
    'local/book/audio/sub/K01.mp3': 'track',
    'local/book/audio/list.json': '[]',
  });
  try {
    const files = localFiles(dir);
    assert.deepEqual(Object.keys(files).sort(), ['local/book.html', 'local/book/audio/list.json', 'local/book/audio/pack.js', 'local/book/audio/sub/K01.mp3']);
    const sandbox = { window: {} };
    vm.runInNewContext(String(files['local/book/audio/pack.js']), sandbox);
    assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.LOCAL_AUDIO)), { // vm 里造的对象：转一下再比
      'book/audio/3042.mp3': Buffer.from('mp3').toString('base64'),
      'book/audio/3044.mp3': Buffer.from('mp3-2').toString('base64'),
    });
    assert.equal(String(files['local/book.html']), '<head>\n<title>本</title>\n<script defer src="book/audio/pack.js"></script>\n</head>\n<body></body>');
    // 已经有别的包（先载的）：合进去，不覆盖
    const both = { window: { LOCAL_AUDIO: { 'x/audio/a.mp3': 'QQ==' } } };
    vm.runInNewContext(String(files['local/book/audio/pack.js']), both);
    assert.equal(Object.keys(both.window.LOCAL_AUDIO).length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('没有 local/（比如从 GitHub 下载的）：什么都不加', () => {
  const dir = tempApp({ 'index.html': '' });
  try {
    assert.deepEqual(localFiles(dir), {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
