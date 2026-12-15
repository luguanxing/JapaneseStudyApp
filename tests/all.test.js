// 五十音页右上角「片假名」右边的「全部」，和去掉了的「详情」tab：
// 选「全部」时五十音表每格平假名、片假名并排（排列方式、播放、倍速跟平/片假名一样）；
// 点格子是发音，格子右上角的 ⓘ 点进去才是这个字的详情（笔顺、字源、发音、长得像的字、例词）。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Kana = require('../kana.js');
const { loadPage, tapCell, tapInfo } = require('./fake_page.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
const BODY = PAGE.slice(PAGE.indexOf('<body'), PAGE.indexOf('<script', PAGE.indexOf('<body'))); // <head> 里也有脚本（换风格的）
const T = Kana.text('zh');
const ROMAJI = Object.fromEntries(Kana.buildPool({ script: 'hira', dakuten: true, youon: true }).map(c => [c.kana, c.romaji]));

const chartHtml = page => page.one('#chart').innerHTML;
// 表里的格子（按钮）：class、data-kana、按钮里面的 HTML
const cells = html => [...html.matchAll(/<button type="button" class="([^"]*)" data-kana="([^"]+)"[^>]*>(.*?)<\/button>/g)]
  .map(([, cls, kana, inner]) => ({ cls, kana, inner }));
// 格子右上角的 ⓘ：data-detail（点开哪个字）、读屏标签
const kanaOnly = list => list.filter(c => ROMAJI[c.kana]); // 只看假名的三块（最后两块另有测试）
const infos = html => [...html.matchAll(/<button type="button" class="cell-info" data-detail="([^"]+)" aria-label="([^"]*)">/g)]
  .map(([, kana, label]) => ({ kana, label }));
const lastWrite = (page, name) => [...page.written].reverse().find(([n]) => n === name);
const saved = page => JSON.parse(page.store['gojuon:v1']);

// ---- 顶上的切换、底部的 tab ----
test('顶上切换：平假名、片假名，片假名右边是「全部」（英文 All）', () => {
  const seg = /<div class="seg"[^>]*>([\s\S]*?)<\/div>/.exec(BODY)[1];
  assert.deepEqual([...seg.matchAll(/data-script="(\w+)"/g)].map(m => m[1]), ['hira', 'kata', 'all']);
  assert.equal(T.all, '全部');
  assert.equal(Kana.text('en').all, 'All');
});

test('底部只剩「五十音表」「随机测试」，没有「详情」tab 了；以前停在详情的，打开是五十音表', () => {
  assert.deepEqual([...BODY.matchAll(/data-tab="(\w+)"/g)].map(m => m[1]), ['chart', 'quiz']);
  assert.doesNotMatch(BODY, /view-detail|detail-grid/);
  const page = loadPage({ saved: { tab: 'detail' } });
  assert.equal(page.one('#view-chart').hidden, false);
  assert.equal(page.one('#view-quiz').hidden, true);
  assert.equal(saved(page).tab, 'chart');
});

// ---- 「全部」的五十音表 ----
test('选「全部」：每格平假名、片假名并排，下面是读音；104 格，顺序跟平假名的表一样，两种排法都这样', () => {
  for (const layout of ['default', 'paired']) {
    const list = kanaOnly(cells(chartHtml(loadPage({ saved: { script: 'all', layout } }))));
    assert.equal(list.length, 104, layout);
    for (const c of list) {
      assert.match(c.cls, /^cell pair\b/, c.kana);
      assert.ok(c.inner.includes(`${c.kana}<span class="k2">${Kana.toKatakana(c.kana)}</span>`), `${c.kana}：${c.inner}`);
      assert.ok(c.inner.endsWith(`<span class="r">${ROMAJI[c.kana]}</span>`), `${c.kana}：${c.inner}`);
    }
    const hira = kanaOnly(cells(chartHtml(loadPage({ saved: { script: 'hira', layout } }))));
    assert.deepEqual(list.map(c => c.kana), hira.map(c => c.kana), layout);
  }
});

test('「全部」的清浊对照：分组底色、じ・ぢ / ず・づ 的同音颜色照旧', () => {
  const cls = Object.fromEntries(cells(chartHtml(loadPage({ saved: { script: 'all', layout: 'paired' } }))).map(c => [c.kana, c.cls]));
  assert.equal(cls['か'], 'cell pair tint tint-1');
  assert.equal(cls['あ'], 'cell pair');
  assert.equal(cls['ぢ'], 'cell pair tint tint-3 twin-ji');
  assert.equal(cls['ず'], 'cell pair tint tint-2 twin-zu');
});

test('「全部」：每格右上角一个 ⓘ（104 个），和格子是并排的两个按钮，包在同一个 .cell-wrap 里', () => {
  const html = chartHtml(loadPage({ saved: { script: 'all' } }));
  const list = kanaOnly(infos(html));
  assert.equal(list.length, 104);
  assert.deepEqual(list.map(i => i.kana), kanaOnly(cells(html)).map(c => c.kana));
  for (const { kana, label } of list) assert.equal(label, T.detailLabel(kana));
  // 按钮里不能再套按钮：格子、ⓘ 各是一个按钮
  assert.match(html, /<div class="cell-wrap"><button type="button" class="cell pair" data-kana="あ"[^>]*>.*?<\/button><button type="button" class="cell-info" data-detail="あ"[^>]*>.*?<\/button><\/div>/);
});

test('「全部」：点格子本身只发音，不打开详情；点右上角 ⓘ 才打开这个字的详情', () => {
  const page = loadPage({ saved: { script: 'all' } });
  tapCell(page.one, 'か');
  assert.equal(page.plays.at(-1), Kana.audioFile('か'));
  assert.equal(lastWrite(page, '#detail-hira'), undefined, '点格子不该打开详情');
  tapInfo(page.one, 'か');
  assert.equal(lastWrite(page, '#detail-hira')[2], 'か');
  assert.equal(lastWrite(page, '#detail-kata')[2], 'カ');
  assert.ok(lastWrite(page, '#detail-sections')[2].includes(`<h3>${T.secOrigin}</h3>`));
  assert.equal(page.plays.at(-1), Kana.audioFile('か')); // 打开详情时也读一遍
});

test('「全部」也能「播放」：从第一格 あ 开始读；读的时候点 ⓘ，先停下再打开详情', () => {
  const page = loadPage({ saved: { script: 'all' } });
  page.one('#play-all').fire('click');
  assert.equal(page.plays.at(-1), Kana.audioFile('あ'));
  assert.match(lastWrite(page, '#play-all')[2], new RegExp(T.stop));
  tapInfo(page.one, 'さ');
  assert.match(lastWrite(page, '#play-all')[2], new RegExp(T.play));
  assert.equal(lastWrite(page, '#detail-hira')[2], 'さ');
});

test('平假名、片假名的表没有 ⓘ，格子跟以前一样', () => {
  for (const script of ['hira', 'kata']) {
    const html = chartHtml(loadPage({ saved: { script } }));
    assert.doesNotMatch(html, /cell-info|cell-wrap|class="cell pair/, script);
  }
});

test('点「全部」：表马上换、这个按钮按下去，记住，下次打开还是「全部」', () => {
  const page = loadPage();
  page.marked.find(el => el.dataset.script === 'all').fire('click');
  assert.equal(kanaOnly(infos(chartHtml(page))).length, 104);
  assert.equal(saved(page).script, 'all');
  for (const el of page.marked.filter(el => el.dataset.script)) {
    assert.equal(el.attributes['aria-pressed'], String(el.dataset.script === 'all'), el.dataset.script);
  }
  assert.equal(kanaOnly(infos(chartHtml(loadPage({ saved: saved(page) })))).length, 104);
});

// ---- 详情 ----
test('详情的「上一个 / 下一个」按五十音表现在的排法走：清浊对照时 こ 的下一个是 が，默认是 さ', () => {
  const paired = loadPage({ saved: { script: 'all', layout: 'paired' } });
  tapInfo(paired.one, 'こ');
  assert.match(lastWrite(paired, '#detail-next')[2], /が/);
  const plain = loadPage({ saved: { script: 'all' } });
  tapInfo(plain.one, 'こ');
  assert.match(lastWrite(plain, '#detail-next')[2], /さ/);
});

// ---- 随机测试 ----
test('随机测试选「全部」：平假名、片假名一起出题（清音 46 + 46 = 92 个，全加上 104 + 104 = 208 个）', () => {
  const kanaOf = pool => pool.map(c => c.kana).sort();
  assert.deepEqual(kanaOf(Kana.buildPool({ script: 'all' })),
    kanaOf([...Kana.buildPool({ script: 'hira' }), ...Kana.buildPool({ script: 'kata' })]));
  assert.equal(Kana.buildPool({ script: 'all' }).length, 92);
  assert.equal(Kana.buildPool({ script: 'all', dakuten: true, youon: true }).length, 208);
});

test('「全部」的随机测试：揭晓时写另一种写法（片假名的题写平假名，平假名的题写片假名）', () => {
  const page = loadPage({ saved: { script: 'all' } });
  const seen = { hira: 0, kata: 0 };
  for (let i = 0; i < 92; i++) {
    page.one('#quiz-btn').fire('click'); // 显示读音
    const kana = page.one('#quiz-kana').textContent;
    const isKata = kana !== Kana.toHiragana(kana);
    seen[isKata ? 'kata' : 'hira']++;
    const other = isKata ? `${T.hira} <span lang="ja">${Kana.toHiragana(kana)}</span>` : `${T.kata} <span lang="ja">${Kana.toKatakana(kana)}</span>`;
    assert.ok(page.one('#quiz-sub').innerHTML.startsWith(`<div>${other}</div>`), `${kana}：${page.one('#quiz-sub').innerHTML}`);
    page.one('#quiz-btn').fire('click'); // 下一个
  }
  assert.deepEqual(seen, { hira: 46, kata: 46 });
});
