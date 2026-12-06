// 详情页「字源」下面的「记法」：每个清音的平假名、片假名各一条联想（像哪个汉字、像什么东西、和哪个日语词连起来），
// 浊音・半浊音借原来那个字的记法，拗音不用另记。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const { loadPage, tapInfo } = require('./fake_page.js');

const BASIC = Kana.buildPool({ script: 'hira' }).map(c => c.kana);
const ALL = Kana.buildPool({ script: 'hira', dakuten: true, youon: true }).map(c => c.kana);
const T = Kana.text('zh');
// 没翻译的中文：两个以上连着的汉字，或者中文标点（同 english.test.js）
const CHINESE = /[㐀-鿿]{2,}|[，。、：；（）？！「」]/;

// 打开某个字的详情，返回「记法」那一栏的 HTML 和各栏标题的顺序
function openMemo(kana, lang = 'zh') {
  const page = loadPage({ search: lang === 'en' ? '?lang=en' : '', saved: { script: 'all' } });
  tapInfo(page.one, kana);
  const html = [...page.written].reverse().find(([name]) => name === '#detail-sections')[2];
  const titles = [...html.matchAll(/<h3>([^<]*)<\/h3>/g)].map(m => m[1]);
  const memo = /<section class="info"><h3>(?:记法|Memory tricks)<\/h3>([\s\S]*?)<\/section>/.exec(html);
  return { titles, memo: memo && memo[1] };
}

test('记法：46 个清音的平假名、片假名都有中文、英文的记法，每条都不一样', () => {
  assert.equal(BASIC.length, 46);
  for (const lang of ['zh', 'en']) {
    const seen = new Set();
    for (const kana of BASIC) {
      const { memo } = Kana.detail(kana, lang);
      for (const script of ['hira', 'kata']) {
        const line = memo[script];
        assert.equal(typeof line, 'string', `${lang} ${kana} ${script}`);
        assert.ok(line.trim().length > 0, `${lang} ${kana} ${script} 是空的`);
        assert.ok(!seen.has(line), `${lang} ${kana} ${script} 和别的重复了：${line}`);
        seen.add(line);
      }
    }
  }
});

test('记法：一条两三行能读完（中文不超过 50 个字，英文不超过 150 个字母）', () => {
  for (const kana of BASIC) {
    for (const script of ['hira', 'kata']) {
      const zh = Kana.detail(kana).memo[script];
      const en = Kana.detail(kana, 'en').memo[script];
      assert.ok([...zh].length <= 50, `${kana} ${script} 中文 ${[...zh].length} 字：${zh}`);
      assert.ok(en.length <= 150, `${kana} ${script} 英文 ${en.length} 字母：${en}`);
    }
  }
});

test('记法：英文版里没有中文（单个汉字可以有，比如 looks like 二）', () => {
  for (const kana of BASIC) {
    for (const line of Object.values(Kana.detail(kana, 'en').memo)) assert.doesNotMatch(line, CHINESE, `${kana}：${line}`);
  }
});

test('记法：片假名和汉字长得几乎一样的（エ・カ・タ・ト・ニ・ハ・ミ・ロ），片假名的记法就从这个汉字讲起', () => {
  const withKanji = BASIC.filter(kana => Kana.detail(kana).alike.kanji);
  assert.equal(withKanji.map(Kana.toKatakana).join(''), 'エカタトニハミロ');
  for (const kana of withKanji) {
    for (const lang of ['zh', 'en']) {
      const d = Kana.detail(kana, lang);
      assert.ok(d.memo.kata.includes(d.alike.kanji), `${lang} ${d.kata} 没提到「${d.alike.kanji}」：${d.memo.kata}`);
    }
  }
});

test('记法：浊音・半浊音就用原来那个字的记法（が 用 か 的），拗音没有单独的记法', () => {
  for (const kana of ALL) {
    for (const lang of ['zh', 'en']) {
      const d = Kana.detail(kana, lang);
      if (d.group === 'dakuten') assert.deepEqual(d.memo, Kana.detail(d.base, lang).memo, `${lang} ${kana}`);
      if (d.group === 'youon') assert.equal(d.memo, null, `${lang} ${kana}`);
    }
  }
});

test('详情页：「字源」下面就是「记法」，平假名、片假名各一条', () => {
  const { titles, memo } = openMemo('ね');
  assert.deepEqual(titles, [T.secStrokes, T.secOrigin, T.secMemo, T.secSound, T.secAlike, T.secWords]);
  const d = Kana.detail('ね');
  assert.ok(memo.includes(`<p>${T.hira} <b lang="ja">ね</b>：${d.memo.hira}</p>`), memo);
  assert.ok(memo.includes(`<p>${T.kata} <b lang="ja">ネ</b>：${d.memo.kata}</p>`), memo);
});

test('详情页：浊音・半浊音先说明加了什么点，下面是原来那个字的记法（点得开）', () => {
  for (const [kana, base, mark] of [['が', 'か', '゛'], ['ぱ', 'は', '゜'], ['ボ', 'ほ', '゛']]) {
    const { memo } = openMemo(kana);
    const d = Kana.detail(base);
    assert.ok(memo.includes(`data-kana="${base}"`), `${kana}：没有能点的「${base}」`);
    assert.ok(memo.includes(mark), `${kana}：没说加了「${mark}」`);
    assert.ok(memo.includes(`<p>${T.hira} <b lang="ja">${base}</b>：${d.memo.hira}</p>`), `${kana}：${memo}`);
    assert.ok(memo.includes(`<p>${T.kata} <b lang="ja">${d.kata}</b>：${d.memo.kata}</p>`), `${kana}：${memo}`);
  }
});

test('详情页：拗音的「记法」说明不用另记，前面的字点得开', () => {
  const { titles, memo } = openMemo('きゃ');
  assert.ok(titles.includes(T.secMemo));
  assert.ok(memo.includes('data-kana="き"'), memo);
  assert.ok(memo.includes('ゃ'), memo);
});

test('英文版详情页：记法那一栏的标题和说明是英文', () => {
  const T_EN = Kana.text('en');
  for (const kana of ['ね', 'が', 'きゃ']) {
    const { titles, memo } = openMemo(kana, 'en');
    assert.ok(titles.includes(T_EN.secMemo), kana);
    const readable = memo.replace(/<(\w+)\b[^>]*\blang="ja"[^>]*>[^<]*<\/\1>/g, '').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(readable, CHINESE, `${kana}：${memo}`);
  }
});
