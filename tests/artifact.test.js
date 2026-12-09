// 网页版（claude.ai 上的私人链接）打包：和 App 是同一套页面，只按网页版的规矩改几处。运行：node --test
//   首页 index.html 是主页面，发布时外面会套上 <!doctype html><head>…<body>；
//   五十音页 gojuon.html、kana.js、strokes.js、录音放在它旁边。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildArtifact } = require('../tools/make_artifact.js');

const APP = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(APP, name), 'utf8');
const pages = buildArtifact(APP);
const INLINE_HANDLER = /\son[a-z]+="/; // 网页版不让跑写在标签上的 onload / ontouchstart

test('主页面就是首页：去掉自己的 doctype/html/head/body（发布时会套上），标题放最前面，样式、内容、脚本原样都在', () => {
  const main = pages['index.html'];
  assert.doesNotMatch(main, /<!doctype|<\/?html\b|<\/?head>|<\/?body\b|<meta charset|<meta name="viewport"/i);
  assert.match(main, /^<title>日语学习<\/title>\n<meta name="claude:viewport-fit-sides" content="cover">\n/);
  const home = read('index.html');
  for (const block of [/<style>[\s\S]*?<\/style>/g, /<main\b[\s\S]*?<\/main>/g, /<script>[\s\S]*?<\/script>/g]) {
    const found = [...home.matchAll(block)].map(m => m[0]);
    assert.ok(found.length > 0, String(block));
    for (const part of found) assert.ok(main.includes(part), `${block}：${part.slice(0, 60)}`);
  }
  assert.doesNotMatch(main, INLINE_HANDLER);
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
