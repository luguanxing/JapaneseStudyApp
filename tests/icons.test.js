// 设置里的「App 图标」：换 iPhone 主屏幕上 App 的图标。只有 iPhone App 换得了：App 给页面开了一个叫 appIcon 的口子，
// 网页版没有这个口子，也换不了手机上的图标，就不显示这一组。运行：node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openHome } = require('./fake_page.js');

const APP = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(APP, name), 'utf8');

// 默认的红底「あ」在最前，后面是用户发来的 11 张，按发来的顺序
const ICONS = ['default', 'book', 'fuji', 'tanuki', 'samurai', 'shiba', 'redpanda', 'festival', 'kabuto', 'torii', 'sun', 'fan'];
const NAMES_ZH = ['默认', '课本', '富士山', '狸猫', '武士狸猫', '柴犬', '小熊猫', '夏日祭', '头盔', '鸟居', '太阳', '扇子'];
const NAMES_EN = ['Default', 'Book', 'Mt. Fuji', 'Tanuki', 'Samurai tanuki', 'Shiba', 'Red panda', 'Festival', 'Helmet', 'Torii', 'Sun', 'Fan'];

// 假的 App：记下页面每次说了什么。current 是手机上现在用的图标；fail：系统不让换
function fakeApp({ current = 'default', fail = false } = {}) {
  const app = {
    current,
    calls: [],
    postMessage(message) {
      app.calls.push(JSON.parse(JSON.stringify(message)));
      if (message.set) {
        if (fail) return Promise.reject(new Error('系统不让换'));
        app.current = message.set;
      }
      return Promise.resolve(app.current);
    },
  };
  return app;
}
const settle = () => new Promise(resolve => setImmediate(resolve)); // 等 App 回话

// 「App 图标」那一屏上的图标
function icons(home) {
  return [...home.one('#icon-grid').innerHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inner]) => ({
    id: /\sdata-icon="([^"]+)"/.exec(attrs)[1],
    pressed: /\saria-pressed="([^"]+)"/.exec(attrs)[1],
    label: /\saria-label="([^"]+)"/.exec(attrs)[1],
    src: /<img\b[^>]*\ssrc="([^"]+)"/.exec(inner)[1],
  }));
}
const ticked = home => icons(home).filter(icon => icon.pressed === 'true').map(icon => icon.id);
// 点一个图标：假的点击目标，脚本问 closest('[data-icon]') 时给它这个图标
const tap = (home, id) => home.one('#icon-grid').fire('click', {
  target: { closest: sel => (sel === '[data-icon]' ? { dataset: { icon: id } } : null) },
});
const texts = (home, key) => home.marked.filter(el => el.dataset.t === key).map(el => el.textContent);
const screen = home => ['home', 'settings', 'icons'].filter(id => !home.one(`#${id}`).hidden); // 现在看到的是哪一屏
// 设置里「App 图标」那一行右边的小图标：现在用的那个；App 还没回话时不显示
const rowLabel = home => home.marked.find(el => el.dataset.tLabel === 'icon').attributes['aria-label']; // 那一行读屏念什么
const rowIcon = home => (home.one('#icon-value').hidden ? null : home.one('#icon-value').src);
function openIcons(app, options) {
  const home = openHome({ appIcon: app, ...options });
  home.one('#open-settings').fire('click');
  home.one('#open-icons').fire('click');
  return home;
}

test('设置里「风格」「语言」下面是第三行「App 图标」，在同一张卡片里；一开始藏着（网页版就一直藏着）', () => {
  const settings = /<main id="settings" hidden>([\s\S]*?)<\/main>/.exec(read('index.html'))[1];
  const rows = /<ul class="group">([\s\S]*?)<\/ul>\s*$/.exec(settings);
  assert.ok(rows, '设置这一屏只有一张卡片（ul.group），放在最后');
  const lis = [...rows[1].matchAll(/<li\b[^>]*>/g)].map(m => m[0]);
  assert.equal(lis[2], '<li class="row" id="icon-row" hidden>', '「App 图标」是卡片里第三行（第四行是「声音」，见 voice.test.js）');
  const third = /<li class="row" id="icon-row" hidden>([\s\S]*?)<\/li>/.exec(rows[1]);
  // 和上面两行一样：左边名字，右边现在用的图标（脚本填）和一个「›」；整行盖着一个看不见的按钮，点哪儿都进「App 图标」那一屏
  assert.match(third[1], /^\s*<span class="label" data-t="icon" aria-hidden="true">App 图标<\/span>\s*<img class="icon-value" id="icon-value" alt="" hidden>\s*<svg class="chevron"[^>]*aria-hidden="true">[\s\S]*?<\/svg>\s*<button type="button" class="row-tap" id="open-icons" aria-label="App 图标" data-t-label="icon"><\/button>\s*$/);
});

test('「App 图标」是另一屏，一开始藏着：左上角「‹」，标题「App 图标」，下面一组图标', () => {
  const page = /<main id="icons" hidden>([\s\S]*?)<\/main>/.exec(read('index.html'));
  assert.ok(page, '「App 图标」那一屏是 <main id="icons" hidden>');
  assert.match(page[1], /^\s*<button type="button" class="back" id="close-icons" aria-label="返回" data-t-label="back">\s*<svg\b[\s\S]*?<\/svg>\s*<\/button>\s*<h1 data-t="icon">App 图标<\/h1>\s*<ul class="group icon-grid" id="icon-grid"><\/ul>\s*$/);
});

test('网页版（没有 appIcon 口子）：设置里没有「App 图标」这一行，也不放图标', () => {
  const home = openHome();
  assert.equal(home.one('#icon-row').hidden, true);
  assert.equal(home.one('#icon-grid').innerHTML, '');
  assert.deepEqual(screen(home), ['home']);
  home.one('#open-settings').fire('click');
  assert.deepEqual(screen(home), ['settings']);
});

test('iPhone App 里：设置里有「App 图标」这一行，右边是手机上现在用的那个图标', async () => {
  const app = fakeApp({ current: 'torii' });
  const home = openHome({ appIcon: app });
  assert.equal(home.one('#icon-row').hidden, false);
  assert.equal(rowIcon(home), null); // App 还没回话
  await settle();
  assert.deepEqual(app.calls, [{}]); // 只问，不换
  assert.equal(rowIcon(home), 'icons/torii.png');
});

test('点「App 图标」这一行：进「App 图标」那一屏，记一笔历史；点「‹」、从左边往右滑都回设置', () => {
  const home = openIcons(fakeApp());
  assert.deepEqual(screen(home), ['icons']);
  assert.deepEqual(home.history.entries.map(e => e && { ...e }), [null, { view: 'settings' }, { view: 'icons' }]);
  home.one('#close-icons').fire('click');
  assert.deepEqual(screen(home), ['settings']);
  home.one('#open-icons').fire('click');
  home.history.back(); // iPhone 上从左边往右滑
  assert.deepEqual(screen(home), ['settings']);
  home.one('#close-settings').fire('click');
  assert.deepEqual(screen(home), ['home']);
});

test('记不了历史（pushState 报错）：照样进「App 图标」，点「‹」照样回设置', () => {
  const home = openIcons(fakeApp(), { noHistory: true });
  assert.deepEqual(screen(home), ['icons']);
  home.one('#close-icons').fire('click');
  assert.deepEqual(screen(home), ['settings']);
});

test('在「App 图标」那一屏刷新：还停在那一屏；网页版没有这一屏，就回首页', () => {
  assert.deepEqual(screen(openHome({ appIcon: fakeApp(), state: { view: 'icons' } })), ['icons']);
  assert.deepEqual(screen(openHome({ state: { view: 'icons' } })), ['home']);
});

test('「App 图标」那一屏：12 个，默认的红底「あ」在最前，现在用的那个打勾', async () => {
  const home = openIcons(fakeApp({ current: 'torii' }));
  assert.deepEqual(ticked(home), []); // App 还没回话：哪个都不打勾
  await settle();
  assert.deepEqual(icons(home).map(icon => icon.id), ICONS);
  assert.deepEqual(icons(home).map(icon => icon.src), ICONS.map(id => `icons/${id}.png`)); // App 打包时放进 web/icons/
  assert.deepEqual(icons(home).map(icon => icon.label), NAMES_ZH); // 读屏念的名字
  assert.deepEqual(icons(home).map(icon => icon.pressed), ICONS.map(id => String(id === 'torii')));
  assert.deepEqual(texts(home, 'icon'), ['App 图标', 'App 图标']); // 设置里那一行的名字、这一屏的标题
});

test('点另一个：叫 App 换成它，换好了它打勾，设置里那一行也换成它', async () => {
  const app = fakeApp();
  const home = openIcons(app);
  await settle();
  assert.deepEqual(ticked(home), ['default']);
  tap(home, 'fuji');
  assert.deepEqual(app.calls.at(-1), { set: 'fuji' });
  await settle();
  assert.deepEqual(ticked(home), ['fuji']);
  assert.equal(rowIcon(home), 'icons/fuji.png');
  assert.deepEqual(screen(home), ['icons']); // 换完还在这一屏
  tap(home, 'default'); // 换回默认的红底「あ」
  assert.deepEqual(app.calls.at(-1), { set: 'default' });
  await settle();
  assert.deepEqual(ticked(home), ['default']);
  assert.equal(rowIcon(home), 'icons/default.png');
});

test('点现在用的那个：不叫 App 换（不然 iPhone 又白弹一次提示框）', async () => {
  const app = fakeApp({ current: 'shiba' });
  const home = openIcons(app);
  await settle();
  tap(home, 'shiba');
  await settle();
  assert.deepEqual(app.calls, [{}]);
  assert.deepEqual(ticked(home), ['shiba']);
});

test('系统不让换：还是原来那个打勾；之后还能再点', async () => {
  const app = fakeApp({ fail: true });
  const home = openIcons(app);
  await settle();
  tap(home, 'fuji');
  await settle();
  assert.deepEqual(ticked(home), ['default']);
  assert.equal(rowIcon(home), 'icons/default.png');
  tap(home, 'torii');
  assert.deepEqual(app.calls.at(-1), { set: 'torii' });
});

test('还没换完又点了别的：先不理，等这次换完（iPhone 的提示框不会一个接一个弹）', async () => {
  const app = fakeApp();
  const home = openIcons(app);
  await settle();
  tap(home, 'fuji');
  tap(home, 'torii');
  assert.deepEqual(app.calls, [{}, { set: 'fuji' }]);
  await settle();
  assert.deepEqual(ticked(home), ['fuji']);
  tap(home, 'torii');
  await settle();
  assert.deepEqual(ticked(home), ['torii']);
});

test('英文：那一行和那一屏都叫 App Icon，读屏念英文名字；在设置里换语言，名字跟着换，打的勾不变', async () => {
  const home = openHome({ appIcon: fakeApp({ current: 'sun' }), stored: 'en' });
  await settle();
  assert.deepEqual(texts(home, 'icon'), ['App Icon', 'App Icon']);
  assert.equal(rowLabel(home), 'App Icon');
  assert.deepEqual(icons(home).map(icon => icon.label), NAMES_EN);
  home.one('#lang').value = 'zh';
  home.one('#lang').fire('change');
  assert.deepEqual(texts(home, 'icon'), ['App 图标', 'App 图标']);
  assert.equal(rowLabel(home), 'App 图标');
  assert.deepEqual(icons(home).map(icon => icon.label), NAMES_ZH);
  assert.deepEqual(ticked(home), ['sun']);
});

// ---- App 这边：图标文件、Info.plist、Xcode 项目、换图标的口子 ----

// PNG 的宽、高、颜色类型（2 = RGB 不透明，6 = 带透明）
function png(file) {
  const data = fs.readFileSync(path.join(APP, file));
  assert.equal(data.toString('latin1', 12, 16), 'IHDR', file);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colorType: data[25] };
}

test('每个能换的图标都有 120、180 像素两张（60pt 的 @2x、@3x），而且不透明（iPhone 图标透明的地方会变黑）', () => {
  for (const id of ICONS.slice(1)) {
    for (const [scale, px] of [['@2x', 120], ['@3x', 180]]) {
      assert.deepEqual(png(`ios/JapaneseStudy/icons/Icon-${id}${scale}.png`), { width: px, height: px, colorType: 2 }, `${id}${scale}`);
    }
  }
  assert.deepEqual(fs.readdirSync(path.join(APP, 'ios/JapaneseStudy/icons')).sort(),
    ICONS.slice(1).flatMap(id => [`Icon-${id}@2x.png`, `Icon-${id}@3x.png`]).sort()); // 没有多出来的
});

test('Info.plist 登记了每个能换的图标（CFBundleAlternateIcons），名字和设置里一样', () => {
  const plist = read('ios/JapaneseStudy/Info.plist');
  const block = /<key>CFBundleAlternateIcons<\/key>\s*<dict>([\s\S]*?)<\/dict>\s*<key>CFBundlePrimaryIcon<\/key>/.exec(plist);
  assert.ok(block, 'CFBundleIcons 里要先有 CFBundleAlternateIcons，再是 CFBundlePrimaryIcon');
  const entries = [...block[1].matchAll(/<key>(\w+)<\/key>\s*<dict>\s*<key>CFBundleIconFiles<\/key>\s*<array>\s*<string>([^<]+)<\/string>\s*<\/array>\s*<\/dict>/g)];
  assert.deepEqual(entries.map(([, id, file]) => [id, file]), ICONS.slice(1).map(id => [id, `Icon-${id}`]));
});

test('Xcode 项目把每张图标都打进 App（Copy Bundle Resources，放在 App 最外层，系统只在那儿找）', () => {
  const project = read('ios/JapaneseStudy.xcodeproj/project.pbxproj');
  const resources = /\/\* Resources \*\/ = \{\s*isa = PBXResourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/.exec(project)[1];
  for (const id of ICONS.slice(1)) {
    for (const scale of ['@2x', '@3x']) {
      const file = `Icon-${id}${scale}.png`;
      assert.ok(resources.includes(`/* ${file} in Resources */`), `${file} 没打进 App`);
      assert.match(project, new RegExp(`/\\* ${file} \\*/ = \\{isa = PBXFileReference; lastKnownFileType = image\\.png; path = "${file}"; sourceTree = "<group>"; \\};`));
    }
  }
  assert.match(project, /\/\* icons \*\/ = \{\s*isa = PBXGroup;[\s\S]*?path = icons;/); // 文件在 JapaneseStudy/icons/ 里
});

test('App 外壳给页面开了 appIcon 口子，换图标用系统的 setAlternateIconName', () => {
  const swift = read('ios/JapaneseStudy/JapaneseStudyApp.swift');
  assert.match(swift, /addScriptMessageHandler\(\w+\(\), contentWorld: \.page, name: "appIcon"\)/);
  assert.match(swift, /WKScriptMessageHandlerWithReply/);
  assert.match(swift, /setAlternateIconName\(/);
  assert.match(swift, /alternateIconName \?\? "default"/); // 没换过（用的 Info.plist 里的主图标）就是 default
});
