// 五十音表的「播放」读的时候，页面不自己滚：读到哪格只是哪格亮，
// 用户拖着滚动条看别处时不会被拉回正在读的那格（2026-12-09 去掉了「页面跟着滚」）。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const { loadPage } = require('./fake_page.js');

const READ_GAP = 400; // 读完一个停多久再读下一个（1x）

function finishClip(t, page) {
  page.players.at(-1).onended(); // 这个字放完了
  t.mock.timers.tick(READ_GAP);  // 停一下，接着读下一个
}

test('「播放」一格一格往下读：页面一次也不自己滚', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = loadPage();
  page.scrolls.length = 0; // 打开页面时回到顶上那一下不算
  page.one('#play-all').fire('click');
  for (let i = 0; i < 5; i++) finishClip(t, page);
  assert.deepEqual(page.plays, [...'あいうえおか'].map(k => Kana.audioFile(k)), '确实在往下读');
  assert.deepEqual(page.scrolls, []);
});

test('读的时候换成片假名：表重画、接着往下读，页面也不滚', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = loadPage();
  page.scrolls.length = 0;
  page.one('#play-all').fire('click');
  finishClip(t, page);
  page.marked.find(el => el.dataset.script === 'kata').fire('click');
  finishClip(t, page);
  assert.deepEqual(page.plays, [...'あいウ'].map(k => Kana.audioFile(k)), '换了片假名接着读');
  assert.deepEqual(page.scrolls, []);
});
