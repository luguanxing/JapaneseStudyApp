// 五十音表最后的两块：外来音（只有片假名）、促音・长音（一格一个词）；它们的详情和随机测试。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const { loadPage, tapCell, tapInfo } = require('./fake_page.js');

const chartHtml = page => page.one('#chart').innerHTML;
// 表里某一块的格子：从它标题的 ⓘ 到下一个标题。没有这一块返回 null
function blockCells(html, id) {
  const start = html.indexOf(`data-about="${id}"`);
  if (start < 0) return null;
  const end = html.indexOf('<h2>', start);
  const part = html.slice(start, end < 0 ? undefined : end);
  return [...part.matchAll(/<button type="button" class="(cell[^"]*)" data-kana="([^"]+)"[^>]*>(.*?)<\/button>/g)]
    .map(([, cls, kana, inner]) => ({ cls, kana, inner }));
}
const gridOf = (html, id) => {
  const start = html.indexOf(`data-about="${id}"`);
  return /<div class="grid (cols-\d)">/.exec(html.slice(start))[1];
};
const infos = html => [...html.matchAll(/class="cell-info" data-detail="([^"]+)"/g)].map(m => m[1]);

// ---- 表 ----
test('片假名：表的最后是外来音 14 格（四个一排）、促音・长音 4 个词（两个一排）', () => {
  const html = chartHtml(loadPage({ saved: { script: 'kata' } }));
  const foreign = blockCells(html, 'foreign');
  assert.deepEqual(foreign.map(c => c.kana), ['ファ', 'フィ', 'フェ', 'フォ', 'ウィ', 'ウェ', 'ウォ', 'シェ', 'ジェ', 'チェ', 'ティ', 'ディ', 'デュ', 'ヴ']);
  assert.equal(gridOf(html, 'foreign'), 'cols-4');
  assert.ok(foreign[0].inner.includes('<span class="r">fa</span>'), foreign[0].inner);
  const words = blockCells(html, 'length');
  assert.deepEqual(words.map(c => c.kana), ['ビル', 'ビール', 'ベッド', 'コーヒー']);
  assert.equal(gridOf(html, 'length'), 'cols-2');
  const coffee = words[3];
  assert.match(coffee.cls, /\bword\b/);
  assert.equal(coffee.inner, '<span class="k" lang="ja">コーヒー</span><span class="r">k<b>oo</b>h<b>ii</b></span><span class="m">咖啡</span>');
});

test('平假名：没有外来音；促音・长音 16 个词，点一下放的是温和女声的录音（GENKI 原声没录过）', () => {
  const page = loadPage({ saved: { script: 'hira' } });
  const html = chartHtml(page);
  assert.equal(blockCells(html, 'foreign'), null);
  const words = blockCells(html, 'length');
  assert.equal(words.length, 16);
  assert.ok(words.every(c => /\bword\b/.test(c.cls)));
  tapCell(page.one, 'きって');
  assert.equal(page.plays.at(-1), 'audio/voices/female/304d-3063-3066.mp3');
});

test('全部：外来音格子只有片假名、有 ⓘ；词格没有 ⓘ；ⓘ 一共 104 + 14 = 118 个', () => {
  const html = chartHtml(loadPage({ saved: { script: 'all' } }));
  const foreign = blockCells(html, 'foreign');
  assert.equal(foreign.length, 14);
  for (const c of foreign) assert.doesNotMatch(c.inner, /k2/, c.kana);
  const words = blockCells(html, 'length');
  assert.equal(words.length, 20);
  const list = infos(html);
  assert.equal(list.length, 118);
  assert.ok(list.includes('ファ') && list.includes('ヴ'));
  for (const c of words) assert.ok(!list.includes(c.kana), c.kana);
});

test('英文：词格下面的意思是英文', () => {
  const html = chartHtml(loadPage({ search: '?lang=en', saved: { script: 'kata' } }));
  assert.ok(blockCells(html, 'length')[3].inner.endsWith('<span class="m">coffee</span>'));
});

// ---- 「播放」 ----
const READ_GAP = 400;
const settle = () => new Promise(resolve => setImmediate(resolve)); // 等 play() 失败后的那串 Promise 走完

test('「播放」读到放不出来、系统也念不了的格子，不会卡住，接着读下一格', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = loadPage({ saved: { script: 'hira' } });
  // い 的录音放不出来（比如还没录）；假页面里没有系统语音
  page.run(`{ const play = Audio.prototype.play;
    Audio.prototype.play = function () { return this.src.endsWith('/3044.mp3') ? Promise.reject(new Error('没有文件')) : play.call(this); }; }`);
  page.one('#play-all').fire('click');
  assert.equal(page.plays.at(-1), Kana.audioFile('あ'));
  page.players.at(-1).onended();
  t.mock.timers.tick(READ_GAP); // 读 い：放不出来
  await settle();
  t.mock.timers.tick(READ_GAP); // 接着读 う
  assert.equal(page.plays.at(-1), Kana.audioFile('う'));
});

// ---- 外来音的详情 ----
test('外来音的详情：只有片假名（平假名那半藏起来），笔顺一组两个字，有发音和例词，放 GENKI 原声', () => {
  const page = loadPage({ saved: { script: 'all' } });
  tapInfo(page.one, 'ファ');
  assert.equal(page.one('#detail').hidden, false);
  assert.equal(page.one('#detail-hira-glyph').hidden, true);
  assert.equal(page.one('#detail-kata').textContent, 'ファ');
  assert.equal(page.one('#detail-romaji').textContent, 'fa');
  const html = page.one('#detail-sections').innerHTML;
  assert.deepEqual([...html.matchAll(/class="stroke-set" data-script="(\w+)"/g)].map(m => m[1]), ['kata']);
  assert.equal((html.match(/class="stroke-svg"/g) || []).length, 2); // フ 和小写的 ァ
  assert.ok(html.includes('发音') && html.includes('例词') && html.includes('ファン'), html);
  assert.equal(page.plays.at(-1), 'audio/kana/3075-3041.mp3');
  tapInfo(page.one, 'あ'); // 回到普通的字：平假名那半又出来
  assert.equal(page.one('#detail-hira-glyph').hidden, false);
});

test('详情翻页经过外来音：ヴ 的下一个是 あ，あ 的上一个是 ヴ；一共 118 个，翻一圈回到原处', () => {
  const page = loadPage({ saved: { script: 'all' } });
  const kata = () => page.one('#detail-kata').textContent;
  tapInfo(page.one, 'ヴ');
  assert.equal(kata(), 'ヴ');
  assert.ok(page.one('#detail-prev').innerHTML.includes('デュ'));
  page.one('#detail-next').fire('click');
  assert.equal(kata(), 'ア');
  page.one('#detail-prev').fire('click');
  assert.equal(kata(), 'ヴ');
  for (let i = 0; i < 118; i++) page.one('#detail-next').fire('click');
  assert.equal(kata(), 'ヴ');
});
