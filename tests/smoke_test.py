"""界面冒烟测试：用 WebKit（Safari 内核）模拟 iPhone 13 打开五十音页 gojuon.html，把五十音表和随机测试点一遍。
运行：python3 tests/smoke_test.py      （需要 pip install playwright && playwright install webkit）
"""
import functools
import http.server
import json
import pathlib
import re
import subprocess
import sys
import threading
import time

from playwright.sync_api import expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
# 设置里「风格」的选项：值、中文名
STYLES = {'default': '默认', 'apple': '苹果', 'facebook': 'Facebook', 'twitter': 'Twitter', 'spotify': 'Spotify',
          'duolingo': 'Duolingo', 'instagram': 'Instagram', 'applemusic': 'Apple Music'}

# 记录页面实际调用的播放：<audio> 播了哪个文件、什么速度；系统语音念了什么
RECORD_PLAYBACK = """
window.__plays = [];
const realPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  // 记页面刚设的 src：点格子、随机测试共用一个 <audio>，换文件是异步的，play() 那一刻 currentSrc 还是上一个文件
  window.__plays.push({ src: this.src || this.currentSrc, rate: this.playbackRate });
  return realPlay.call(this);
};
window.__spoken = [];
if (window.SpeechSynthesis) {  // WebKit 不让改实例上的方法，只能改原型
  const realSpeak = SpeechSynthesis.prototype.speak;
  SpeechSynthesis.prototype.speak = function (u) { window.__spoken.push(u.text); return realSpeak.call(this, u); };
}
"""


def hiragana(kana):
    """片假名换成平假名（独立按规则算，不用页面的代码）；平假名不变"""
    return ''.join(chr(ord(c) - 0x60) if 0x30A1 <= ord(c) <= 0x30F6 else c for c in kana)


# 五十音表最后「促音」「长音」两块的词：平假名 16 个（促音 6、长音 10），片假名 6 个（促音 2、长音 4）
SOKUON_WORDS = 'きて きって おと おっと かこ かっこ ハト ハット'.split()
CHOON_WORDS = 'いえ いいえ ゆき ゆうき とり とおり ここ こうこう おかあさん とけい ビル ビール コーヒー メール'.split()
WORDS = SOKUON_WORDS + CHOON_WORDS
FOREIGN_SOUNDS = 'ファ フィ フェ フォ ウィ ウェ ウォ シェ ジェ チェ ティ ディ デュ ヴ'.split()  # 外来音（只有片假名）
HIRA_WORDS = SOKUON_WORDS[:6] + CHOON_WORDS[:10]  # 平假名的表上的词，按表的顺序


def kana_audio(kana):
    """表上一格对应的音频文件（独立按规则算，不用页面的代码）：片假名按平假名算，を・ぢ・づ 用 お・じ・ず 的。
    GENKI 原声没录过的（ヴ 和促音、长音的词）用温和女声的录音。"""
    hira = hiragana(kana)
    hira = {'を': 'お', 'ぢ': 'じ', 'づ': 'ず'}.get(hira, hira)
    folder = 'audio/voices/female/' if kana in WORDS or hira == 'ゔ' else 'audio/kana/'
    return folder + '-'.join(f'{ord(c):x}' for c in hira) + '.mp3'


def plays_after_click(page, selector, wait=300):
    """清空播放记录，点一下，等 wait 毫秒，返回这一下引起的播放。"""
    page.evaluate('window.__plays = []')
    page.click(selector)
    page.wait_for_timeout(wait)
    return page.evaluate('window.__plays')


# 笔顺：这个范围里的笔画是不是都写完了（每笔的虚线偏移都收到 0）
ALL_DRAWN = """sel => [...document.querySelectorAll(sel + ' .ink path')]
  .every(p => Math.abs(parseFloat(getComputedStyle(p).strokeDashoffset) || 0) < 0.5)"""


def all_drawn(page, sel='#detail .stroke-set'):
    return page.evaluate(ALL_DRAWN, sel)


def wait_all_drawn(page, sel='#detail .stroke-set'):
    page.wait_for_function(ALL_DRAWN, arg=sel, timeout=15000)


# 等到第 2 笔正在写（第 1 笔已写完），读出这两笔的颜色，和页面的强调色（红）、墨色（黑）
COLORS_WHILE_WRITING_2ND = """async sel => {
  const paths = [...document.querySelectorAll(sel + ' .ink path')];
  const offset = p => parseFloat(getComputedStyle(p).strokeDashoffset) || 0;
  const resolve = v => { const d = document.createElement('div'); d.style.color = v; document.body.append(d);
                         const c = getComputedStyle(d).color; d.remove(); return c; };
  for (let i = 0; i < 900; i++) {
    const o = offset(paths[1]);
    if (offset(paths[0]) < 0.5 && o > 1 && o < paths[1].getTotalLength()) {
      return { writing: getComputedStyle(paths[1]).stroke, done: getComputedStyle(paths[0]).stroke,
               accent: resolve('var(--accent)'), ink: resolve('var(--ink)') };
    }
    await new Promise(r => requestAnimationFrame(r));
  }
  return null;
}"""

# 点一下这组格子（重写），读出每一笔什么时候开始写、写多久（毫秒）
REPLAY_TIMING = """sel => {
  const set = document.querySelector(sel);
  set.click();
  return [...set.querySelectorAll('.ink path')].map(p => {
    const t = p.getAnimations()[0].effect.getTiming();
    return [t.delay, t.duration];
  });
}"""


# 顺序播放用：不真的出声。<audio> 一 play 就记下放的是哪个文件；「放完了」(ended) 由测试来触发
FAKE_AUDIO = """
window.__plays = [];
HTMLMediaElement.prototype.play = function () {
  window.__plays.push([this.src, this.playbackRate]);
  window.__media = this;
  return Promise.resolve();
};
"""

# 高亮格子的底色、边框，和页面的浅红底（--accent-soft）、红色（--accent）
READING_LOOK = """() => {
  const resolve = (prop, v) => { const d = document.createElement('div'); d.style[prop] = v; document.body.append(d);
                                 const c = getComputedStyle(d)[prop]; d.remove(); return c; };
  const s = getComputedStyle(document.querySelector('#chart .cell.reading'));
  return { bg: s.backgroundColor, border: s.borderTopColor,
           soft: resolve('backgroundColor', 'var(--accent-soft)'), accent: resolve('color', 'var(--accent)') };
}"""

# 正在读的那格离屏幕正中间多远（像素）
READING_OFF_CENTER = """() => {
  const r = document.querySelector('#chart .cell.reading').getBoundingClientRect();
  return Math.abs(r.top + r.height / 2 - innerHeight / 2);
}"""


def reading(page):
    """正在读（高亮）的格子。"""
    return page.eval_on_selector_all('#chart .cell.reading', 'cs => cs.map(c => c.dataset.kana)')


def played(page):
    """放过的文件，按顺序（去掉 http://主机/ 前缀）。"""
    return [src.split('/', 3)[3] for src, _ in page.evaluate('window.__plays')]


def rates(page):
    """每次放的倍速，按顺序。"""
    return [rate for _, rate in page.evaluate('window.__plays')]


def finish_clip(page):
    """当前这个音放完了：触发 ended，再把页面里的时间往前拨 1 秒（读完一个会停一下再读下一个）。"""
    page.evaluate("window.__media.dispatchEvent(new Event('ended'))")
    page.clock.run_for(1000)


def check_play_all(browser, p, url):
    """五十音表的「播放」：从第一个字开始一个个读，读到哪个格子就高亮哪个；平假名、片假名都能用。"""
    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(FAKE_AUDIO)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.install()
    page.goto(url, wait_until='domcontentloaded')

    # 表上面那一行只有「播放」、倍速、排列方式（没有提示文字），挨在一起、同一行，最右边和表对齐
    btn = page.locator('#play-all')
    expect(btn).to_have_text('播放')
    expect(page.locator('.chart-bar')).not_to_contain_text('GENKI')
    b, r, lay = (page.locator(sel).bounding_box() for sel in ('#play-all', '#play-rate', '#chart-layout'))
    chart = page.locator('#chart').bounding_box()
    assert abs((lay['x'] + lay['width']) - (chart['x'] + chart['width'])) <= 1, ('排列方式没靠右', lay, chart)
    for left, right in ((b, r), (r, lay)):
        assert 0 <= right['x'] - (left['x'] + left['width']) <= 12, ('没挨在一起', left, right)
        assert abs((left['y'] + left['height'] / 2) - (right['y'] + right['height'] / 2)) <= 2, ('不在同一行', left, right)

    # 点「播放」：读 あ，あ 那格高亮（浅红底、红边），按钮变成「停止」
    btn.click()
    assert played(page) == [kana_audio('あ')], played(page)
    assert reading(page) == ['あ']
    look = page.evaluate(READING_LOOK)
    assert look['bg'] == look['soft'] and look['border'] == look['accent'], look
    expect(btn).to_have_text('停止')

    # あ 放完，停一下读 い：高亮跟着走
    finish_clip(page)
    assert played(page) == [kana_audio(k) for k in 'あい'], played(page)
    assert reading(page) == ['い']

    # 切到片假名：高亮留在同一格（イ），接着读 ウ
    page.click('[data-script="kata"]')
    assert reading(page) == ['イ']
    finish_clip(page)
    assert played(page)[-1] == kana_audio('ウ') and reading(page) == ['ウ'], (played(page), reading(page))

    # 页面跟着滚：读到 ル（ら行），那一格在屏幕中间
    for _ in range(38):
        finish_clip(page)
    assert reading(page) == ['ル'], reading(page)
    page.wait_for_timeout(800)  # 等平滑滚动停下来
    assert page.evaluate(READING_OFF_CENTER) <= 2, ('页面没跟过去', page.evaluate(READING_OFF_CENTER))

    # 用户自己一拖就不再跟：拖回最上面，接着读到 ン，页面停在拖到的地方
    page.evaluate("scrollTo({ top: 0, behavior: 'instant' })")
    page.wait_for_timeout(100)  # 等页面收到 scroll 事件
    for _ in range(5):
        finish_clip(page)
    assert reading(page) == ['ン'], reading(page)
    page.wait_for_timeout(800)
    assert page.evaluate('scrollY') == 0, ('页面被拉回读到的那格了', page.evaluate('scrollY'))

    # 再点一下「停止」：高亮没了，按钮变回「播放」，不再往下读
    btn.click()
    expect(btn).to_have_text('播放')
    assert reading(page) == []
    n = len(played(page))
    finish_clip(page)
    assert len(played(page)) == n, played(page)[n:]

    # 再点「播放」从头读；读的时候点别的格子：顺序播放停下，只放点的那个
    btn.click()
    assert played(page)[n:] == [kana_audio('ア')] and reading(page) == ['ア'], (played(page)[n:], reading(page))
    page.click('#chart .cell[data-kana="カ"]')
    expect(btn).to_have_text('播放')
    assert reading(page) == []
    finish_clip(page)
    assert played(page)[n:] == [kana_audio('ア'), kana_audio('カ')], played(page)[n:]

    # 读的时候切到别的页：停下
    btn.click()
    page.click('[data-tab="quiz"]')
    page.click('[data-tab="chart"]')
    expect(btn).to_have_text('播放')
    assert reading(page) == []
    n = len(played(page))
    finish_clip(page)
    assert len(played(page)) == n, played(page)[n:]

    # 平假名从头读到尾：表里 104 个字、再接促音、长音的 16 个词，按顺序每个读一遍，读完按钮变回「播放」
    page.click('[data-script="hira"]')
    order = page.eval_on_selector_all('#chart .cell[data-kana]', 'cs => cs.map(c => c.dataset.kana)')
    assert len(order) == 120
    assert order[-16:] == HIRA_WORDS, order[-16:]
    page.evaluate('window.__plays = []')
    btn.click()
    for _ in range(len(order) - 1):
        finish_clip(page)
    assert reading(page) == [order[-1]], reading(page)
    page.wait_for_timeout(800)  # 上次拖过，这次重新点的「播放」：页面又跟着滚，一直跟到最底下
    assert page.evaluate('document.documentElement.scrollHeight - innerHeight - scrollY') <= 2
    finish_clip(page)
    assert played(page) == [kana_audio(k) for k in order]
    assert reading(page) == []
    expect(btn).to_have_text('播放')

    assert not errors, f'页面报错：{errors}'
    context.close()


def check_play_rate(browser, p, url):
    """「播放」右边的倍速：默认 1x，还有 1.5x、2x。声音和两个字之间的停顿一起变快；记住选的；单点格子还是原速。"""
    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(FAKE_AUDIO)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.install()
    page.goto(url, wait_until='domcontentloaded')
    page.clock.pause_at(time.time() * 1000 + 60_000)  # 停住页面里的时间，只在测试拨动时往前走
    ended = "window.__media.dispatchEvent(new Event('ended'))"

    rate = page.locator('#play-rate')
    expect(rate.locator('option')).to_have_text(['1x', '1.5x', '2x'])
    expect(rate).to_have_value('1')

    # 1x：原速放，读完停 0.4 秒再读下一个
    page.click('#play-all')
    assert rates(page) == [1], rates(page)
    page.evaluate(ended)
    page.clock.run_for(350)
    assert rates(page) == [1], '1x 停顿不到 0.4 秒就读下一个了'
    page.clock.run_for(100)
    assert rates(page) == [1, 1], rates(page)

    # 读的时候换成 2x：正在放的马上变快；下一个 2 倍速放，停顿也减半（0.2 秒）
    rate.select_option('2')
    assert page.evaluate('window.__media.playbackRate') == 2
    page.evaluate(ended)
    page.clock.run_for(150)
    assert rates(page) == [1, 1], '2x 停顿不到 0.2 秒就读下一个了'
    page.clock.run_for(100)
    assert rates(page) == [1, 1, 2], ('2x 停顿没有减半', rates(page))

    # 倍速只管「播放」：单点一个格子还是原速
    page.click('#chart .cell[data-kana="か"]')
    assert rates(page)[-1] == 1, rates(page)

    # 刷新后还是 2x，接着用
    page.reload(wait_until='domcontentloaded')
    expect(rate).to_have_value('2')
    page.click('#play-all')
    assert rates(page) == [2], rates(page)
    page.click('#play-all')

    # 1.5x
    rate.select_option('1.5')
    page.evaluate('window.__plays = []')
    page.click('#play-all')
    assert rates(page) == [1.5], rates(page)
    page.click('#play-all')

    # 存的值不对（手动改坏、以后改了选项）就用 1x
    page.evaluate("""localStorage.setItem('gojuon:v1', JSON.stringify(
        Object.assign(JSON.parse(localStorage.getItem('gojuon:v1') || '{}'), { rate: 3 })))""")
    page.reload(wait_until='domcontentloaded')
    expect(rate).to_have_value('1')

    assert not errors, f'页面报错：{errors}'
    context.close()


def check_settings(browser, p, base):
    """首页右上角的齿轮 → 设置：三行（风格、语言、声音）；点「‹」或往右滑（浏览器的后退）回首页。
    语言选 English：设置、首页、点进去的五十音都变英文。最窄的 iPhone（SE）上，每种风格的英文大标题和齿轮也挤得下一行"""
    context = browser.new_context(**p.devices['iPhone 13'])
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    home, settings = page.locator('#home'), page.locator('#settings')
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    expect(settings).to_be_hidden()
    title, gear = page.locator('#home h1').bounding_box(), page.locator('#open-settings').bounding_box()
    assert abs(title['y'] + title['height'] / 2 - gear['y'] - gear['height'] / 2) < 4, ('齿轮要和大标题在同一行', title, gear)
    assert page.viewport_size['width'] - gear['x'] - gear['width'] < 16, ('齿轮要靠右', gear)

    page.click('#open-settings')
    expect(home).to_be_hidden()
    expect(page.locator('#settings h1')).to_have_text('设置')
    expect(page.locator('#settings .row:visible .label')).to_have_text(['风格', '语言', '声音'])  # 「App 图标」只在 iPhone App 里有
    expect(page.locator('#style-value')).to_have_text('默认')
    expect(page.locator('#lang-value')).to_have_text('中文')
    page.select_option('#lang', 'en')
    expect(page.locator('#settings h1')).to_have_text('Settings')
    expect(page.locator('#settings .row:visible .label')).to_have_text(['Style', 'Language', 'Voice'])
    expect(page.locator('#lang-value')).to_have_text('English')
    page.go_back()  # iPhone 上从左边往右滑
    expect(home).to_be_visible()
    expect(settings).to_be_hidden()
    expect(page.locator('#home h1')).to_have_text('Japanese Study')
    page.click('a[data-page]')
    expect(page).to_have_url(re.compile(r'gojuon\.html\?from=home&lang=en$'))
    expect(page.locator('.brand [data-t="brand"]')).to_have_text('Kana')
    page.go_back()
    page.click('#open-settings')
    page.select_option('#lang', 'zh')
    page.click('#close-settings')
    expect(home).to_be_visible()
    expect(page.locator('#home h1')).to_have_text('日语学习')
    assert not errors, f'页面报错：{errors}'
    context.close()

    context = browser.new_context(**p.devices['iPhone SE'])
    context.add_init_script("localStorage.setItem('app:lang', 'en')")
    page = context.new_page()
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    for style in STYLES:
        page.click('#open-settings')
        page.select_option('#style', style)
        page.click('#close-settings')
        expect(page.locator('#home')).to_be_visible()
        lines = page.evaluate("(h => h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight === 'normal' ? getComputedStyle(h).fontSize : getComputedStyle(h).lineHeight))(document.querySelector('#home h1'))")
        assert lines < 1.6, f'{style}：iPhone SE 上「Japanese Study」折成了两行'
    context.close()


# 首页上假的「本地功能」格子：测排法用，不管这台电脑的 local/ 里登记了什么
def route_local_apps(context, count):
    apps = [{'page': f'test-{i}.html', 'icon': '一二三四五六七八'[i], 'name': f'Test {i + 1}'} for i in range(count)]
    body = 'window.LOCAL_APPS = ' + json.dumps(apps, ensure_ascii=False) + ';'
    context.route('**/local/apps.js', lambda route: route.fulfill(content_type='text/javascript; charset=utf-8', body=body))


def check_home_grid(browser, p, base):
    """首页的格子像 iPhone 桌面：一排四个（最窄的 SE 一排三个），位置固定，格子少也不会散开；
    最左边那个离屏幕边的空和格子之间的空一样大，一排放满时最右边那个离右边也一样。
    大屏 iPhone、iPhone 13、SE 都这样，英文名字不挤在一起，页面不左右晃"""
    screens = (('iPhone 13', {'width': 430, 'height': 932}, 4), ('iPhone 13', None, 4), ('iPhone SE', None, 3))
    for device, viewport, per_row in screens:
        for extra in (1, per_row + 1):  # 一共两个格子（现在这样）；一共一排多，折到第二排
            context = browser.new_context(**{**p.devices[device], **({'viewport': viewport} if viewport else {})})
            route_local_apps(context, extra)
            context.add_init_script("localStorage.setItem('app:lang', 'en')")
            page = context.new_page()
            page.goto(f'{base}/index.html', wait_until='domcontentloaded')
            expect(page.locator('#home .icon')).to_have_count(1 + extra)
            width = page.viewport_size['width']
            where = (device, width, f'{1 + extra} 个格子')
            icons = page.evaluate('[...document.querySelectorAll("#home .icon")].map(e => e.getBoundingClientRect().toJSON())')
            names = page.evaluate(f'[...document.querySelectorAll("#home .name")].map({TEXT_BOX})')
            left = icons[0]['x']
            gap = icons[1]['x'] - icons[0]['x'] - icons[0]['width']
            assert left >= 20, (where, '最左边的格子离屏幕边太近', left)
            assert abs(gap - left) <= 2, (where, '格子之间的空要和两边一样大', left, gap)
            if len(icons) > per_row:
                row = [b for b in icons if abs(b['y'] - icons[0]['y']) < 1]
                assert len(row) == per_row, (where, f'一排要放 {per_row} 个', len(row))
                right = width - row[-1]['x'] - row[-1]['width']
                assert abs(right - left) <= 2, (where, '最右边那个离右边也一样远', left, right)
                second = icons[per_row]
                assert abs(second['x'] - left) < 1 and second['y'] > icons[0]['y'], (where, '第二排从最左边开始', second)
            for a, b in zip(names, names[1:]):
                if abs(a['y'] - b['y']) < 1:
                    assert a['x'] + a['width'] + 4 <= b['x'], (where, '名字挤在一起', a, b)
            assert page.evaluate('document.documentElement.scrollWidth') <= width, (where, '页面左右晃')
            context.close()


# 假装在 iPhone App 里：App 给页面开的换图标口子（window.webkit.messageHandlers.appIcon），过一会儿才回话，像真的 App
FAKE_APP_ICON = """
window.__iconCalls = [];
window.webkit = { messageHandlers: { appIcon: { postMessage(message) {
  window.__iconCalls.push(JSON.stringify(message));
  if (message.set) window.__icon = message.set;
  return new Promise(resolve => setTimeout(() => resolve(window.__icon || 'default'), 50));
} } } };
"""
APP_ICONS = ['default', 'book', 'fuji', 'tanuki', 'samurai', 'shiba', 'redpanda', 'festival', 'kabuto', 'torii', 'sun', 'fan']


def route_app_icons(context):
    """App 打包时才把图标的小图拷进 web/icons/（ios/copy_web.sh）；这里照样从 ios/JapaneseStudy 里拿"""
    def fulfill(route):
        name = route.request.url.rsplit('/', 1)[1][:-len('.png')]
        src = ROOT / 'ios' / 'JapaneseStudy' / ('AppIcon60x60@3x.png' if name == 'default' else f'icons/Icon-{name}@3x.png')
        route.fulfill(status=200, content_type='image/png', body=src.read_bytes()) if src.exists() else route.fulfill(status=404)
    context.route('**/icons/*.png', fulfill)


def check_app_icon(browser, p, base):
    """设置里第三行「App 图标」：网页版没有这一行。iPhone App 里它和「风格」「语言」在同一张卡片里，右边是现在用的图标；
    点这一行进另一屏：12 个图标，4 个一排，现在用的那个打勾，点别的就叫 App 换；「‹」或往右滑回设置，那一行也换成新的。
    最窄的 iPhone（SE）上、每种风格、英文：那一行一行放得下，图标都在卡片里，页面不会左右晃"""
    context = browser.new_context(**p.devices['iPhone 13'])
    page = context.new_page()
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    page.click('#open-settings')
    expect(page.locator('#icon-row')).to_be_hidden()
    expect(page.locator('#settings .row:visible')).to_have_count(3)  # 风格、语言、声音
    expect(page.locator('.app-icon')).to_have_count(0)
    context.close()

    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(FAKE_APP_ICON)
    route_app_icons(context)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    page.click('#open-settings')
    rows = page.locator('#settings .group > .row')
    expect(page.locator('#settings .group > .row:visible .label')).to_have_text(['风格', '语言', 'App 图标', '声音'])
    expect(page.locator('#settings .group')).to_have_count(1)  # 只有一张卡片
    card, above, row, below = (page.locator('#settings .group').bounding_box(), rows.nth(1).bounding_box(),
                               page.locator('#icon-row').bounding_box(), rows.nth(3).bounding_box())
    assert abs(row['y'] - above['y'] - above['height']) < 1.5, ('紧挨着「语言」那一行', above, row)
    assert abs(below['y'] - row['y'] - row['height']) < 1.5, ('下面紧挨着「声音」那一行', row, below)
    assert card['y'] <= row['y'] and row['y'] + row['height'] < card['y'] + card['height'], ('在卡片里', card, row)
    expect(page.locator('#icon-value')).to_have_attribute('src', 'icons/default.png')
    page.wait_for_function("document.querySelector('#icon-value').naturalWidth === 180")
    value = page.locator('#icon-value').bounding_box()
    assert abs(row['y'] + row['height'] / 2 - value['y'] - value['height'] / 2) < 1.5, ('小图标在这一行正中', row, value)
    assert row['x'] + row['width'] - value['x'] - value['width'] < 40, ('小图标靠右', row, value)

    page.click('#icon-row')  # 点这一行哪儿都行
    expect(page.locator('#icons')).to_be_visible()
    expect(page.locator('#settings')).to_be_hidden()
    expect(page.locator('#icons h1')).to_have_text('App 图标')
    icons = page.locator('.app-icon')
    expect(icons).to_have_count(len(APP_ICONS))
    assert [icons.nth(i).get_attribute('data-icon') for i in range(len(APP_ICONS))] == APP_ICONS
    expect(page.locator('.app-icon[aria-pressed="true"]')).to_have_attribute('data-icon', 'default')
    page.wait_for_function("[...document.querySelectorAll('.app-icon img')].every(img => img.complete && img.naturalWidth === 180)")
    boxes = [icons.nth(i).bounding_box() for i in range(len(APP_ICONS))]
    lines = sorted({round(b['y']) for b in boxes})
    assert len(lines) == 3 and all(sum(round(b['y']) == y for b in boxes) == 4 for y in lines), ('要 4 个一排、3 排', boxes)
    assert all(56 <= b['width'] <= 64 and abs(b['width'] - b['height']) < 1 for b in boxes), boxes
    expect(page.locator('.tick:visible')).to_have_count(1)  # 只有打勾的那个有勾
    expect(page.locator('.app-icon[data-icon="default"] .tick')).to_be_visible()

    page.click('.app-icon[data-icon="torii"]')
    expect(page.locator('.app-icon[aria-pressed="true"]')).to_have_attribute('data-icon', 'torii')
    expect(page.locator('.app-icon[data-icon="torii"] .tick')).to_be_visible()
    assert page.evaluate('window.__iconCalls') == ['{}', '{"set":"torii"}'], page.evaluate('window.__iconCalls')
    page.click('.app-icon[data-icon="torii"]')  # 点现在用的那个：不叫 App
    page.wait_for_timeout(200)
    assert page.evaluate('window.__iconCalls') == ['{}', '{"set":"torii"}'], page.evaluate('window.__iconCalls')
    page.click('#close-icons')
    expect(page.locator('#settings')).to_be_visible()
    expect(page.locator('#icons')).to_be_hidden()
    expect(page.locator('#icon-value')).to_have_attribute('src', 'icons/torii.png')
    page.click('#open-icons')
    page.go_back()  # iPhone 上从左边往右滑
    expect(page.locator('#settings')).to_be_visible()
    page.select_option('#lang', 'en')
    expect(page.locator('#settings .group > .row:visible .label')).to_have_text(['Style', 'Language', 'App Icon', 'Voice'])
    page.click('#open-icons')
    expect(page.locator('#icons h1')).to_have_text('App Icon')
    expect(page.locator('.app-icon[data-icon="torii"]')).to_have_attribute('aria-label', 'Torii')
    expect(page.locator('.app-icon[aria-pressed="true"]')).to_have_attribute('data-icon', 'torii')
    page.go_back()
    page.click('#close-settings')
    expect(page.locator('#home')).to_be_visible()
    assert not errors, f'页面报错：{errors}'
    context.close()

    context = browser.new_context(**p.devices['iPhone SE'])
    context.add_init_script(FAKE_APP_ICON)
    context.add_init_script("localStorage.setItem('app:lang', 'en')")
    route_app_icons(context)
    page = context.new_page()
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    page.click('#open-settings')
    for style in STYLES:
        page.select_option('#style', style)
        expect(page.locator('#icon-value')).to_be_visible()
        row, label = page.locator('#icon-row').bounding_box(), page.locator('#icon-row .label').bounding_box()
        assert row['height'] < 56 and label['height'] < 30, (style, '「App Icon」那一行折成了两行', row, label)
        page.click('#open-icons')
        expect(page.locator('.app-icon[aria-pressed="true"]')).to_have_count(1)
        grid = page.locator('#icon-grid').bounding_box()
        for i in range(len(APP_ICONS)):
            b = page.locator('.app-icon').nth(i).bounding_box()
            assert b['width'] >= 48, (style, b)
            assert grid['x'] + 8 <= b['x'] and b['x'] + b['width'] <= grid['x'] + grid['width'] - 8, (style, '图标出了卡片', b, grid)
        assert page.evaluate('document.documentElement.scrollWidth') <= page.viewport_size['width'], (style, '页面左右晃')
        page.click('#close-icons')
        expect(page.locator('#settings')).to_be_visible()
    context.close()


# 设置里「声音」的选项：值、中文名、英文名
VOICES = {'genki': ('GENKI 原声', 'GENKI original'), 'female': ('温和女声', 'Gentle female'), 'male': ('标准男声', 'Standard male'),
          'elder': ('老年男声', 'Elderly male'), 'anime': ('动漫女声', 'Anime girl'), 'child': ('小孩', 'Child')}

# 记下每次 play() 的 <audio>（不拦着，照样放）
KEEP_PLAYED = """
window.__played = [];
const keepPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () { window.__played.push(this); return keepPlay.call(this); };
"""

# 一个元素里的字实际占多大（.label 是 flex: 1，盒子会撑到右边，字没那么宽）
TEXT_BOX = """el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect();
  return { x: b.x, y: b.y, width: b.width, height: b.height }; }"""

# 这个网址的录音浏览器解得开吗：返回时长（秒），解不开是 -1
AUDIO_DURATION = """src => new Promise(done => {
  const a = new Audio();
  a.onloadedmetadata = () => done(a.duration);
  a.onerror = () => done(-1);
  a.src = src;
})"""


def voice_audio(kana, voice):
    """某个 AI 声音里一格的录音（独立按规则算）：文件名和 GENKI 原声的一样，放在 audio/voices/<声音>/"""
    return f'audio/voices/{voice}/' + kana_audio(kana).rsplit('/', 1)[1]


def last_played(page):
    return page.evaluate('window.__played.length ? window.__played.at(-1).src : null')


def route_web_build(context):
    """网页版（node tools/make_artifact.js 打包到 build/artifact/）：那里有的用它（首页、五十音页、声音包），没有的用 app 里的"""
    web = ROOT / 'build' / 'artifact'
    def fulfill(route):
        rel = route.request.url.split('/build/artifact/', 1)[1].split('?', 1)[0]
        path = web / rel if (web / rel).is_file() else ROOT / rel
        route.fulfill(path=str(path)) if path.is_file() else route.fulfill(status=404)
    context.route(re.compile(r'.*/build/artifact/.*'), fulfill)


def check_voice(browser, p, base):
    """设置里的「声音」：卡片最后一行；选一种马上读一声「あ」，点进五十音以后点格子、「播放」都用这个声音的录音，录音浏览器解得开、不削波。
    网页版每种声音一个包，放的是 data: 网址；<audio> 放不了 data: 时改用 Web Audio，照样出声（不会退成系统语音）。
    最窄的 iPhone（SE）上、每种风格、中英文：这一行一行放得下，名字和选的声音不重叠，页面不左右晃"""
    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(KEEP_PLAYED)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    page.click('#open-settings')
    rows = page.locator('#settings .group > .row:visible')
    expect(rows).to_have_count(3)
    card, last, first = page.locator('#settings .group').bounding_box(), rows.nth(2).bounding_box(), rows.nth(0).bounding_box()
    expect(rows.nth(2).locator('.label')).to_have_text('声音')
    assert abs(card['y'] + card['height'] - last['y'] - last['height']) < 2, ('「声音」在卡片里，是最后一行', card, last)
    assert abs(last['height'] - first['height']) < 1, ('和「风格」一样高', first, last)
    expect(page.locator('#voice-value')).to_have_text('GENKI 原声')
    assert page.evaluate('window.__played.length') == 0, '打开设置不该出声'
    for voice, (zh, _) in VOICES.items():
        page.select_option('#voice', voice)
        expect(page.locator('#voice-value')).to_have_text(zh)
        want = kana_audio('あ') if voice == 'genki' else voice_audio('あ', voice)
        page.wait_for_function('n => window.__played.length === n', arg=list(VOICES).index(voice) + 1)
        assert last_played(page).endswith(want), (voice, last_played(page))
        assert page.evaluate(AUDIO_DURATION, want) > 0.2, (voice, '这一声「あ」的文件解不开')
    page.select_option('#voice', 'female')
    assert page.evaluate("localStorage.getItem('app:voice')") == 'female'
    page.click('#close-settings')
    page.click('a[data-page]')
    expect(page).to_have_url(re.compile(r'gojuon\.html\?from=home&voice=female$'))
    page.click('#chart .cell[data-kana="か"]')
    page.wait_for_function("window.__played.length && window.__played.at(-1).src.includes('/audio/voices/female/')")
    assert last_played(page).endswith(voice_audio('か', 'female')), last_played(page)
    page.click('#play-all')
    page.wait_for_function(f"window.__played.at(-1).src.endsWith('{voice_audio('あ', 'female')}')")
    page.click('#play-all')
    for voice in VOICES:  # 每种声音表上每一格的录音浏览器都解得开、长短合理；解出来不削波（采样碰到满刻度 ±1 就是破音）
        if voice == 'genki':
            continue
        bad, clipped = page.evaluate("""async files => {
          // 按录音本来的 44.1 kHz 解（不重采样）；浏览器解出来超过 ±1 的采样会截成 ±1，所以数碰到 ±1 的
          const bad = [], clipped = [], ctx = new OfflineAudioContext(1, 1, 44100);
          for (const [f, longest] of files) {
            const d = await new Promise(done => { const a = new Audio(); a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(-1); a.src = f; });
            if (!(d > 0.15 && d < longest)) { bad.push([f, d]); continue; }
            const pcm = (await ctx.decodeAudioData(await (await fetch(f)).arrayBuffer())).getChannelData(0);
            const full = pcm.filter(v => Math.abs(v) >= 1).length;
            if (full) clipped.push([f, full]);
          }
          return [bad, clipped];
        }""", [[voice_audio(k, voice), 1.5] for k in ALL_KANA + FOREIGN_SOUNDS] + [[voice_audio(w, voice), 2.5] for w in WORDS])
        assert not bad, (voice, bad)
        assert not clipped, (voice, '削波（文件，碰到满刻度的采样数）', clipped)
    assert not errors, f'页面报错：{errors}'
    context.close()

    # 网页版：声音打成包，放的是 data: 网址
    subprocess.run(['node', str(ROOT / 'tools' / 'make_artifact.js')], cwd=ROOT, check=True, capture_output=True)
    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(KEEP_PLAYED)
    route_web_build(context)
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/build/artifact/gojuon.html?from=home&voice=child', wait_until='domcontentloaded')
    page.wait_for_function('window.KANA_VOICES && window.KANA_VOICES.child')
    page.click('#chart .cell[data-kana="か"]')
    page.wait_for_function('window.__played.length > 0')
    src = last_played(page)
    assert src.startswith('data:audio/mpeg;base64,'), src[:60]
    packed = page.evaluate(f"window.KANA_VOICES.child['{voice_audio('か', 'child')}']")
    assert src == 'data:audio/mpeg;base64,' + packed
    assert packed == __import__('base64').b64encode((ROOT / voice_audio('か', 'child')).read_bytes()).decode()
    assert page.evaluate(AUDIO_DURATION, src) > 0.2
    assert not errors, f'页面报错：{errors}'
    context.close()

    # 网页版里 <audio> 放不了 data: 网址：改用 Web Audio 解开放，不退成系统语音
    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(RECORD_PLAYBACK)
    context.add_init_script("""
window.__webAudio = [];
const realStart = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function (...args) { window.__webAudio.push(this.buffer.duration); return realStart.apply(this, args); };
const refuse = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  return (this.src || '').startsWith('data:') ? Promise.reject(new DOMException('blocked', 'NotSupportedError')) : refuse.call(this);
};
""")
    route_web_build(context)
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/build/artifact/gojuon.html?voice=elder', wait_until='domcontentloaded')
    page.wait_for_function('window.KANA_VOICES && window.KANA_VOICES.elder')
    page.click('#chart .cell[data-kana="な"]')
    page.wait_for_function('window.__webAudio.length > 0')
    assert 0.2 < page.evaluate('window.__webAudio[0]') < 1.5, page.evaluate('window.__webAudio')
    assert page.evaluate('window.__spoken') == []
    assert not errors, f'页面报错：{errors}'
    context.close()

    # 最窄的 iPhone 上：每种风格、中英文、每种声音的名字，这一行都放得下
    context = browser.new_context(**p.devices['iPhone SE'])
    page = context.new_page()
    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    page.click('#open-settings')
    row = page.locator('#settings .group > .row:visible').last
    for lang in ['zh', 'en']:
        page.select_option('#lang', lang)
        for style in STYLES:
            page.select_option('#style', style)
            for voice, names in VOICES.items():
                page.select_option('#voice', voice)
                expect(page.locator('#voice-value')).to_have_text(names[lang == 'en'])
                box, label, value = row.bounding_box(), row.locator('.label').evaluate(TEXT_BOX), page.locator('#voice-value').bounding_box()
                assert box['height'] < 56 and label['height'] < 30 and value['height'] < 30, (lang, style, voice, '折成了两行', box, label, value)
                assert label['x'] + label['width'] + 6 <= value['x'], (lang, style, voice, '名字和选的声音挤在一起', label, value)
                assert value['x'] + value['width'] <= box['x'] + box['width'], (lang, style, voice, '选的声音出了卡片', value, box)
            assert page.evaluate('document.documentElement.scrollWidth') <= page.viewport_size['width'], (lang, style, '页面左右晃')
    context.close()


def check_strokes(browser, p, base):
    """详情页的笔顺：平假名、片假名两组同时写（每组第一笔都没有延迟），格子在卡片里居中；
    卡片右上角的「重放」点了两组一起从头再写。读音那一行只有一个按钮：喇叭加罗马音"""
    context = browser.new_context(**p.devices['iPhone 13'])
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/gojuon.html', wait_until='domcontentloaded')
    page.click('.seg [data-script="all"]')
    page.locator('#chart .cell-info[data-detail="う"]').click()
    expect(page.locator('#detail')).to_be_visible()
    first_strokes = """() => [...document.querySelectorAll('#detail .stroke-set')].map(set => {
        const a = set.querySelector('.ink path').getAnimations()[0];
        return a ? { delay: a.effect.getTiming().delay, time: a.currentTime } : null;
    })"""
    first = page.evaluate(first_strokes)
    assert len(first) == 2 and all(f and f['delay'] == 0 for f in first), ('平假名、片假名要同时开始写', first)
    expect(page.locator('#detail-speak')).to_have_text('u')
    card = page.locator('#detail .info').first.bounding_box()
    title = page.locator('#detail .info h3').first.bounding_box()
    replay = page.locator('#detail .stroke-replay')
    expect(replay).to_have_text('重放')
    box = replay.bounding_box()
    assert card['x'] + card['width'] - box['x'] - box['width'] < 24 and box['y'] - card['y'] < 20, ('「重放」在笔顺卡片右上角', card, box)
    assert abs(title['y'] + title['height'] / 2 - box['y'] - box['height'] / 2) < 4, ('「重放」和「笔顺」在同一行', title, box)
    gaps = page.evaluate('''() => {
        const sets = [...document.querySelectorAll('#detail .stroke-set')].map(s => s.getBoundingClientRect());
        const row = document.querySelector('#detail .strokes').getBoundingClientRect();
        return { left: Math.min(...sets.map(r => r.left)) - row.left, right: row.right - Math.max(...sets.map(r => r.right)),
                 note: getComputedStyle(document.querySelector('#detail .stroke-note')).textAlign };
    }''')
    assert abs(gaps['left'] - gaps['right']) < 2 and gaps['note'] == 'center', ('笔顺格子、说明要居中', gaps)
    page.wait_for_timeout(1500)  # 第一笔早就写完了
    replay.click()
    again = page.evaluate(first_strokes)
    assert all(f and f['delay'] == 0 and f['time'] < 400 for f in again), ('「重放」：两组都从第一笔重新写', again)
    assert not errors, f'页面报错：{errors}'
    context.close()


def check_quiz_detail(browser, p, base):
    """随机测试：显示读音后「听发音」右边是「看详情」，两个按钮同一行、在字卡里居中（最窄的 320 宽、英文、八种风格都放得下）；
    点「看详情」打开这道题的字的详情（片假名的题也是平假名、片假名一起看），关掉回来还是这道题、读音还显示着"""
    context = browser.new_context(**p.devices['iPhone 13'])
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/gojuon.html', wait_until='domcontentloaded')
    page.click('.seg [data-script="all"]')
    page.click('[data-tab="quiz"]')
    kana = page.locator('#quiz-kana')
    detail = page.locator('#quiz-detail')
    expect(detail).to_be_hidden()  # 没显示读音前跟读音一起藏着
    while hiragana(kana.inner_text()) == kana.inner_text():  # 翻到一道片假名的题
        page.click('#quiz-btn')
        page.click('#quiz-btn')
    shown, progress = kana.inner_text(), page.locator('#quiz-progress').inner_text()
    page.click('#quiz-btn')
    expect(detail).to_have_text('看详情')
    detail.click()
    expect(page.locator('#detail')).to_be_visible()
    expect(page.locator('#detail-hira')).to_have_text(hiragana(shown))
    expect(page.locator('#detail-kata')).to_have_text(shown)
    page.click('#detail-close')
    expect(page.locator('#detail')).to_be_hidden()
    expect(kana).to_have_text(shown)
    expect(page.locator('#quiz-progress')).to_have_text(progress)
    expect(page.locator('#quiz-romaji')).to_be_visible()

    # 「听发音」「看详情」「标记复习」三个一行、在字卡里居中：最窄的 320 宽、中英文、八种风格都放得下
    page.set_viewport_size({'width': 320, 'height': 640})
    for lang, label in (('zh', '看详情'), ('en', 'Details')):
        for style in STYLES:
            page.goto(f'{base}/gojuon.html?lang={lang}&style={style}', wait_until='domcontentloaded')
            page.click('#quiz-btn')
            expect(detail).to_have_text(label)
            card, speak, box, mark = (page.locator(s).bounding_box() for s in ('#quiz-card', '#quiz-speak', '#quiz-detail', '#quiz-mark'))
            for a, b in ((speak, box), (box, mark)):
                assert abs(a['y'] - b['y']) < 1 and b['x'] >= a['x'] + a['width'], (lang, style, '同一行、按顺序', a, b)
            left, right = speak['x'] - card['x'], card['x'] + card['width'] - mark['x'] - mark['width']
            assert abs(left - right) < 2 and left >= 16, (lang, style, '在字卡里居中', left, right)
    assert not errors, f'页面报错：{errors}'
    context.close()


# 一格里的字、罗马字、意思（.k .r .m）有没有出格子：返回出了格子的那几个
OUT_OF_CELL = """sel => [...document.querySelectorAll(sel)].flatMap(cell => {
  const box = cell.getBoundingClientRect();
  return [...cell.querySelectorAll('.k, .r, .m')].filter(part => {
    const r = document.createRange(); r.selectNodeContents(part); const b = r.getBoundingClientRect();
    return b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top - 0.5 || b.bottom > box.bottom + 0.5;
  }).map(part => `${cell.dataset.kana} .${part.className}`);
})"""


# 一个元素里的东西有没有左右溢出（溢出了，页面就会左右晃）
SPILLS = "sel => (e => e.scrollWidth > e.clientWidth + 1)(document.querySelector(sel))"


def check_special_readings(browser, p, base):
    """五十音表最后的几块：外来音（只有片假名，「全部」里也是）、促音、长音（一格一个词）；随机测试的新勾选项和词卡。
    最窄的 iPhone（320 宽）、中英文、八种风格：这几块格子里的字、罗马字、意思都在格子里，勾选项排成一行、「显示读音」不被底栏挡住，
    词卡里最长的词（おかあさん）在字卡里，表和随机测试里都没有东西左右溢出。
    （英文的 Facebook、Twitter、Duolingo 风格，320 宽时页头本来就宽出几像素，这里不管页头）"""
    context = browser.new_context(**p.devices['iPhone 13'])
    context.add_init_script(KEEP_PLAYED)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/gojuon.html', wait_until='domcontentloaded')
    expect(page.locator('#chart h2')).to_have_count(5)  # 平假名：三块假名 + 促音 + 长音，没有外来音
    page.click('.seg [data-script="kata"]')
    titles = page.locator('#chart h2').all_inner_texts()
    assert titles[-3:] == ['外来音', '促音', '长音'], titles
    # 促音、长音两个词一排：两格上沿对齐、一样高（样式不能和详情里例词那几行撞名）；片假名促音 1 排、长音 2 排
    pairs = page.evaluate("""() => { const cells = [...document.querySelectorAll('#chart .grid.cols-2 .cell')].map(c => c.getBoundingClientRect());
      const out = []; for (let i = 0; i + 1 < cells.length; i += 2) out.push([cells[i].top, cells[i + 1].top, cells[i].height, cells[i + 1].height]);
      return out; }""")
    assert len(pairs) == 3 and all(abs(a - b) < 0.5 and abs(h1 - h2) < 0.5 for a, b, h1, h2 in pairs), ('词格没对齐', pairs)
    page.click('#chart .cell[data-kana="ファ"]')
    page.wait_for_function('window.__played.length > 0')
    assert last_played(page).endswith('/audio/kana/3075-3041.mp3'), last_played(page)  # GENKI 原声

    # 随机测试：勾「加长音」，翻到一张有加粗的词卡，揭晓：罗马字里有粗体，没有「看详情」
    page.click('[data-tab="quiz"]')
    page.check('#opt-choon')
    expect(page.locator('#quiz-progress')).to_have_text(re.compile(r'^1 / 50'))
    kana = page.locator('#quiz-kana')
    for _ in range(60):
        if kana.inner_text() in ('ビール', 'コーヒー', 'メール'):
            break
        page.click('#quiz-btn')
        page.click('#quiz-btn')
    assert kana.inner_text() in ('ビール', 'コーヒー', 'メール'), kana.inner_text()
    page.click('#quiz-btn')
    expect(page.locator('#quiz-romaji b').first).to_be_visible()
    # 揭晓后的读音本来就是粗体：多出来的音要另外标出来，看得出和别的字母不一样
    look = page.evaluate("""() => { const r = getComputedStyle(document.querySelector('#quiz-romaji')), b = getComputedStyle(document.querySelector('#quiz-romaji b'));
      return [Number(r.fontWeight), Number(b.fontWeight), r.textDecorationLine, b.textDecorationLine, r.color, b.color]; }""")
    distinct = abs(look[0] - look[1]) >= 300 or look[2] != look[3] or look[4] != look[5]  # 粗一档（800 → 900）看不出来
    assert distinct, ('揭晓后看不出多出来的音', look)
    expect(page.locator('#quiz-detail')).to_be_hidden()
    page.uncheck('#opt-choon')
    page.click('[data-tab="chart"]')

    # 320 宽时英文有几种风格的页头本来就宽出几像素，按位置点会点到底栏上：直接发 click 给按钮
    # 390 宽、英文、片假名：五个勾选项一行放不下，后面的整个藏在右边。还有没露出来的时候右边淡出一截，提示还能滑；滑到头就不淡了
    page.goto(f'{base}/gojuon.html?lang=en', wait_until='domcontentloaded')
    page.locator('[data-tab="quiz"]').dispatch_event('click')
    hint = "(o => [o.scrollWidth > o.clientWidth + 1, getComputedStyle(o).webkitMaskImage || getComputedStyle(o).maskImage])(document.querySelector('.opts'))"
    more, mask = page.evaluate(hint)
    assert more and mask not in ('', 'none'), ('勾选项还有没露出来的，却看不出来', more, mask)
    page.evaluate("(o => { o.scrollLeft = o.scrollWidth; o.dispatchEvent(new Event('scroll')); })(document.querySelector('.opts'))")
    page.wait_for_timeout(100)
    assert page.evaluate(hint)[1] in ('', 'none'), ('滑到头了还在淡出', page.evaluate(hint))
    page.locator('[data-tab="chart"]').dispatch_event('click')

    page.set_viewport_size({'width': 320, 'height': 640})
    for lang in ('zh', 'en'):
        for style in STYLES:
            page.goto(f'{base}/gojuon.html?lang={lang}&style={style}', wait_until='domcontentloaded')
            for script in ('kata', 'all'):
                page.locator(f'.seg [data-script="{script}"]').dispatch_event('click')
                out = page.evaluate(f'({OUT_OF_CELL})("#chart .grid.cols-4 .cell, #chart .cell.length-word")')
                assert not out, (lang, style, script, '出了格子', out)
                assert not page.evaluate(f'({SPILLS})("#chart")'), (lang, style, script, '表左右溢出')
            page.locator('[data-tab="quiz"]').dispatch_event('click')
            # 勾选项排成一行（窄屏左右滑着看），「显示读音」不被底栏挡住
            rows = page.evaluate("new Set([...document.querySelectorAll('.opts .chip')].filter(c => c.offsetParent).map(c => Math.round(c.getBoundingClientRect().top))).size")
            assert rows == 1, (lang, style, '勾选项换行了', rows)
            btn, bar = page.locator('#quiz-btn').bounding_box(), page.locator('.tabbar').bounding_box()
            assert btn['y'] + btn['height'] <= bar['y'], (lang, style, '「显示读音」被底栏挡住', btn, bar)
            # 词卡用最长的词（おかあさん）量：字在字卡里
            page.evaluate("""() => { const big = document.querySelector('#quiz-kana');
              big.classList.remove('long'); big.classList.add('length-word'); big.textContent = 'おかあさん'; }""")
            card = page.locator('#quiz-card').bounding_box()
            word = page.evaluate(f'({TEXT_BOX})(document.querySelector("#quiz-kana"))')
            assert card['x'] + 8 <= word['x'] and word['x'] + word['width'] <= card['x'] + card['width'] - 8, (lang, style, '词卡放不下', card, word)
            assert not page.evaluate(f'({SPILLS})("#view-quiz")'), (lang, style, '随机测试左右溢出')
            page.locator('[data-tab="chart"]').dispatch_event('click')
    assert not errors, f'页面报错：{errors}'
    context.close()


# 最后一道题以外，一直按「显示读音」「下一个」，停在最后一道题（读音还没显示）
# 按钮长什么样：底色（Instagram 是渐变）、字的颜色和大小、圆角、阴影、边框
BUTTON_LOOK = """s => { const c = getComputedStyle(document.querySelector(s));
    return { bg: c.backgroundColor, image: c.backgroundImage, ink: c.color, size: c.fontSize, weight: c.fontWeight,
             radius: c.borderTopLeftRadius, shadow: c.boxShadow, border: c.borderTopWidth + ' ' + c.borderBottomWidth }; }"""
TO_LAST_CARD = """() => {
  const at = () => document.querySelector('#quiz-progress').textContent.match(/\\d+/g).map(Number);
  while (at()[0] < at()[1]) document.querySelector('#quiz-btn').click();
}"""


def check_quiz_mark(browser, p, base):
    """随机测试的「标记复习」：点一下按下去（和勾上的选项一个颜色），再点一下恢复，点完按空格还是「下一个」；
    一轮做完，「再来一轮」上面出来「过标记内容」：大字、「再来一轮」都不挪，按钮在字卡和「再来一轮」中间；
    没标记时是灰的点不了；点它，下一轮只出标记过的字"""
    context = browser.new_context(**{**p.devices['iPhone 13'], 'viewport': {'width': 430, 'height': 932}})  # 大屏 iPhone
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'{base}/gojuon.html', wait_until='domcontentloaded')
    page.click('[data-tab="quiz"]')
    mark, review, btn, progress = (page.locator(s) for s in ('#quiz-mark', '#quiz-review', '#quiz-btn', '#quiz-progress'))
    page.click('#quiz-btn')
    expect(mark).to_have_text('标记复习')
    expect(mark).to_have_attribute('aria-pressed', 'false')
    expect(review).to_be_hidden()
    first = page.locator('#quiz-kana').inner_text()

    mark.click()
    expect(mark).to_have_attribute('aria-pressed', 'true')
    look = page.evaluate("""() => { const s = getComputedStyle(document.querySelector('#quiz-mark'));
        const d = document.createElement('div'); d.style.color = 'var(--accent)'; document.body.append(d);
        const accent = getComputedStyle(d).color; d.remove(); return { border: s.borderTopColor, accent }; }""")
    assert look['border'] == look['accent'], ('按下去是强调色的边', look)
    mark.click()
    expect(mark).to_have_attribute('aria-pressed', 'false')
    mark.click()
    expect(page.locator('#quiz-kana')).to_have_text(first)  # 点它不算点字卡
    page.keyboard.press(' ')  # 点完按空格：下一个，不是又点了一下「标记复习」
    expect(progress).to_have_text(re.compile(r'^2 / 46'))
    page.click('#quiz-btn')
    expect(mark).to_have_attribute('aria-pressed', 'false')

    # 一轮做完：「过标记内容」出来，在字卡和「再来一轮」中间，和「再来一轮」一样的按钮、一样大，中间空 16px 以上免得点错；
    # 「再来一轮」不挪（一直点它的手指不会点到别的），大字最多挪一点点
    page.evaluate(TO_LAST_CARD)
    before = {s: page.locator(s).bounding_box() for s in ('#quiz-kana', '#quiz-btn')}
    page.click('#quiz-btn')
    expect(btn).to_have_text('这一轮做完了 · 再来一轮')
    expect(review).to_be_visible()
    expect(review).to_have_text('过标记内容')
    expect(review).to_be_enabled()
    card, rv, main = (page.locator(s).bounding_box() for s in ('#quiz-card', '#quiz-review', '#quiz-btn'))
    assert card['y'] + card['height'] < rv['y'] and rv['y'] + rv['height'] < main['y'], ('按钮在字卡和「再来一轮」中间', card, rv, main)
    assert main['y'] - rv['y'] - rv['height'] >= 16, ('两个按钮中间要空 16px 以上', rv, main)
    assert abs(rv['height'] - main['height']) < 0.5 and abs(rv['width'] - main['width']) < 0.5, ('一样大', rv, main)
    assert page.evaluate(BUTTON_LOOK, '#quiz-review') == page.evaluate(BUTTON_LOOK, '#quiz-btn'), '和「再来一轮」一样的样子'
    assert abs(page.locator('#quiz-btn').bounding_box()['y'] - before['#quiz-btn']['y']) <= 1, ('「再来一轮」挪了', before['#quiz-btn'], main)
    # 大字往上让一点地方；小字有两行（ぢ・づ・を）时让得多些
    moved = before['#quiz-kana']['y'] - page.locator('#quiz-kana').bounding_box()['y']
    assert 0 <= moved <= (30 if page.locator('#quiz-sub > div').count() > 1 else 6), ('大字挪多了', moved)

    review.click()
    expect(progress).to_have_text('1 / 1 · 第 2 轮')
    expect(page.locator('#quiz-kana')).to_have_text(first)
    expect(review).to_be_hidden()
    page.click('#quiz-btn')
    expect(mark).to_have_attribute('aria-pressed', 'true')
    expect(review).to_be_visible()  # 复习的这一轮也做完了：「过标记内容」还在，能接着复习
    expect(review).to_be_enabled()
    mark.click()  # 记住了，取消
    expect(btn).to_have_text('这一轮做完了 · 再来一轮')
    expect(review).to_be_disabled()  # 一个标记都没了：灰的
    grey = page.evaluate(BUTTON_LOOK, '#quiz-review')
    assert grey['bg'] != page.evaluate(BUTTON_LOOK, '#quiz-btn')['bg'] and grey['shadow'] == 'none', ('没标记时是灰的', grey)
    review.click(force=True)
    expect(progress).to_have_text('1 / 1 · 第 2 轮')
    page.click('#quiz-btn')
    expect(progress).to_have_text(re.compile(r'^1 / 46 · 第 3 轮'))
    assert not errors, f'页面报错：{errors}'
    context.close()

    # 每种风格：没标记时「过标记内容」是灰的；在最后这道题上点「标记复习」，它就和「再来一轮」是一样的按钮
    context = browser.new_context(**{**p.devices['iPhone 13'], 'viewport': {'width': 430, 'height': 932}})
    context.add_init_script("localStorage.removeItem('gojuon:v1')")  # 每种风格都从没有标记开始
    page = context.new_page()
    for style in STYLES:
        page.goto(f'{base}/gojuon.html{"" if style == "default" else f"?style={style}"}', wait_until='domcontentloaded')
        page.click('[data-tab="quiz"]')
        page.evaluate(TO_LAST_CARD)
        page.click('#quiz-btn')
        expect(page.locator('#quiz-review')).to_be_disabled()
        grey = page.evaluate(BUTTON_LOOK, '#quiz-review')
        assert grey['bg'] != page.evaluate(BUTTON_LOOK, '#quiz-btn')['bg'] and grey['shadow'] == 'none', (style, '没标记时是灰的', grey)
        page.click('#quiz-mark')
        expect(page.locator('#quiz-review')).to_be_enabled()
        page.mouse.move(0, 0)
        rv, main = page.locator('#quiz-review').bounding_box(), page.locator('#quiz-btn').bounding_box()
        assert abs(rv['height'] - main['height']) < 0.5, (style, '不一样高', rv, main)
        assert main['y'] - rv['y'] - rv['height'] >= 16, (style, '中间空得不够', rv, main)
        assert page.evaluate(BUTTON_LOOK, '#quiz-review') == page.evaluate(BUTTON_LOOK, '#quiz-btn'), (style, '样子不一样')
    context.close()


def check_icons(browser, p, base):
    """首页「五十音学习」的图标跟着风格换：底色（Instagram 是渐变）、字的颜色、圆不圆都和五十音页左上角的印章一样，浅色深色都比"""
    look = """s => { const c = getComputedStyle(document.querySelector(s));
        return { bg: c.backgroundColor, image: c.backgroundImage, ink: c.color, round: c.borderRadius === '50%' }; }"""
    for scheme in ('light', 'dark'):
        context = browser.new_context(**p.devices['iPhone 13'], color_scheme=scheme)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'{base}/index.html', wait_until='domcontentloaded')
        for style in STYLES:
            page.click('#open-settings')
            page.select_option('#style', style)
            page.click('#close-settings')
            expect(page.locator('#home')).to_be_visible()
            icon = page.evaluate(f'({look})(".icon")')
            page.click('a[data-page]')
            expect(page.locator('.seal')).to_be_visible()
            seal = page.evaluate(f'({look})(".seal")')
            page.go_back()
            assert icon == seal, (style, scheme, '图标', icon, '印章', seal)
        assert not errors, f'页面报错：{errors}'
        context.close()


def check_styles(browser, p, base):
    """设置里的「风格」：选了整页马上换，点进五十音也是这个风格，回到首页还是它；选回默认就恢复"""
    context = browser.new_context(**p.devices['iPhone 13'])
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    html = page.locator('html')
    background = lambda: page.evaluate('getComputedStyle(document.body).backgroundColor')

    page.goto(f'{base}/index.html', wait_until='domcontentloaded')
    page.click('#open-settings')
    expect(page.locator('#style option')).to_have_text(list(STYLES.values()))
    default_background = background()
    page.select_option('#style', 'spotify')
    expect(html).to_have_attribute('data-style', 'spotify')
    expect(page.locator('#style-value')).to_have_text('Spotify')
    assert background() == 'rgb(18, 18, 18)', background()  # Spotify 的近黑底
    page.click('#close-settings')
    page.click('a[data-page]')
    expect(page).to_have_url(re.compile(r'gojuon\.html\?from=home&style=spotify$'))
    expect(html).to_have_attribute('data-style', 'spotify')
    expect(page.locator('#chart .cell[data-kana]:not(.length-word)')).to_have_count(104)
    page.go_back()
    expect(html).to_have_attribute('data-style', 'spotify')

    # 苹果：底栏是浮起来的玻璃胶囊，离开屏幕底边；滚到最下面，最后一排格子不被它挡住
    page.click('#open-settings')
    page.select_option('#style', 'apple')
    page.click('#close-settings')
    page.click('a[data-page]')
    expect(html).to_have_attribute('data-style', 'apple')
    page.evaluate('scrollTo(0, document.body.scrollHeight)')
    bar = page.evaluate('document.querySelector(".tabbar").getBoundingClientRect().toJSON()')
    last = page.evaluate('[...document.querySelectorAll("#chart .cell")].pop().getBoundingClientRect().toJSON()')
    assert page.viewport_size['height'] - bar['bottom'] >= 8, ('底栏没浮起来', bar)
    assert last['bottom'] <= bar['top'], ('最后一排被底栏挡住', last, bar)
    page.go_back()

    page.click('#open-settings')
    page.select_option('#style', 'default')
    assert page.evaluate("document.documentElement.hasAttribute('data-style')") is False
    assert background() == default_background
    assert not errors, f'页面报错：{errors}'
    context.close()


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    class Server(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            # 页面换音频、刷新时浏览器会掐断还没下载完的请求，不算错
            if not isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
                super().handle_error(request, client_address)
    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server

# 五十音表里全部 104 个平假名（清音、浊音・半浊音、拗音），检查每种 AI 声音的录音用
ALL_KANA = (list('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'
                 'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ')
            + [a + b for a in 'きしちにひみりぎじびぴ' for b in 'ゃゅょ'])

# 平假名清音参考表（GENKI 写法），用来核对揭晓出来的读音
BASIC = dict(t.split(':') for t in (
    'あ:a い:i う:u え:e お:o か:ka き:ki く:ku け:ke こ:ko さ:sa し:shi す:su せ:se そ:so '
    'た:ta ち:chi つ:tsu て:te と:to な:na に:ni ぬ:nu ね:ne の:no は:ha ひ:hi ふ:fu へ:he ほ:ho '
    'ま:ma み:mi む:mu め:me も:mo や:ya ゆ:yu よ:yo ら:ra り:ri る:ru れ:re ろ:ro わ:wa を:o ん:n'
).split())


def main():
    server = serve(ROOT)
    url = f'http://127.0.0.1:{server.server_address[1]}/gojuon.html'
    with sync_playwright() as p:
        browser = p.webkit.launch()
        context = browser.new_context(**p.devices['iPhone 13'])
        context.add_init_script(RECORD_PLAYBACK)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='domcontentloaded')

        # 五十音表：清音 46 + 浊音・半浊音 25 + 拗音 33，后面接促音、长音的 16 个词
        expect(page.locator('#chart .cell[data-kana]:not(.length-word)')).to_have_count(104)
        expect(page.locator('#chart .cell.length-word')).to_have_count(16)
        expect(page.locator('#chart .cell[data-kana="し"]')).to_contain_text('shi')
        expect(page.locator('#chart .cell[data-kana="ん"]')).to_contain_text('n')

        # 切到片假名，表跟着变
        page.click('[data-script="kata"]')
        expect(page.locator('#chart .cell[data-kana="シ"]')).to_contain_text('shi')
        expect(page.locator('#chart .cell[data-kana="し"]')).to_have_count(0)
        page.click('[data-script="hira"]')

        # 随机测试：先只出字，按钮是「显示读音」
        page.click('[data-tab="quiz"]')
        progress, kana, romaji = page.locator('#quiz-progress'), page.locator('#quiz-kana'), page.locator('#quiz-romaji')
        button = page.locator('#quiz-btn')
        expect(progress).to_have_text(re.compile(r'^1 / 46'))
        expect(romaji).to_be_hidden()
        expect(button).to_have_text('显示读音')

        # 按一下：显示正确读音，字不换
        first = kana.inner_text()
        button.click()
        expect(romaji).to_be_visible()
        expect(romaji).to_have_text(BASIC[first])
        expect(kana).to_have_text(first)
        expect(button).to_have_text('下一个')

        # 再按一下：换下一个字，读音又藏起来
        button.click()
        expect(progress).to_have_text(re.compile(r'^2 / 46'))
        expect(romaji).to_be_hidden()
        assert kana.inner_text() != first, '第二下应该换字'

        # 点字卡本身也能显示读音
        page.click('#quiz-card')
        expect(romaji).to_be_visible()
        expect(romaji).to_have_text(BASIC[kana.inner_text()])

        # 勾选浊音：重新打乱出题，总数变成 71
        page.locator('#opt-dakuten').check()
        expect(progress).to_have_text(re.compile(r'^1 / 71'))
        expect(romaji).to_be_hidden()

        # 刷新后设置还在（停在随机测试、带浊音）
        page.reload(wait_until='domcontentloaded')
        expect(page.locator('#view-quiz')).to_be_visible()
        expect(progress).to_have_text(re.compile(r'^1 / 71'))

        # 底部没有「详情」tab 了。选「全部」：五十音表每格平假名、片假名写在一起，右上角有 ⓘ
        expect(page.locator('[data-tab]')).to_have_count(2)
        page.click('[data-tab="chart"]')
        page.click('.seg [data-script="all"]')
        cells = page.locator('#chart .cell[data-kana]:not(.length-word)')
        expect(cells).to_have_count(118)  # 104 个假名 + 14 个外来音（促音、长音的词另算）
        expect(page.locator('#chart .cell[data-kana="あ"]')).to_contain_text('ア')
        expect(page.locator('#chart .cell-info')).to_have_count(118)

        # 点格子本身只发音，不打开详情
        sheet = page.locator('#detail')
        plays = plays_after_click(page, '#chart .cell[data-kana="あ"]')
        assert [x['src'].endswith(kana_audio('あ')) for x in plays] == [True], plays
        expect(sheet).to_be_hidden()

        # 点 あ 右上角的 ⓘ 打开详情：看到罗马字和两个字源
        page.click('#chart .cell-info[data-detail="あ"]')
        expect(sheet).to_be_visible()
        expect(page.locator('#detail-hira')).to_have_text('あ')
        expect(page.locator('#detail-kata')).to_have_text('ア')
        expect(page.locator('#detail-romaji')).to_have_text('a')
        expect(sheet).to_contain_text('安')
        expect(sheet).to_contain_text('阿')
        # 字源下面是「记法」：平假名、片假名各一条联想
        expect(page.locator('#detail-sections h3')).to_have_text(['笔顺', '字源', '记法', '发音', '长得像的字', '例词'])
        expect(sheet).to_contain_text('宝盖头')

        # 笔顺：平假名 あ 3 笔、片假名 ア 2 笔，带编号；打开时一笔一笔写出来
        hira_set = page.locator('#detail .stroke-set[data-script="hira"]')
        kata_set = page.locator('#detail .stroke-set[data-script="kata"]')
        expect(hira_set.locator('.ink path')).to_have_count(3)
        expect(kata_set.locator('.ink path')).to_have_count(2)
        expect(hira_set.locator('.nums text')).to_have_text(['1', '2', '3'])
        expect(kata_set.locator('.nums text')).to_have_text(['1', '2'])
        assert not all_drawn(page), '刚打开就全写完了，没有一笔一笔写'
        # 为了看清笔顺：格子够大；正在写的那一笔是红色、写完的是黑色，一眼看出写到第几笔
        assert hira_set.locator('.stroke-svg').bounding_box()['width'] >= 140
        c = page.evaluate(COLORS_WHILE_WRITING_2ND, '#detail .stroke-set[data-script="hira"]')
        assert c and c['writing'] == c['accent'] and c['done'] == c['ink'], c
        wait_all_drawn(page)
        # 写得慢、一次只写一笔：点一下平假名重写，每笔至少写 0.5 秒，写完停至少 0.3 秒才写下一笔
        timing = page.evaluate(REPLAY_TIMING, '#detail .stroke-set[data-script="hira"]')
        assert all(duration >= 500 for _, duration in timing), timing
        assert all(timing[i + 1][0] >= sum(timing[i]) + 300 for i in range(len(timing) - 1)), timing
        wait_all_drawn(page)
        # 点片假名那格，重新写一遍
        kata_set.click()
        assert not all_drawn(page, '#detail .stroke-set[data-script="kata"]'), '点了没有重写'
        wait_all_drawn(page)

        # 点「长得像」里的 お 跳过去；系统开了「减弱动态效果」时不自动写，直接显示写好的字
        page.emulate_media(reduced_motion='reduce')
        page.click('#detail .alike [data-kana="お"]')
        expect(page.locator('#detail-hira')).to_have_text('お')
        expect(sheet).to_contain_text('於')
        assert all_drawn(page), '减弱动态效果时应该直接显示写好的字'
        page.emulate_media(reduced_motion='no-preference')
        # 再点下一个是 か，又一笔一笔写
        page.click('#detail-next')
        expect(page.locator('#detail-hira')).to_have_text('か')
        assert not all_drawn(page), '翻到下一个没有重新写'

        # 拗音没有自己的字源，写明由哪两个字拼成
        page.click('#detail-close')
        expect(sheet).to_be_hidden()
        page.click('#chart .cell-info[data-detail="しょ"]')
        expect(page.locator('#detail-kata')).to_have_text('ショ')
        expect(sheet).to_contain_text('拼成')
        expect(page.locator('#detail .stroke-svg')).to_have_count(4)  # し ょ シ ョ 各一格
        page.click('#detail-close')

        # 换回平假名：格子右上角没有 ⓘ
        page.click('.seg [data-script="hira"]')
        expect(page.locator('#chart .cell-info')).to_have_count(0)

        # 读音：点一下只放一遍、正常速度；没有「一遍/两遍/放慢」开关了
        # （以前的版本会存 voice 设置，手机上存过「两遍」也不管）
        page.evaluate("""localStorage.setItem('gojuon:v1', JSON.stringify(
            Object.assign(JSON.parse(localStorage.getItem('gojuon:v1') || '{}'), { voice: 'twice' })))""")
        page.reload(wait_until='domcontentloaded')
        plays = plays_after_click(page, '#chart .cell[data-kana="あ"]', wait=2000)
        assert [(x['src'].endswith(kana_audio('あ')), x['rate']) for x in plays] == [(True, 1)], plays
        expect(page.locator('[data-voice]')).to_have_count(0)

        # 随机测试：按「显示读音」时自动放这个字的原声
        page.click('[data-tab="quiz"]')
        expect(page.locator('#quiz-btn')).to_have_text('显示读音')
        shown = page.locator('#quiz-kana').inner_text()
        plays = plays_after_click(page, '#quiz-btn')
        assert [x['src'].endswith(kana_audio(shown)) for x in plays] == [True], ('显示读音没自动放', shown, plays)
        # 「听发音」再听一遍
        plays = plays_after_click(page, '#quiz-speak')
        assert plays and plays[0]['src'].endswith(kana_audio(shown)), (shown, plays)
        # 按「下一个」换字时不放（不然等于先说了答案）
        plays = plays_after_click(page, '#quiz-btn')
        assert plays == [], ('换字时不该放', plays)
        # 点字卡揭晓也一样自动放
        shown = page.locator('#quiz-kana').inner_text()
        plays = plays_after_click(page, '#quiz-card')
        assert [x['src'].endswith(kana_audio(shown)) for x in plays] == [True], ('点字卡揭晓没自动放', shown, plays)

        # 详情：点 ⓘ 打开一个字就自动放它的原声
        page.click('[data-tab="chart"]')
        page.click('.seg [data-script="all"]')
        plays = plays_after_click(page, '#chart .cell-info[data-detail="ね"]')
        assert [x['src'].endswith(kana_audio('ね')) for x in plays] == [True], plays
        # 「听发音」再听一遍；例词暂时用系统语音
        plays = plays_after_click(page, '#detail-speak')
        assert plays and plays[0]['src'].endswith(kana_audio('ね')), plays
        page.click('#detail [data-say="ねこ"]')
        assert 'ねこ' in page.evaluate('window.__spoken')
        # 点「长得像」里的字、翻到下一个，也自动放
        plays = plays_after_click(page, '#detail .alike [data-kana="れ"]')
        assert [x['src'].endswith(kana_audio('れ')) for x in plays] == [True], plays
        plays = plays_after_click(page, '#detail-next')
        assert [x['src'].endswith(kana_audio('ろ')) for x in plays] == [True], plays
        page.click('#detail-close')

        assert not errors, f'页面报错：{errors}'
        check_play_all(browser, p, url)
        check_play_rate(browser, p, url)
        check_settings(browser, p, url.rsplit('/', 1)[0])
        check_home_grid(browser, p, url.rsplit('/', 1)[0])
        check_app_icon(browser, p, url.rsplit('/', 1)[0])
        check_voice(browser, p, url.rsplit('/', 1)[0])
        check_strokes(browser, p, url.rsplit('/', 1)[0])
        check_quiz_detail(browser, p, url.rsplit('/', 1)[0])
        check_special_readings(browser, p, url.rsplit('/', 1)[0])
        check_quiz_mark(browser, p, url.rsplit('/', 1)[0])
        check_icons(browser, p, url.rsplit('/', 1)[0])
        check_styles(browser, p, url.rsplit('/', 1)[0])
        browser.close()
    server.shutdown()
    print('界面冒烟测试通过')


if __name__ == '__main__':
    main()
