// 五十音表的「播放」：页面跟着读到的格子滚；用户自己一拖就不再跟，下次点「播放」再跟。
// （2026-12-09 以前读一格拉一次，拖着滚动条看别处会被拉回去）运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');
const { loadPage } = require('./fake_page.js');

const READ_GAP = 400; // 读完一个停多久再读下一个（1x）

const tapPlay = page => page.one('#play-all').fire('click');

// 往下读 n 个字
function read(t, page, n) {
  for (let i = 0; i < n; i++) {
    page.players.at(-1).onended(); // 这个字放完了
    t.mock.timers.tick(READ_GAP);  // 停一下，接着读下一个
  }
}

// 打开页面，点「播放」，从 あ 读到 た。假页面里屏幕高 800，每排高 70，第一排离页面顶上 200（见 fake_page.js）：
// 前三排本来就在屏幕上半截，不用滚；た行要滚到 45 才在屏幕正中间，な行 115
function readToTa(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = loadPage();
  tapPlay(page);
  read(t, page, 15);
  return page;
}

// 再往下读一排：页面一次也没有自己滚，声音照样往下读
function assertStays(t, page, kana) {
  page.scrolls.length = 0;
  read(t, page, 5);
  assert.deepEqual(page.scrolls, []);
  assert.equal(page.plays.at(-1), Kana.audioFile(kana));
}

test('「播放」读到哪一排，页面就跟着滚到哪一排', t => {
  const page = readToTa(t);
  assert.equal(page.scrolls.at(-1), 45);
  page.moveTo(20); // 平滑滚动：先到半路，再到地方，这些都不是用户拖的
  page.moveTo(45);
  read(t, page, 5); // な
  assert.equal(page.scrolls.at(-1), 115);
  assert.equal(page.plays.at(-1), Kana.audioFile('な'));
});

test('用户一拖，页面就不再跟：接着往下读、换成片假名，都不会被拉回去', t => {
  const page = readToTa(t);
  page.moveTo(45);
  page.moveTo(600); // 拖到下面看别处
  assertStays(t, page, 'な');
  page.marked.find(el => el.dataset.script === 'kata').fire('click');
  assert.deepEqual(page.scrolls, [], '换成片假名、表重画的时候');
  assertStays(t, page, 'ハ');
});

test('慢慢拖，一次只动 1 像素，也算拖', t => {
  const page = readToTa(t);
  for (let y = 45; y <= 60; y++) page.moveTo(y);
  assertStays(t, page, 'な');
});

test('页面自己滚到半路，用户往回拖，也算拖', t => {
  const page = readToTa(t);
  page.moveTo(30);
  page.moveTo(10);
  assertStays(t, page, 'な');
});

test('拖过以后再点「播放」，又跟着滚', t => {
  const page = readToTa(t);
  page.moveTo(600);
  tapPlay(page); // 停止
  tapPlay(page); // 从头读
  assert.equal(page.scrolls.at(-1), 0);
  page.moveTo(0);
  read(t, page, 15);
  assert.equal(page.scrolls.at(-1), 45);
});
