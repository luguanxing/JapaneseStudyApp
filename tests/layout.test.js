// 五十音表的排法：倍速右边的下拉框选「默认」或「清浊对照」
// （清浊对照 = 每排清音下面紧跟它的浊音、半浊音；拗音也一样）。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Kana = require('../kana.js');
const { loadPage } = require('./fake_page.js');

const HAN = /[㐀-鿿]/;
const heads = sec => sec.rows.map(row => row.find(Boolean).kana); // 每排第一个字
const kanaOf = chart => chart.flatMap(sec => sec.rows.flat().filter(Boolean).map(c => c.kana));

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
  assert.deepEqual(Kana.chart('hira').map(sec => sec.id), ['basic', 'dakuten', 'youon']);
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
