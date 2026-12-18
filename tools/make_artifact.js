#!/usr/bin/env node
// 网页版（claude.ai 上的私人链接）要发布的页面：和 App 是同一套，只按网页版的规矩改几处。
//   index.html（首页）是主页面：发布时外面会套上 <!doctype html><head>…<body>，所以去掉自己的这几层，标题放最前面；
//     外壳已经按刘海、底部横条留了上下白，首页的 main 自己就不再留一遍。
//   gojuon.html（五十音页）放在旁边，原样，只把 Google 字体的链接改成普通的（网页版不让跑写在标签上的 onload），
//     再打开 VOICE_PACKS：设置里的 AI 声音用打包的。
//   AI 声音（audio/voices/<声音>/ 里一个假名一个 mp3）：网页版一个链接最多放 511 个文件，五种声音 685 个放不下，
//     每种声音打成一个 audio/voices/<声音>.js（每个文件的 base64，键是 App 里的文件路径）。
//     设置里选声音时读的那一声「あ」（audio/voices/<声音>/3042.mp3）还是单独发。
//   kana.js、strokes.js、themes.css、audio/kana/ 不用改，直接发。
//   只在本地用的功能（local/，不上传 GitHub）：网页、脚本、音频都发，网页里的 Google 字体和五十音页一样换成普通链接；
//     叫 audio 的文件夹里直接放的 mp3（一个词一个，有几百个）不一个个发，合成一个 <那个文件夹>/pack.js
//     （window.LOCAL_AUDIO['<相对 local/ 的路径>'] = base64），local 里的网页 defer 载它，播放器先查包；子文件夹里的整段录音照旧单独发。
//     工具（tools/）、测试（tests/）、*.py、*.md 不发。
// 用法（在 app 目录下）：node tools/make_artifact.js   → 写到 build/artifact/（build/ 不进 git）
const fs = require('node:fs');
const path = require('node:path');

// claude.ai 搜索用的一段话：这一页是什么、在上面做什么、长什么样
const SEARCH = '自学日语用的小 App 的首页：像手机桌面一样一格一个功能，现在有五十音表（点假名听读音、随机测试、笔顺和例词）。'
  + '右上角齿轮进设置，可以换风格（八种配色）、中文或英文、读假名的声音。也叫日语五十音、平假名片假名练习、假名表。';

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
  const index = `${title}<meta name="claude:search" content="${SEARCH}">\n<meta name="claude:viewport-fit-sides" content="cover">\n${body}`;

  const gojuon = plainFontLink(read('gojuon.html'))
    .replace('const VOICE_PACKS = false;', 'const VOICE_PACKS = true;');
  if (!gojuon.includes('const VOICE_PACKS = true;')) throw new Error('gojuon.html 里找不到 const VOICE_PACKS = false;');

  return { 'index.html': index, 'gojuon.html': gojuon };
}

// Google 字体的链接：App 里用 media="print" onload 晚一点载，网页版不让跑写在标签上的 onload，换成普通链接
const plainFontLink = html => html.replace(/(<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*") media="print" onload="this\.media='all'">/, '$1>');

// 只在本地用的功能：{ 'local/…': 内容 }（网页是改好的字，其余是原样的 Buffer）
const LOCAL_SKIP_DIRS = new Set(['tools', 'tests']);
function localFiles(appDir) {
  const files = {};
  const walk = rel => {
    for (const name of fs.readdirSync(path.join(appDir, rel)).sort()) {
      const sub = `${rel}/${name}`;
      const full = path.join(appDir, sub);
      if (name.startsWith('.')) continue;
      if (fs.statSync(full).isDirectory()) {
        if (!LOCAL_SKIP_DIRS.has(name)) walk(sub);
      } else if (name.endsWith('.mp3') && path.posix.basename(rel) === 'audio') {
        (packs[`${rel}/pack.js`] ||= {})[sub.slice('local/'.length)] = fs.readFileSync(full).toString('base64');
      } else if (!/\.(py|md)$/.test(name)) {
        files[sub] = name.endsWith('.html') ? plainFontLink(fs.readFileSync(full, 'utf8')) : fs.readFileSync(full);
      }
    }
  };
  const packs = {}; // 'local/…/audio/pack.js' → { '…/audio/<名字>.mp3': base64 }
  if (fs.existsSync(path.join(appDir, 'local'))) walk('local');
  const packList = Object.keys(packs).sort();
  for (const pack of packList) {
    files[pack] = `(window.LOCAL_AUDIO = window.LOCAL_AUDIO || {}, Object.assign(window.LOCAL_AUDIO, ${JSON.stringify(packs[pack])}));\n`;
  }
  // local 里的网页：在 </head> 前载每一个包（defer：页面先画出来，包在后台下载；没下完时播放器照旧找文件、找不到就用系统语音）
  for (const name of Object.keys(files).filter(n => n.endsWith('.html') && packList.length)) {
    const tags = packList.map(pack => `<script defer src="${path.posix.relative(path.posix.dirname(name), pack)}"></script>\n`).join('');
    files[name] = files[name].includes('</head>') ? files[name].replace('</head>', `${tags}</head>`) : tags + files[name];
  }
  return files;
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
  for (const [name, text] of Object.entries({ ...buildArtifact(app), ...voicePacks(app), ...localFiles(app) })) {
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    fs.writeFileSync(path.join(out, name), text);
    console.log(path.join(out, name));
  }
}

module.exports = { buildArtifact, voicePacks, localFiles };
