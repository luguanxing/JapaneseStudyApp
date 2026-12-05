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
    return (layout === 'paired' ? pairedSections() : SECTIONS).map(sec => {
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
  }

  // 出题范围：清音总是有，浊音、拗音可选；script 是 'all'（全部）时平假名、片假名的题都出
  function buildPool({ script = 'hira', dakuten = false, youon = false, lang = 'zh' } = {}) {
    if (script === 'all') return ['hira', 'kata'].flatMap(s => buildPool({ script: s, dakuten, youon, lang }));
    const wanted = { basic: true, dakuten, youon };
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
    quiz.revealed = false;
    if (quiz.index < quiz.deck.length - 1) {
      quiz.index++;
      return quiz;
    }
    const last = current(quiz);
    quiz.deck = shuffle(quiz.pool);
    // 别让新一轮一上来就是刚看过的那个字
    if (quiz.deck.length > 1 && quiz.deck[0] === last) {
      [quiz.deck[0], quiz.deck[1]] = [quiz.deck[1], quiz.deck[0]];
    }
    quiz.index = 0;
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
    'ん': { h: '无', k: '尓', kn: '来源说法不一，「尓」是其中一种说法', s: '鼻音，自己单独算一拍。读音会随后面的音变化：在 m、b、p 前面接近 m（比如 さんぽ），在词尾带一点鼻音。', lk: 'ソシ', wh: 'でんわ/電話/电话', wk: 'ライオン/lion/狮子' },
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
    'ん': { kn: 'its origin is disputed; 尓 is one of the theories', s: 'A nasal sound that counts as a beat of its own. It changes with the sound that follows: before m, b and p it sounds like m (e.g. さんぽ), and at the end of a word it is a light nasal hum.', wh: 'telephone', wk: 'lion' },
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
  for (const sec of SECTIONS) {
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
      sound: '', origin: null, alike: { hira: [], kata: [], kanji: '' }, words: [],
    };
    if (entry.group === 'basic') {
      const info = INFO[hira];
      const infoEn = INFO_EN[hira];
      d.sound = en ? infoEn.s : info.s;
      d.origin = originOf(hira, en);
      d.alike = { hira: [...(info.lh || '')], kata: [...(info.lk || '')], kanji: info.kj || '' };
      d.words = (en
        ? [parseWord(info.wh, 'kanji', infoEn.wh), parseWord(info.wk, 'english', infoEn.wk)]
        : [parseWord(info.wh, 'kanji'), parseWord(info.wk, 'english')]).filter(Boolean);
    } else if (entry.group === 'dakuten') {
      const v = VOICED[hira];
      const change = en ? v.change.en : v.change.zh;
      Object.assign(d, { base: v.base, mark: v.mark, origin: originOf(v.base, en) });
      if (en) {
        d.sound = v.mark === '゛'
          ? `Add the dakuten ゛ to the top right of ${v.base}: ${change}. Your vocal cords vibrate on these voiced sounds, as on English g, z, d and b.`
          : `Add the handakuten ゜ (a small circle) to the top right of ${v.base}: ${change}, said like the English p.`;
      } else {
        d.sound = v.mark === '゛'
          ? `在「${v.base}」右上角加浊点「゛」，${change}。浊音要让声带振动（摸着喉咙能感觉到）；普通话的 b、d、g、z 其实都不振动，所以要读得比汉语更「浊」一点。`
          : `在「${v.base}」右上角加半浊点「゜」，${change}。读起来像拼音 p，要送气。`;
      }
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

  // 音频路径：按文字的 Unicode 编码命名（避免中日文文件名）；假名不分平片
  function audioFile(text, kind = 'kana') {
    let key = String(text);
    if (kind === 'kana') {
      key = toHiragana(key);
      key = SAME_SOUND[key] || key;
    }
    return `audio/${kind}/${[...key].map(ch => ch.codePointAt(0).toString(16)).join('-')}.mp3`;
  }

  // 要生成的全部音频：每个假名（去掉共用的）+ 每个例词（带意思，让合成的语调更自然）
  function audioList() {
    const list = [];
    for (const hira of Object.keys(INDEX)) {
      if (!SAME_SOUND[hira]) list.push({ kind: 'kana', text: hira, romaji: INDEX[hira].romaji, file: audioFile(hira) });
    }
    for (const hira of Object.keys(INFO)) {
      for (const w of detail(hira).words) {
        const meaning = [w.kanji, w.english, w.meaning].filter(Boolean).join(', ');
        list.push({ kind: 'word', text: w.kana, meaning, file: audioFile(w.kana, 'word') });
      }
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
      hint: '点格子听 GENKI 原声',
      rate: '播放倍速',
      play: '播放',
      stop: '停止',
      optDakuten: '加浊音・半浊音',
      optYouon: '加拗音',
      placeholder: '想一想，它怎么读？',
      listen: '听发音',
      showAnswer: '显示读音',
      next: '下一个',
      roundDone: '这一轮做完了 · 再来一轮',
      round: n => ` · 第 ${n} 轮`,
      sameSound: '读音同',
      ime: '输入法里打',
      close: '关闭',
      secStrokes: '笔顺',
      secOrigin: '字源',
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
      hint: 'Tap a kana to hear the GENKI recording',
      rate: 'Playback speed',
      play: 'Play',
      stop: 'Stop',
      optDakuten: 'Include diacritics',
      optYouon: 'Include contracted sounds',
      placeholder: 'How do you read it?',
      listen: 'Listen',
      showAnswer: 'Show answer',
      next: 'Next',
      roundDone: 'Round done · Go again',
      round: n => ` · Round ${n}`,
      sameSound: 'Same sound as',
      ime: 'Type it as',
      close: 'Close',
      secStrokes: 'Stroke order',
      secOrigin: 'Origin',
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

  const api = { toKatakana, toHiragana, chart, buildPool, createQuiz, current, press, detail, audioFile, audioList, text };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Kana = api;
})(typeof window !== 'undefined' ? window : globalThis);
