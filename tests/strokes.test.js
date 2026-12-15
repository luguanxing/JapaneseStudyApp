// 笔顺数据（strokes.js，由 tools/make_strokes.py 从 KanjiVG 生成）的单元测试。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const Strokes = require('../strokes.js');

// 参考笔画数：按标准写法手抄，不从数据里来
const HIRA_COUNT = 'あ3 い2 う2 え2 お3 か3 き4 く1 け3 こ2 さ3 し1 す2 せ3 そ1 た4 ち2 つ1 て1 と2 な4 に3 ぬ2 ね2 の1 は3 ひ1 ふ4 へ1 ほ4 ま3 み2 む3 め2 も3 や3 ゆ2 よ2 ら2 り2 る1 れ2 ろ1 わ2 を3 ん1 ゃ3 ゅ2 ょ2';
const KATA_COUNT = 'ア2 イ2 ウ3 エ3 オ3 カ2 キ3 ク2 ケ3 コ2 サ3 シ3 ス2 セ2 ソ2 タ3 チ3 ツ3 テ3 ト2 ナ2 ニ2 ヌ2 ネ4 ノ1 ハ2 ヒ2 フ1 ヘ1 ホ4 マ2 ミ3 ム2 メ2 モ3 ヤ2 ユ2 ヨ3 ラ2 リ2 ル2 レ1 ロ3 ワ2 ヲ3 ン2 ャ2 ュ2 ョ3';

const count = ch => (Strokes[ch] || []).length;

function charsInChart() {
  const chars = new Set();
  for (const script of ['hira', 'kata'])
    for (const sec of Kana.chart(script))
      for (const row of sec.rows)
        for (const cell of row) if (cell && !cell.word && !cell.kataOnly) for (const ch of cell.kana) chars.add(ch);
  return [...chars];
}

test('五十音表里用到的每个字（平假名、片假名、小写的ゃゅょ）都有笔顺', () => {
  const chars = charsInChart();
  assert.equal(chars.length, 148); // 平假名 46 + 25 + 小写 3，片假名同样
  assert.deepEqual(chars.filter(ch => count(ch) === 0), []);
});

test('外来音用到的字都有笔顺（小写的 ァ・ィ・ェ・ォ 和 ヴ 也有），笔画数对', () => {
  const foreign = Kana.chart('kata').find(sec => sec.id === 'foreign').rows.flat().filter(Boolean);
  const chars = [...new Set(foreign.flatMap(c => [...c.kana]))];
  assert.deepEqual(chars.filter(ch => count(ch) === 0), []);
  // 小写的和大写的同样笔画；ヴ 是 ウ（3 笔）加两点
  assert.deepEqual(['ァ', 'ィ', 'ェ', 'ォ', 'ヴ'].map(count), [2, 2, 3, 3, 5]);
});

test('清音和小写字的笔画数对', () => {
  const wrong = (HIRA_COUNT + ' ' + KATA_COUNT).split(' ')
    .map(t => [t[0], Number(t.slice(1))])
    .filter(([ch, n]) => count(ch) !== n)
    .map(([ch, n]) => `${ch}：应为 ${n} 笔，数据里 ${count(ch)} 笔`);
  assert.deepEqual(wrong, []);
});

test('浊音比原来的字多两笔（两点），半浊音多一笔（小圈）', () => {
  const HANDAKU = 'ぱぴぷぺぽパピプペポ';
  for (const script of ['hira', 'kata']) {
    for (const row of Kana.chart(script).find(s => s.id === 'dakuten').rows) {
      for (const cell of row) {
        if (!cell) continue;
        const ch = cell.kana;
        const handaku = HANDAKU.includes(ch);
        const base = String.fromCodePoint(ch.codePointAt(0) - (handaku ? 2 : 1)); // が = か + 1，ぱ = は + 2
        assert.equal(count(ch), count(base) + (handaku ? 1 : 2), `${ch}（${base}）`);
      }
    }
  }
});

test('笔画编号就写在那一笔的起笔点旁边（编号和笔画没配错）', () => {
  const far = [];
  for (const [ch, strokes] of Object.entries(Strokes)) {
    strokes.forEach(([d, x, y], i) => {
      const [, sx, sy] = d.match(/^M(-?[\d.]+)[, ]?(-?[\d.]+)/).map(Number);
      if (Math.hypot(sx - x, sy - y) > 20) far.push(`${ch} 第 ${i + 1} 笔`);
    });
  }
  assert.deepEqual(far, []);
});

test('每一笔都是从起笔点开始的 SVG 路径，笔画编号在 109×109 的格子里', () => {
  for (const [ch, strokes] of Object.entries(Strokes)) {
    for (const [d, x, y] of strokes) {
      assert.match(d, /^M[\d.,\- MmCcSsLlHhVvZzQqTt]+$/, ch);
      assert.ok(x >= 0 && x <= 109 && y >= 0 && y <= 109, `${ch} 的编号位置 ${x},${y}`);
    }
  }
});

// ---- 详情页：读音按钮、笔顺卡片右上角的「重放」 ----
const fs = require('node:fs');
const path = require('node:path');
const { loadPage, tapInfo } = require('./fake_page.js');

test('详情页：读音那一行只有一个按钮——喇叭加罗马音，点了听发音（不再写「听发音」）', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
  const row = /<div class="hero-sub">([\s\S]*?)\n      <\/div>/.exec(html);
  assert.ok(row, '详情页要有 .hero-sub 那一行');
  assert.match(row[1], /^\s*<button type="button" class="speak" id="detail-speak">\s*<svg\b[\s\S]*?<\/svg>\s*<span class="romaji" id="detail-romaji"><\/span>\s*<\/button>\s*$/);
  assert.doesNotMatch(html, /id="detail-replay"/);
});

test('打开详情：读音按钮里写这个字的罗马音，读屏念「听 ね」（英文 Listen: ね）', () => {
  const zh = loadPage();
  tapInfo(zh.one, 'ね');
  assert.equal(zh.one('#detail-romaji').textContent, 'ne');
  assert.equal(zh.one('#detail-speak').attributes['aria-label'], '听 ね');
  const en = loadPage({ search: '?from=home&lang=en' });
  tapInfo(en.one, 'きゃ');
  assert.equal(en.one('#detail-romaji').textContent, 'kya');
  assert.equal(en.one('#detail-speak').attributes['aria-label'], 'Listen: きゃ');
});

test('笔顺卡片：标题「笔顺」那一行的右边（卡片右上角）是「重放」；每个字都有', () => {
  const page = loadPage();
  for (const kana of ['あ', 'う', 'き', 'が', 'ぱ', 'きゃ', 'ん']) {
    tapInfo(page.one, kana);
    assert.match(page.one('#detail-sections').innerHTML,
      /^<section class="info"><div class="info-head"><h3>笔顺<\/h3><button type="button" class="speak stroke-replay"><svg\b[\s\S]*?<\/svg><span>重放<\/span><\/button><\/div><div class="strokes">/, kana);
  }
  const en = loadPage({ search: '?lang=en' });
  tapInfo(en.one, 'あ');
  assert.match(en.one('#detail-sections').innerHTML, /<h3>Stroke order<\/h3><button type="button" class="speak stroke-replay"><svg\b[\s\S]*?<\/svg><span>Replay<\/span><\/button>/);
});
