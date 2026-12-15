// 英文版的测试：首页切到 English 后，点进去的五十音页（gojuon.html?lang=en）全是英文。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Kana = require('../kana.js');
const { runPage } = require('./fake_page.js');

// 没翻译的中文：两个以上连着的汉字，或者中文标点。单个汉字可以有（字源、部首，比如 the left part 阝）
const CHINESE = /[㐀-鿿]{2,}|[，。、：；（）？！「」]/;
const HAN = /[㐀-鿿]/;
// 页面上的一段 HTML 去掉标了 lang="ja" 的日文（汉字、例词的写法）和标签以后，剩下给人读的说明；读屏标签另外查
const readable = html => html.replace(/<(\w+)\b[^>]*\blang="ja"[^>]*>[^<]*<\/\1>/g, '').replace(/<[^>]+>/g, ' ');
const labels = html => [...html.matchAll(/aria-label="([^"]*)"/g)].map(m => m[1]);

const ALL = Kana.buildPool({ script: 'hira', dakuten: true, youon: true }).map(c => c.kana);
const BASIC = Kana.buildPool({ script: 'hira' }).map(c => c.kana);

test('英文：表里 104 个字都有英文的发音说明', () => {
  assert.equal(ALL.length, 104);
  for (const kana of ALL) {
    const { sound } = Kana.detail(kana, 'en');
    assert.ok(sound, kana);
    assert.doesNotMatch(sound, CHINESE, `${kana}: ${sound}`);
  }
});

test('英文：外来音 14 个都有英文的发音说明和例词；新两块的标题、说明、词的意思都是英文', () => {
  const foreign = Kana.chart('kata', 'en').find(sec => sec.id === 'foreign').rows.flat().filter(Boolean);
  assert.equal(foreign.length, 14);
  for (const c of foreign) {
    const d = Kana.detail(c.kana, 'en');
    assert.ok(d.sound, c.kana);
    assert.doesNotMatch(d.sound, CHINESE, `${c.kana}: ${d.sound}`);
    assert.ok(d.words.length === 1 && d.words[0].meaning, c.kana);
    assert.doesNotMatch(d.words[0].meaning, HAN, c.kana);
  }
  for (const sec of Kana.chart('all', 'en').filter(s => ['foreign', 'sokuon', 'choon'].includes(s.id))) {
    assert.doesNotMatch(sec.title + sec.about, CHINESE, sec.id);
    for (const c of sec.rows.flat().filter(c => c && c.word)) assert.doesNotMatch(c.meaning, HAN, c.kana);
  }
});

// 英文版不再单列外来语的英文原词：它的英文意思就是那个词（カメラ → camera）
test('英文：例词和中文版是同一批词，每个都有英文意思', () => {
  for (const kana of BASIC) {
    const zh = Kana.detail(kana).words;
    const en = Kana.detail(kana, 'en').words;
    assert.deepEqual(en.map(w => [w.kana, w.kanji]), zh.map(w => [w.kana, w.kanji]), kana);
    for (const w of en) {
      assert.ok(w.meaning, `${kana} ${w.kana}`);
      assert.doesNotMatch(w.meaning, HAN, `${kana} ${w.kana}: ${w.meaning}`);
    }
  }
});

test('英文：片假名取的是汉字哪一部分、ん 的来源说法，都有英文', () => {
  for (const kana of BASIC) {
    const zh = Kana.detail(kana).origin;
    const en = Kana.detail(kana, 'en').origin;
    assert.equal(en.hira.kanji, zh.hira.kanji, kana);
    assert.equal(en.kata.kanji, zh.kata.kanji, kana);
    assert.equal(Boolean(en.kata.part), Boolean(zh.kata.part), kana);
    assert.equal(Boolean(en.kata.note), Boolean(zh.kata.note), kana);
    assert.doesNotMatch(en.kata.part + en.kata.note, CHINESE, kana);
  }
});

test('英文：浊音・半浊音写明是哪个字加了什么点', () => {
  for (const kana of ALL.filter(k => Kana.detail(k).group === 'dakuten')) {
    const d = Kana.detail(kana, 'en');
    assert.ok(d.sound.includes(d.base) && d.sound.includes(d.mark), `${kana}: ${d.sound}`);
    assert.doesNotMatch(d.sound, CHINESE, `${kana}: ${d.sound}`);
  }
});

test('英文：拗音写明由哪两个字拼成、合起来读一拍', () => {
  for (const kana of ALL.filter(k => Kana.detail(k).group === 'youon')) {
    const d = Kana.detail(kana, 'en');
    assert.ok(d.parts.every(p => d.sound.includes(p)) && d.sound.includes(d.romaji), `${kana}: ${d.sound}`);
    assert.doesNotMatch(d.sound, CHINESE, `${kana}: ${d.sound}`);
  }
});

test('英文：五十音表三部分的标题、を・ぢ・づ 的提醒（随机测试也用）是英文', () => {
  const chart = Kana.chart('hira', 'en');
  for (const sec of chart) assert.doesNotMatch(sec.title, HAN, sec.title);
  const tips = chart.flatMap(sec => sec.rows.flat()).filter(c => c && c.tip);
  assert.deepEqual(tips.map(c => c.kana).sort(), ['ぢ', 'づ', 'を'].sort());
  for (const c of tips) assert.doesNotMatch(c.tip, HAN, c.tip);
  const pool = Kana.buildPool({ script: 'hira', dakuten: true, lang: 'en' });
  for (const c of tips) assert.equal(pool.find(p => p.kana === c.kana).tip, c.tip, c.kana);
});

test('中文版不变：不写语言就是中文', () => {
  for (const kana of ALL) assert.deepEqual(Kana.detail(kana, 'zh'), Kana.detail(kana), kana);
  assert.deepEqual(Kana.chart('kata', 'zh'), Kana.chart('kata'));
});

test('页面文字：中文、英文的条目一一对应，英文里没有汉字', () => {
  const zh = Kana.text('zh');
  const en = Kana.text('en');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const key of Object.keys(zh)) {
    assert.equal(typeof en[key], typeof zh[key], key);
    if (typeof en[key] === 'string') assert.doesNotMatch(en[key], HAN, `${key}: ${en[key]}`);
  }
});

test('五十音页上写死的中文都标了要翻译：文字标 data-t，读屏标签标 data-t-label', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
  const zh = Kana.text('zh');
  assert.equal(/<title>([^<]*)<\/title>/.exec(html)[1], zh.title);
  const body = html.slice(html.indexOf('<body'), html.indexOf('<script', html.indexOf('<body'))); // <head> 里也有脚本（换风格的）
  // 标了 data-t 的元素里写的就是中文那一条，所以中文版一个字都不变
  const tagged = [...body.matchAll(/<(\w+)\b[^>]*\sdata-t="([^"]+)"[^>]*>([^<]*)<\/\1>/g)];
  assert.ok(tagged.length > 10, '标了 data-t 的元素太少');
  for (const [, , key, inner] of tagged) assert.equal(inner.trim(), zh[key], key);
  for (const [tag] of body.matchAll(/<\w+\b[^>]*\saria-label="[^"]*[㐀-鿿][^"]*"[^>]*>/g)) {
    const key = /\sdata-t-label="([^"]+)"/.exec(tag);
    assert.ok(key, `读屏标签没标 data-t-label：${tag}`);
    assert.equal(/\saria-label="([^"]*)"/.exec(tag)[1], zh[key[1]], tag);
  }
  // 除了这些，页面上不能再有别的中文
  const rest = body
    .replace(/<(\w+)\b[^>]*\sdata-t="[^"]+"[^>]*>[^<]*<\/\1>/g, '')
    .replace(/\saria-label="[^"]*"/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(rest, HAN);
});

test('英文版五十音页（gojuon.html?lang=en）：每个功能都点一遍，页面上没有中文', () => {
  const { written, marked, document } = runPage({ search: '?from=home&lang=en' });
  const en = Kana.text('en');
  for (const [name, what, value] of written) {
    assert.doesNotMatch(readable(value), CHINESE, `${name} ${what}：${value.slice(0, 300)}`);
    for (const label of labels(value)) assert.doesNotMatch(label, CHINESE, `${name}：${label}`);
  }
  for (const el of marked.filter(el => el.dataset.t)) assert.equal(el.textContent, en[el.dataset.t], el.name);
  for (const el of marked.filter(el => el.dataset.tLabel)) assert.equal(el.attributes['aria-label'], en[el.dataset.tLabel], el.name);
  assert.equal(document.title, en.title);
  assert.equal(document.documentElement.lang, 'en');
});

test('中文版五十音页照常：每个功能都点一遍不出错，写的是中文', () => {
  const { written, document } = runPage();
  assert.equal(document.title, '五十音练习');
  assert.ok(written.some(([name, , value]) => name === '#detail-sections' && value.includes('<h3>字源</h3>')));
});
