// 五十音表最后的几块：外来音（只有片假名）、促音、长音（一格一个词）；它们的详情和随机测试。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const { loadPage, tapCell, tapInfo, tapQuiz } = require('./fake_page.js');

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
test('片假名：表的最后是外来音 14 格（四个一排）、促音 2 个词、长音 4 个词（两个一排）', () => {
  const html = chartHtml(loadPage({ saved: { script: 'kata' } }));
  const foreign = blockCells(html, 'foreign');
  assert.deepEqual(foreign.map(c => c.kana), ['ファ', 'フィ', 'フェ', 'フォ', 'ウィ', 'ウェ', 'ウォ', 'シェ', 'ジェ', 'チェ', 'ティ', 'ディ', 'デュ', 'ヴ']);
  assert.equal(gridOf(html, 'foreign'), 'cols-4');
  assert.ok(foreign[0].inner.includes('<span class="r">fa</span>'), foreign[0].inner);
  const sokuon = blockCells(html, 'sokuon');
  assert.deepEqual(sokuon.map(c => c.kana), ['ハト', 'ハット']);
  assert.equal(gridOf(html, 'sokuon'), 'cols-2');
  assert.equal(sokuon[1].inner, '<span class="k" lang="ja">ハット</span><span class="r">ha<b>tt</b>o</span><span class="m">帽子</span>');
  const choon = blockCells(html, 'choon');
  assert.deepEqual(choon.map(c => c.kana), ['ビル', 'ビール', 'コーヒー', 'メール']);
  assert.equal(gridOf(html, 'choon'), 'cols-2');
  const coffee = choon[2];
  assert.match(coffee.cls, /\blength-word\b/);
  assert.equal(coffee.inner, '<span class="k" lang="ja">コーヒー</span><span class="r">k<b>oo</b>h<b>ii</b></span><span class="m">咖啡</span>');
});

test('平假名：没有外来音；促音 6 个词、长音 10 个词，点一下放的是温和女声的录音（GENKI 原声没录过）', () => {
  const page = loadPage({ saved: { script: 'hira' } });
  const html = chartHtml(page);
  assert.equal(blockCells(html, 'foreign'), null);
  const sokuon = blockCells(html, 'sokuon');
  const choon = blockCells(html, 'choon');
  assert.deepEqual([sokuon.length, choon.length], [6, 10]);
  assert.ok([...sokuon, ...choon].every(c => /\blength-word\b/.test(c.cls)));
  assert.ok(sokuon.every(c => !/[いうおー]{2}|けい/.test(c.kana)) && choon.every(c => !c.kana.includes('っ'))); // 两块的词不混
  tapCell(page.one, 'きって');
  assert.equal(page.plays.at(-1), 'audio/voices/female/304d-3063-3066.mp3');
});

test('全部：外来音格子只有片假名、有 ⓘ；词格没有 ⓘ；ⓘ 一共 104 + 14 = 118 个', () => {
  const html = chartHtml(loadPage({ saved: { script: 'all' } }));
  const foreign = blockCells(html, 'foreign');
  assert.equal(foreign.length, 14);
  for (const c of foreign) assert.doesNotMatch(c.inner, /k2/, c.kana);
  const words = [...blockCells(html, 'sokuon'), ...blockCells(html, 'choon')];
  assert.deepEqual([blockCells(html, 'sokuon').length, blockCells(html, 'choon').length], [8, 14]);
  const list = infos(html);
  assert.equal(list.length, 118);
  assert.ok(list.includes('ファ') && list.includes('ヴ'));
  for (const c of words) assert.ok(!list.includes(c.kana), c.kana);
});

test('英文：词格下面的意思是英文', () => {
  const html = chartHtml(loadPage({ search: '?lang=en', saved: { script: 'kata' } }));
  assert.ok(blockCells(html, 'choon')[3].inner.endsWith('<span class="m">email</span>'));
  assert.ok(blockCells(html, 'sokuon')[1].inner.endsWith('<span class="m">hat</span>'));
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

test('「播放」：系统语音在、但不念也不报完（不是点了才念的），过一会儿也接着读下一格', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = loadPage({ saved: { script: 'hira' }, speech: 'silent' });
  page.run(`{ const play = Audio.prototype.play;
    Audio.prototype.play = function () { return this.src.endsWith('/3044.mp3') ? Promise.reject(new Error('没有文件')) : play.call(this); }; }`);
  page.one('#play-all').fire('click');
  page.players.at(-1).onended();
  t.mock.timers.tick(READ_GAP); // 读 い：录音放不出来，改用系统语音，可它不念
  await settle();
  assert.deepEqual(JSON.parse(page.run('JSON.stringify(speechSynthesis.spoken)')), ['い']);
  t.mock.timers.tick(5000); // 等一会儿
  t.mock.timers.tick(READ_GAP);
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

// ---- 随机测试 ----
const KATA_WORDS = { 'ビル': ['biru', '楼'], 'ビール': ['b<b>ii</b>ru', '啤酒'], 'コーヒー': ['k<b>oo</b>h<b>ii</b>', '咖啡'], 'メール': ['m<b>ee</b>ru', '邮件'] }; // 片假名的长音
const press = page => page.one('#quiz-btn').fire('click');
const quizKana = page => page.one('#quiz-kana').textContent;

test('随机测试多三个勾选项：加外来音、加促音、加长音；英文版是英文', () => {
  for (const [search, want] of [['', ['加外来音', '加促音', '加长音']], ['?lang=en', ['Include foreign sounds', 'Include double consonants', 'Include long vowels']]]) {
    const page = loadPage({ search });
    const text = key => page.marked.find(el => el.dataset.t === key).textContent;
    assert.deepEqual([text('optForeign'), text('optSokuon'), text('optChoon')], want, search);
  }
});

test('以前存过「加促音・长音」（length）：打开不出错，加促音、加长音都没勾', () => {
  const page = loadPage({ saved: { script: 'kata', length: true } });
  assert.deepEqual([page.one('#opt-sokuon').checked, page.one('#opt-choon').checked], [false, false]);
  assert.match(page.one('#quiz-progress').textContent, /^1 \/ 46/);
  const box = page.one('#opt-choon');
  box.checked = true;
  box.fire('change'); // 存一次：新的两个键在，旧的 length 不再留着
  const saved = JSON.parse(page.store['gojuon:v1']);
  assert.deepEqual([saved.sokuon, saved.choon, 'length' in saved], [false, true, false]);
});

test('勾「加促音」：片假名多 ハト、ハット 两题，记住', () => {
  const page = loadPage({ saved: { script: 'kata' } });
  const box = page.one('#opt-sokuon');
  box.checked = true;
  box.fire('change');
  assert.match(page.one('#quiz-progress').textContent, /^1 \/ 48/);
  const saved = JSON.parse(page.store['gojuon:v1']);
  assert.deepEqual([saved.sokuon, saved.choon], [true, false]);
});

test('平假名模式：「加外来音」藏起来，题里没有外来音；切到片假名，它出来，题目多 14 个', () => {
  const page = loadPage({ saved: { script: 'hira', foreign: true } }); // 以前在片假名里勾过
  assert.equal(page.one('#opt-foreign').checked, true);
  assert.equal(page.one('#opt-foreign-chip').hidden, true);
  assert.match(page.one('#quiz-progress').textContent, /^1 \/ 46/);
  page.marked.find(el => el.dataset.script === 'kata').fire('click');
  assert.equal(page.one('#opt-foreign-chip').hidden, false);
  assert.match(page.one('#quiz-progress').textContent, /^1 \/ 60/);
  page.marked.find(el => el.dataset.script === 'hira').fire('click');
  assert.equal(page.one('#opt-foreign-chip').hidden, true);
});

test('勾「加长音」：马上重新出题，记住；词卡先只出词，揭晓后是加粗的罗马字和意思，没有「看详情」，自动读一遍', () => {
  const page = loadPage({ saved: { script: 'kata' } });
  const box = page.one('#opt-choon');
  box.checked = true;
  box.fire('change');
  assert.match(page.one('#quiz-progress').textContent, /^1 \/ 50/);
  assert.equal(JSON.parse(page.store['gojuon:v1']).choon, true);
  for (let i = 0; i < 50 && !KATA_WORDS[quizKana(page)]; i++) { press(page); press(page); }
  const word = quizKana(page);
  assert.ok(KATA_WORDS[word], word);
  assert.equal(page.one('#quiz-answer').hidden, true);
  press(page); // 显示读音
  const [romajiHtml, meaning] = KATA_WORDS[word];
  assert.equal(page.one('#quiz-romaji').innerHTML, romajiHtml);
  assert.ok(page.one('#quiz-sub').innerHTML.includes(meaning), page.one('#quiz-sub').innerHTML);
  assert.equal(page.one('#quiz-detail').hidden, true);
  assert.equal(page.plays.at(-1), Kana.audioFile(word));
  for (let i = 0; i < 50 && KATA_WORDS[quizKana(page)]; i++) { press(page); press(page); } // 下一张普通的字：「看详情」又出来
  assert.equal(page.one('#quiz-detail').hidden, false);
});

test('词卡能标记：一轮做完点「过标记内容」，出的就是标记过的词', () => {
  const page = loadPage({ saved: { script: 'kata', choon: true } });
  for (let i = 0; i < 50; i++) {
    press(page); // 显示读音
    if (KATA_WORDS[quizKana(page)]) tapQuiz(page.one, '#quiz-mark');
    if (i < 49) press(page); // 下一个（最后一个停在揭晓）
  }
  assert.deepEqual(JSON.parse(page.store['gojuon:v1']).marked.sort(), Object.keys(KATA_WORDS).sort());
  assert.equal(page.one('#quiz-review').hidden, false);
  page.one('#quiz-review').fire('click');
  assert.match(page.one('#quiz-progress').textContent, /^1 \/ 4/);
  assert.ok(KATA_WORDS[quizKana(page)], quizKana(page));
});
