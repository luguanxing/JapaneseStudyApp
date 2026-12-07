// 随机测试：显示读音后，「听发音」右边的「看详情」——点了打开这道题的字的详情
// （和「全部」里格子右上角 ⓘ 打开的是同一个详情页）。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Kana = require('../kana.js');
const { loadPage, tapQuiz } = require('./fake_page.js');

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

test('显示读音后的那一行：「听发音」右边是「看详情」，图标就是格子右上角那个 ⓘ；没显示读音时跟读音一起藏着', () => {
  const answer = PAGE.slice(PAGE.indexOf('<div class="answer" id="quiz-answer"'), PAGE.indexOf('id="quiz-btn"'));
  assert.match(answer, /^<div class="answer" id="quiz-answer" aria-live="polite" hidden>/);
  const row = /<div class="answer-actions">\s*<button type="button" class="speak" id="quiz-speak">[\s\S]*?<span data-t="listen">听发音<\/span>\s*<\/button>\s*<button type="button" class="speak" id="quiz-detail">\s*(<svg\b[\s\S]*?<\/svg>)\s*<span data-t="showDetail">看详情<\/span>\s*<\/button>\s*<\/div>/.exec(answer);
  assert.ok(row, '「听发音」「看详情」两个按钮并排放在 .answer-actions 里');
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
