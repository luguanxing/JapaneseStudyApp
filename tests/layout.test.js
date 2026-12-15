// 五十音表的排法和颜色：倍速右边的下拉框选「默认」或「清浊对照」
// （清浊对照 = 每排清音下面紧跟它的浊音、半浊音；拗音也一样；同一组同一种底色）；
// 读音相同的 じ・ぢ、ず・づ 两种排法都各用一种特殊颜色。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Kana = require('../kana.js');
const { loadPage } = require('./fake_page.js');

const HAN = /[㐀-鿿]/;
const heads = sec => sec.rows.map(row => row.find(Boolean).kana); // 每排第一个字
const kanaOf = chart => chart.flatMap(sec => sec.rows.flat().filter(c => c && !c.word && !c.kataOnly).map(c => c.kana)); // 只数假名的几块

// ---- 排法（kana.js） ----
test('清浊对照：每排清音下面紧跟它的浊音，ぱ 行在 ば 行下面', () => {
  const [main] = Kana.chart('hira', 'zh', 'paired');
  assert.deepEqual(heads(main), ['あ', 'か', 'が', 'さ', 'ざ', 'た', 'だ', 'な', 'は', 'ば', 'ぱ', 'ま', 'や', 'ら', 'わ', 'ん']);
  assert.equal(main.cols, 5);
  assert.ok(main.rows.every(row => row.length === 5));
});

test('清浊对照：拗音也一样，きゃ 下面 ぎゃ，しゃ 下面 じゃ，ひゃ 下面 びゃ、ぴゃ', () => {
  const youon = Kana.chart('hira', 'zh', 'paired')[1];
  assert.equal(youon.id, 'youon');
  assert.deepEqual(heads(youon), ['きゃ', 'ぎゃ', 'しゃ', 'じゃ', 'ちゃ', 'にゃ', 'ひゃ', 'びゃ', 'ぴゃ', 'みゃ', 'りゃ']);
});

test('清浊对照：还是那 104 个字，一个不多一个不少；片假名也这样排', () => {
  for (const script of ['hira', 'kata']) {
    const paired = kanaOf(Kana.chart(script, 'zh', 'paired'));
    assert.equal(paired.length, 104);
    assert.deepEqual([...paired].sort(), kanaOf(Kana.chart(script)).sort());
  }
  assert.deepEqual(heads(Kana.chart('kata', 'zh', 'paired')[0]).slice(1, 3), ['カ', 'ガ']);
});

test('清浊对照：前两部分合成一块，标题「清音・浊音・半浊音」，ⓘ 里两段说明分两行都在', () => {
  for (const lang of ['zh', 'en']) {
    const [basic, dakuten] = Kana.chart('hira', lang);
    const [main] = Kana.chart('hira', lang, 'paired');
    assert.ok(main.about.includes(basic.about) && main.about.includes(dakuten.about), `${lang}: ${main.about}`);
    assert.equal(main.about.split('\n').length, 2, main.about);
  }
  assert.equal(Kana.chart('hira', 'zh', 'paired')[0].title, '清音・浊音・半浊音');
  assert.doesNotMatch(Kana.chart('hira', 'en', 'paired')[0].title, HAN);
});

test('默认排法不变：三块，清音、浊音・半浊音、拗音', () => {
  for (const script of ['hira', 'kata']) for (const lang of ['zh', 'en']) {
    assert.deepEqual(Kana.chart(script, lang, 'default'), Kana.chart(script, lang));
  }
  assert.deepEqual(Kana.chart('hira').map(sec => sec.id), ['basic', 'dakuten', 'youon', 'sokuon', 'choon']);
});

// ---- 五十音页上的下拉框（gojuon.html） ----
const firstTitle = html => /<h2>([^<]*)/.exec(html)[1];
const cellOrder = html => [...html.matchAll(/data-kana="([^"]+)"/g)].map(m => m[1]);

test('倍速右边有「排列方式」下拉框：默认 / 清浊对照', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
  const ctl = /<div class="play-ctl">([\s\S]*?)<\/div>/.exec(html)[1];
  assert.ok(ctl.indexOf('id="play-rate"') < ctl.indexOf('id="chart-layout"'), '排列方式要在倍速右边');
  const select = /<select id="chart-layout"[^>]*>([\s\S]*?)<\/select>/.exec(ctl);
  assert.ok(select, '要有 #chart-layout 下拉框');
  assert.deepEqual([...select[1].matchAll(/<option value="(\w+)"[^>]*>([^<]*)</g)].map(m => [m[1], m[2]]),
    [['default', '默认'], ['paired', '清浊对照']]);
});

test('五十音表上面没有「点格子听 GENKI 原声」那行提示：那一行只有播放、倍速、排列方式', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
  const bar = /<div class="chart-bar">([\s\S]*?)<div id="chart">/.exec(html)[1];
  assert.match(bar, /^\s*<div class="play-ctl">/, '这一行打头就是「播放」那组');
  assert.doesNotMatch(html, /class="hint"|data-t="hint"|\.hint\s*\{|点格子听/);
  for (const lang of ['zh', 'en']) assert.equal(Kana.text(lang).hint, undefined, lang);
});

test('一开始是默认排法', () => {
  const page = loadPage();
  assert.equal(page.one('#chart-layout').value, 'default');
  assert.equal(firstTitle(page.one('#chart').innerHTML), '清音');
});

test('选「清浊对照」：表马上换排法（「播放」按这个顺序读），记住，下次打开还是它', () => {
  const page = loadPage();
  page.one('#chart-layout').value = 'paired';
  page.one('#chart-layout').fire('change');
  const html = page.one('#chart').innerHTML;
  assert.equal(firstTitle(html), '清音・浊音・半浊音');
  assert.deepEqual(cellOrder(html).slice(5, 15), [...'かきくけこがぎぐげご']);
  assert.equal(JSON.parse(page.store['gojuon:v1']).layout, 'paired');

  const again = loadPage({ saved: { layout: 'paired' } });
  assert.equal(again.one('#chart-layout').value, 'paired');
  assert.equal(firstTitle(again.one('#chart').innerHTML), '清音・浊音・半浊音');
});

// ---- 清浊对照的底色：同一组（清音那排 + 它的浊音、半浊音）同一种浅色；7 组 7 种颜色，不重复 ----
// 每排的底色：第几种颜色（1～7），不上色是 0（同一排的字颜色一定一样）
const tintsOf = sec => sec.rows.map(row => {
  const tints = new Set(row.filter(Boolean).map(c => c.tint || 0));
  assert.equal(tints.size, 1, `${row.find(Boolean).kana} 那排颜色不一样`);
  return [...tints][0];
});

test('清浊对照：同一组同一个底色（か、が 一样），7 组 7 种颜色不重复，没有浊音的排（あ、な……）不上色', () => {
  for (const script of ['hira', 'kata']) for (const lang of ['zh', 'en']) {
    const [main, youon] = Kana.chart(script, lang, 'paired');
    //                               あ か が さ ざ た だ な は ば ぱ ま や ら わ ん
    assert.deepEqual(tintsOf(main), [0, 1, 1, 2, 2, 3, 3, 0, 4, 4, 4, 0, 0, 0, 0, 0]);
    //                                きゃ ぎゃ しゃ じゃ ちゃ にゃ ひゃ びゃ ぴゃ みゃ りゃ
    assert.deepEqual(tintsOf(youon), [5, 5, 6, 6, 0, 0, 7, 7, 7, 0, 0]);
  }
});

test('默认排法不上底色', () => {
  for (const sec of Kana.chart('hira')) assert.ok(tintsOf(sec).every(t => t === 0), sec.id);
});

const cellClasses = html => Object.fromEntries([...html.matchAll(/class="([^"]*)" data-kana="([^"]+)"/g)].map(m => [m[2], m[1]]));

test('页面上：清浊对照时 か、が 两排同一种底色，さ、ざ 是另一种……，あ 那排不上色；默认排法不上色', () => {
  const cls = cellClasses(loadPage({ saved: { layout: 'paired' } }).one('#chart').innerHTML);
  for (const kana of 'かきくけこがぎぐげご') assert.equal(cls[kana], 'cell tint tint-1', kana);
  for (const kana of 'さしすせそざぜぞ') assert.equal(cls[kana], 'cell tint tint-2', kana); // じ、ず 另外带同音颜色，见下面
  assert.equal(cls['あ'], 'cell');
  assert.equal(cls['ぎゃ'], 'cell tint tint-5');
  assert.equal(cls['ぴゃ'], 'cell tint tint-7');
  assert.doesNotMatch(loadPage().one('#chart').innerHTML, /cell tint/);
});

// gojuon.html 里的三套颜色：浅色、深色（跟系统）、深色（手动选）；value(哪一套, '--名字') 取出颜色
const PAGE = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
const themeBlock = re => re.exec(PAGE)[1];
const light = themeBlock(/\n  :root \{([^}]*)\}/);
const darkAuto = themeBlock(/:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
const darkPicked = themeBlock(/:root\[data-theme="dark"\] \{([^}]*)\}/);
const value = (css, name) => (new RegExp(`${name}: ([^;]+);`).exec(css) || [])[1];

test('7 种底色浅色、深色（跟系统 / 手动选）都有、各不相同，深色用深的；「播放」读到的那格还是红的', () => {
  const html = PAGE;
  const names = [1, 2, 3, 4, 5, 6, 7].map(n => `--tint-${n}`);
  for (const theme of [light, darkAuto]) {
    const colors = names.map(name => value(theme, name));
    assert.ok(colors.every(c => /^#[0-9A-F]{6}$/i.test(c)), colors.join(' '));
    assert.equal(new Set(colors).size, 7, `颜色不能重复：${colors.join(' ')}`);
  }
  for (const name of [...names, '--tint-line']) {
    assert.ok(value(light, name) && value(darkAuto, name), `浅色、深色都要有 ${name}`);
    assert.notEqual(value(darkAuto, name), value(light, name), `深色要有自己的 ${name}`);
    assert.equal(value(darkPicked, name), value(darkAuto, name), `${name}：手动选深色时用同一个颜色`);
  }
  for (const name of names) assert.ok(html.includes(`.cell.${name.slice(2)} { background: var(${name}); }`), `${name} 要用上`);
  const lastTint = Math.max(html.indexOf('.cell.tint {'), html.indexOf('.cell.tint-7'));
  assert.ok(html.indexOf('.cell.tint {') > 0 && lastTint < html.indexOf('.cell.reading {'), '读到的那格的红色要写在底色后面，才盖得住');
});

// ---- 读音相同的两组：じ・ぢ 都读 ji，ず・づ 都读 zu，每组一种特殊颜色（两种排法都有） ----
const TWINS = { じ: 'ji', ぢ: 'ji', ず: 'zu', づ: 'zu' };
const KATA = { じ: 'ジ', ぢ: 'ヂ', ず: 'ズ', づ: 'ヅ' };
const twinsOf = script => Object.fromEntries(Object.entries(TWINS).map(([kana, t]) => [script === 'kata' ? KATA[kana] : kana, t]));

test('读音相同的 じ・ぢ（ji）、ず・づ（zu）各带一种同音颜色：两种排法、平假名片假名都有；别的字（を 也不算）都没有', () => {
  for (const layout of ['default', 'paired']) for (const script of ['hira', 'kata']) for (const lang of ['zh', 'en']) {
    const twins = Object.fromEntries(Kana.chart(script, lang, layout)
      .flatMap(sec => sec.rows.flat().filter(c => c && c.twin).map(c => [c.kana, c.twin])));
    assert.deepEqual(twins, twinsOf(script), `${layout} ${script} ${lang}`);
  }
});

test('页面上：じ、ぢ 同一种同音颜色，ず、づ 另一种；默认排法、清浊对照、片假名都有，别的格子没有', () => {
  for (const layout of ['default', 'paired']) for (const script of ['hira', 'kata']) {
    const cls = cellClasses(loadPage({ saved: { layout, script } }).one('#chart').innerHTML);
    const twins = Object.fromEntries(Object.entries(cls).filter(([, c]) => /twin/.test(c)).map(([kana, c]) => [kana, /\btwin-(\w+)/.exec(c)[1]]));
    assert.deepEqual(twins, twinsOf(script), `${layout} ${script}`);
  }
  // 清浊对照里还带着那一组的底色（ざ 行、だ 行），同音颜色盖在上面
  const paired = cellClasses(loadPage({ saved: { layout: 'paired' } }).one('#chart').innerHTML);
  assert.equal(paired['じ'], 'cell tint tint-2 twin-ji');
  assert.equal(paired['ず'], 'cell tint tint-2 twin-zu');
  assert.equal(paired['ぢ'], 'cell tint tint-3 twin-ji');
  assert.equal(paired['づ'], 'cell tint tint-3 twin-zu');
  assert.equal(cellClasses(loadPage().one('#chart').innerHTML)['ぢ'], 'cell twin-ji');
});

test('同音的两种颜色：浅色、深色（跟系统 / 手动选）都有，和 7 种分组底色、和彼此都不一样；写在分组底色后面盖过它，「播放」读到时还是红的', () => {
  const fills = ['--twin-ji', '--twin-zu'];
  const tints = [1, 2, 3, 4, 5, 6, 7].map(n => `--tint-${n}`);
  for (const theme of [light, darkAuto]) {
    const colors = [...fills, ...tints].map(name => value(theme, name));
    assert.ok(colors.every(c => /^#[0-9A-F]{6}$/i.test(c)), colors.join(' '));
    assert.equal(new Set(colors.map(c => c.toUpperCase())).size, 9, `颜色不能重复：${colors.join(' ')}`);
  }
  for (const name of [...fills, '--twin-ji-line', '--twin-zu-line']) {
    assert.ok(value(light, name) && value(darkAuto, name), `浅色、深色都要有 ${name}`);
    assert.notEqual(value(darkAuto, name), value(light, name), `深色要有自己的 ${name}`);
    assert.equal(value(darkPicked, name), value(darkAuto, name), `${name}：手动选深色时用同一个颜色`);
  }
  for (const t of ['ji', 'zu']) {
    const rule = `.cell.twin-${t} { background: var(--twin-${t}); border-color: var(--twin-${t}-line); }`;
    assert.ok(PAGE.includes(rule), `要有 ${rule}`);
    assert.ok(PAGE.indexOf(rule) > PAGE.indexOf('.cell.tint-7'), `twin-${t} 要写在分组底色后面，才盖得住`);
    assert.ok(PAGE.indexOf(rule) < PAGE.indexOf('.cell.reading {'), `读到的那格的红色要写在 twin-${t} 后面`);
  }
});
