"""iPhone App（ios/）的检查：真的用 Xcode 打一个 JapaneseStudy.ipa，再看里面的东西对不对。

    python3 tests/ios_test.py      # 要装 Xcode；大约一分钟

看的是：主屏幕上叫「日语学习」、有图标、只竖屏；打开先是首页（index.html），「五十音学习」（gojuon.html）是里面第一个功能；
网页、笔顺数据、GENKI 原声一个不少；字体换成 App 里带的 Klee One（手机没网也是教科书字体），网页其余内容原样不动；
设置里「App 图标」能换的每个图标都登记了、图都在；只在本地用的功能（local/，不上传 GitHub）有的话也带上。
"""
import json
import pathlib
import plistlib
import re
import struct
import subprocess
import tempfile
import zipfile

APP = pathlib.Path(__file__).resolve().parent.parent
SWIFT = APP / 'ios' / 'JapaneseStudy' / 'JapaneseStudyApp.swift'
GOOGLE_FONT_LINES = ('rel="preconnect"', 'fonts.googleapis.com/css2')
LOCAL_FONT = '<style>@font-face { font-family: "Klee One"; font-weight: 600; src: url("fonts/KleeOne-SemiBold.ttf"); }</style>'
LOCAL_FONT_UP = LOCAL_FONT.replace('"fonts/', '"../fonts/')  # local/ 里的网页：字体在上一层


def png_size(data):
    """PNG 的宽高。Xcode 会把图标转成 iPhone 专用的 PNG（IHDR 前面多一个 CgBI 块），所以一块块往后找。"""
    pos = 8
    while pos < len(data):
        length, kind = struct.unpack('>I4s', data[pos:pos + 8])
        if kind == b'IHDR':
            return struct.unpack('>II', data[pos + 8:pos + 16])
        pos += 12 + length
    raise AssertionError('不是 PNG')


def icon_names():
    """设置里「App 图标」那一组的名字，按首页（index.html）里 ICON_NAMES 的顺序；default 是主图标"""
    block = re.search(r"zh: \{ default: [^}]*\}", (APP / 'index.html').read_text()).group(0)
    return re.findall(r"(\w+): '", block)


def without(text, marks):
    return [line for line in text.splitlines() if not any(m in line for m in marks)]


def local_files():
    """local/ 里要带进 App 的文件（和网页版 tools/make_artifact.js 的 localFiles 一样）：工具、测试、*.py、*.md、隐藏文件不带"""
    root = APP / 'local'
    if not root.is_dir():
        return []
    return sorted(f for f in root.rglob('*') if f.is_file() and not any(part.startswith('.') for part in f.relative_to(root).parts)
                  and not set(f.relative_to(root).parts[:-1]) & {'tools', 'tests'} and f.suffix not in ('.py', '.md'))


def readable_by_all(entry):
    """安装包里的一项人人能读（文件夹还要人人能进）。手机上 App 里的文件归系统，App 自己是另一个用户。"""
    need = 0o555 if entry.is_dir() else 0o444
    return (entry.external_attr >> 16) & need == need


def check(ipa):
    names = set(ipa.namelist())
    app = 'Payload/JapaneseStudy.app/'
    info = plistlib.loads(ipa.read(app + 'Info.plist'))
    assert info['CFBundleDisplayName'] == '日语学习', info.get('CFBundleDisplayName')
    assert info['UISupportedInterfaceOrientations'] == ['UIInterfaceOrientationPortrait']
    assert info['UIDeviceFamily'] == [1], info['UIDeviceFamily']  # 只做 iPhone
    assert info['MinimumOSVersion'] == '15.0', info['MinimumOSVersion']
    assert app + info['CFBundleExecutable'] in names

    # 主屏幕图标：60pt 的 @2x（120px）和 @3x（180px）
    icons = info['CFBundleIcons']['CFBundlePrimaryIcon']['CFBundleIconFiles']
    assert icons == ['AppIcon60x60'], icons
    for scale, px in (('@2x', 120), ('@3x', 180)):
        assert png_size(ipa.read(f'{app}AppIcon60x60{scale}.png')) == (px, px), scale

    # 设置里能换的图标：Info.plist 登记的和首页那组一样（default 是上面的主图标），每个的 @2x、@3x 都在 App 最外层（系统只在那儿找）；
    # 首页那组小图在 web/icons/ 里一个不少，App 外壳给页面开了换图标的口子
    icons = icon_names()
    assert icons[0] == 'default' and len(icons) == len(set(icons)), icons
    alternates = info['CFBundleIcons']['CFBundleAlternateIcons']
    assert sorted(alternates) == sorted(icons[1:]), (sorted(alternates), icons)
    for name, entry in alternates.items():
        assert entry['CFBundleIconFiles'] == [f'Icon-{name}'], (name, entry)
        for scale, px in (('@2x', 120), ('@3x', 180)):
            assert png_size(ipa.read(f'{app}Icon-{name}{scale}.png')) == (px, px), (name, scale)
    assert ipa.read(app + 'web/icons/default.png') == (APP / 'ios' / 'JapaneseStudy' / 'AppIcon60x60@3x.png').read_bytes()
    for name in icons[1:]:
        assert ipa.read(f'{app}web/icons/{name}.png') == (APP / 'ios' / 'JapaneseStudy' / 'icons' / f'Icon-{name}@3x.png').read_bytes(), name
    assert 'contentWorld: .page, name: "appIcon")' in SWIFT.read_text()

    # 打开先是首页；五十音页里从屏幕左边往右滑能退回首页
    web = app + 'web/'
    assert ipa.read(web + 'index.html') == (APP / 'index.html').read_bytes()
    swift = SWIFT.read_text()
    assert 'Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web")' in swift
    assert 'webView.allowsBackForwardNavigationGestures = true' in swift

    # 五十音页：只换了字体那几行，其余跟 app/gojuon.html 一字不差
    html = ipa.read(web + 'gojuon.html').decode()
    assert 'googleapis' not in html and 'gstatic' not in html
    assert html.count(LOCAL_FONT) == 1
    assert without(html, [LOCAL_FONT]) == without((APP / 'gojuon.html').read_text(), GOOGLE_FONT_LINES)
    assert {web + 'fonts/KleeOne-SemiBold.ttf', web + 'fonts/OFL.txt'} <= names
    for name in ('kana.js', 'strokes.js', 'themes.css'):  # themes.css：首页左上角选的「风格」
        assert ipa.read(web + name) == (APP / name).read_bytes(), name

    # 声音：app/audio 里每个文件原样带上；五十音表要用的一个不缺
    for path in sorted((APP / 'audio').rglob('*.mp3')):
        rel = path.relative_to(APP).as_posix()
        assert ipa.read(web + rel) == path.read_bytes(), rel
    plan = json.loads(subprocess.run(
        ['node', '-e', "process.stdout.write(JSON.stringify(require('./kana.js').audioList()))"],
        cwd=APP, capture_output=True, text=True, check=True).stdout)
    missing = sorted({it['file'] for it in plan if it['file'].startswith('audio/kana/')} - {n[len(web):] for n in names})
    assert not missing, missing
    # 设置里「声音」的每种 AI 声音：五十音的 101 个假名一个不缺；别的文件都是表上用得到的（外来音、促音和长音的词）
    voices = json.loads(subprocess.run(['node', '-e', "process.stdout.write(JSON.stringify(require('./kana.js').VOICES))"],
                                       cwd=APP, capture_output=True, text=True, check=True).stdout)
    name_of = lambda f: f.rsplit('/', 1)[1]
    base_files = {name_of(it['file']) for it in plan if it['kind'] == 'kana' and it['group'] in ('basic', 'dakuten', 'youon')}
    known_files = {name_of(it['file']) for it in plan if it['kind'] == 'kana'}
    assert len(base_files) == 101, len(base_files)
    for voice in voices:
        have = {n.rsplit('/', 1)[1] for n in names if n.startswith(f'{web}audio/voices/{voice}/') and n.endswith('.mp3')}
        assert base_files <= have, (voice, sorted(base_files - have))
        assert have <= known_files, (voice, sorted(have - known_files))
    assert not [n for n in names if n.endswith('.DS_Store')]

    # 只在本地用的功能：local/ 里的文件原样带上，网页里的 Google 字体换成 App 里带的（在上一层的 fonts/ 里）；工具、测试、说明不带
    shipped = sorted(n[len(web):] for n in names if n.startswith(web + 'local/') and not n.endswith('/'))
    want = sorted(f.relative_to(APP).as_posix() for f in local_files())
    assert shipped == want, (sorted(set(want) - set(shipped)), sorted(set(shipped) - set(want)))
    for rel in want:
        data = ipa.read(web + rel)
        if rel.endswith('.html'):
            page = data.decode()
            assert 'googleapis' not in page and 'gstatic' not in page, rel
            assert page.count(LOCAL_FONT_UP) == 1, rel
            assert without(page, [LOCAL_FONT_UP]) == without((APP / rel).read_text(), GOOGLE_FONT_LINES), rel
        else:
            assert data == (APP / rel).read_bytes(), rel

    # 每个文件都得人人能读：手机上 App 读不了 index.html，打开就是一片白（模拟器里用的是 Mac 自己的账号，看不出来）
    unreadable = [e.filename for e in ipa.infolist() if not readable_by_all(e)]
    assert not unreadable, unreadable


def main():
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp) / 'JapaneseStudy.ipa'
        subprocess.run([str(APP / 'ios' / 'make_ipa.sh'), str(out)], check=True)
        with zipfile.ZipFile(out) as ipa:
            check(ipa)
    print('iPhone App 检查通过')


if __name__ == '__main__':
    main()
