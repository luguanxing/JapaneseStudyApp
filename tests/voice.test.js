// 设置里的「声音」：默认 GENKI 原声，也能换成 tools/make_voices.py 用 ElevenLabs 做的几种 AI 声音。
// 设置记住选的哪个（app:voice），点进五十音时网址带上 voice=…，五十音页里所有假名读音（点格子、播放、详情、随机测试）都用它。
// 网页版一个链接最多放 511 个文件，五种声音 505 个文件放不下，所以每种声音打成一个 audio/voices/<声音>.js。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const Kana = require('../kana.js');
const { openHome, loadPage, tapCell, tapInfo } = require('./fake_page.js');
const { buildArtifact, voicePacks } = require('../tools/make_artifact.js');

const APP = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(APP, name), 'utf8');
const NAMES = { genki: 'GENKI 原声', female: '温和女声', male: '标准男声', elder: '老年男声', anime: '动漫女声', child: '小孩' };
const EN_NAMES = { genki: 'GENKI original', female: 'Gentle female', male: 'Standard male', elder: 'Elderly male', anime: 'Anime girl', child: 'Child' };

function choose(home, value) {
  home.one('#voice').value = value;
  home.one('#voice').fire('change');
}
const link = home => home.marked.find(el => el.dataset.page).attributes.href;

// ---- 设置 ----

test('设置卡片里最后一行是「声音」：和风格、语言一样，左边名字，右边现在选的，整行盖着下拉框', () => {
  const settings = /<main id="settings" hidden>([\s\S]*?)<\/main>/.exec(read('index.html'))[1];
  const card = /<ul class="group">([\s\S]*?)<\/ul>\s*$/.exec(settings)[1];
  const last = /<li class="row">((?:(?!<li\b)[\s\S])*?)<\/li>\s*$/.exec(card);
  assert.ok(last, '「声音」是卡片里最后一行');
  assert.match(last[1], /^\s*<span class="label" data-t="voice" aria-hidden="true">声音<\/span>\s*<span class="value" id="voice-value" aria-hidden="true"><\/span>\s*<svg class="updown"[^>]*>[\s\S]*?<\/svg>\s*<select id="voice" aria-label="声音" data-t-label="voice">/);
  const options = [...last[1].matchAll(/<option value="(\w+)" data-t="\w+">([^<]*)<\/option>/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(options, [['genki', 'GENKI 原声'], ...Kana.VOICES.map(v => [v, NAMES[v]])]);
});

test('默认 GENKI 原声：右边写着「GENKI 原声」，点进五十音的网址不带 voice；打开设置时不出声', () => {
  const home = openHome();
  home.one('#open-settings').fire('click');
  assert.equal(home.one('#voice').value, 'genki');
  assert.equal(home.one('#voice-value').textContent, 'GENKI 原声');
  assert.equal(link(home), 'gojuon.html?from=home');
  assert.deepEqual(home.plays, []);
});

test('选一种 AI 声音：记在手机里，右边换成它的名字，马上用它读一声「あ」，点进五十音的网址带上 voice', () => {
  const home = openHome();
  home.one('#open-settings').fire('click');
  choose(home, 'female');
  assert.equal(home.store['app:voice'], 'female');
  assert.equal(home.one('#voice-value').textContent, '温和女声');
  assert.deepEqual(home.plays, ['audio/voices/female/3042.mp3']);
  assert.equal(link(home), 'gojuon.html?from=home&voice=female');
  choose(home, 'genki'); // 换回 GENKI 原声：也读一声，网址不再带 voice
  assert.equal(home.store['app:voice'], 'genki');
  assert.deepEqual(home.plays, ['audio/voices/female/3042.mp3', 'audio/kana/3042.mp3']);
  assert.equal(link(home), 'gojuon.html?from=home');
});

test('每种声音读的「あ」就是五十音页里用的那个文件', () => {
  const home = openHome();
  for (const voice of ['genki', ...Kana.VOICES]) choose(home, voice);
  assert.deepEqual(home.plays, ['genki', ...Kana.VOICES].map(voice => Kana.audioFile('あ', 'kana', voice)));
});

test('下次打开还是上次选的声音；和语言、风格一起带进网址', () => {
  const home = openHome({ voice: 'anime', stored: 'en', style: 'apple' });
  assert.equal(home.one('#voice').value, 'anime');
  assert.equal(home.one('#voice-value').textContent, 'Anime girl');
  assert.equal(link(home), 'gojuon.html?from=home&lang=en&style=apple&voice=anime');
  assert.deepEqual(home.plays, []);
});

test('英文界面：每种声音都写英文名', () => {
  for (const voice of ['genki', ...Kana.VOICES]) {
    assert.equal(openHome({ voice, stored: 'en' }).one('#voice-value').textContent, EN_NAMES[voice], voice);
  }
});

test('存的声音不认识（比如以后去掉的）：当成 GENKI 原声', () => {
  const home = openHome({ voice: 'robot' });
  assert.equal(home.one('#voice').value, 'genki');
  assert.equal(home.one('#voice-value').textContent, 'GENKI 原声');
  assert.equal(link(home), 'gojuon.html?from=home');
});

// ---- 五十音页 ----

test('网址带 voice=female：点格子放这个声音的录音（片假名、を 也一样）', () => {
  const page = loadPage({ search: '?from=home&voice=female' });
  tapCell(page.one, 'か');
  assert.equal(page.plays.at(-1), 'audio/voices/female/304b.mp3');
  tapCell(page.one, 'を');
  assert.equal(page.plays.at(-1), Kana.audioFile('お', 'kana', 'female'));
});

test('「播放」、详情、随机测试揭晓、「听发音」也都用这个声音', () => {
  const page = loadPage({ search: '?voice=child' });
  page.one('#play-all').fire('click');
  assert.equal(page.plays.at(-1), Kana.audioFile('あ', 'kana', 'child'));
  page.one('#play-all').fire('click');
  tapInfo(page.one, 'ね');
  assert.equal(page.plays.at(-1), Kana.audioFile('ね', 'kana', 'child'));
  page.one('#detail-speak').fire('click');
  assert.equal(page.plays.at(-1), Kana.audioFile('ね', 'kana', 'child'));
  page.one('#detail-close').fire('click');
  page.marked.find(el => el.dataset.tab === 'quiz').fire('click');
  page.one('#quiz-btn').fire('click');
  assert.match(page.plays.at(-1), /^audio\/voices\/child\/[\da-f-]+\.mp3$/);
});

test('网址里没有 voice、是 genki 或者不认识：还是 GENKI 原声', () => {
  for (const search of ['', '?voice=genki', '?voice=robot', '?voice=../kana']) {
    const page = loadPage({ search });
    tapCell(page.one, 'か');
    assert.equal(page.plays.at(-1), 'audio/kana/304b.mp3', search);
  }
});

test('App 里的五十音页不载声音包（录音是一个个文件）', () => {
  const page = loadPage({ search: '?voice=female' });
  assert.deepEqual(page.appended, []);
});

// ---- 网页版 ----

test('网页版：五十音页打开时载这个声音的包；包载完之前先放 GENKI 原声，载完放包里的录音', () => {
  const page = loadPage({ html: buildArtifact(APP)['gojuon.html'], search: '?from=home&voice=female' });
  assert.deepEqual(page.appended.map(el => [el.name, el.src]), [['script', 'audio/voices/female.js']]);
  tapCell(page.one, 'か');
  assert.equal(page.plays.at(-1), 'audio/kana/304b.mp3');
  page.run("(window.KANA_VOICES = window.KANA_VOICES || {}).female = { 'audio/voices/female/304b.mp3': 'QUJD' };");
  tapCell(page.one, 'か');
  assert.equal(page.plays.at(-1), 'data:audio/mpeg;base64,QUJD');
});

test('网页版用 GENKI 原声时不载包', () => {
  for (const search of ['', '?voice=genki', '?voice=robot']) {
    assert.deepEqual(loadPage({ html: buildArtifact(APP)['gojuon.html'], search }).appended, [], search);
  }
});

test('网页版的声音包：每种声音一个 audio/voices/<声音>.js，键是 App 里的文件路径，值是文件的 base64', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voices-'));
  try {
    const put = (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
    };
    put('audio/voices/female/3042.mp3', 'abc');
    put('audio/voices/female/304b.mp3', 'de');
    put('audio/voices/child/3042.mp3', 'xyz');
    put('audio/kana/3042.mp3', 'genki'); // GENKI 原声本来就是一个个文件发，不打包
    const packs = voicePacks(dir);
    assert.deepEqual(Object.keys(packs).sort(), ['audio/voices/child.js', 'audio/voices/female.js']);
    const window = {};
    window.window = window;
    vm.runInNewContext(packs['audio/voices/female.js'], window);
    vm.runInNewContext(packs['audio/voices/child.js'], window);
    assert.deepEqual(JSON.parse(JSON.stringify(window.KANA_VOICES)), {
      female: { 'audio/voices/female/3042.mp3': Buffer.from('abc').toString('base64'), 'audio/voices/female/304b.mp3': Buffer.from('de').toString('base64') },
      child: { 'audio/voices/child/3042.mp3': Buffer.from('xyz').toString('base64') },
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
