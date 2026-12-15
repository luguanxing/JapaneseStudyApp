// 随机测试：显示读音后，「听发音」右边的「看详情」——点了打开这道题的字的详情
// （和「全部」里格子右上角 ⓘ 打开的是同一个详情页）；再右边的「标记复习」和一轮做完时的「过标记内容」。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Kana = require('../kana.js');
const { loadPage, tapQuiz, tapCell } = require('./fake_page.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'gojuon.html'), 'utf8');
const T = Kana.text('zh');
const lastWrite = (page, name) => [...page.written].reverse().find(([n]) => n === name);
const isKata = kana => kana !== Kana.toHiragana(kana);

// 打开随机测试，按「显示读音」「下一个」一直往后翻，翻到第一道 want(字) 成立的题，显示读音，返回这个字
function revealFirst(page, want = () => true) {
  for (let i = 0; !want(page.one('#quiz-kana').textContent); i++) {
    assert.ok(i < 300, '翻了 300 道题也没找到');
    page.one('#quiz-btn').fire('click');
    page.one('#quiz-btn').fire('click');
  }
  page.one('#quiz-btn').fire('click'); // 显示读音
  return page.one('#quiz-kana').textContent;
}
// 随机测试页，详情先藏着（页面里的 #detail 一开始就是 hidden）
function openQuiz(script) {
  const page = loadPage({ saved: { script, tab: 'quiz' } });
  page.one('#detail').hidden = true;
  return page;
}

test('显示读音后的那一行：「听发音」「看详情」「标记复习」，「看详情」的图标就是格子右上角那个 ⓘ；没显示读音时跟读音一起藏着', () => {
  const answer = PAGE.slice(PAGE.indexOf('<div class="answer" id="quiz-answer"'), PAGE.indexOf('id="quiz-btn"'));
  assert.match(answer, /^<div class="answer" id="quiz-answer" aria-live="polite" hidden>/);
  const row = /<div class="answer-actions">\s*<button type="button" class="speak" id="quiz-speak">[\s\S]*?<span data-t="listen">听发音<\/span>\s*<\/button>\s*<button type="button" class="speak" id="quiz-detail">\s*(<svg\b[\s\S]*?<\/svg>)\s*<span data-t="showDetail">看详情<\/span>\s*<\/button>\s*<button type="button" class="speak mark" id="quiz-mark" aria-pressed="false">\s*<svg\b[\s\S]*?<\/svg>\s*<span data-t="mark">标记复习<\/span>\s*<\/button>\s*<\/div>/.exec(answer);
  assert.ok(row, '三个按钮并排放在 .answer-actions 里');
  assert.equal(row[1], /const INFO_ICON = '([^']+)'/.exec(PAGE)[1]);
  assert.equal(T.showDetail, '看详情');
  assert.equal(Kana.text('en').showDetail, 'Details');
});

test('点「看详情」：打开这道题的字的详情，平假名、片假名一起看（片假名的题也一样），打开时读一遍', () => {
  for (const [script, want] of [['hira'], ['kata'], ['all', isKata], ['all', kana => !isKata(kana)]]) {
    const page = openQuiz(script);
    const kana = revealFirst(page, want);
    tapQuiz(page.one, '#quiz-detail');
    assert.equal(page.one('#detail').hidden, false, `${script} ${kana}`);
    assert.equal(lastWrite(page, '#detail-hira')[2], Kana.toHiragana(kana));
    assert.equal(lastWrite(page, '#detail-kata')[2], Kana.toKatakana(kana));
    assert.ok(lastWrite(page, '#detail-sections')[2].includes(`<h3>${T.secStrokes}</h3>`));
    assert.equal(page.plays.at(-1), Kana.audioFile(kana));
  }
});

test('点「看详情」不算点字卡：还是这道题、读音还显示着、按钮还是「下一个」；关掉详情回来接着做', () => {
  const page = openQuiz('all');
  const kana = revealFirst(page, isKata);
  const progress = page.one('#quiz-progress').textContent;
  tapQuiz(page.one, '#quiz-detail');
  assert.equal(page.one('#detail').hidden, false);
  assert.equal(page.one('#quiz-kana').textContent, kana);
  assert.equal(page.one('#quiz-progress').textContent, progress);
  assert.equal(page.one('#quiz-answer').hidden, false);
  assert.equal(page.one('#quiz-btn').textContent, T.next);
  page.one('#detail-close').fire('click');
  assert.equal(page.one('#detail').hidden, true);
  page.one('#quiz-btn').fire('click'); // 下一个
  assert.notEqual(page.one('#quiz-progress').textContent, progress);
});

test('电脑上：详情开着时按空格、回车不会在后面换题；按 Esc 关掉详情后，空格照常是「下一个」', () => {
  const page = openQuiz('all');
  revealFirst(page);
  const progress = page.one('#quiz-progress').textContent;
  tapQuiz(page.one, '#quiz-detail');
  assert.equal(page.one('#detail').hidden, false);
  for (const key of [' ', 'Enter']) page.document.fire('keydown', { key });
  assert.equal(page.one('#quiz-progress').textContent, progress);
  assert.equal(page.one('#quiz-btn').textContent, T.next);
  page.document.fire('keydown', { key: 'Escape' });
  assert.equal(page.one('#detail').hidden, true);
  page.document.fire('keydown', { key: ' ' });
  assert.notEqual(page.one('#quiz-progress').textContent, progress);
});

// ---- 标记复习 ----

const pressed = page => page.one('#quiz-mark').getAttribute('aria-pressed');

// 从现在这道题一直做到这一轮做完（最后一道题的读音也显示了），返回这一轮出过的字；toggle：路上遇到这些字就点一下「标记复习」
function finishRound(page, toggle = []) {
  const seen = [];
  for (;;) {
    page.one('#quiz-btn').fire('click'); // 显示读音
    const kana = page.one('#quiz-kana').textContent;
    seen.push(kana);
    if (toggle.includes(kana)) tapQuiz(page.one, '#quiz-mark');
    if (page.one('#quiz-btn').textContent === T.roundDone) return seen;
    assert.equal(page.one('#quiz-review').hidden, true, '没做完一轮，「过标记内容」不出来');
    page.one('#quiz-btn').fire('click'); // 下一个
  }
}

test('点「标记复习」：按下去，再点一下恢复；不算点字卡，还是这道题', () => {
  const page = openQuiz('hira');
  const kana = revealFirst(page);
  assert.equal(pressed(page), 'false');
  for (const state of ['true', 'false', 'true']) {
    tapQuiz(page.one, '#quiz-mark');
    assert.equal(pressed(page), state);
    assert.equal(page.one('#quiz-kana').textContent, kana);
    assert.equal(page.one('#quiz-answer').hidden, false);
  }
  page.one('#quiz-btn').fire('click'); // 下一个字没标记过
  assert.equal(pressed(page), 'false');
});

test('标记记在手机里：关掉再打开，这个字出来还是按下去的', () => {
  const page = openQuiz('hira');
  const kana = revealFirst(page);
  tapQuiz(page.one, '#quiz-mark');
  const again = loadPage({ saved: JSON.parse(page.store['gojuon:v1']) });
  revealFirst(again, k => k === kana);
  assert.equal(pressed(again), 'true');
});

test('一轮做完点「过标记内容」：下一轮只有标记过的字；中途取消标记的，再下一次就没有了；点「再来一轮」又是全部', () => {
  const page = openQuiz('hira');
  assert.equal(finishRound(page, ['し', 'ぬ', 'も']).length, 46);
  assert.equal(page.one('#quiz-review').hidden, false);
  assert.equal(page.one('#quiz-review').disabled, false);

  page.one('#quiz-review').fire('click');
  assert.equal(page.one('#quiz-review').hidden, true);
  assert.equal(page.one('#quiz-btn').textContent, T.showAnswer);
  assert.equal(page.one('#quiz-progress').textContent, '1 / 3 · 第 2 轮');
  assert.deepEqual(finishRound(page, ['ぬ']).sort(), ['し', 'ぬ', 'も']);
  // 复习的这一轮做完：「过标记内容」还在，能接着再过一遍
  assert.equal(page.one('#quiz-review').hidden, false);
  assert.equal(page.one('#quiz-review').disabled, false);

  page.one('#quiz-review').fire('click');
  assert.deepEqual(finishRound(page).sort(), ['し', 'も']);
  assert.equal(page.one('#quiz-review').hidden, false); // 再过完一遍，还在
  assert.equal(page.one('#quiz-review').disabled, false);

  page.one('#quiz-btn').fire('click'); // 再来一轮
  assert.equal(page.one('#quiz-progress').textContent, '1 / 46 · 第 4 轮');
});

test('没有标记：「过标记内容」是灰的；就在最后这道题上点「标记复习」，马上能点，取消又变灰', () => {
  const page = openQuiz('hira');
  finishRound(page);
  const review = page.one('#quiz-review');
  assert.equal(review.hidden, false);
  assert.equal(review.disabled, true);
  tapQuiz(page.one, '#quiz-mark');
  assert.equal(review.disabled, false);
  tapQuiz(page.one, '#quiz-mark');
  assert.equal(review.disabled, true);
});

test('只过这次出题范围里的标记：标记了片假名 シ，做平假名时是灰的，做「全部」时有它', () => {
  for (const [script, want] of [['hira', []], ['kata', ['シ']], ['all', ['シ']]]) {
    const page = loadPage({ saved: { script, tab: 'quiz', marked: ['シ', 'が'] } }); // が：没勾「加浊音」，也不在范围里
    finishRound(page);
    assert.equal(page.one('#quiz-review').disabled, !want.length, script);
    if (!want.length) continue;
    page.one('#quiz-review').fire('click');
    assert.deepEqual(finishRound(page), want, script);
  }
});

test('「过标记内容」就在「再来一轮」上面，中间没有别的；英文是 Mark、Review marked', () => {
  assert.match(PAGE, /<button type="button" class="primary review" id="quiz-review" data-t="reviewMarked" hidden>过标记内容<\/button>\s*<button type="button" class="primary" id="quiz-btn"/);
  assert.deepEqual([T.mark, T.reviewMarked], ['标记复习', '过标记内容']);
  assert.deepEqual([Kana.text('en').mark, Kana.text('en').reviewMarked], ['Mark', 'Review marked']);
});

// 2026-12-15 以前每出一次声就新建一个 <audio>：放完的要等垃圾回收才放手，iPhone 上每次出声又要把它们挨个过一遍，
// 测试连做几轮就越点越卡
test('随机测试连做三轮、点「听发音」、点表里的格子：出声一直用同一个 <audio>，不会点一下多一个', () => {
  const page = openQuiz('hira');
  const total = Kana.buildPool({ script: 'hira' }).length;
  for (let i = 0; i < 3 * 2 * total; i++) page.one('#quiz-btn').fire('click'); // 每个字都显示读音（出声），再下一个
  page.one('#quiz-btn').fire('click');
  page.one('#quiz-speak').fire('click');
  tapCell(page.one, 'あ');
  tapCell(page.one, 'か');
  assert.equal(page.players.length, 3 * total + 4);
  assert.equal(new Set(page.players).size, 1);
});
