#!/usr/bin/env node
// 网页版（claude.ai 上的私人链接）要发布的页面：和 App 是同一套，只按网页版的规矩改几处。
//   index.html（首页）是主页面：发布时外面会套上 <!doctype html><head>…<body>，所以去掉自己的这几层，标题放最前面；
//     外壳已经按刘海、底部横条留了上下白，首页的 main 自己就不再留一遍。
//   gojuon.html（五十音页）放在旁边，原样，只把 Google 字体的链接改成普通的（网页版不让跑写在标签上的 onload），
//     再打开 VOICE_PACKS：设置里的 AI 声音用打包的。
//   AI 声音（audio/voices/<声音>/ 里一个假名一个 mp3）：网页版一个链接最多放 511 个文件，五种声音 505 个放不下，
//     每种声音打成一个 audio/voices/<声音>.js（每个文件的 base64，键是 App 里的文件路径）。
//     设置里选声音时读的那一声「あ」（audio/voices/<声音>/3042.mp3）还是单独发。
//   kana.js、strokes.js、themes.css、audio/kana/ 不用改，直接发。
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
    .replace(/(<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*") media="print" onload="this\.media='all'">/, '$1>')
    .replace('const VOICE_PACKS = false;', 'const VOICE_PACKS = true;');
  if (!gojuon.includes('const VOICE_PACKS = true;')) throw new Error('gojuon.html 里找不到 const VOICE_PACKS = false;');

  return { 'index.html': index, 'gojuon.html': gojuon };
}

// 每种 AI 声音打成一个 js：{ 'audio/voices/<声音>.js': 内容 }
function voicePacks(appDir) {
  const root = path.join(appDir, 'audio', 'voices');
  if (!fs.existsSync(root)) return {};
  const packs = {};
  for (const voice of fs.readdirSync(root).sort()) {
    const dir = path.join(root, voice);
    if (!fs.statSync(dir).isDirectory()) continue;
    const clips = {};
    for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.mp3')).sort()) {
      clips[`audio/voices/${voice}/${name}`] = fs.readFileSync(path.join(dir, name)).toString('base64');
    }
    packs[`audio/voices/${voice}.js`] = `(window.KANA_VOICES = window.KANA_VOICES || {})[${JSON.stringify(voice)}] = ${JSON.stringify(clips)};\n`;
  }
  return packs;
}

if (require.main === module) {
  const app = path.join(__dirname, '..');
  const out = path.join(app, 'build', 'artifact');
  fs.mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries({ ...buildArtifact(app), ...voicePacks(app) })) {
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    fs.writeFileSync(path.join(out, name), text);
    console.log(path.join(out, name));
  }
}

module.exports = { buildArtifact, voicePacks };
