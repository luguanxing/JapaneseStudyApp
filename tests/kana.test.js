// 五十音数据和随机测试逻辑的单元测试。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const Kana = require('../kana.js');

// 参考表：照 GENKI I 第 20–22 页手抄。罗马字用 GENKI 写法：し shi・ち chi・つ tsu・ふ fu，を 记作 o，ぢ/づ 记作 ji/zu
const BASIC = 'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn';
const BASIC_KATA = 'アa イi ウu エe オo カka キki クku ケke コko サsa シshi スsu セse ソso タta チchi ツtsu テte トto ナna ニni ヌnu ネne ノno ハha ヒhi フfu ヘhe ホho マma ミmi ムmu メme モmo ヤya ユyu ヨyo ラra リri ルru レre ロro ワwa ヲo ンn';
const DAKUTEN = 'がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo';
const YOUON = 'きゃkya きゅkyu きょkyo しゃsha しゅshu しょsho ちゃcha ちゅchu ちょcho にゃnya にゅnyu にょnyo ひゃhya ひゅhyu ひょhyo みゃmya みゅmyu みょmyo りゃrya りゅryu りょryo ぎゃgya ぎゅgyu ぎょgyo じゃja じゅju じょjo びゃbya びゅbyu びょbyo ぴゃpya ぴゅpyu ぴょpyo';

// 'あa いi' → ['あ:a', 'い:i']，排序后比较，和出题顺序无关
const ref = (...tables) => tables.join(' ').split(' ').map(t => t.replace(/^([^a-z]+)([a-z]+)$/, '$1:$2')).sort();
const pairs = pool => pool.map(c => `${c.kana}:${c.romaji}`).sort();

test('平假名清音：46 个，读音和 GENKI 一致', () => {
  assert.deepEqual(pairs(Kana.buildPool({ script: 'hira' })), ref(BASIC));
});

test('勾选浊音：加上 25 个浊音・半浊音', () => {
  assert.deepEqual(pairs(Kana.buildPool({ script: 'hira', dakuten: true })), ref(BASIC, DAKUTEN));
});

test('勾选拗音：加上 33 个拗音', () => {
  assert.deepEqual(pairs(Kana.buildPool({ script: 'hira', youon: true })), ref(BASIC, YOUON));
});

test('片假名：字换成片假名，读音不变', () => {
  assert.deepEqual(pairs(Kana.buildPool({ script: 'kata' })), ref(BASIC_KATA));
  const all = pairs(Kana.buildPool({ script: 'kata', dakuten: true, youon: true }));
  assert.equal(all.length, 104);
  for (const want of ['ヂ:ji', 'ヅ:zu', 'ポ:po', 'キャ:kya', 'ジョ:jo', 'ピュ:pyu']) assert.ok(all.includes(want), want);
});

test('每个字都带着另一种写法（揭晓时显示）', () => {
  const hira = Kana.buildPool({ script: 'hira', youon: true });
  const kata = Kana.buildPool({ script: 'kata', youon: true });
  assert.equal(hira.find(c => c.kana === 'し').pair, 'シ');
  assert.equal(kata.find(c => c.kana === 'シ').pair, 'し');
  assert.equal(hira.find(c => c.kana === 'しょ').pair, 'ショ');
});

test('ぢ・づ・を 标出读音相同的字，跟着当前字体走', () => {
  const hira = Kana.buildPool({ script: 'hira', dakuten: true });
  const kata = Kana.buildPool({ script: 'kata', dakuten: true });
  assert.equal(hira.find(c => c.kana === 'ぢ').same, 'じ');
  assert.equal(hira.find(c => c.kana === 'づ').same, 'ず');
  assert.equal(hira.find(c => c.kana === 'を').same, 'お');
  assert.equal(kata.find(c => c.kana === 'ヲ').same, 'オ');
  assert.equal(hira.find(c => c.kana === 'か').same, undefined);
});

// ---- 随机测试 ----

// 按 GENKI 表的顺序排的 46 个清音，用来确认题目真的被打乱了
const CHART_ORDER = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';

// 做完一整轮：每个字按两下（显示读音、下一个），返回这一轮出现的字
function playRound(quiz) {
  const seen = [];
  const total = quiz.deck.length;
  for (let i = 0; i < total; i++) {
    seen.push(Kana.current(quiz).kana);
    Kana.press(quiz);
    Kana.press(quiz);
  }
  return seen;
}

test('按第一下显示读音、不换字；按第二下换下一个', () => {
  const quiz = Kana.createQuiz(Kana.buildPool({ script: 'hira' }));
  const first = Kana.current(quiz);
  assert.equal(quiz.revealed, false);
  Kana.press(quiz);
  assert.equal(quiz.revealed, true);
  assert.equal(Kana.current(quiz), first);
  Kana.press(quiz);
  assert.equal(quiz.revealed, false);
  assert.notEqual(Kana.current(quiz).kana, first.kana);
});

test('一轮里每个字正好出现一次', () => {
  const quiz = Kana.createQuiz(Kana.buildPool({ script: 'hira', dakuten: true, youon: true }));
  const seen = playRound(quiz);
  assert.equal(seen.length, 104);
  assert.equal(new Set(seen).size, 104);
});

test('顺序是打乱的，每次都不一样', () => {
  const pool = Kana.buildPool({ script: 'hira' });
  const a = playRound(Kana.createQuiz(pool)).join('');
  const b = playRound(Kana.createQuiz(pool)).join('');
  assert.notEqual(a, CHART_ORDER);
  assert.notEqual(a, b);
});

test('一轮做完自动重新打乱，进入第二轮', () => {
  const quiz = Kana.createQuiz(Kana.buildPool({ script: 'hira' }));
  playRound(quiz);
  assert.equal(quiz.round, 2);
  assert.equal(quiz.revealed, false);
  assert.equal(new Set(playRound(quiz)).size, 46);
});

test('新一轮的第一个字不会和上一轮最后一个字相同', () => {
  const twoKana = Kana.buildPool({ script: 'hira' }).slice(0, 2);
  for (let i = 0; i < 200; i++) {
    const quiz = Kana.createQuiz(twoKana);
    const lastOfRound1 = playRound(quiz).at(-1);
    assert.notEqual(Kana.current(quiz).kana, lastOfRound1);
  }
});

test('新一轮可以只出其中几个字；做完再按，又是全部', () => {
  const quiz = Kana.createQuiz(Kana.buildPool({ script: 'hira' }));
  const few = quiz.pool.slice(0, 2);
  for (let i = 0; i < 20; i++) { // 洗牌是随机的，多试几次
    const last = Kana.current(quiz);
    Kana.nextRound(quiz, few);
    assert.deepEqual(quiz.deck.map(c => c.kana).sort(), ['あ', 'い']);
    assert.deepEqual([quiz.index, quiz.revealed, quiz.round], [0, false, i + 2]);
    assert.notEqual(Kana.current(quiz), last, '一上来不是刚看过的那个字');
    quiz.index = 1;
  }
  quiz.revealed = true;
  Kana.press(quiz);
  assert.equal(quiz.deck.length, 46);
});

// ---- 详情：字源、发音、例词 ----

// 字源参考表：照通行的「平仮名・片仮名の字源」表手抄（ン 的来源有争议，这里取「尓」一说）
const HIRA_FROM = 'あ安 い以 う宇 え衣 お於 か加 き幾 く久 け計 こ己 さ左 し之 す寸 せ世 そ曽 た太 ち知 つ川 て天 と止 な奈 に仁 ぬ奴 ね祢 の乃 は波 ひ比 ふ不 へ部 ほ保 ま末 み美 む武 め女 も毛 や也 ゆ由 よ与 ら良 り利 る留 れ礼 ろ呂 わ和 を遠 ん无';
const KATA_FROM = 'ア阿 イ伊 ウ宇 エ江 オ於 カ加 キ幾 ク久 ケ介 コ己 サ散 シ之 ス須 セ世 ソ曽 タ多 チ千 ツ川 テ天 ト止 ナ奈 ニ仁 ヌ奴 ネ祢 ノ乃 ハ八 ヒ比 フ不 ヘ部 ホ保 マ末 ミ三 ム牟 メ女 モ毛 ヤ也 ユ由 ヨ与 ラ良 リ利 ル流 レ礼 ロ呂 ワ和 ヲ乎 ン尓';
const fromTable = table => table.split(' ').map(t => [...t]); // 'あ安' → ['あ', '安']

test('详情：平假名、片假名查到的是同一条', () => {
  const a = Kana.detail('あ');
  assert.equal(a.hira, 'あ');
  assert.equal(a.kata, 'ア');
  assert.equal(a.romaji, 'a');
  assert.deepEqual(Kana.detail('ア'), a);
  assert.equal(Kana.detail('x'), null);
});

test('详情：46 个清音的平假名、片假名都有汉字来源', () => {
  for (const [kana, kanji] of fromTable(HIRA_FROM)) assert.equal(Kana.detail(kana).origin.hira.kanji, kanji, kana);
  for (const [kana, kanji] of fromTable(KATA_FROM)) assert.equal(Kana.detail(kana).origin.kata.kanji, kanji, kana);
});

test('详情：清音的例词里真的含有这个假名（ヲ 没有常用外来语，除外）', () => {
  for (const [kana] of fromTable(HIRA_FROM)) {
    const d = Kana.detail(kana);
    assert.ok(d.words.some(w => w.kana.includes(d.hira)), `${kana} 缺平假名例词`);
    if (kana !== 'を') assert.ok(d.words.some(w => w.kana.includes(d.kata)), `${d.kata} 缺片假名例词`);
  }
});

test('详情：「长得像」里列的字都能点开', () => {
  for (const [kana] of fromTable(HIRA_FROM)) {
    const d = Kana.detail(kana);
    for (const other of [...d.alike.hira, ...d.alike.kata]) assert.ok(Kana.detail(other), `${kana} → ${other}`);
  }
});

test('详情：浊音・半浊音写明是哪个字加了什么点，字源跟原来的字一样', () => {
  const ga = Kana.detail('が');
  assert.equal(ga.base, 'か');
  assert.equal(ga.mark, '゛');
  assert.equal(ga.romaji, 'ga');
  assert.equal(ga.origin.hira.kanji, '加');
  const pa = Kana.detail('パ');
  assert.equal(pa.hira, 'ぱ');
  assert.equal(pa.base, 'は');
  assert.equal(pa.mark, '゜');
});

test('详情：拗音写明由哪两个字组成，没有单独的字源', () => {
  const sho = Kana.detail('ショ');
  assert.equal(sho.hira, 'しょ');
  assert.equal(sho.romaji, 'sho');
  assert.deepEqual(sho.parts, ['し', 'ょ']);
  assert.equal(sho.origin, null);
});

test('详情：表里 104 个字都有发音说明', () => {
  for (const c of Kana.buildPool({ script: 'hira', dakuten: true, youon: true })) {
    const d = Kana.detail(c.kana);
    assert.ok(d && d.sound, c.kana);
  }
});

// ---- 表最后的几块：外来音（只有片假名）、促音、长音（一格一个词） ----
const block = (script, id, lang = 'zh', layout = 'default') => Kana.chart(script, lang, layout).find(sec => sec.id === id);
const cellsOf = sec => sec.rows.flat().filter(Boolean);
const shown = sec => sec.rows.map(row => row.map(c => (c ? `${c.kana} ${c.romaji}` : '-')));

test('外来音：片假名 14 个，按辅音分组四个一排；平假名的表里没有这一块', () => {
  const foreign = block('kata', 'foreign');
  assert.equal(foreign.cols, 4);
  assert.deepEqual(shown(foreign), [
    ['ファ fa', 'フィ fi', 'フェ fe', 'フォ fo'],
    ['ウィ wi', 'ウェ we', 'ウォ wo', '-'],
    ['シェ she', 'ジェ je', 'チェ che', '-'],
    ['ティ ti', 'ディ di', 'デュ dyu', 'ヴ vu'],
  ]);
  assert.ok(cellsOf(foreign).every(c => c.pair === '' && c.kataOnly === true));
  assert.equal(block('hira', 'foreign'), undefined);
  assert.deepEqual(shown(block('all', 'foreign')), shown(foreign)); // 「全部」里也只有片假名
});

test('促音：平假名 3 对、片假名 1 对，两个一排（左边普通，右边带 っ），多出来的音加粗', () => {
  const hira = block('hira', 'sokuon');
  assert.equal(hira.cols, 2);
  assert.equal(hira.title, '促音');
  assert.equal(block('kata', 'sokuon', 'en').title, 'Double consonants');
  assert.deepEqual(hira.rows.map(row => row.map(c => c.kana)), [['きて', 'きって'], ['おと', 'おっと'], ['かこ', 'かっこ']]);
  const kitte = hira.rows[0][1];
  assert.deepEqual([kitte.romaji, kitte.romajiHtml, kitte.meaning, kitte.word, kitte.pair], ['kitte', 'ki<b>tt</b>e', '邮票', true, '']);
  assert.equal(hira.rows[0][0].romajiHtml, 'kite'); // 普通的那个没有加粗
  assert.equal(block('hira', 'sokuon', 'en').rows[0][1].meaning, 'stamp');
  const kata = block('kata', 'sokuon');
  assert.deepEqual(kata.rows.map(row => row.map(c => `${c.kana} ${c.romaji}`)), [['バグ bagu', 'バッグ baggu']]);
  assert.equal(kata.rows[0][1].romajiHtml, 'ba<b>gg</b>u');
  assert.deepEqual(block('all', 'sokuon').rows.map(row => row[0].kana), ['きて', 'おと', 'かこ', 'バグ']);
});

test('长音：平假名 5 对、片假名 2 对，两个一排，多出来的音加粗', () => {
  const hira = block('hira', 'choon');
  assert.equal(hira.cols, 2);
  assert.equal(hira.title, '长音');
  assert.equal(block('kata', 'choon', 'en').title, 'Long vowels');
  assert.deepEqual(hira.rows.map(row => row.map(c => c.kana)), [
    ['いえ', 'いいえ'], ['ゆき', 'ゆうき'], ['とり', 'とおり'], ['ここ', 'こうこう'], ['おかあさん', 'とけい'],
  ]);
  assert.equal(hira.rows[0][1].romajiHtml, '<b>ii</b>e');
  assert.equal(hira.rows[3][1].romajiHtml, 'k<b>oo</b>k<b>oo</b>');
  assert.equal(hira.rows[4][1].romaji, 'tokee'); // えい 读 ee
  const kata = block('kata', 'choon');
  assert.deepEqual(kata.rows.map(row => row.map(c => `${c.kana} ${c.romaji}`)), [['ビル biru', 'ビール biiru'], ['コーヒー koohii', 'メール meeru']]);
  assert.equal(kata.rows[1][1].romajiHtml, 'm<b>ee</b>ru');
  assert.equal(block('kata', 'choon', 'en').rows[1][1].meaning, 'email');
  assert.deepEqual(block('all', 'choon').rows.map(row => row[0].kana), ['いえ', 'ゆき', 'とり', 'ここ', 'おかあさん', 'ビル', 'コーヒー']);
});

test('两种排法：新的几块都接在最后，内容一样', () => {
  for (const script of ['hira', 'kata', 'all']) {
    const ids = script === 'hira' ? ['sokuon', 'choon'] : ['foreign', 'sokuon', 'choon'];
    const def = Kana.chart(script);
    const paired = Kana.chart(script, 'zh', 'paired');
    assert.deepEqual(def.slice(-ids.length).map(sec => sec.id), ids, script);
    assert.deepEqual(paired.slice(-ids.length), def.slice(-ids.length), script);
  }
});

test('出题范围：加外来音只加片假名，加促音、加长音按平假名 / 片假名加词', () => {
  const size = opts => Kana.buildPool(opts).length;
  assert.equal(size({ script: 'hira', foreign: true }), 46);
  assert.equal(size({ script: 'kata', foreign: true }), 60);
  assert.equal(size({ script: 'hira', sokuon: true }), 52);
  assert.equal(size({ script: 'hira', choon: true }), 56);
  assert.equal(size({ script: 'kata', sokuon: true }), 48);
  assert.equal(size({ script: 'kata', choon: true }), 50);
  assert.equal(size({ script: 'all', foreign: true, sokuon: true, choon: true }), 128);
  assert.equal(size({ script: 'kata', length: true }), 46); // 以前「促音・长音」合在一起的选项不再认
  assert.ok(Kana.buildPool({ script: 'kata', foreign: true }).some(c => c.kana === 'ヴ'));
  assert.ok(Kana.buildPool({ script: 'kata', sokuon: true }).some(c => c.kana === 'バッグ'));
  assert.ok(Kana.buildPool({ script: 'kata', choon: true }).some(c => c.kana === 'メール'));
  assert.ok(!Kana.buildPool({ script: 'kata', choon: true }).some(c => c.kana === 'バッグ'));
});

test('详情：外来音有拼法、发音提示和一个例词；词没有详情', () => {
  const fa = Kana.detail('ファ');
  assert.equal(fa.kataOnly, true);
  assert.equal(fa.kata, 'ファ');
  assert.equal(fa.romaji, 'fa');
  assert.equal(fa.group, 'foreign');
  assert.deepEqual(fa.parts, ['フ', 'ァ']);
  assert.match(fa.sound, /fa/);
  assert.deepEqual(fa.words.map(w => w.kana), ['ファン']);
  assert.equal(fa.origin, null);
  assert.deepEqual(Kana.detail('ふぁ'), fa); // 平假名写法也认
  assert.match(Kana.detail('ヴ', 'zh').sound, /ブ/);
  assert.match(Kana.detail('ティ', 'en').sound, /chi/);
  assert.equal(Kana.detail('きって'), null);
  assert.equal(Kana.detail('コーヒー'), null);
  assert.equal(Kana.detail('バッグ'), null);
  assert.equal(Kana.detail('メール'), null);
});

test('外来音 ファ・フィ・フェ・フォ 的提示和 ふ 一致：辅音就是 ふ 的（双唇轻轻吹气），不教上齿碰下唇', () => {
  for (const kana of ['ファ', 'フィ', 'フェ', 'フォ']) {
    const zh = Kana.detail(kana, 'zh').sound;
    const en = Kana.detail(kana, 'en').sound;
    assert.match(zh, /ふ/, zh);
    assert.doesNotMatch(zh, /上齿/, zh);
    assert.match(en, /ふ/, en);
    assert.doesNotMatch(en, /top teeth|teeth on/, en);
  }
});

test('ん 的发音提示：在 k、g 前读 ng（りんご）', () => {
  for (const lang of ['zh', 'en']) {
    const { sound } = Kana.detail('ん', lang);
    assert.match(sound, /ng/, lang);
    assert.match(sound, /りんご/, lang);
  }
});

// ---- 读音音频 ----
const fs = require('node:fs');
const path = require('node:path');

test('音频文件名：按平假名的 Unicode 编码命名，片假名用同一个文件', () => {
  assert.equal(Kana.audioFile('あ'), 'audio/kana/3042.mp3');
  assert.equal(Kana.audioFile('ア'), 'audio/kana/3042.mp3');
  assert.equal(Kana.audioFile('きゃ'), 'audio/kana/304d-3083.mp3');
  assert.equal(Kana.audioFile('アイス', 'word'), 'audio/word/30a2-30a4-30b9.mp3');
});

test('音频文件名：读音相同的 を・ぢ・づ 直接用 お・じ・ず 的音频', () => {
  assert.equal(Kana.audioFile('を'), Kana.audioFile('お'));
  assert.equal(Kana.audioFile('ぢ'), Kana.audioFile('じ'));
  assert.equal(Kana.audioFile('ヅ'), Kana.audioFile('ず'));
});

test('设置里能选的 AI 声音：温和女声、标准男声、老年男声、动漫女声、小孩', () => {
  assert.deepEqual(Kana.VOICES, ['female', 'male', 'elder', 'anime', 'child']);
});

test('AI 声音的音频放在 audio/voices/<声音>/，文件名和 GENKI 原声一样（を・ぢ・づ 也共用）', () => {
  assert.equal(Kana.audioFile('あ', 'kana', 'female'), 'audio/voices/female/3042.mp3');
  assert.equal(Kana.audioFile('キャ', 'kana', 'child'), 'audio/voices/child/304d-3083.mp3');
  assert.equal(Kana.audioFile('を', 'kana', 'elder'), Kana.audioFile('お', 'kana', 'elder'));
  assert.equal(Kana.audioFile('ヅ', 'kana', 'anime'), 'audio/voices/anime/305a.mp3');
});

test('声音是 genki、没写或不认识：还是 GENKI 原声；例词不分声音', () => {
  assert.equal(Kana.audioFile('あ', 'kana', 'genki'), 'audio/kana/3042.mp3');
  assert.equal(Kana.audioFile('あ', 'kana', 'robot'), 'audio/kana/3042.mp3');
  assert.equal(Kana.audioFile('アイス', 'word', 'female'), 'audio/word/30a2-30a4-30b9.mp3');
});

test('没有 GENKI 原声的（ヴ 和促音、长音的词）用温和女声的录音；外来音其余 13 个用 GENKI 原声；选了 AI 声音就都用它', () => {
  assert.equal(Kana.audioFile('ヴ'), 'audio/voices/female/3094.mp3');
  assert.equal(Kana.audioFile('きって'), 'audio/voices/female/304d-3063-3066.mp3');
  assert.equal(Kana.audioFile('コーヒー'), 'audio/voices/female/3053-30fc-3072-30fc.mp3');
  assert.equal(Kana.audioFile('メール'), 'audio/voices/female/3081-30fc-308b.mp3');
  assert.equal(Kana.audioFile('ファ'), 'audio/kana/3075-3041.mp3');
  assert.equal(Kana.audioFile('ファ', 'kana', 'male'), 'audio/voices/male/3075-3041.mp3');
  assert.equal(Kana.audioFile('きって', 'kana', 'child'), 'audio/voices/child/304d-3063-3066.mp3');
  assert.equal(Kana.audioFile('あ'), 'audio/kana/3042.mp3'); // 原来的不变
});

test('要生成的音频清单：101 个假名 + 14 个外来音 + 22 个词（促音 8、长音 14），再加每个例词；文件名不重复；有 GENKI 原声的 114 个', () => {
  const list = Kana.audioList();
  const kana = list.filter(a => a.kind === 'kana');
  const byGroup = Object.fromEntries(['basic', 'dakuten', 'youon', 'foreign', 'sokuon', 'choon'].map(g => [g, kana.filter(a => a.group === g).length]));
  assert.deepEqual(byGroup, { basic: 45, dakuten: 23, youon: 33, foreign: 14, sokuon: 8, choon: 14 }); // を・ぢ・づ 和 お・じ・ず 共用
  assert.equal(kana.length, 137);
  assert.equal(kana.filter(a => a.genki).length, 114);
  assert.deepEqual(kana.filter(a => !a.genki).map(a => a.text).slice(0, 3), ['ヴ', 'きて', 'きって']);
  assert.equal(kana.find(a => a.text === 'ファ').file, 'audio/kana/3075-3041.mp3'); // 外来音按片假名念
  assert.equal(new Set(list.map(a => a.file)).size, list.length);
  const words = new Set(list.filter(a => a.kind === 'word').map(a => a.text));
  const detailed = [...Kana.buildPool({ script: 'hira' }), ...Kana.buildPool({ script: 'kata', foreign: true }).filter(c => c.kataOnly)];
  for (const c of detailed) {
    for (const w of Kana.detail(c.kana).words) assert.ok(words.has(w.kana), `缺例词 ${w.kana}`);
  }
});

const missingAudio = kind => Kana.audioList()
  .filter(a => a.kind === kind && !fs.existsSync(path.join(__dirname, '..', a.file)))
  .map(a => a.text);

test('GENKI 原声：有原声的 114 个假名的音频都在（缺了就运行 tools/slice_genki.py）', () => {
  const genki = Kana.audioList().filter(a => a.kind === 'kana' && a.genki);
  assert.equal(genki.length, 114);
  assert.deepEqual(genki.filter(a => !fs.existsSync(path.join(__dirname, '..', a.file))).map(a => a.text), []);
});

// 每种 AI 声音缺哪些：keep 挑出要查的条目
const BASE_GROUPS = new Set(['basic', 'dakuten', 'youon']);
function missingInVoice(voice, keep) {
  const items = Kana.audioList().filter(a => a.kind === 'kana' && keep(a));
  return { count: items.length, missing: items.map(a => a.text).filter(t => !fs.existsSync(path.join(__dirname, '..', Kana.audioFile(t, 'kana', voice)))) };
}

test('每种 AI 声音里 101 个基本假名的音频都在（缺了就运行 tools/make_voices.py）', () => {
  for (const voice of Kana.VOICES) {
    const { count, missing } = missingInVoice(voice, a => BASE_GROUPS.has(a.group));
    assert.equal(count, 101, voice);
    assert.deepEqual(missing, [], voice);
  }
});

test('每种 AI 声音里外来音、促音和长音的词的音频都在', { todo: '等用户看过界面后用 tools/make_voices.py 录' }, () => {
  for (const voice of Kana.VOICES) {
    const { count, missing } = missingInVoice(voice, a => !BASE_GROUPS.has(a.group));
    assert.equal(count, 36, voice);
    assert.deepEqual(missing, [], voice);
  }
});

test('例词的音频都在（缺了就运行 tools/make_audio.py）', { todo: '等 Gemini 语音额度恢复后生成；在那之前例词用系统语音' }, () => {
  assert.deepEqual(missingAudio('word'), []);
});
