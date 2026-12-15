/* 五十音数据 + 随机测试逻辑 + 五十音页上的文字。说明和文字都有中文、英文两套：
 * 首页右上角切到 English 时，五十音页（gojuon.html）的网址带 lang=en，用英文。
 * 浏览器里是全局变量 Kana；Node 里 require('./kana.js')（测试用）。 */
(function (root) {
  'use strict';

  // 照 GENKI I 第 20–22 页的五十音表。'-' 是表里的空格。
  // 罗马字用 GENKI 写法：し shi・ち chi・つ tsu・ふ fu，を 记作 o，ぢ/づ 记作 ji/zu。
  const SECTIONS = [
    {
      id: 'basic', title: '清音', cols: 5, rows: [
        'あ a|い i|う u|え e|お o',
        'か ka|き ki|く ku|け ke|こ ko',
        'さ sa|し shi|す su|せ se|そ so',
        'た ta|ち chi|つ tsu|て te|と to',
        'な na|に ni|ぬ nu|ね ne|の no',
        'は ha|ひ hi|ふ fu|へ he|ほ ho',
        'ま ma|み mi|む mu|め me|も mo',
        'や ya|-|ゆ yu|-|よ yo',
        'ら ra|り ri|る ru|れ re|ろ ro',
        'わ wa|-|-|-|を o',
        'ん n|-|-|-|-',
      ],
    },
    {
      id: 'dakuten', title: '浊音・半浊音', cols: 5, rows: [
        'が ga|ぎ gi|ぐ gu|げ ge|ご go',
        'ざ za|じ ji|ず zu|ぜ ze|ぞ zo',
        'だ da|ぢ ji|づ zu|で de|ど do',
        'ば ba|び bi|ぶ bu|べ be|ぼ bo',
        'ぱ pa|ぴ pi|ぷ pu|ぺ pe|ぽ po',
      ],
    },
    {
      id: 'youon', title: '拗音', cols: 3, rows: [
        'きゃ kya|きゅ kyu|きょ kyo',
        'しゃ sha|しゅ shu|しょ sho',
        'ちゃ cha|ちゅ chu|ちょ cho',
        'にゃ nya|にゅ nyu|にょ nyo',
        'ひゃ hya|ひゅ hyu|ひょ hyo',
        'みゃ mya|みゅ myu|みょ myo',
        'りゃ rya|りゅ ryu|りょ ryo',
        'ぎゃ gya|ぎゅ gyu|ぎょ gyo',
        'じゃ ja|じゅ ju|じょ jo',
        'びゃ bya|びゅ byu|びょ byo',
        'ぴゃ pya|ぴゅ pyu|ぴょ pyo',
      ],
    },
  ];

  const SECTION_EN = { basic: 'Basic', dakuten: 'With diacritics', youon: 'Contracted sounds' }; // 三部分的英文标题

  // 三部分标题右边 ⓘ 点开的说明（中文 / 英文）。例子写平假名，切到片假名时整段换成片假名
  const SECTION_ABOUT = {
    basic: {
      zh: '最基本的 46 个假名，不带两点（゛）也不带小圈（゜）。一个假名读一拍。',
      en: 'The 46 basic kana, with no two dots (゛) or small circle (゜). Each kana is one beat.',
    },
    dakuten: {
      zh: '清音右上角加两点「゛」是浊音，辅音变浊：か→が（k→g）、さ→ざ（s→z）、た→だ（t→d）、は→ば（h→b）。'
        + '加小圈「゜」是半浊音，只有 は 行有：は→ぱ（h→p）。一共 25 个。'
        + 'じ 和 ぢ 读音一样（ji），ず 和 づ 也一样（zu），表里各用一种颜色标出来。',
      en: 'Two dots ゛ (dakuten) at the top right make the consonant voiced: か→が (k→g), さ→ざ (s→z), た→だ (t→d), は→ば (h→b). '
        + 'A small circle ゜ (handakuten) goes only on the は row: は→ぱ (h→p). 25 in all. '
        + 'じ and ぢ sound the same (ji), and so do ず and づ (zu); each pair has its own color in the chart.',
    },
    youon: {
      zh: 'い 段的假名（き、し、ち、に、ひ、み、り、ぎ、じ、び、ぴ）后面跟一个小写的 ゃ・ゅ・ょ，两个字合起来读一拍：き＋ゃ→きゃ（kya）。'
        + 'ゃ・ゅ・ょ 要写小，写成大字 きや 就是两拍（ki-ya）。11 × 3，一共 33 个。',
      en: 'An i-column kana (き, し, ち, に, ひ, み, り, ぎ, じ, び, ぴ) plus a small ゃ, ゅ or ょ, read together as one beat: き + ゃ → きゃ (kya). '
        + 'Keep ゃ, ゅ, ょ small: full-size きや is two beats (ki-ya). 11 × 3 = 33 in all.',
    },
  };

  // ---- 表最后的三块 ----
  // 外来音：外语里有、日语原来没有的音，只有片假名。和别的字一样用平假名做键（INDEX、音频文件名都按平假名），表上显示片假名
  const FOREIGN = {
    id: 'foreign', title: { zh: '外来音', en: 'Foreign sounds' }, cols: 4, rows: [
      'ふぁ fa|ふぃ fi|ふぇ fe|ふぉ fo',
      'うぃ wi|うぇ we|うぉ wo|-',
      'しぇ she|じぇ je|ちぇ che|-',
      'てぃ ti|でぃ di|でゅ dyu|ゔ vu',
    ],
    about: {
      zh: '外语里有、日语原来没有的音：片假名加一个小写的 ァ・ィ・ゥ・ェ・ォ（デュ 用小写的 ュ）拼成，两个字合起来读一拍：フ＋ァ→ファ（fa）。'
        + 'v 的音有时写成 ヴ，不过一般读得和 ブ 一样，也常直接写成 バ 行（ヴァイオリン＝バイオリン）。一共 14 个。',
      en: 'Sounds Japanese did not have, used for foreign words: a katakana plus a small ァ, ィ, ゥ, ェ or ォ (a small ュ in デュ), '
        + 'read together as one beat: フ + ァ → ファ (fa). The v sound is sometimes written ヴ, but it is usually said like ブ, '
        + 'and the バ row is often used instead (ヴァイオリン = バイオリン, violin). 14 in all.',
    },
  };
  // 外来音的详情：s = 发音提示（中文），se = 英文；w = 例词「片假名/英文原词/中文意思」
  const FOREIGN_INFO = {
    'ふぁ': { s: 'フ＋小写的 ァ，合起来读一拍 fa。辅音就是 ふ 的：双唇靠近、轻轻吹气，牙齿不碰嘴唇，听起来接近英语 fan 的 f。不要读成 fu-a 两拍。', se: 'フ + a small ァ, one beat: fa. The consonant is the one in ふ: lips close together, a soft puff of air, teeth not touching the lip. It sounds close to the f in "fan". Not two beats, fu-a.', w: 'ファン/fan/粉丝' },
    'ふぃ': { s: 'フ＋小写的 ィ，读一拍 fi。辅音是 ふ 的（双唇吹气），听起来接近英语 film 的 fi。不要读成 fu-i 两拍。', se: 'フ + a small ィ, one beat: fi, with the lip-only f of ふ; close to "film". Not fu-i.', w: 'フィルム/film/胶卷' },
    'ふぇ': { s: 'フ＋小写的 ェ，读一拍 fe。辅音是 ふ 的（双唇吹气），听起来接近英语 ferry 的 fe。', se: 'フ + a small ェ, one beat: fe, with the lip-only f of ふ; close to "ferry".', w: 'フェリー/ferry/渡轮' },
    'ふぉ': { s: 'フ＋小写的 ォ，读一拍 fo。辅音是 ふ 的（双唇吹气），听起来接近英语 phone 的 pho。', se: 'フ + a small ォ, one beat: fo, with the lip-only f of ふ; close to "phone".', w: 'スマートフォン/smartphone/智能手机' },
    'うぃ': { s: 'ウ＋小写的 ィ，读一拍 wi，像英语 wink 的 wi。', se: 'ウ + a small ィ, one beat: wi, as in "wink".', w: 'ウィンク/wink/眨眼' },
    'うぇ': { s: 'ウ＋小写的 ェ，读一拍 we，像英语 web 的 we。', se: 'ウ + a small ェ, one beat: we, as in "web".', w: 'ウェブ/web/网络' },
    'うぉ': { s: 'ウ＋小写的 ォ，读一拍 wo，像英语 walk 的 wa，嘴唇要圆。', se: 'ウ + a small ォ, one beat: wo, as in "walk".', w: 'ウォッチ/watch/手表' },
    'しぇ': { s: 'シ＋小写的 ェ，读一拍 she，像英语 shed 的 she。', se: 'シ + a small ェ, one beat: she, as in "shed".', w: 'シェア/share/分享' },
    'じぇ': { s: 'ジ＋小写的 ェ，读一拍 je，像英语 jet 的 je。', se: 'ジ + a small ェ, one beat: je, as in "jet".', w: 'ジェット/jet/喷气式飞机' },
    'ちぇ': { s: 'チ＋小写的 ェ，读一拍 che，像英语 check 的 che。', se: 'チ + a small ェ, one beat: che, as in "check".', w: 'チェス/chess/国际象棋' },
    'てぃ': { s: 'テ＋小写的 ィ，读一拍 ti，像英语 tea 的 ti。注意不是 チ（chi）。', se: 'テ + a small ィ, one beat: ti, as in "tea", not チ (chi).', w: 'ティッシュ/tissue/纸巾' },
    'でぃ': { s: 'デ＋小写的 ィ，读一拍 di，像英语 dinner 的 di。注意不是 ジ（ji）。', se: 'デ + a small ィ, one beat: di, as in "dinner", not ジ (ji).', w: 'ディナー/dinner/晚餐' },
    'でゅ': { s: 'デ＋小写的 ュ，读一拍 dyu，像英语 duet 的 du。', se: 'デ + a small ュ, one beat: dyu, as in "duet".', w: 'デュオ/duo/二人组合' },
    'ゔ': { s: 'ウ 加两点，罗马字写 vu，用来写外语里的 v。不过多数日本人读得和 ブ（bu）一样，所以 ヴァイオリン 也写作 バイオリン。', se: 'ウ with two dots, romanized vu, for the v in foreign words. Most Japanese speakers say it just like ブ (bu), so ヴァイオリン is also written バイオリン.', w: 'ヴァイオリン/violin/小提琴' },
  };
  // 促音、长音：各一块，一格一个词，两个一排（左边普通，右边带 っ 或长音），平假名、片假名各一份。
  // 「词 罗马字 中文意思/英文意思」，罗马字里 ** 包着的是多出来的音（页面上加粗）。例词是自己挑的常用词。
  // 说明按平假名、片假名分开写（片假名的长音用 ー，不能把平假名的说明直接换成片假名）；「全部」两段都显示
  const WORD_BLOCKS = {
    sokuon: {
      title: { zh: '促音', en: 'Double consonants' },
      hira: [
        ['きて kite 来/come', 'きって ki**tt**e 邮票/stamp'],
        ['おと oto 声音/sound', 'おっと o**tt**o 丈夫/husband'],
        ['かこ kako 过去/the past', 'かっこ ka**kk**o 括号/brackets'],
      ],
      kata: [
        ['バグ bagu 程序错误/software bug', 'バッグ ba**gg**u 包/bag'],
      ],
      about: {
        hira: {
          zh: 'っ（小写的 つ）是促音：停一拍，再发后面的辅音，罗马字把辅音写两遍，如 きって（kitte）。'
            + '两个 n 连在一起写成 ん 加 な 行，不用 っ（こんな konna）。',
          en: 'っ (a small つ) doubles the next consonant: pause for one beat, then say it. Romaji writes the consonant twice: きって (kitte). '
            + 'A double n is written ん plus a kana from the な row, not with っ (こんな, konna).',
        },
        kata: {
          zh: 'ッ（小写的 ツ）是促音：停一拍，再发后面的辅音，如 バッグ（baggu）。',
          en: 'ッ (a small ツ) doubles the next consonant: pause for one beat, then say it: バッグ (baggu).',
        },
      },
    },
    choon: {
      title: { zh: '长音', en: 'Long vowels' },
      hira: [
        ['いえ ie 家/house', 'いいえ **ii**e 不（是）/no'],
        ['ゆき yuki 雪/snow', 'ゆうき y**uu**ki 勇气/courage'],
        ['とり tori 鸟/bird', 'とおり t**oo**ri 大街/street'],
        ['ここ koko 这里/here', 'こうこう k**oo**k**oo** 高中/high school'],
        ['おかあさん ok**aa**san 妈妈/mother', 'とけい tok**ee** 钟表/clock'],
      ],
      kata: [
        ['ビル biru 楼/building', 'ビール b**ii**ru 啤酒/beer'],
        ['コーヒー k**oo**h**ii** 咖啡/coffee', 'メール m**ee**ru 邮件/email'],
      ],
      about: {
        hira: {
          zh: '同一个元音写两次是长音，要拖成两拍，如 おかあさん（okaasan）。'
            + '长的 ee 一般写成 えい（とけい tokee），少数写成 ええ；长的 oo 一般写成 おう（こうこう kookoo），少数写成 おお（とおり）。',
          en: 'The same vowel written twice is a long vowel, held for two beats: おかあさん (okaasan). '
            + 'A long ee is usually written えい (とけい, tokee), sometimes ええ; a long oo is usually written おう (こうこう, kookoo), sometimes おお (とおり).',
        },
        kata: {
          zh: '片假名的长音不重复写元音，用一条横线「ー」表示，拖成两拍，如 ビール（biiru）、コーヒー（koohii）。'
            + '长的 ee 也一样用 ー，如 メール（meeru）。',
          en: 'Katakana marks a long vowel with a dash, ー, instead of a second vowel: ビール (biiru), コーヒー (koohii). '
            + 'A long ee takes ー too: メール (meeru).',
        },
      },
    },
  };

  // 容易搞混的几个字：same = 读音相同的字，ime = 用输入法打字时要敲的字母，tip = 提醒（中文 / 英文）
  const NOTES = {
    'を': { same: 'お', ime: 'wo', tip: { zh: '只用作助词', en: 'Particle only' } },
    'ぢ': { same: 'じ', ime: 'di', tip: { zh: '很少用', en: 'Rarely used' } },
    'づ': { same: 'ず', ime: 'du', tip: { zh: '很少用', en: 'Rarely used' } },
  };

  // 读音相同的两组：じ・ぢ 都读 ji，ず・づ 都读 zu。五十音表上每组一种特殊颜色（twin = 'ji' / 'zu'），两种排法都有
  const TWINS = { 'じ': 'ji', 'ぢ': 'ji', 'ず': 'zu', 'づ': 'zu' };

  // 平假名 → 片假名：两套字在 Unicode 里正好差 0x60
  function toKatakana(text) {
    return text.replace(/[ぁ-ゖ]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60));
  }

  function makeCell(token, script, en) {
    if (token === '-') return null;
    const [hira, romaji] = token.split(' ');
    const kata = toKatakana(hira);
    const toScript = text => (script === 'kata' ? toKatakana(text) : text);
    const cell = { kana: toScript(hira), romaji, pair: script === 'kata' ? hira : kata };
    const note = NOTES[hira];
    if (note) Object.assign(cell, { same: toScript(note.same), ime: note.ime, tip: en ? note.tip.en : note.tip.zh });
    if (TWINS[hira]) cell.twin = TWINS[hira];
    return cell;
  }

  // 「清浊对照」排法：每排清音下面紧跟它的浊音、半浊音（か 下面 が，は 下面 ば、ぱ）；拗音也一样（きゃ 下面 ぎゃ）。
  // 清音和浊音・半浊音合成一块（id 'paired'），拗音还是自己一块。
  // 有浊音的一组（清音那排 + 它的浊音、半浊音）同一种底色 tint：每组一种（1～7，两块接着数，不重复）；没有浊音的排（あ、な……）不上色（0）
  const PAIRED_TITLE = { zh: '清音・浊音・半浊音', en: 'Basic + diacritics' };
  const plainOf = kana => kana.normalize('NFD')[0];                     // が → か，ぱ → は，ぎゃ → き
  const isVoiced = kana => kana.normalize('NFD').length > kana.length; // 带 ゛ 或 ゜
  const rowHead = row => row.split('|')[0].split(' ')[0];              // 一排的第一个字（平假名）
  function pairRows(plainRows, voicedRows, next) {
    const rows = [], tints = [];
    for (const row of plainRows) {
      const voiced = voicedRows.filter(v => plainOf(rowHead(v)) === rowHead(row)[0]);
      const tint = voiced.length ? next.tint++ : 0;
      for (const r of [row, ...voiced]) { rows.push(r); tints.push(tint); }
    }
    return { rows, tints };
  }
  function pairedSections() {
    const [basic, dakuten, youon] = SECTIONS;
    const plainYouon = youon.rows.filter(row => !isVoiced(rowHead(row)));
    const voicedYouon = youon.rows.filter(row => isVoiced(rowHead(row)));
    const next = { tint: 1 }; // 下一组用第几种颜色
    return [
      { id: 'paired', cols: basic.cols, ...pairRows(basic.rows, dakuten.rows, next) },
      { ...youon, ...pairRows(plainYouon, voicedYouon, next) },
    ];
  }

  // 五十音表：[{ id, title, about, cols, rows: [[cell | null, ...], ...] }]；lang 是 'en' 时标题、说明和提醒用英文；
  // layout 是 'paired' 时按「清浊对照」排，有底色的格子带 tint（第几种颜色，1～7）；
  // 读音相同的 じ・ぢ、ず・づ 两种排法都带 twin（'ji' / 'zu'，同音的特殊颜色）。
  // script 是 'all'（全部）时格子跟平假名一样，pair 是片假名，页面上两个并排显示
  function chart(script = 'hira', lang = 'zh', layout = 'default') {
    const en = lang === 'en';
    const toScript = text => (script === 'kata' ? toKatakana(text) : text);
    const titleOf = id => (en ? SECTION_EN[id] : SECTIONS.find(sec => sec.id === id).title);
    const aboutOf = id => SECTION_ABOUT[id][en ? 'en' : 'zh'];
    const kanaBlocks = (layout === 'paired' ? pairedSections() : SECTIONS).map(sec => {
      const paired = sec.id === 'paired'; // 合成的那块：ⓘ 里清音、浊音・半浊音的说明各占一行
      return {
        id: sec.id, cols: sec.cols,
        title: paired ? PAIRED_TITLE[en ? 'en' : 'zh'] : titleOf(sec.id),
        about: toScript(paired
          ? ['basic', 'dakuten'].map(id => `${titleOf(id)}${en ? ': ' : '：'}${aboutOf(id)}`).join('\n')
          : aboutOf(sec.id)),
        rows: sec.rows.map((row, i) => row.split('|').map(token => {
          const cell = makeCell(token, script, en);
          if (cell && sec.tints && sec.tints[i]) cell.tint = sec.tints[i];
          return cell;
        })),
      };
    });
    // 后面接上：外来音（只有片假名，平假名的表里没有）、促音、长音（两种排法都一样）
    return [
      ...kanaBlocks, ...(script === 'hira' ? [] : [foreignBlock(en)]),
      ...Object.keys(WORD_BLOCKS).map(id => wordBlock(id, script, en)),
    ];
  }

  function foreignBlock(en) {
    const lang = en ? 'en' : 'zh';
    return {
      id: 'foreign', cols: FOREIGN.cols, title: FOREIGN.title[lang], about: FOREIGN.about[lang],
      rows: FOREIGN.rows.map(row => row.split('|').map(token => {
        const cell = makeCell(token, 'kata', en);
        return cell && Object.assign(cell, { pair: '', kataOnly: true }); // 没有平假名写法
      })),
    };
  }

  // 一个词格：{ kana: 词, romaji: 罗马字, romajiHtml: 多出来的音包在 <b> 里, meaning, word: true }
  function wordCell(token, en) {
    const [kana, marked, ...rest] = token.split(' ');
    const [zh, english] = rest.join(' ').split('/');
    return {
      kana, romaji: marked.replace(/\*\*/g, ''), romajiHtml: marked.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'),
      meaning: en ? english : zh, pair: '', word: true,
    };
  }

  // 促音或长音那一块（id 是 'sokuon' / 'choon'）；script 是 'all' 时平假名的词在前、片假名的在后
  function wordBlock(id, script, en) {
    const lang = en ? 'en' : 'zh';
    const words = WORD_BLOCKS[id];
    const scripts = script === 'all' ? ['hira', 'kata'] : [script];
    return {
      id, cols: 2, title: words.title[lang],
      about: scripts.map(s => words.about[s][lang]).join('\n'),
      rows: scripts.flatMap(s => words[s].map(row => row.map(token => wordCell(token, en)))),
    };
  }

  // 出题范围：清音总是有，浊音、拗音、外来音（只有片假名）、促音的词、长音的词可选；script 是 'all'（全部）时平假名、片假名的题都出
  function buildPool({ script = 'hira', dakuten = false, youon = false, foreign = false, sokuon = false, choon = false, lang = 'zh' } = {}) {
    if (script === 'all') return ['hira', 'kata'].flatMap(s => buildPool({ script: s, dakuten, youon, foreign, sokuon, choon, lang }));
    const wanted = { basic: true, dakuten, youon, foreign, sokuon, choon };
    return chart(script, lang)
      .filter(sec => wanted[sec.id])
      .flatMap(sec => sec.rows.flat().filter(Boolean));
  }

  // 洗牌（Fisher–Yates），返回新数组，不改原数组
  function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // 随机测试：整副牌打乱，一轮里每个字出现一次；revealed = 是否已显示读音
  function createQuiz(pool) {
    return { pool, deck: shuffle(pool), index: 0, revealed: false, round: 1 };
  }

  function current(quiz) {
    return quiz.deck[quiz.index];
  }

  // 按钮：没显示读音 → 显示；已显示 → 下一个；最后一个之后 → 重新打乱开始新一轮
  function press(quiz) {
    if (!quiz.revealed) {
      quiz.revealed = true;
      return quiz;
    }
    if (quiz.index === quiz.deck.length - 1) return nextRound(quiz);
    quiz.revealed = false;
    quiz.index++;
    return quiz;
  }

  // 重新打乱，开始新一轮。cards：这一轮出哪些字，不写就是全部（「过标记内容」只出标记过的）
  function nextRound(quiz, cards = quiz.pool) {
    const last = current(quiz);
    quiz.deck = shuffle(cards);
    // 别让新一轮一上来就是刚看过的那个字
    if (quiz.deck.length > 1 && quiz.deck[0] === last) {
      [quiz.deck[0], quiz.deck[1]] = [quiz.deck[1], quiz.deck[0]];
    }
    quiz.index = 0;
    quiz.revealed = false;
    quiz.round++;
    return quiz;
  }

  // ---- 详情：字源、发音、长得像的字、例词 ----

  // 清音的说明。字段：
  //   h  平假名来自的汉字（平假名都是整个汉字的草书）
  //   k  片假名来自的汉字；kp 取的是哪一部分（没写 = 整个字简化）；kn 补充说明
  //   s  发音要点（和汉语拼音对比）
  //   lh / lk 长得像的平假名 / 片假名；kj 片假名长得像的汉字
  //   wh 平假名例词「假名/汉字/中文」；wk 片假名例词「假名/英文/中文」
  const INFO = {
    'あ': { h: '安', k: '阿', kp: '左边的「阝」', s: '和拼音 a 一样，嘴自然张开。', lh: 'お', lk: 'マ', wh: 'あめ/雨/雨', wk: 'アイス/ice/冰淇淋' },
    'い': { h: '以', k: '伊', kp: '左边的「亻」', s: '和拼音 i（衣）一样，嘴角向两边拉。', lh: 'こり', wh: 'いえ/家/家、房子', wk: 'インク/ink/墨水' },
    'う': { h: '宇', k: '宇', kp: '上面的「宀」', s: '比拼音 u（乌）放松：嘴唇不要撅圆，略扁。', lh: 'らつ', lk: 'ワフ', wh: 'うみ/海/海', wk: 'ウイルス/virus/病毒' },
    'え': { h: '衣', k: '江', kp: '右边的「工」', s: '像「诶」，不是拼音 e（鹅）。', kj: '工', wh: 'えき/駅/车站', wk: 'エアコン/air conditioner/空调' },
    'お': { h: '於', k: '於', kp: '左边的「方」', s: '像拼音 o（喔），嘴唇收圆。', lh: 'あむ', wh: 'おちゃ/お茶/茶', wk: 'オレンジ/orange/橙子' },
    'か': { h: '加', k: '加', kp: '左边的「力」', s: '像拼音 ka（卡）。在词中间时送气较弱，听起来有点像 ga。', lh: 'や', kj: '力', wh: 'かさ/傘/伞', wk: 'カメラ/camera/相机' },
    'き': { h: '幾', k: '幾', s: 'k 加 i，像英文 key（拼音里没有 ki）。', lh: 'さち', wh: 'き/木/树', wk: 'キウイ/kiwi/猕猴桃' },
    'く': { h: '久', k: '久', kp: '前两笔', s: 'k 加放松的 u（参考 う）。', lk: 'ケタ', wh: 'くつ/靴/鞋', wk: 'クラス/class/班级' },
    'け': { h: '計', k: '介', s: 'k 加「诶」，不是拼音 ke（科）。', lh: 'はほ', lk: 'クタ', wh: 'けさ/今朝/今天早上', wk: 'ケーキ/cake/蛋糕' },
    'こ': { h: '己', k: '己', kp: '上面部分', s: 'k 加圆唇的 o（参考 お）。', lh: 'いに', lk: 'ユロ', wh: 'ここ//这里', wk: 'コーヒー/coffee/咖啡' },
    'さ': { h: '左', k: '散', kp: '左上部分', s: '像拼音 sa（撒）。', lh: 'きち', wh: 'さかな/魚/鱼', wk: 'サラダ/salad/沙拉' },
    'し': { h: '之', k: '之', s: '接近拼音 xi（西），不是 shi（诗）。', lh: 'つ', lk: 'ツソン', wh: 'しお/塩/盐', wk: 'シーツ/sheet/床单' },
    'す': { h: '寸', k: '須', s: '像拼音 si（思）的 s 加放松的 u。在句尾常轻得几乎听不见，比如 です 读作 des。', lh: 'む', lk: 'ヌフ', wh: 'すし/寿司/寿司', wk: 'スキー/ski/滑雪' },
    'せ': { h: '世', k: '世', s: 's 加「诶」，不是拼音 se（色）。', lk: 'ヤ', wh: 'せんせい/先生/老师', wk: 'セーター/sweater/毛衣' },
    'そ': { h: '曽', k: '曽', kp: '上面的两点', s: 's 加圆唇的 o（参考 お）。', lk: 'ンリ', wh: 'そら/空/天空', wk: 'ソース/sauce/酱汁' },
    'た': { h: '太', k: '多', kp: '上面的「夕」', s: '像拼音 ta（他）。在词中间时送气较弱，听起来有点像 da。', lh: 'な', lk: 'クケ', kj: '夕', wh: 'たかい/高い/贵；高', wk: 'タクシー/taxi/出租车' },
    'ち': { h: '知', k: '千', s: '接近拼音 qi（七），不是 chi（吃）。', lh: 'さら', lk: 'テ', wh: 'ちず/地図/地图', wk: 'チーズ/cheese/奶酪' },
    'つ': { h: '川', k: '川', s: '接近拼音 ci（次）的 c 加放松的 u，不是 tu。', lh: 'しう', lk: 'シソ', wh: 'つくえ/机/桌子', wk: 'ツアー/tour/旅游团' },
    'て': { h: '天', k: '天', s: 't 加「诶」，不是拼音 te（特）。', lk: 'チラ', wh: 'て/手/手', wk: 'テレビ/TV/电视' },
    'と': { h: '止', k: '止', s: 't 加圆唇的 o，不是 tu。', kj: '卜', wh: 'とけい/時計/钟表', wk: 'トマト/tomato/番茄' },
    'な': { h: '奈', k: '奈', kp: '左上部分', s: '像拼音 na（那）。', lh: 'た', lk: 'メ', wh: 'なまえ/名前/名字', wk: 'ナイフ/knife/刀' },
    'に': { h: '仁', k: '仁', kp: '右边的「二」', s: '像拼音 ni（你）。', lh: 'こた', kj: '二', wh: 'にく/肉/肉', wk: 'テニス/tennis/网球' },
    'ぬ': { h: '奴', k: '奴', kp: '右边的「又」', s: 'n 加放松的 u，嘴唇不要撅圆。', lh: 'めね', lk: 'スメ', wh: 'いぬ/犬/狗', wk: 'カヌー/canoe/独木舟' },
    'ね': { h: '祢', k: '祢', kp: '左边的「礻」', s: 'n 加「诶」，不是拼音 ne（呢）。', lh: 'れわぬ', lk: 'ホ', wh: 'ねこ/猫/猫', wk: 'ネクタイ/necktie/领带' },
    'の': { h: '乃', k: '乃', kp: '第一笔', s: 'n 加圆唇的 o。', lk: 'メ', wh: 'のみもの/飲み物/饮料', wk: 'ノート/notebook/笔记本' },
    'は': { h: '波', k: '八', s: '像拼音 ha（哈）。当助词用时读 wa，比如 わたしは…（我是…）。', lh: 'ほけ', kj: '八', wh: 'はな/花/花', wk: 'ハンカチ/handkerchief/手帕' },
    'ひ': { h: '比', k: '比', kp: '右边的「匕」', s: '介于拼音 hi 和 xi（希）之间。', wh: 'ひと/人/人', wk: 'ヒーター/heater/暖气' },
    'ふ': { h: '不', k: '不', kp: '前两笔', s: '双唇靠近、轻轻吹气，牙齿不碰嘴唇；既不是拼音 fu，也不是 hu。', lk: 'ウワラ', wh: 'ふゆ/冬/冬天', wk: 'フルーツ/fruit/水果' },
    'へ': { h: '部', k: '部', kp: '右边的「阝」', s: 'h 加「诶」。当助词（表示去的方向）时读 e。', wh: 'へや/部屋/房间', wk: 'ヘリコプター/helicopter/直升机' },
    'ほ': { h: '保', k: '保', kp: '右下的「木」', s: 'h 加圆唇的 o。', lh: 'はま', lk: 'ネ', wh: 'ほん/本/书', wk: 'ホテル/hotel/酒店' },
    'ま': { h: '末', k: '末', s: '像拼音 ma（妈）。', lh: 'ほも', lk: 'アム', wh: 'まど/窓/窗户', wk: 'マスク/mask/口罩' },
    'み': { h: '美', k: '三', s: '像拼音 mi（米）。', kj: '三', wh: 'みず/水/水', wk: 'ミルク/milk/牛奶' },
    'む': { h: '武', k: '牟', kp: '上面的「厶」', s: 'm 加放松的 u，嘴唇不要撅圆。', lh: 'すお', lk: 'マ', wh: 'むし/虫/虫子', wk: 'ゲーム/game/游戏' },
    'め': { h: '女', k: '女', s: 'm 加「诶」，不是拼音 me（么）。', lh: 'ぬあ', lk: 'ナノヌ', wh: 'め/目/眼睛', wk: 'メロン/melon/甜瓜' },
    'も': { h: '毛', k: '毛', s: '像拼音 mo（摸），嘴唇收圆。', lh: 'ま', wh: 'もも/桃/桃子', wk: 'メモ/memo/便条' },
    'や': { h: '也', k: '也', s: '像拼音 ya（呀）。', lh: 'か', lk: 'セ', wh: 'やま/山/山', wk: 'タイヤ/tire/轮胎' },
    'ゆ': { h: '由', k: '由', s: '像拼音 you（优），不是 yu（鱼）。', lk: 'コヨ', wh: 'ゆき/雪/雪', wk: 'ユーモア/humor/幽默' },
    'よ': { h: '与', k: '与', s: '像拼音 yo（哟）。', lh: 'ま', lk: 'ユコ', wh: 'よる/夜/晚上', wk: 'ヨーグルト/yogurt/酸奶' },
    'ら': { h: '良', k: '良', kp: '上面部分', s: '舌尖在上牙床后面轻轻弹一下，介于 l 和 r 之间，更接近拼音 la。', lh: 'うちる', lk: 'ウフヲ', wh: 'らいねん/来年/明年', wk: 'ラジオ/radio/收音机' },
    'り': { h: '利', k: '利', kp: '右边的「刂」', s: '舌尖轻弹一下，接近拼音 li（里）。', lh: 'い', wh: 'りんご//苹果', wk: 'リボン/ribbon/丝带' },
    'る': { h: '留', k: '流', kp: '右下部分', s: '舌尖轻弹一下，接近 lu，嘴唇不要撅圆。', lh: 'ろら', lk: 'レ', wh: 'はる/春/春天', wk: 'ルール/rule/规则' },
    'れ': { h: '礼', k: '礼', kp: '右边的「乚」', s: '舌尖轻弹一下，l 加「诶」。', lh: 'ねわ', lk: 'ル', wh: 'れきし/歴史/历史', wk: 'レモン/lemon/柠檬' },
    'ろ': { h: '呂', k: '呂', kp: '上面的「口」', s: '舌尖轻弹一下，l 加圆唇的 o。', lh: 'る', lk: 'コ', kj: '口', wh: 'いろ/色/颜色', wk: 'ロボット/robot/机器人' },
    'わ': { h: '和', k: '和', s: '像拼音 wa（哇），嘴唇不要太圆。', lh: 'ねれ', lk: 'ウク', wh: 'わたし/私/我', wk: 'ワイン/wine/葡萄酒' },
    'を': { h: '遠', k: '乎', s: '读音和 お 完全一样（o）。只用作助词，接在宾语后面，比如 みずをのむ（喝水）。输入法里打 wo。', lh: 'お', lk: 'ラ', wh: 'みずをのむ/水を飲む/喝水' },
    'ん': { h: '无', k: '尓', kn: '来源说法不一，「尓」是其中一种说法', s: '鼻音，自己单独算一拍。读音会随后面的音变化：在 m、b、p 前面接近 m（比如 さんぽ），在 k、g 前面读 ng（比如 りんご），在 n、t、d、s、z 前面读 n（比如 みんな），在元音前面或词尾带一点鼻音。', lk: 'ソシ', wh: 'でんわ/電話/电话', wk: 'ライオン/lion/狮子' },
  };

  // 英文版的说明：只放要翻译的字段，其余（汉字、长得像的字、例词的写法）和 INFO 共用。
  //   s 发音要点（和英语单词对比）；kp / kn 片假名取的部分、补充说明；wh / wk 平假名 / 片假名例词的英文意思
  const INFO_EN = {
    'あ': { kp: 'the left part 阝', s: 'Like the "a" in "father", but short.', wh: 'rain', wk: 'ice cream' },
    'い': { kp: 'the left part 亻', s: 'Like the "ee" in "see", but short. Spread your lips a little.', wh: 'house; home', wk: 'ink' },
    'う': { kp: 'the top part 宀', s: 'Like the "oo" in "food", but short and relaxed: don\'t round or push out your lips.', wh: 'sea', wk: 'virus' },
    'え': { kp: 'the right part 工', s: 'Like the "e" in "bed".', wh: 'station', wk: 'air conditioner' },
    'お': { kp: 'the left part 方', s: 'Like the "o" in "go", but short and pure, with no "w" sound at the end. Round your lips.', wh: 'tea', wk: 'orange' },
    'か': { kp: 'the left part 力', s: 'Like the "ca" in "car", but short. Inside a word the k has less breath and can sound a little like g.', wh: 'umbrella', wk: 'camera' },
    'き': { s: 'Like "key", but short.', wh: 'tree', wk: 'kiwi' },
    'く': { kp: 'the first two strokes', s: 'k + the relaxed u of う.', wh: 'shoes', wk: 'class' },
    'け': { s: 'Like the "ke" in "kept".', wh: 'this morning', wk: 'cake' },
    'こ': { kp: 'the top part', s: 'k + the pure, rounded o of お.', wh: 'here', wk: 'coffee' },
    'さ': { kp: 'the top-left part', s: 's + あ, like "sah".', wh: 'fish', wk: 'salad' },
    'し': { s: 'Like "she", but short. Not "see".', wh: 'salt', wk: 'bed sheet' },
    'す': { s: 's + the relaxed u of う. At the end of a sentence the u is often almost silent: です sounds like "des".', wh: 'sushi', wk: 'skiing' },
    'せ': { s: 'Like the "se" in "set".', wh: 'teacher', wk: 'sweater' },
    'そ': { kp: 'the two dots on top', s: 's + the pure, rounded o of お.', wh: 'sky', wk: 'sauce' },
    'た': { kp: 'the top part 夕', s: 'Like the "ta" in "taco", but short. Inside a word the t has less breath and can sound a little like d.', wh: 'expensive; tall', wk: 'taxi' },
    'ち': { s: 'Like the "chee" in "cheese", but short.', wh: 'map', wk: 'cheese' },
    'つ': { s: 'The "ts" in "cats" + the relaxed u of う. Not "tu" or "su".', wh: 'desk', wk: 'tour' },
    'て': { s: 'Like the "te" in "ten".', wh: 'hand', wk: 'TV' },
    'と': { s: 't + the pure, rounded o of お. Not "tu".', wh: 'clock; watch', wk: 'tomato' },
    'な': { kp: 'the top-left part', s: 'Like the "na" in "nacho", but short.', wh: 'name', wk: 'knife' },
    'に': { kp: 'the right part 二', s: 'Like "knee", but short.', wh: 'meat', wk: 'tennis' },
    'ぬ': { kp: 'the right part 又', s: 'n + the relaxed u of う; don\'t round your lips.', wh: 'dog', wk: 'canoe' },
    'ね': { kp: 'the left part 礻', s: 'Like the "ne" in "net".', wh: 'cat', wk: 'necktie' },
    'の': { kp: 'the first stroke', s: 'n + the pure, rounded o of お.', wh: 'drink', wk: 'notebook' },
    'は': { s: 'Like the "ha" in "ha-ha". As the topic particle it is read wa, e.g. わたしは… (I am…).', wh: 'flower', wk: 'handkerchief' },
    'ひ': { kp: 'the right part 匕', s: 'Like "he", but short, with a little friction, close to the "h" in "huge".', wh: 'person', wk: 'heater' },
    'ふ': { kp: 'the first two strokes', s: 'Bring your lips close together and blow softly; your teeth don\'t touch your lip. Not an English f, and not "hoo".', wh: 'winter', wk: 'fruit' },
    'へ': { kp: 'the right part 阝', s: 'Like the "he" in "help". As the direction particle (to, toward) it is read e.', wh: 'room', wk: 'helicopter' },
    'ほ': { kp: 'the bottom-right part 木', s: 'h + the pure, rounded o of お.', wh: 'book', wk: 'hotel' },
    'ま': { s: 'Like the "ma" in "mama".', wh: 'window', wk: 'face mask' },
    'み': { s: 'Like "me", but short.', wh: 'water', wk: 'milk' },
    'む': { kp: 'the top part 厶', s: 'm + the relaxed u of う; don\'t round your lips.', wh: 'insect; bug', wk: 'game' },
    'め': { s: 'Like the "me" in "met".', wh: 'eye', wk: 'melon' },
    'も': { s: 'm + the pure o of お; round your lips.', wh: 'peach', wk: 'memo' },
    'や': { s: 'Like "yah".', wh: 'mountain', wk: 'tire' },
    'ゆ': { s: 'Like "you", but short.', wh: 'snow', wk: 'humor' },
    'よ': { s: 'Like "yo", but short, with no "w" sound at the end.', wh: 'night', wk: 'yogurt' },
    'ら': { kp: 'the top part', s: 'Tap the tip of your tongue once just behind your upper teeth. It sits between English r, l and d, like the quick "tt" in American "better". Then add あ.', wh: 'next year', wk: 'radio' },
    'り': { kp: 'the right part 刂', s: 'The quick tongue tap of ら + い.', wh: 'apple', wk: 'ribbon' },
    'る': { kp: 'the bottom-right part', s: 'The quick tongue tap of ら + the relaxed u of う; don\'t round your lips.', wh: 'spring', wk: 'rule' },
    'れ': { kp: 'the right part 乚', s: 'The quick tongue tap of ら + え.', wh: 'history', wk: 'lemon' },
    'ろ': { kp: 'the top part 口', s: 'The quick tongue tap of ら + the pure, rounded o of お.', wh: 'color', wk: 'robot' },
    'わ': { s: 'w + あ; don\'t round your lips too much.', wh: 'I; me', wk: 'wine' },
    'を': { s: 'Sounds exactly like お (o). It is used only as a particle after the object, e.g. みずをのむ (drink water). Type it as wo.', wh: 'drink water' },
    'ん': { kn: 'its origin is disputed; 尓 is one of the theories', s: 'A nasal sound that counts as a beat of its own. It changes with the sound that follows: before m, b and p it sounds like m (e.g. さんぽ), before k and g like the ng in "sing" (e.g. りんご), before n, t, d, s and z like n (e.g. みんな), and before a vowel or at the end of a word it is a light nasal hum.', wh: 'telephone', wk: 'lion' },
  };

  // 记法：字源之外，帮着把字形和读音连起来的联想。每个字 [平假名的, 片假名的]，详情页「字源」下面显示。
  // 参考网上常见的记法（中文的假名记忆法帖子、Tofugu 等）重新写的，挑的原则：
  //   1. 先用汉字、偏旁联想（像「力」「二」「八」「三点水」），会汉字的人这样记最快；
  //   2. 谐音只用元音对得上的字（哈、他、那、你、哭、摸……），和「发音」里的拼音对比一致；
  //      不用「奥（お）」「开（け）」这种带复合元音的，免得读歪；
  //   3. 长得像、容易搞混的几组（シツソン、ねれわ、ぬめ、るろ、ク タ……）顺便说清楚怎么分。
  const MEMO = {
    'あ': ['上面的「十」是宝盖头，下面绕的圈是「女」——「安」写快了；读 a，像「啊」。', '「阿」的耳刀旁「阝」写快了；读 a，像「阿」(ā)。第二笔是长撇，写成一点就成了 マ。'],
    'い': ['「以」写快了，只剩左右两笔；读 i，像「以」(yǐ)。', '就是单人旁「亻」，取自「伊」；读 i，像「伊」(yī)。'],
    'う': ['上面一点，下面一个躺倒的 U；读 u，像「乌」(wū)。', '就是宝盖头「宀」，像个屋顶；读 u，像「屋」(wū)。去掉上面一点就是 ワ。'],
    'え': ['长得像连笔的「元」：上面一点，下面拐个弯再甩出去；读 e，像「诶」。', '就是「工」（取自「江」的右边）；读 e，像「诶」。'],
    'お': ['像 あ，但右上多一点、下面的圈更大；读 o，像「哦」。', '长得像「才」，也就是 お 去掉圈和点；读 o，像「哦」。'],
    'か': ['像「力」右边加了一点——「加」的「口」写成了一点；读 ka，像「卡」(kǎ)。', '就是「力」，也就是 か 去掉那一点；读 ka，像「卡」。'],
    'き': ['像一把老式钥匙，钥匙的英文 key 正好读 ki。', '就是 き 去掉下面那个弯，只剩钥匙头上的齿。'],
    'く': ['像侧面张大的嘴在「哭」；读 ku，像「哭」(kū)。', '像包字头「勹」，也就是「久」的前两笔：「哭了很久」→ ku。加一点就是 タ。'],
    'け': ['左边一竖像言字旁「讠」，右边像「十」，合起来就是「计」；读 ke（k + 诶）。', '像「竹」字的左半边（取自「介」的上半）；读 ke（k + 诶）。'],
    'こ': ['两笔一上一下，像两条游着的锦鲤，锦鲤日语叫 こい (koi)。', '把 こ 的两笔连成直角，像缺了左边的「口」。'],
    'さ': ['像 き 少了一横；读 sa，像「撒」(sā)。下面的弯开口朝右，ち 正好相反。', '像草字头「艹」，是「散」(sàn) 的左上角；读 sa。'],
    'し': ['像一根弯吸管；读 shi，像「吸」(xī)——し 本来就接近 xi。', '像三点水「氵」，有水就能「洗」(xǐ) → shi。点竖排在左边，最后一笔往上挑。'],
    'す': ['像「寸」，中间那一点卷成一个圈，像一卷寿司：すし 的 す。', '像个迈开腿滑雪的小人：スキー（滑雪）的 ス。第二笔交叉穿过去就成了 ヌ。'],
    'せ': ['几乎就是「世」字，只是写连笔了；读 se（s + 诶）。', '是 せ 去掉右边那一竖，又像「七」的横往上翘了个钩。'],
    'そ': ['像一道之字形的闪电从天上劈下来：そら（天空）的 そ。', '像「关」字头「丷」：两笔都在上面、从上往下写。ン 的第二笔是往上挑。'],
    'た': ['「太」写快了：「大」变成左边的「十」，那一点变成 こ；读 ta，像「他」(tā)。', '就是「夕」，和 た 一起记：「他（た）看夕（タ）阳」。也就是 ク 加一点。'],
    'ち': ['像数字 5，也像「七」下面卷个弯；读 chi，像「七」(qī)——ち 本来就接近 qi。', '就是「千」：把「千」念成「七」(qī) 就是 chi。别和像「天」的 テ 搞混。'],
    'つ': ['像一个卷过来的浪头：つなみ（海啸）的 つ。', '像「学」字的头（上面三笔）：点横着排在上面，最后一笔从上往下撇。シ 正好相反。'],
    'て': ['像一只伸出来的手，て 在日语里就是「手」。', '像屋顶上的电视天线：テレビ（电视）的 テ。也是「天」的简写。'],
    'と': ['像下面一只手托着上面一根小棍；读 to，像「托」(tuō)。', '就是「卜」（萝卜的卜）：トマト（番茄）里有两个 ト。'],
    'な': ['左上一个「十」，右下打个结，「奈」写快了；读 na，像「那」(nà)。', '像写歪了的「十」，也就是 な 的左上角；读 na，像「拿」(ná)。'],
    'に': ['左边一竖，右边一个「二」，「二」在日语里就读 ni；也像「你」(nǐ)。', '就是「二」，日语数字 2 就读 ni；也就是 に 去掉左边那一竖。'],
    'ぬ': ['像 め 多拖了一个打圈的尾巴，像打结的面条；读 nu，像「奴」(nú)。', '就是「又」，「奴」的右半边；读 nu。第二笔穿过撇，ス 的第二笔只挂在撇下面。'],
    'ね': ['像一只卷着尾巴的猫（ねこ），尾巴末端卷成小圈。れ 往外甩，わ 是大弯。', '就是示字旁「礻」，取自「祢」；读 ne（n + 诶）。'],
    'の': ['网上常见的「我の」就是「我的」：の 相当于「的」，读 no。', '只有一撇「丿」，像禁止标志里那道斜杠：No → no。也是 の 的第一笔。'],
    'は': ['左边一竖，右边一个带圈的「十」；读 ha，像「哈」。右边再多一横就是 ほ。', '就是「八」：日语数字 8 读 はち (hachi)，开头就是 ha。'],
    'ひ': ['像一张笑弯了的嘴，笑得「嘻嘻」(xī) → hi；ひ 的读音也带一点 xi。', '是「比」(bǐ) 右边的「匕」。は 行的字源都是 b 开头：八、比、不、部、保。'],
    'ふ': ['长得像「心」字（一点、一弯、两点）：心里有「福」(fú) → fu。', '是「不」的前两笔；ふ、フ 都来自「不」，读 fu，合起来记「不服」。'],
    'へ': ['像一个小山坡，爬上去喊一声「嘿」(hēi) → he。片假名 ヘ 也长这样。', '和平假名 へ 几乎一模一样，只是笔画更直更硬。'],
    'ほ': ['长得像草书的「活」：左边一竖像三点水，右边像「舌」；读 ho，像「活」(huó)。', '像「木」字，下面的撇和捺缩成了两点（取自「保」的右下角）；读 ho。'],
    'ま': ['就是 ほ 去掉左边那一竖：两横一竖，下面绕个圈；读 ma，像「妈」。', '像「予」字的上半，第二笔是一点（写成长撇就成了 ア）；ママ 就是「妈妈」。'],
    'み': ['像连笔写的「21」；读 mi，像猫叫「咪」(mī)。', '是斜着写的「三」：简谱的 3 就唱 mi，日语「三つ」(mittsu) 也是 mi 开头。'],
    'む': ['像一头侧着身的牛，牛叫「哞」（英文 moo）→ mu。', '是「牟」上面的「厶」；「牟」本来就是牛叫声 → mu。'],
    'め': ['像一只眼睛，め 在日语里就是「目」（眼睛）。ぬ 比它多一个尾巴圈。', '像打了个叉「×」：ダメ（不行）的最后一个字就是 メ。'],
    'も': ['像「毛」字：一竖弯钩上穿两横；读 mo，像「摸」(mō)。', '也是「毛」：两横加一笔往右拐的竖；メモ（便条）的 モ。'],
    'や': ['像「也」写快了；读 ya，像「鸭」(yā)。', '就是 や 去掉那一点；读 ya，像「呀」。'],
    'ゆ': ['像「由」写快了；读 yu，像「由」(yóu)。温泉门帘上大大的 ゆ 就是「湯」（热水）。', '像躺倒的字母 U，U 就读 you → yu。底下那横比 コ 长出一截。'],
    'よ': ['像挂在手指上的溜溜球 (yo-yo)：よ 就读 yo。', '就是「雪」字底的「彐」，三横朝左开口；读 yo，像「哟」。'],
    'ら': ['像缺了头的数字 5；读 ra，接近「拉」(lā)。', '是 フ 头上加一短横；读 ra，接近「啦」。'],
    'り': ['就是「利」右边的立刀「刂」，像两把刀；读 ri，像「利」(lì)。', '和 り 几乎一样：两竖，左短右长，还是「利」的立刀旁。'],
    'る': ['像数字 3 末尾打了个圈；读 ru，接近「路」(lù)：路走到头绕个圈。没圈的是 ろ。', '就像「儿」字：两条腿走「路」(lù) → ru。'],
    'れ': ['像一个人累 (lèi) 得一屁股坐下、把腿伸出去 → re。ね 卷圈，わ 是大弯。', '就是「礼」右边的「乚」，像打了个对勾。'],
    'ろ': ['像数字 3，比 る 少了末尾的圈；读 ro，接近「啰」(luō)。', '就是「口」，但读 ro 不读 kǒu；两个口叠起来是「吕」，ロ 就取自它。'],
    'わ': ['尾巴是一个大圆弧，像张大嘴喊「哇」(wā) → wa。ね 卷圈，れ 往外甩。', '就是 ウ 去掉上面那一点：盖子掉了，「哇」→ wa。'],
    'を': ['只当助词：「みずを のむ」像「把水喝了」，宾语后面加 を，就像宾语前面加「把」。', '是 フ 中间加一横；平时几乎用不到，认得就行。'],
    'ん': ['就像英文小写字母 n 拖了条尾巴；读 n，像「嗯」。', '像两点水「冫」：第二笔从下往上挑。ソ 的两笔都是从上往下。'],
  };

  // 英文版的记法：给说英语的人看，谐音换成英文词（key、koi、toe……），汉字、偏旁的联想照用
  const MEMO_EN = {
    'あ': ['Find the capital A in its cross and curve, then say "ah": a.', 'Looks like a tilted capital A: a. The second stroke is a long sweep; make it a short dot and you get マ.'],
    'い': ['Two short strokes side by side, like two eels hanging down: eel → i.', 'It is 亻, the "person" radical. It also looks like an easel, and "easel" starts with the i sound.'],
    'う': ['A dot over a U lying on its side: u, as in "ooh".', 'It is 宀, the "roof" radical: a roof with a chimney. Read u. Without the top dot it becomes ワ.'],
    'え': ['A dot for a head, then a zigzag and a swinging tail, like someone stepping in to ask "eh?": e.', 'It is 工, an I-beam: エレベーター (elevator) starts with エ.'],
    'お': ['Like あ, but with an extra dot at the top right and a rounder loop: "oh!" → o.', 'Looks like the kanji 才: お without the loop and the dot. Read o.'],
    'か': ['Looks like 力 ("power") with an extra dot: a powerful car → ka.', 'It is 力 ("power"), which is か without the dot. Read ka.'],
    'き': ['Looks like an old-fashioned key: key → ki.', 'It is き without the bottom curve: just the teeth of the key.'],
    'く': ['A beak open wide, calling "coo-coo" like a cuckoo: ku.', 'It is 勹, the "wrap" radical: the first two strokes of 久. Add a dot inside and it becomes タ.'],
    'け': ['A post on the left and a cross on the right, like a keg with a tap: ke.', 'Looks like the left half of 竹 ("bamboo"); it comes from 介. Read ke, as in "kept".'],
    'こ': ['Two strokes, one above the other, like two koi swimming: koi → ko.', 'こ joined into a corner, like 口 ("mouth") missing its left side.'],
    'さ': ['Like き with one line fewer. Its bottom curve opens to the right, the mirror image of ち. Read sa.', 'Looks like 艹, the "grass" radical: grass in a salad (サラダ). Read sa.'],
    'し': ['A fishhook or a bent drinking straw: she sips → shi.', 'Looks like 氵, the "water" radical: drops stacked on the left, last stroke rising. ツ has its drops on top.'],
    'す': ['A line with a loop rolled into the middle, like a sushi roll: the す of すし.', 'A skier striding downhill: スキー (skiing). If the second stroke crosses the first, it is ヌ instead.'],
    'せ': ['Almost the kanji 世 ("world") written in one go. Read se, as in "set".', 'It is せ without its second vertical, or 七 ("seven") with a hook on top.'],
    'そ': ['A zigzag of lightning striking from the sky: そら (sky) starts with そ.', 'Two strokes, both on top and both falling downward. In ン the second stroke rises from the bottom.'],
    'た': ['Its left half looks like a lowercase t. Read ta, as in "taco".', 'It is 夕 ("evening"): a taxi (タクシー) at sunset. It is ク plus a dot.'],
    'ち': ['Looks like a 5, or 七 ("seven") with a curl at the bottom. Read chi, as in "cheese".', 'It is the kanji 千 ("thousand"). Do not mix it up with テ, which comes from 天.'],
    'つ': ['A wave curling over: つなみ (tsunami) starts with つ.', 'Like the top of 学: drops side by side on top, last stroke falling down. シ is the reverse.'],
    'て': ['Looks like a hand reaching out, and て means "hand".', 'Looks like a TV antenna on a roof: テレビ (TV) starts with テ. It is a short form of 天.'],
    'と': ['Like a toe with a splinter stuck in it: toe → to.', 'It is 卜, a stick with a twig. トマト (tomato) has two of them.'],
    'な': ['A cross at the top left and a little knot at the bottom right. Read na, as in "nacho".', 'A slanted cross (十), the top-left corner of な. Read na.'],
    'に': ['A post on the left and 二 ("two") on the right, and two is read ni in Japanese.', 'It is 二 ("two"), and two is read ni in Japanese. It is に without the left post.'],
    'ぬ': ['Like め with an extra loop at the end: a knot of noodles. Read nu.', 'It is 又, the right half of 奴. Its second stroke crosses the first; in ス it only hangs below.'],
    'ね': ['A cat (ねこ) curling its tail into a little loop. れ kicks its tail out; わ ends in a big arc.', 'It is 礻, the "altar" radical. Picture someone in a necktie (ネクタイ): ne.'],
    'の': ['Like a "No entry" sign, a circle with a slash: no. As a particle it works like "of".', 'Just the slash of the "No entry" sign: no. It is also the first stroke of の.'],
    'は': ['Like a capital H with a looped a beside it: ha. One more line on the right makes ほ.', 'It is 八 ("eight"), and eight is はち (hachi) in Japanese.'],
    'ひ': ['A wide grin laughing "hee hee": hi.', 'It is 匕, the right half of 比. The bottom looks like the heel of a boot: heel → hi.'],
    'ふ': ['Looks like 心 ("heart"): a dot, a sweep and two side dots. Read fu, as in Fuji.', 'The first two strokes of 不. Add a short line on top for ラ, or a post on the left for ワ.'],
    'へ': ['A little hill or a roof: へや (room) starts with へ. The katakana ヘ looks the same.', 'The same shape as へ, just straighter and stiffer.'],
    'ほ': ['は with an extra line on the right; drop the left post and you get ま. Ho ho ho!', 'Looks like 木 ("tree") with its bottom strokes shrunk to two dots. Read ho.'],
    'ま': ['ほ without its left post: two lines and a loop. Read ma, as in "mama".', 'The top of 予, like a funnel. ママ means "mom". A long sweep instead of the dot makes ア.'],
    'み': ['Looks like the number 21 written in one stroke. Read mi, as in "me".', 'It is 三 ("three") tilted. In do-re-mi, the third note is mi.'],
    'む': ['A cow seen from the side: moo → mu.', 'It is 厶, the top of 牟, a kanji that first meant the moo of a cow: mu.'],
    'め': ['Looks like an eye, and め means "eye". ぬ is the same with an extra loop.', 'Looks like an X: ダメ (no good!) ends with メ.'],
    'も': ['A fishhook with two worms: more worms → mo. It also looks like 毛 ("hair").', 'Also from 毛 ("hair"): two lines and a stroke bending right. メモ (memo) ends with it.'],
    'や': ['Picture a yak with one big horn sweeping up: ya.', 'It is や without the dot. Read ya.'],
    'ゆ': ['A line through a loop, like 由 written fast. ゆ also means hot water: look for it on bathhouse curtains.', 'A U lying on its side: U → yu. Its bottom line sticks out further than in コ.'],
    'よ': ['A yo-yo dangling from a finger: yo.', 'It is 彐: a backward E with three lines opening to the left. Read yo.'],
    'ら': ['Looks like a 5 without its top bar, or the ear of a rabbit: ra.', 'It is フ with a short line on top. Read ra.'],
    'り': ['Two strokes like 刂, the "knife" radical of 利: reeds by a river → ri.', 'Almost the same as り: two strokes, the left short and the right long.'],
    'る': ['A 3 with a loop at the end: a route that loops back → ru. ろ has no loop.', 'Looks like 儿 ("legs"): two legs walking a route → ru.'],
    'れ': ['Someone flopping down with one leg kicked out: re. ね curls its tail; わ ends in a big arc.', 'It is 乚, the right part of 礼, like a check mark. Read re.'],
    'ろ': ['A 3 with no loop: a road with no roundabout → ro. る has the loop.', 'The shape of 口 ("mouth"), but read ro. Two of them stacked make 呂, where it comes from.'],
    'わ': ['Ends in a big arc, like a mouth going "wow!": wa. ね curls its tail; れ kicks it out.', 'It is ウ with its top dot blown off: wa!'],
    'を': ['Marks the object, like an arrow from a thing to what you do with it: みずを のむ (drink water).', 'It is フ with an extra line through the middle. It is rarely used, so just learn to recognize it.'],
    'ん': ['Looks like a lowercase n with a tail: n.', 'Looks like 冫: its second stroke rises from the bottom. In ソ both strokes fall from the top.'],
  };

  // 浊音・半浊音：从哪个清音来、加什么点、辅音怎么变（中文 / 英文）
  const VOICED_ROWS = [
    ['かきくけこ', 'がぎぐげご', '゛', { zh: 'k 变成 g', en: 'k becomes g' }],
    ['さしすせそ', 'ざじずぜぞ', '゛', { zh: 's 变成 z', en: 's becomes z' }],
    ['たちつてと', 'だぢづでど', '゛', { zh: 't 变成 d', en: 't becomes d' }],
    ['はひふへほ', 'ばびぶべぼ', '゛', { zh: 'h 变成 b', en: 'h becomes b' }],
    ['はひふへほ', 'ぱぴぷぺぽ', '゜', { zh: 'h 变成 p', en: 'h becomes p' }],
  ];
  // 读音不按规律变的几个，单独说明
  const VOICED_CHANGE = {
    'じ': { zh: 's 变成 z，但 じ 读 ji（不是 zi），接近拼音 ji（机）', en: 's becomes z, but じ is read ji (not zi), like the "jee" in "jeep"' },
    'ぢ': { zh: '读音和 じ 一样（ji）。很少用，比如 はなぢ（鼻血）；输入法里打 di', en: 'it sounds the same as じ (ji). It is rarely used, e.g. はなぢ (nosebleed); type it as di' },
    'づ': { zh: '读音和 ず 一样（zu）。很少用，比如 つづく（继续）；输入法里打 du', en: 'it sounds the same as ず (zu). It is rarely used, e.g. つづく (to continue); type it as du' },
  };
  const VOICED = {};
  for (const [from, to, mark, change] of VOICED_ROWS) {
    [...to].forEach((ch, i) => { VOICED[ch] = { base: from[i], mark, change: VOICED_CHANGE[ch] || change }; });
  }

  // 每个平假名的读音和所在的表：{ romaji, group }
  const INDEX = {};
  for (const sec of [...SECTIONS, FOREIGN]) {
    for (const token of sec.rows.join('|').split('|')) {
      if (token === '-') continue;
      const [hira, romaji] = token.split(' ');
      INDEX[hira] = { romaji, group: sec.id };
    }
  }

  // 片假名 → 平假名（反过来减 0x60）
  function toHiragana(text) {
    return text.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  }

  function originOf(hira, en) {
    const info = INFO[hira];
    const text = en ? INFO_EN[hira] : info;
    return { hira: { kanji: info.h }, kata: { kanji: info.k, part: text.kp || '', note: text.kn || '' } };
  }

  function memoOf(hira, en) {
    const [h, k] = (en ? MEMO_EN : MEMO)[hira];
    return { hira: h, kata: k };
  }

  // 例词「假名/汉字或英文原词/中文意思」→ { kana, kanji 或 english, meaning }。
  // 英文版传 en（英文意思）：不再列英文原词，外来语的意思就是那个英文词
  function parseWord(text, second, en) {
    if (!text) return null;
    const [kana, other, meaning] = text.split('/');
    if (en === undefined) return { kana, [second]: other, meaning };
    return second === 'kanji' ? { kana, kanji: other, meaning: en } : { kana, meaning: en };
  }

  // 一个假名的详情。平假名、片假名都能查；查不到返回 null。lang 是 'en' 时说明用英文
  function detail(kana, lang = 'zh') {
    const en = lang === 'en';
    const hira = toHiragana(String(kana));
    const entry = INDEX[hira];
    if (!entry) return null;
    const d = {
      hira, kata: toKatakana(hira), romaji: entry.romaji, group: entry.group,
      sound: '', origin: null, memo: null, alike: { hira: [], kata: [], kanji: '' }, words: [],
    };
    if (entry.group === 'basic') {
      const info = INFO[hira];
      const infoEn = INFO_EN[hira];
      d.sound = en ? infoEn.s : info.s;
      d.origin = originOf(hira, en);
      d.memo = memoOf(hira, en);
      d.alike = { hira: [...(info.lh || '')], kata: [...(info.lk || '')], kanji: info.kj || '' };
      d.words = (en
        ? [parseWord(info.wh, 'kanji', infoEn.wh), parseWord(info.wk, 'english', infoEn.wk)]
        : [parseWord(info.wh, 'kanji'), parseWord(info.wk, 'english')]).filter(Boolean);
    } else if (entry.group === 'dakuten') {
      const v = VOICED[hira];
      const change = en ? v.change.en : v.change.zh;
      Object.assign(d, { base: v.base, mark: v.mark, origin: originOf(v.base, en), memo: memoOf(v.base, en) });
      if (en) {
        d.sound = v.mark === '゛'
          ? `Add the dakuten ゛ to the top right of ${v.base}: ${change}. Your vocal cords vibrate on these voiced sounds, as on English g, z, d and b.`
          : `Add the handakuten ゜ (a small circle) to the top right of ${v.base}: ${change}, said like the English p.`;
      } else {
        d.sound = v.mark === '゛'
          ? `在「${v.base}」右上角加浊点「゛」，${change}。浊音要让声带振动（摸着喉咙能感觉到）；普通话的 b、d、g、z 其实都不振动，所以要读得比汉语更「浊」一点。`
          : `在「${v.base}」右上角加半浊点「゜」，${change}。读起来像拼音 p，要送气。`;
      }
    } else if (entry.group === 'foreign') {
      const info = FOREIGN_INFO[hira];
      Object.assign(d, { kataOnly: true, parts: [...d.kata] }); // ファ → フ、ァ；ヴ 只有一个字
      d.sound = en ? info.se : info.s;
      d.words = [parseWord(info.w, 'english', en ? info.w.split('/')[1] : undefined)];
    } else {
      const [first, small] = [...hira];
      const big = String.fromCharCode(small.charCodeAt(0) + 1); // ゃ → や
      d.parts = [first, small];
      d.sound = en
        ? `${first} + a small ${small}, read together as one beat: ${entry.romaji}. Not two beats, ${INDEX[first].romaji}-${INDEX[big].romaji}.`
        : `由「${first}」和小写的「${small}」拼成，合起来读一拍 ${entry.romaji}，不要读成 ${INDEX[first].romaji}-${INDEX[big].romaji} 两拍。`;
    }
    return d;
  }

  // ---- 读音音频（tools/make_audio.py 用 Gemini 生成）----

  // 读音完全相同的字共用一个音频
  const SAME_SOUND = { 'を': 'お', 'ぢ': 'じ', 'づ': 'ず' };

  // 设置里「声音」能选的 AI 声音（tools/make_voices.py 用 ElevenLabs 生成）：温和女声、标准男声、老年男声、动漫女声、小孩。
  // 另外还有默认的 genki（GENKI 原声）
  const VOICES = ['female', 'male', 'elder', 'anime', 'child'];

  // GENKI 原声有没有这个字的录音：表里的假名和外来音都有（外来音另有一轨），ヴ 和促音、长音的词没有
  const hasGenki = hira => !!INDEX[hira] && hira !== 'ゔ';
  const GENKI_STAND_IN = 'female'; // 选「GENKI 原声」时，GENKI 没录过的用温和女声

  // 音频路径：按文字的 Unicode 编码命名（避免中日文文件名）；假名不分平片。
  // voice：假名用哪种声音。GENKI 原声在 audio/kana/，AI 声音在 audio/voices/<声音>/，文件名一样
  function audioFile(text, kind = 'kana', voice = 'genki') {
    let key = String(text);
    let dir = `audio/${kind}`;
    if (kind === 'kana') {
      key = toHiragana(key);
      key = SAME_SOUND[key] || key;
      if (VOICES.includes(voice)) dir = `audio/voices/${voice}`;
      else if (!hasGenki(key)) dir = `audio/voices/${GENKI_STAND_IN}`;
    }
    return `${dir}/${[...key].map(ch => ch.codePointAt(0).toString(16)).join('-')}.mp3`;
  }

  // 要生成的全部音频：每个假名（去掉共用的）+ 每个例词（带意思，让合成的语调更自然）
  function audioList() {
    const list = [];
    // 表上每一格的读音（kind 'kana'，跟着设置里的声音）：group 是哪一块，genki 是 GENKI 原声有没有录
    for (const hira of Object.keys(INDEX)) {
      if (SAME_SOUND[hira]) continue;
      const { romaji, group } = INDEX[hira];
      const text = group === 'foreign' ? toKatakana(hira) : hira; // 外来音按片假名念
      list.push({ kind: 'kana', text, romaji, group, genki: hasGenki(hira), file: audioFile(text) });
    }
    for (const id of Object.keys(WORD_BLOCKS)) { // 促音、长音的词：group 是哪一块
      for (const script of ['hira', 'kata']) {
        for (const c of WORD_BLOCKS[id][script].flat().map(token => wordCell(token, false))) {
          list.push({ kind: 'kana', text: c.kana, romaji: c.romaji, group: id, genki: false, file: audioFile(c.kana) });
        }
      }
    }
    for (const hira of Object.keys(INFO)) {
      for (const w of detail(hira).words) {
        const meaning = [w.kanji, w.english, w.meaning].filter(Boolean).join(', ');
        list.push({ kind: 'word', text: w.kana, meaning, file: audioFile(w.kana, 'word') });
      }
    }
    for (const hira of Object.keys(FOREIGN_INFO)) { // 外来音详情里的例词
      for (const w of detail(hira).words) list.push({ kind: 'word', text: w.kana, meaning: `${w.english}, ${w.meaning}`, file: audioFile(w.kana, 'word') });
    }
    return list;
  }

  // ---- 五十音页上的文字 ----
  // gojuon.html 里标了 data-t="键"（文字）、data-t-label="键"（读屏念的标签）的地方，换成这里对应语言的字；
  // 带参数的是函数，返回一小段 HTML。中文版的字和以前一模一样
  const ja = text => `<span lang="ja">${text}</span>`;
  const TEXT = {
    zh: {
      title: '五十音练习',
      brand: '五十音',
      back: '回首页',
      scriptGroup: '平假名、片假名还是全部',
      hira: '平假名',
      kata: '片假名',
      all: '全部', // 五十音表里平假名、片假名并排；随机测试两种一起出题
      tabs: '功能',
      tabChart: '五十音表',
      tabQuiz: '随机测试',
      rate: '播放倍速',
      play: '播放',
      stop: '停止',
      optDakuten: '加浊音・半浊音',
      optYouon: '加拗音',
      optForeign: '加外来音',
      optSokuon: '加促音',
      optChoon: '加长音',
      placeholder: '想一想，它怎么读？',
      listen: '听发音',
      showDetail: '看详情', // 随机测试揭晓后，「听发音」右边的按钮
      mark: '标记复习', // 「看详情」右边的按钮：点一下按下去，再点恢复
      reviewMarked: '过标记内容', // 一轮做完时，「再来一轮」上面的按钮
      replay: '重放',
      showAnswer: '显示读音',
      next: '下一个',
      roundDone: '这一轮做完了 · 再来一轮',
      round: n => ` · 第 ${n} 轮`,
      sameSound: '读音同',
      ime: '输入法里打',
      close: '关闭',
      secStrokes: '笔顺',
      secOrigin: '字源',
      secMemo: '记法', // 「字源」下面：联想着记字形和读音
      secSound: '发音',
      secAlike: '长得像的字',
      secWords: '例词',
      strokeLabel: (script, kana) => `${script}「${kana}」的笔顺，点一下再写一遍`,
      strokeNote: link => `点格子再写一遍 · 笔顺数据：${link}（CC BY-SA 3.0）`,
      youonOrigin: (first, small) => `<p>拗音没有单独的字源：由 ${first} 和小写的「${small}」拼成（小写的 ゃ・ゅ・ょ 就是 や・ゆ・よ 写小）。点前面的字看它的字源。</p>`,
      markOrigin: (mark, base, baseKana) => `<p>${mark === '゛' ? '浊音' : '半浊音'}没有单独的字源：字形就是 ${base} 加上「${mark}」，字源跟 ${baseKana} 一样。</p>`,
      hiraFrom: (kana, kanji) => `<p>平假名 <b lang="ja">${kana}</b>：来自「${kanji}」的草书。</p>`,
      kataFrom: (kanji, part) => `来自「${kanji}」，${part ? `取${part}` : '由整个字简化而来'}`,
      kataLine: (kana, how) => `<p>片假名 <b lang="ja">${kana}</b>：${how}。</p>`,
      sameKanji: kanji => `<p>平假名和片假名都来自「${kanji}」，记住一个汉字就能记住两个字。</p>`,
      memoLine: (script, kana, memo) => `<p>${script} <b lang="ja">${kana}</b>：${memo}</p>`,
      markMemo: (mark, base, baseKana) => (mark === '゛'
        ? `<p>浊音不用另记：认出 ${base}，右上角两点「゛」表示变浊音。下面是 ${baseKana} 的记法。</p>`
        : `<p>半浊音不用另记：认出 ${base}，右上角的小圈「゜」读 p（圈就像字母 p 上的圈）。下面是 ${baseKana} 的记法。</p>`),
      youonMemo: (first, small) => `<p>拗音不用另记：认出 ${first} 和小写的「${small}」就会读。点前面的字看它的记法。</p>`,
      alikeHira: kana => `平假名 ${kana} 容易和这些搞混：`,
      alikeKata: kana => `片假名 ${kana} 容易和这些搞混：`,
      alikeKanji: (kana, kanji) => `<p>片假名 ${kana} 和汉字「${kanji}」长得几乎一样，要看前后文分辨。</p>`,
      listenTo: kana => `听 ${kana}`,
      prevLabel: kana => `上一个：${kana}`,
      nextLabel: kana => `下一个：${kana}`,
      aboutLabel: title => `${title}是什么`, // 五十音表标题右边的 ⓘ
      detailLabel: kana => `「${kana}」的详情`, // 「全部」里格子右上角的 ⓘ
      layout: '排列方式', // 倍速右边的下拉框
      layoutDefault: '默认',
      layoutPaired: '清浊对照',
    },
    en: {
      title: 'Kana Practice',
      brand: 'Kana',
      back: 'Back to home',
      scriptGroup: 'Hiragana, katakana or all',
      hira: 'Hiragana',
      kata: 'Katakana',
      all: 'All',
      tabs: 'Sections',
      tabChart: 'Chart',
      tabQuiz: 'Quiz',
      rate: 'Playback speed',
      play: 'Play',
      stop: 'Stop',
      optDakuten: 'Include diacritics',
      optYouon: 'Include contracted sounds',
      optForeign: 'Include foreign sounds',
      optSokuon: 'Include double consonants',
      optChoon: 'Include long vowels',
      placeholder: 'How do you read it?',
      listen: 'Listen',
      showDetail: 'Details',
      mark: 'Mark',
      reviewMarked: 'Review marked',
      replay: 'Replay',
      showAnswer: 'Show answer',
      next: 'Next',
      roundDone: 'Round done · Go again',
      round: n => ` · Round ${n}`,
      sameSound: 'Same sound as',
      ime: 'Type it as',
      close: 'Close',
      secStrokes: 'Stroke order',
      secOrigin: 'Origin',
      secMemo: 'Memory tricks',
      secSound: 'Pronunciation',
      secAlike: 'Look-alikes',
      secWords: 'Example words',
      strokeLabel: (script, kana) => `Stroke order of ${script} ${kana}; tap to write it again`,
      strokeNote: link => `Tap a box to write it again · Stroke data: ${link} (CC BY-SA 3.0)`,
      youonOrigin: (first, small) => `<p>Contracted sounds have no origin of their own: this is ${first} + a small ${small} (small ゃ・ゅ・ょ are just や・ゆ・よ written small). Tap the first kana to see its origin.</p>`,
      markOrigin: (mark, base, baseKana) => `<p>Kana with ${mark} have no origin of their own: this is ${base} plus ${mark}, so its origin is the same as ${baseKana}.</p>`,
      hiraFrom: (kana, kanji) => `<p>Hiragana <b lang="ja">${kana}</b>: from the cursive form of ${ja(kanji)}.</p>`,
      kataFrom: (kanji, part) => `from ${ja(kanji)}, ${part ? `taking ${part}` : 'simplified from the whole kanji'}`,
      kataLine: (kana, how) => `<p>Katakana <b lang="ja">${kana}</b>: ${how}.</p>`,
      sameKanji: kanji => `<p>Both the hiragana and the katakana come from ${ja(kanji)}: learn one kanji, remember two kana.</p>`,
      memoLine: (script, kana, memo) => `<p>${script} <b lang="ja">${kana}</b>: ${memo}</p>`,
      markMemo: (mark, base, baseKana) => (mark === '゛'
        ? `<p>Nothing new to learn: spot ${base}; the two dots ゛ at the top right make it voiced. Below are the tricks for ${baseKana}.</p>`
        : `<p>Nothing new to learn: spot ${base}; the small circle ゜ at the top right makes it a p (like the loop of a p). Below are the tricks for ${baseKana}.</p>`),
      youonMemo: (first, small) => `<p>Nothing new to learn: if you know ${first} and the small ${small}, you can read it. Tap the first kana to see its tricks.</p>`,
      alikeHira: kana => `Hiragana ${kana} is easy to confuse with:`,
      alikeKata: kana => `Katakana ${kana} is easy to confuse with:`,
      alikeKanji: (kana, kanji) => `<p>Katakana ${kana} looks almost the same as the kanji ${ja(kanji)}; tell them apart from context.</p>`,
      listenTo: kana => `Listen: ${kana}`,
      prevLabel: kana => `Previous: ${kana}`,
      nextLabel: kana => `Next: ${kana}`,
      aboutLabel: title => `About: ${title}`,
      detailLabel: kana => `Details: ${kana}`,
      layout: 'Layout',
      layoutDefault: 'Default',
      layoutPaired: 'Paired',
    },
  };
  function text(lang = 'zh') {
    return lang === 'en' ? TEXT.en : TEXT.zh;
  }

  const api = { toKatakana, toHiragana, chart, buildPool, createQuiz, current, press, nextRound, detail, audioFile, audioList, text, VOICES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Kana = api;
})(typeof window !== 'undefined' ? window : globalThis);
