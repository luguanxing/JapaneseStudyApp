// 风格：首页右上角齿轮 → 设置里的「风格」，选了整个 App（首页、设置、五十音页）换一套样子。
// 默认是现在的暖色纸张风（像 Claude）；另外几款参考开源的 DESIGN.md 合集里各家 App 的配色：
// 苹果（iOS 26 液态玻璃）、Facebook、Twitter（X）、Spotify、Duolingo、Instagram、Apple Music。颜色都在 themes.css 里，按 <html data-style="…"> 换；默认不加 data-style。
// 运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openHome, loadPage } = require('./fake_page.js');

const APP = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(APP, name), 'utf8');
const STYLES = ['default', 'apple', 'facebook', 'twitter', 'spotify', 'duolingo', 'instagram', 'applemusic'];
const THEMED = STYLES.slice(1);
const BOTH_MODES = ['apple', 'facebook', 'twitter', 'duolingo', 'instagram', 'applemusic']; // 跟着手机分浅色、深色；Spotify 只有深色

const style = page => page.document.documentElement.dataset.style;
const link = home => home.marked.find(el => el.dataset.page).attributes.href;
const shown = home => Object.fromEntries(home.marked.filter(el => el.dataset.t).map(el => [el.dataset.t, el.textContent]));
function choose(home, value, id = 'style') {
  home.one(`#${id}`).value = value;
  home.one(`#${id}`).fire('change');
}
const NAMES = { default: '默认', apple: '苹果', facebook: 'Facebook', twitter: 'Twitter', spotify: 'Spotify',
  duolingo: 'Duolingo', instagram: 'Instagram', applemusic: 'Apple Music' }; // 设置那一行右边写的

// ---- 设置里的「风格」 ----

test('设置里「风格」：默认、苹果、Facebook、Twitter、Spotify、Duolingo、Instagram、Apple Music，一开始是默认', () => {
  const html = read('index.html');
  const select = /<select\b[^>]*\bid="style"[^>]*>([\s\S]*?)<\/select>/.exec(html);
  assert.ok(select, '首页要有 <select id="style">');
  const options = [...select[1].matchAll(/<option value="([^"]+)"[^>]*>([^<]*)<\/option>/g)];
  assert.deepEqual(options.map(m => m[1]), STYLES);
  assert.deepEqual(options.map(m => m[2]), STYLES.map(name => NAMES[name]));
  assert.ok(html.indexOf('id="style"') < html.indexOf('id="lang"'), '「风格」那行在「语言」上面');

  const home = openHome();
  assert.equal(style(home), undefined);
  assert.equal(home.one('#style').value, 'default');
  assert.equal(home.one('#style-value').textContent, '默认');
  assert.equal(link(home), 'gojuon.html?from=home');
});

test('选 Spotify：整页马上换（<html data-style="spotify">），记在手机里；点进五十音也是 Spotify', () => {
  const home = openHome();
  choose(home, 'spotify');
  assert.equal(style(home), 'spotify');
  assert.equal(home.one('#style-value').textContent, 'Spotify');
  assert.equal(home.store['app:style'], 'spotify');
  assert.equal(link(home), 'gojuon.html?from=home&style=spotify');
});

test('下次打开还是上次选的风格，下拉框也停在它', () => {
  for (const name of THEMED) {
    const home = openHome({ style: name });
    assert.equal(style(home), name);
    assert.equal(home.one('#style').value, name);
    assert.equal(home.one('#style-value').textContent, NAMES[name]);
    assert.equal(link(home), `gojuon.html?from=home&style=${name}`);
  }
});

test('选回「默认」：去掉 data-style，链接也不带 style', () => {
  const home = openHome({ style: 'twitter' });
  choose(home, 'default');
  assert.equal(style(home), undefined);
  assert.equal(home.one('#style-value').textContent, '默认');
  assert.equal(home.store['app:style'], 'default');
  assert.equal(link(home), 'gojuon.html?from=home');
});

test('存的风格不认识（比如以后删掉了）：当默认', () => {
  const home = openHome({ style: 'myspace' });
  assert.equal(style(home), undefined);
  assert.equal(home.one('#style').value, 'default');
  assert.equal(link(home), 'gojuon.html?from=home');
});

test('英文：写着 Style，选项 Default、Apple；点进去的网址 lang=en 和 style 都带上', () => {
  const home = openHome({ stored: 'en', style: 'facebook' });
  const text = shown(home);
  assert.equal(text.style, 'Style');
  assert.equal(text.styleDefault, 'Default');
  assert.equal(text.styleApple, 'Apple');
  assert.equal(home.one('#style-value').textContent, 'Facebook');
  assert.equal(link(home), 'gojuon.html?from=home&lang=en&style=facebook');
  choose(home, 'zh', 'lang'); // 切回中文，风格不变
  assert.deepEqual([shown(home).style, shown(home).styleDefault, shown(home).styleApple], ['风格', '默认', '苹果']);
  assert.equal(link(home), 'gojuon.html?from=home&style=facebook');
  assert.equal(style(home), 'facebook');

  const apple = openHome({ stored: 'en', style: 'apple' }); // 苹果、默认这两个名字跟着语言换
  assert.equal(apple.one('#style-value').textContent, 'Apple');
  choose(apple, 'zh', 'lang');
  assert.equal(apple.one('#style-value').textContent, '苹果');
});

// ---- 五十音页跟着换 ----

test('五十音页：网址带 style=… 就用那个风格；没带或不认识就是默认', () => {
  for (const name of THEMED) assert.equal(style(loadPage({ search: `?from=home&style=${name}` })), name);
  assert.equal(style(loadPage({ search: '?from=home&lang=en&style=spotify' })), 'spotify');
  assert.equal(style(loadPage({ search: '?from=home' })), undefined);
  assert.equal(style(loadPage({ search: '?style=myspace' })), undefined);
});

test('换风格的脚本在 <head> 里：页面画出来之前就换好，不会先闪一下默认的', () => {
  for (const name of ['index.html', 'gojuon.html']) {
    const html = read(name);
    const head = html.slice(0, html.indexOf('<body'));
    assert.match(head, /<script>[\s\S]*dataset\.style[\s\S]*<\/script>/, name);
  }
});

test('两页都在自己的 <style> 后面引用 themes.css（后写的盖过默认颜色）；App 和网页版也都带上它', () => {
  const LINK = '<link rel="stylesheet" href="themes.css">';
  for (const name of ['index.html', 'gojuon.html']) {
    const html = read(name);
    assert.equal(html.split(LINK).length, 2, `${name} 要引用一次 themes.css`);
    assert.ok(html.indexOf(LINK) > html.lastIndexOf('</style>', html.indexOf('<body')), `${name}：themes.css 要在 <style> 后面`);
  }
  assert.match(read('ios/copy_web.sh'), /\bcp\b[^\n]*"\$SRC\/themes\.css"/, 'App 打包时要拷 themes.css');
  const { buildArtifact } = require('../tools/make_artifact.js');
  for (const html of Object.values(buildArtifact(APP))) assert.ok(html.includes(LINK));
});

// ---- themes.css 里的颜色 ----

const CSS = (fs.existsSync(path.join(APP, 'themes.css')) ? read('themes.css') : '').replace(/\/\*[\s\S]*?\*\//g, '');
// 每个 { … } 里的 --变量，按选择器分开（@media 里面的那层也算一块）
const BLOCKS = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
  sel: sel.trim(),
  body,
  vars: Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()])),
}));
const block = sel => BLOCKS.find(b => b.sel === sel);
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // 放进正则里原样匹配
const LIGHT = name => `:root[data-style="${name}"]`;
const DARK_SYSTEM = name => `:root[data-style="${name}"]:not([data-theme="light"])`; // 手机是深色
const DARK_PICKED = name => `:root[data-style="${name}"][data-theme="dark"]`; // 网页版里手动选了深色

// --fill / --fill-ink：主按钮、左上角印章的底色和字（默认风格用 --accent / --accent-ink）；--bar：顶栏、底栏；--tab-on：底栏选中的 tab
const REQUIRED = ['--bg', '--card', '--ink', '--muted', '--line', '--accent', '--accent-soft',
  '--fill', '--fill-ink', '--bar', '--tab-on', '--shadow'];
const DARK_ONLY = ['--tint-1', '--tint-2', '--tint-3', '--tint-4', '--tint-5', '--tint-6', '--tint-7', '--tint-line',
  '--twin-ji', '--twin-ji-line', '--twin-zu', '--twin-zu-line']; // 清浊对照的底色：Spotify 在浅色手机上也要用深色那套

// 各风格各模式下的全部变量（深色那块没写的，沿用浅色那块）
function modes(name) {
  const light = block(LIGHT(name)).vars;
  if (!BOTH_MODES.includes(name)) return { dark: light };
  return { light, dark: { ...light, ...block(DARK_PICKED(name)).vars } };
}

test('themes.css：每种风格都有自己的一套颜色；除了 Spotify 只有深色，都分浅色、深色', () => {
  for (const name of THEMED) {
    const light = block(LIGHT(name));
    assert.ok(light, `${name}：要有 ${LIGHT(name)} { … }`);
    for (const key of REQUIRED) assert.ok(key in light.vars, `${name} 没定义 ${key}`);
  }
  for (const name of BOTH_MODES) {
    const media = new RegExp(`@media \\(prefers-color-scheme: dark\\) \\{\\s*${escape(DARK_SYSTEM(name))} \\{`);
    assert.match(CSS, media, `${name}：手机深色时要换深色`);
    const [system, picked] = [block(DARK_SYSTEM(name)), block(DARK_PICKED(name))];
    assert.ok(system && picked, `${name} 少了深色`);
    const flat = text => text.replace(/\s+/g, ' ').trim(); // 缩进不算
    assert.equal(flat(system.body), flat(picked.body), `${name}：手机深色、手动选深色要是同一套颜色`);
    // 深色那块把浅色那块的颜色全部重写一遍：不管 themes.css 放前放后，都不会漏出默认风格的深色
    assert.deepEqual(Object.keys(picked.vars).sort(), Object.keys(block(LIGHT(name)).vars).sort(), `${name}：深色要和浅色定义一样多的变量`);
    assert.match(picked.body, /color-scheme:\s*dark/, name);
  }
  const spotify = block(LIGHT('spotify'));
  assert.match(spotify.body, /color-scheme:\s*dark/);
  for (const key of DARK_ONLY) assert.ok(key in spotify.vars, `spotify 没定义 ${key}`);
});

test('themes.css：分浅色、深色的风格，组件样式里不写死颜色（颜色都用变量，深浅色才都对）', () => {
  for (const b of BLOCKS) {
    const owner = /\[data-style="(\w+)"\]/.exec(b.sel);
    if (!owner || !BOTH_MODES.includes(owner[1]) || /^:root\[data-style/.test(b.sel)) continue;
    assert.doesNotMatch(b.body, /#[0-9a-f]{3,8}\b|rgba?\(/i, `${b.sel} 里写死了颜色`);
  }
});

test('首页「五十音学习」的图标跟着风格换：和五十音页左上角的印章同一套颜色、同样圆不圆', () => {
  // 默认风格：两页都用 --accent / --accent-ink，值也一样（浅色、深色）
  const rootVars = html => {
    const light = /:root \{([^}]*)\}/.exec(html)[1];
    const dark = /:root\[data-theme="dark"\] \{([^}]*)\}/.exec(html)[1];
    const pick = body => Object.fromEntries([...body.matchAll(/(--accent(?:-ink)?)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));
    return { light: pick(light), dark: pick(dark) };
  };
  const home = read('index.html');
  const icon = /\n  \.icon \{([^}]*)\}/.exec(home)[1];
  assert.match(icon, /background: var\(--accent\);/);
  assert.match(icon, /color: var\(--accent-ink\);/);
  assert.deepEqual(rootVars(home), rootVars(read('gojuon.html')));
  assert.deepEqual(Object.keys(rootVars(home).dark).sort(), ['--accent', '--accent-ink']);
  // 换了风格：给印章上色、改形状的每一条，图标也在里面
  const sealRules = BLOCKS.filter(b => /\.seal\b/.test(b.sel) && /background|border-radius:\s*50%/.test(b.body));
  assert.ok(sealRules.some(b => /var\(--fill\)/.test(b.body)), '要有给印章用 --fill 的那一条');
  for (const b of sealRules) assert.match(b.sel, /\.icon\b/, `${b.sel}：首页的图标也要跟着`);
});

// 对比度（WCAG）：颜色 → [r, g, b, a]
function parseColor(text) {
  let m = /^#([0-9a-f]{3,8})$/i.exec(text.trim());
  if (m) {
    let hex = m[1];
    if (hex.length <= 4) hex = [...hex].map(c => c + c).join('');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
    return [r, g, b, hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1];
  }
  m = /^rgba?\(([^)]+)\)$/.exec(text.trim());
  if (m) {
    const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r, g, b, a];
  }
  throw new Error(`看不懂的颜色：${text}`);
}
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
const luminance = rgb => {
  const [r, g, b] = rgb.slice(0, 3).map(c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// 变量的值：var(--x) 换成 --x 的值
function resolve(vars, key) {
  const value = vars[key];
  const ref = /^var\((--[\w-]+)(?:,[^)]*)?\)$/.exec(value || '');
  return ref ? resolve(vars, ref[1]) : value;
}

test('themes.css：每种风格、每种模式，字都看得清（正文 7:1，灰字 4.5:1，大号彩色字 3:1）', () => {
  for (const name of THEMED) {
    for (const [mode, vars] of Object.entries(modes(name))) {
      const at = `${name} ${mode}`;
      const color = key => parseColor(resolve(vars, key));
      const bg = color('--bg');
      assert.equal(bg[3], 1, `${at}：--bg 要是不透明的`);
      const on = key => over(color(key), bg); // 半透明的（玻璃）叠在底色上看
      const card = on('--card');
      const bar = on('--bar');
      // 苹果的背景是一层彩色渐变：渐变里每种颜色上面，字也得看得清
      const walls = (vars['--wall'] || '').match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) || [];
      const grounds = [['底色', bg], ['卡片', card], ...walls.map(w => [`背景渐变 ${w}`, over(parseColor(w), bg)])];
      for (const [where, ground] of grounds) {
        assert.ok(contrast(color('--ink'), ground) >= 7, `${at}：正文在${where}上 ${contrast(color('--ink'), ground).toFixed(2)}`);
        assert.ok(contrast(color('--muted'), ground) >= 4.5, `${at}：灰字在${where}上 ${contrast(color('--muted'), ground).toFixed(2)}`);
        assert.ok(contrast(color('--accent'), ground) >= 3, `${at}：彩色字在${where}上 ${contrast(color('--accent'), ground).toFixed(2)}`);
      }
      const fill = on('--fill');
      assert.ok(contrast(color('--fill-ink'), fill) >= 4.5, `${at}：按钮上的字 ${contrast(color('--fill-ink'), fill).toFixed(2)}`);
      const soft = over(color('--accent-soft'), card);
      assert.ok(contrast(color('--ink'), soft) >= 4.5, `${at}：正在读的那格`);
      assert.ok(contrast(color('--accent'), soft) >= 3, `${at}：浅色底上的彩色字（字源的汉字） ${contrast(color('--accent'), soft).toFixed(2)}`);
      assert.ok(contrast(color('--tab-on'), bar) >= 4.5, `${at}：底栏选中的 tab ${contrast(color('--tab-on'), bar).toFixed(2)}`);
      assert.ok(contrast(color('--muted'), bar) >= 4.5, `${at}：底栏没选中的 tab`);
      assert.ok(contrast(color('--ink'), bar) >= 7, `${at}：顶栏的字`);
    }
  }
});
