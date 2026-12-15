// 五十音表「清音」「浊音・半浊音」「拗音」右边的 ⓘ：点一下，标题下面展开这部分是什么，再点收起。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const { loadPage } = require('./fake_page.js');

const CHINESE = /[㐀-鿿]{2,}|[，。、：；（）？！「」]/;
const HIRAGANA = /[ぁ-ゖ]/;
const count = sec => sec.rows.flat().filter(Boolean).length;

// ---- 说明的内容（kana.js） ----
test('三部分都有说明（中文、英文），里面写的个数和表里一样', () => {
  assert.deepEqual(Kana.chart('hira').slice(0, 3).map(count), [46, 25, 33]);
  for (const lang of ['zh', 'en']) {
    for (const sec of Kana.chart('hira', lang).slice(0, 3)) {
      assert.match(sec.about, new RegExp(`(^|\\D)${count(sec)}(\\D|$)`), `${lang} ${sec.id}: ${sec.about}`);
    }
  }
});

test('说明讲到要点：浊音加两点「゛」、半浊音加小圈「゜」，拗音是 い 段的字加小写的 ゃ・ゅ・ょ', () => {
  for (const lang of ['zh', 'en']) {
    const [, dakuten, youon] = Kana.chart('hira', lang);
    for (const s of ['゛', '゜', 'か→が', 'さ→ざ', 'た→だ', 'は→ば', 'は→ぱ']) assert.ok(dakuten.about.includes(s), `${lang}: ${s}`);
    for (const s of ['ゃ', 'ゅ', 'ょ', 'きゃ']) assert.ok(youon.about.includes(s), `${lang}: ${s}`);
  }
});

test('浊音・半浊音的说明讲到读音相同的两组：じ・ぢ 都读 ji，ず・づ 都读 zu，表里各用一种颜色标出来（清浊对照的 ⓘ 里也有）', () => {
  for (const lang of ['zh', 'en']) {
    const abouts = [Kana.chart('hira', lang)[1].about, Kana.chart('hira', lang, 'paired')[0].about];
    for (const about of abouts) {
      for (const s of ['じ', 'ぢ', 'ji', 'ず', 'づ', 'zu', lang === 'en' ? 'color' : '颜色']) assert.ok(about.includes(s), `${lang}: ${s} — ${about}`);
    }
  }
});

test('外来音讲小写的 ァィゥェォ 和 ヴ；促音讲 っ（ッ）和 ん，长音讲 えい、おう 和 ー；「全部」两样都讲', () => {
  for (const lang of ['zh', 'en']) {
    const about = (script, id) => Kana.chart(script, lang).find(sec => sec.id === id).about;
    for (const s of ['ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヴ']) assert.ok(about('kata', 'foreign').includes(s), `${lang}: ${s}`);
    for (const s of ['っ', 'ん']) assert.ok(about('hira', 'sokuon').includes(s), `${lang} hira sokuon: ${s}`);
    for (const s of ['えい', 'おう']) assert.ok(!about('hira', 'sokuon').includes(s), `${lang} hira sokuon 不讲长音: ${s}`);
    for (const s of ['えい', 'おう']) assert.ok(about('hira', 'choon').includes(s), `${lang} hira choon: ${s}`);
    assert.ok(!about('hira', 'choon').includes('っ'), `${lang} hira choon 不讲促音`);
    assert.ok(about('kata', 'sokuon').includes('ッ'), `${lang} kata sokuon`);
    for (const s of ['ー', 'ケーキ']) assert.ok(about('kata', 'choon').includes(s), `${lang} kata choon: ${s}`);
    for (const s of ['っ', 'ッ']) assert.ok(about('all', 'sokuon').includes(s), `${lang} all sokuon: ${s}`);
    for (const s of ['えい', 'ー']) assert.ok(about('all', 'choon').includes(s), `${lang} all choon: ${s}`);
  }
});

test('英文说明里没有中文', () => {
  for (const sec of Kana.chart('hira', 'en')) assert.doesNotMatch(sec.about, CHINESE, sec.about);
});

test('切到片假名：说明里的例子也换成片假名', () => {
  for (const lang of ['zh', 'en']) {
    const chart = Kana.chart('kata', lang);
    for (const sec of chart) assert.doesNotMatch(sec.about, HIRAGANA, `${lang} ${sec.id}: ${sec.about}`);
    assert.ok(chart[1].about.includes('カ→ガ'), lang);
    assert.ok(chart[2].about.includes('キャ'), lang);
  }
});

// ---- 五十音页上的 ⓘ（gojuon.html） ----
const button = (html, id) => new RegExp(`<button\\b[^>]*\\bdata-about="${id}"[^>]*>`).exec(html)[0];
const note = (html, id) => new RegExp(`<p\\b[^>]*\\bid="about-${id}"[^>]*>([^<]*)</p>`).exec(html);
// 点某一部分的 ⓘ：假的点击目标，脚本找 ⓘ 按钮时给它，找格子时没有
function tapAbout(page, id) {
  const btn = { dataset: { about: id }, attributes: {}, setAttribute(k, v) { this.attributes[k] = String(v); } };
  page.one('#chart').fire('click', { target: { closest: sel => (sel.includes('about-btn') ? btn : null) } });
  return btn;
}

test('五十音表：三个标题右边各有一个 ⓘ，说明一开始收着', () => {
  const html = loadPage().one('#chart').innerHTML;
  for (const sec of Kana.chart('hira')) {
    assert.match(html, new RegExp(`<h2>${sec.title}<button\\b[^>]*\\bdata-about="${sec.id}"`), sec.id); // 紧跟在标题后面
    const btn = button(html, sec.id);
    assert.match(btn, /\baria-expanded="false"/);
    assert.match(btn, new RegExp(`\\baria-controls="about-${sec.id}"`));
    assert.match(btn, new RegExp(`\\baria-label="${sec.title}是什么"`));
    const [tag, text] = note(html, sec.id);
    assert.match(tag, /\shidden[\s>]/);
    assert.equal(text, sec.about);
  }
});

test('点 ⓘ 展开说明，再点一下收起', () => {
  const page = loadPage();
  const btn = tapAbout(page, 'dakuten');
  assert.equal(page.one('#about-dakuten').hidden, false);
  assert.equal(btn.attributes['aria-expanded'], 'true');
  tapAbout(page, 'dakuten');
  assert.equal(page.one('#about-dakuten').hidden, true);
});

test('说明开着时切到片假名：还开着，例子换成片假名；没点的还收着', () => {
  const page = loadPage();
  tapAbout(page, 'dakuten');
  page.marked.find(el => el.dataset.script === 'kata').fire('click');
  const html = page.one('#chart').innerHTML;
  assert.match(button(html, 'dakuten'), /\baria-expanded="true"/);
  const [tag, text] = note(html, 'dakuten');
  assert.doesNotMatch(tag, /\shidden[\s>]/);
  assert.ok(text.includes('カ→ガ'), text);
  assert.match(note(html, 'basic')[0], /\shidden[\s>]/);
});

test('英文版：ⓘ 的读屏标签和说明都是英文', () => {
  const html = loadPage({ search: '?from=home&lang=en' }).one('#chart').innerHTML;
  for (const sec of Kana.chart('hira', 'en')) {
    assert.match(button(html, sec.id), new RegExp(`\\baria-label="About: ${sec.title}"`));
    assert.equal(note(html, sec.id)[1], sec.about);
  }
});
