# 日语学习 · Japanese Study App

利用 AI，根据自己的学习进度和目标，结合 iOS 系统开发自己的语言学习 App。<br>
Build a personalized AI-powered iOS language-learning app tailored to my learning progress and goals.

博客 Blog：[开发日语学习IOS应用 Build a Japanese-learning app for IOS](https://luguanxing.com/blog/article/153.html)

## 背景和目标 Background and Goals

在 AI 时代，即使很多知识和东西被淘汰了，基本的学习和应用能力仍然有价值。我正尝试用 AI，结合自己过去的语言学习经历，给自己开发一款语言学习 App，装在自己的 iPhone 上，希望能不断学习和更新。

In the age of AI, even though much of our existing knowledge and many traditional skills may become obsolete, the fundamental ability to learn and apply knowledge remains valuable. By leveraging AI and drawing on my previous language-learning experiences, I am developing a personalized language-learning app for my iPhone, with the aim of continuously learning, improving, and updating the app over time.

## 实现方案 Implementation Plan

| | |
|---|---|
| 本地开发工具 Development tools | Mac + Xcode + AI |
| 开发语言 Language & framework | Swift + SwiftUI 做 App 外壳，页面用 HTML / JavaScript，在 WKWebView 里运行<br>Swift + SwiftUI app shell; the pages are HTML / JavaScript running in a WKWebView |
| 安装包 Installation | IPA + Sideloadly |
| 数据存储 Data storage | 本地存储 Local storage |
| 设备 Device | 个人 iPhone · Personal iPhone |
| 使用 Usage | 完全离线使用，Sideloadly 自动定期续签<br>Fully offline, with automatic periodic re-signing via Sideloadly |
| 代码 Source code | 本地 + GitHub · Local repository + GitHub |

## 进度 Development Progress

### 2026-11-30

完成了第一个 50 音的功能：音频朗读 + 随机测试 + 来源解释。<br>
Completed the first module for learning Japanese kana (Gojūon): audio pronunciation + randomized quizzes + explanations of kana origins.

<p>
  <img src="docs/progress/2026-11-30-home.png" width="260" alt="首页，右上角切换中文 / English · Home page with the language switch">
  <img src="docs/progress/2026-11-30-kana.png" width="260" alt="五十音表 · Kana chart">
</p>

### 2026-12-01

网页版也改成和 App 一样：先进「日语学习」首页，右上角切换中文 / English，再点进五十音。五十音表的「清音」「浊音・半浊音」「拗音」右边加了 ⓘ，点开说明这几类音是什么。<br>
The web version now works like the app: it opens on the home page with the Chinese / English switch. In the kana chart, an ⓘ next to Basic, With diacritics and Contracted sounds explains what each group is.

### 2026-12-02

五十音表的倍速右边加了「排列方式」：默认，或者「清浊对照」。清浊对照时每排清音下面紧跟它的浊音、半浊音，拗音也一样，方便对照着记。<br>
A layout menu next to the speed menu in the kana chart: Default, or Paired. Paired puts each voiced row right under its basic row, contracted sounds included, so the pairs are easy to compare.

### 2026-12-03

「清浊对照」时，同一组（一排清音和它的浊音、半浊音，比如 か 和 が）用同一种浅色底，7 组 7 种颜色、不重复，一眼就能看出哪几排是一组；没有浊音的排还是白底。<br>
In the Paired layout, each group (a basic row and its voiced rows, such as か and が) shares one light background, with a different color for each of the 7 groups, so you can see at a glance which rows belong together. Rows without voiced forms stay white.

## 没有上传的内容 Not in this repo

下面这些写在 [.gitignore](.gitignore) 里，仓库里没有：

| 内容 | 为什么不上传 | 需要时怎么办 |
|---|---|---|
| `audio/`：从 GENKI 教材音频切出来的假名录音，以及本地生成的例词音频 | GENKI 录音有版权，只给自己学习用 | 用自己的 GENKI I 音频运行 `tools/slice_genki.py`（需要 ffmpeg，音频文件夹见脚本里的 `SRC`）。没有录音时，App 自动改用 iPhone 的日语系统语音 |
| `*.ipa` 安装包 | 构建产物，而且会把本机的 `audio/` 一起打包进去 | 运行 `ios/make_ipa.sh` 自己打 |
| `keys.env` 等密钥文件、`.claude/settings.local.json`、Xcode 的 `xcuserdata/` | 私密或本机自己的设置 | 生成例词音频的 `tools/make_audio.py` 要用自己的 `GOOGLE_API_KEY` |

## 自己运行 Run it yourself

**网页预览**：网页版和 App 用的是同一套页面，首页是 `index.html`，五十音是 `gojuon.html`。在仓库根目录运行下面的命令，然后打开 <http://localhost:8000/>。

```sh
python3 -m http.server 8000
```

**装到 iPhone**：需要装了 Xcode 的 Mac。运行下面的命令，生成未签名的 `ios/JapaneseStudy.ipa`。

```sh
./ios/make_ipa.sh
```

然后用 [Sideloadly](https://sideloadly.io/) 以自己的 Apple ID 签名安装，并打开自动续签（免费 Apple ID 签一次只能用 7 天）。第一次装要在 iPhone 上打开开发者模式，并在「设置 → 通用 → VPN与设备管理」里信任自己的 Apple ID。

**测试**（需要 Node.js 22 以上）：

```sh
node --test --test-skip-pattern '的音频都在'   # 没有 audio/ 时，跳过检查录音的两项
node --test                                   # 有 audio/ 时跑全部
python3 tests/ios_test.py                     # 打一个 IPA，检查里面的内容（需要 audio/）
python3 tests/smoke_test.py                   # 用 WebKit 把页面点一遍（需要 pip install playwright && playwright install webkit）
```

## 资源与许可 Credits & License

- 代码 Code：[Apache License 2.0](LICENSE)
- 笔顺数据 [strokes.js](strokes.js) 由 [KanjiVG](https://kanjivg.tagaini.net/) 生成，沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- App 内置字体 Klee One：[SIL Open Font License 1.1](ios/JapaneseStudy/fonts/OFL.txt)
- 假名录音来自 GENKI I（第 3 版）教材音频，版权归 The Japan Times Publishing，不在本仓库里
