#!/usr/bin/env node
// 网页版（claude.ai 上的私人链接）要发布的页面：和 App 是同一套，只按网页版的规矩改几处。
//   index.html（首页）是主页面：发布时外面会套上 <!doctype html><head>…<body>，所以去掉自己的这几层，标题放最前面；
//     外壳已经按刘海、底部横条留了上下白，首页的 main 自己就不再留一遍。
//   gojuon.html（五十音页）放在旁边，原样，只把 Google 字体的链接改成普通的（网页版不让跑写在标签上的 onload）。
//   kana.js、strokes.js、audio/ 不用改，直接发。
// 用法（在 app 目录下）：node tools/make_artifact.js   → 写到 build/artifact/（build/ 不进 git）
const fs = require('node:fs');
const path = require('node:path');

function buildArtifact(appDir) {
  const read = name => fs.readFileSync(path.join(appDir, name), 'utf8');

  const home = read('index.html');
  const title = /<title>[^<]*<\/title>\n/.exec(home)[0];
  const body = home
    .replace(/^<!doctype html>\n/i, '')
    .replace(/<\/?html\b[^>]*>\n?/g, '')
    .replace(/<\/?head>\n?/g, '')
    .replace(/<\/?body\b[^>]*>\n?/g, '')
    .replace(/<meta (charset|name="viewport")[^>]*>\n/g, '')
    .replace(title, '')
    .replace('</style>\n', '</style>\n<style>main { padding-top: 8px; padding-bottom: 24px; }</style>\n');
  const index = `${title}<meta name="claude:viewport-fit-sides" content="cover">\n${body}`;

  const gojuon = read('gojuon.html')
    .replace(/(<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*") media="print" onload="this\.media='all'">/, '$1>');

  return { 'index.html': index, 'gojuon.html': gojuon };
}

if (require.main === module) {
  const app = path.join(__dirname, '..');
  const out = path.join(app, 'build', 'artifact');
  fs.mkdirSync(out, { recursive: true });
  for (const [name, html] of Object.entries(buildArtifact(app))) {
    fs.writeFileSync(path.join(out, name), html);
    console.log(path.join(out, name));
  }
}

module.exports = { buildArtifact };
