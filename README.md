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

目前完成的模块如下，学到哪儿就加到哪儿。<br>
The modules finished so far. New ones are added as my studies progress.

### 首页 Home

打开 App 先看到「日语学习」首页，每个模块一个图标。右上角的齿轮打开「设置」，像 iPhone 的设置一样一张卡片：风格、语言、声音（iPhone App 里还有 App 图标），点一行弹出选项。选了马上生效，点进去的模块也跟着换，选过的会记住。点左上角的「‹」或从屏幕左边往右滑，回到首页。<br>
The app opens on a home screen with one icon per module. The gear at the top right opens Settings, laid out like the iPhone's Settings app in one card: Style, Language and Voice (plus App Icon in the iPhone app); tap a row to pick from a menu. Changes apply at once, carry into every module and are remembered. Tap ‹ at the top left or swipe in from the left edge to go back.

- **风格 Style**：换整个 App 的样子，首页的图标也跟着换。一共八款：默认（暖色纸张）、苹果（iOS 26 的液态玻璃）、Facebook、Twitter、Spotify、Duolingo、Instagram、Apple Music。除了 Spotify 只有深色，其余都跟着手机切换浅色 / 深色。<br>
  Changes the look of the whole app, home-screen tiles included. There are eight styles: Default (warm paper), Apple (iOS 26 Liquid Glass), Facebook, Twitter, Spotify, Duolingo, Instagram and Apple Music. All but Spotify, which is dark only, follow the phone's light / dark setting.
- **语言 Language**：中文或 English。<br>
  Chinese or English.
- **App 图标 App Icon**（只在 iPhone App 里，是设置里的第三行）：右边显示现在用的图标，点进去换手机主屏幕上的 App 图标。一共 12 款，点一下就换，现在用的那款打勾。每换一次，iOS 都会弹一个框说图标已更改。<br>
  (iPhone app only, the third row in Settings) Shows the icon in use; tap it to change the app's icon on the home screen. There are 12 to choose from: tap one to switch, and the one in use is ticked. iOS shows a short notice each time.
- **声音 Voice**：假名用哪个声音读，五十音里点格子、播放、详情、随机测试都跟着换。默认是 GENKI 原声，另外有五种 AI 声音：温和女声、标准男声、老年男声、动漫女声、小孩。选好马上读一声「あ」。AI 声音用 ElevenLabs 生成（[tools/make_voices.py](tools/make_voices.py)），表上每一格都让 Gemini 不看答案听写过，听错的重新生成；听写听不出长短，所以促音、长音的词另外量过长短，不够长的也重新生成。选 GENKI 原声时，GENKI 没录过的 ヴ 和促音、长音的词用温和女声。例词还是系统语音。<br>
  Which voice reads the kana; tapping a cell, Play, the detail page and the quiz all follow it. The default is the GENKI recording, and there are five AI voices: gentle female, standard male, elderly male, anime girl and child. Picking one plays あ right away. The AI voices were made with ElevenLabs ([tools/make_voices.py](tools/make_voices.py)); every cell was checked by a blind Gemini transcription and remade if misheard. A transcription can't hear length, so the double-consonant and long-vowel words were also timed and remade if too short. With the GENKI voice, ヴ and those words, which GENKI never recorded, use the gentle female voice. Example words still use the system voice.

<p>
  <img src="docs/screenshots/home.png" width="540" alt="首页和设置 · Home and Settings">
</p>

左：首页 Left: Home · 右：设置（App 图标那一行只在 iPhone App 里有）Right: Settings (the App Icon row is in the iPhone app only)

<p>
  <img src="docs/screenshots/styles.png" alt="八种风格的五十音表 · The kana chart in all eight styles">
</p>

上排 Top：默认 Default · 苹果 Apple · Facebook · Twitter<br>
下排 Bottom：Spotify · Duolingo · Instagram · Apple Music

### 五十音 Kana

GENKI 教材里的五十音：清音、浊音・半浊音、拗音，一共 104 个假名；后面还有片假名的外来音，和练促音、长音的词。右上角切换平假名 / 片假名 / 全部（两种一起）。<br>
The kana from GENKI: basic, voiced and contracted sounds, 104 in all, followed by the katakana foreign sounds and words for practicing double consonants (small っ) and long vowels. Switch between hiragana, katakana and All (both together) at the top right.

- **五十音表 Chart**：点格子听 GENKI 原声；「播放」按顺序把整张表读一遍，可选 1x / 1.5x / 2x；页面跟着读到的字滚，自己一拖就不再跟。「排列方式」选「清浊对照」时，每排清音下面紧跟它的浊音、半浊音，同一组一种颜色。读音相同的 じ・ぢ（ji）、ず・づ（zu）各用一种颜色标出来。标题旁的 ⓘ 说明这一类音是什么。选「全部」时每格平假名、片假名并排。表的最后有三块：外来音（ファ、ティ 这类，14 个，只在片假名和「全部」里有）；促音、长音各一块，一格一个词，两个一排对比（きて／きって、ビル／ビール），罗马字里多出来的音加粗，下面写意思。<br>
  Tap a kana to hear the GENKI recording. Play reads the whole chart in order at 1x, 1.5x or 2x; the page follows along until you scroll it yourself. The Paired layout puts each voiced row under its basic row and gives each group its own color. The same-sounding pairs じ/ぢ (ji) and ず/づ (zu) each have a color of their own. The ⓘ next to each heading explains that group of sounds. With All selected, each cell shows the hiragana and katakana side by side. Three blocks end the chart: the foreign sounds (ファ, ティ and the like, 14 of them, in katakana and All only), then one block each for double consonants (small っ) and long vowels, one word per cell in contrasting pairs (きて/きって, ビル/ビール), with the extra sound in bold and the meaning underneath.
- **随机测试 Quiz**：打乱顺序一个个出题，先自己想怎么读，再点「显示读音」看罗马音、听发音；想多了解这个字，点「听发音」右边的「看详情」；没记住的点「标记复习」。可以选加上浊音・半浊音、拗音、外来音（出片假名时才有）、促音、长音；促音和长音出的是词，揭晓后多出来的音加下划线。一轮做完再来一轮，或者点「过标记内容」只过一遍标记过的字。选「全部」时平假名、片假名混在一起出题。<br>
  Shuffled flashcards: think of the reading first, then tap Show answer to see the romaji and hear it; Details, next to Listen, opens that kana's details, and Mark flags the ones to go over again. Diacritics, contracted sounds, foreign sounds (when katakana is in the mix), double consonants and long vowels are optional; the last two give whole words, with the extra sound underlined once revealed. When a round ends, start a new one, or tap Review marked for a round of just the marked kana. With All selected, hiragana and katakana are mixed together.
- **详情 Details**：选「全部」时点格子右上角的 ⓘ，或者在随机测试里点「看详情」，看这个字的笔顺动画（平假名、片假名同时写，点「重放」再写一遍）、字源（来自哪个汉字）、记法（像哪个汉字、像什么东西，联想着记字形和读音）、发音提示（和汉语拼音对比）、长得像容易搞混的字和例词。外来音的详情是两个字的笔顺、发音提示和一个例词。<br>
  The ⓘ in a cell's corner (with All selected) or Details in the quiz opens that kana's details: stroke-order animation (hiragana and katakana drawn side by side at once; Replay draws them again), the kanji it came from, memory tricks (what it looks like and how that links to its sound), pronunciation tips, look-alikes and example words. A foreign sound's details show both characters' strokes, a pronunciation tip and one example word.

<p>
  <img src="docs/screenshots/kana.png" width="540" alt="五十音表和随机测试 · Kana chart and quiz">
</p>

左：五十音表最后的外来音、促音、长音（片假名）Left: The end of the chart: foreign sounds, double consonants, long vowels (katakana) · 右：随机测试，勾了加长音，揭晓后多出来的音加下划线 Right: Quiz with long vowels on; the extra sounds are underlined once revealed

## 没有上传的内容 Not in this repo

下面这些写在 [.gitignore](.gitignore) 里，仓库里没有：

| 内容 | 为什么不上传 | 需要时怎么办 |
|---|---|---|
| `audio/`：从 GENKI 教材音频切出来的假名录音，本地生成的例词音频，以及设置里「声音」的五种 AI 声音（`audio/voices/`） | GENKI 录音有版权，只给自己学习用；AI 声音也放在这个文件夹里，一起不上传 | 用自己的 GENKI I 音频运行 `tools/slice_genki.py`（需要 ffmpeg，音频文件夹见脚本里的 `SRC`）；AI 声音运行 `tools/make_voices.py`。没有录音时，App 自动改用 iPhone 的日语系统语音 |
| `*.ipa` 安装包 | 构建产物，而且会把本机的 `audio/` 一起打包进去 | 运行 `ios/make_ipa.sh` 自己打 |
| `local/`：只在本机用的功能 | 自己用的，不公开 | 不需要：没有这个文件夹时首页只有五十音。首页会把 `local/apps.js` 登记的功能加成格子，App 和网页版打包时也会带上 `local/` |
| `keys.env` 等密钥文件、`.claude/settings.local.json`、Xcode 的 `xcuserdata/` | 私密或本机自己的设置 | 生成例词音频的 `tools/make_audio.py` 要用自己的 `GOOGLE_API_KEY`；生成 AI 声音的 `tools/make_voices.py` 要 `ELEVENLABS_API_KEY`（生成）和 `OPENROUTER_API_KEY`（Gemini 听写核对） |

## 自己运行 Run it yourself

**网页预览**：网页版和 App 用的是同一套页面，首页是 `index.html`，五十音是 `gojuon.html`，几种风格的样式在 `themes.css`。在仓库根目录运行下面的命令，然后打开 <http://localhost:8000/>。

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
node --test --test-skip-pattern '的音频都在'   # 没有 audio/ 时，跳过检查录音的几项
node --test                                   # 有 audio/ 时跑全部
python3 tests/ios_test.py                     # 打一个 IPA，检查里面的内容（需要 audio/）
python3 tests/make_voices_test.py             # 生成 AI 声音的工具里不联网的几步（需要 numpy、scipy）
python3 tests/smoke_test.py                   # 用 WebKit 把页面点一遍（需要 pip install playwright && playwright install webkit）
```

## 资源与许可 Credits & License

- 代码 Code：[Apache License 2.0](LICENSE)
- 笔顺数据 [strokes.js](strokes.js) 由 [KanjiVG](https://kanjivg.tagaini.net/) 生成，沿用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- App 内置字体 Klee One：[SIL Open Font License 1.1](ios/JapaneseStudy/fonts/OFL.txt)
- App 图标 App icons：除了默认的红底「あ」，其余 11 款是作者用 AI 生成的图，用 [tools/make_icons.py](tools/make_icons.py) 做成主屏幕图标
- 风格 Styles：配色参考开源（MIT）的 DESIGN.md 合集 [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)、[Meliwat/awesome-ios-design-md](https://github.com/Meliwat/awesome-ios-design-md)，苹果的玻璃效果参考 [Liquid Glass UI](https://liquidglass.onemorethink.dev)。Apple、Apple Music、Facebook、Instagram、Twitter、Spotify、Duolingo 是各自公司的商标；这几款只是仿照它们的配色，不是官方主题，也没有用它们的字体和图标
- 假名录音来自 GENKI I（第 3 版）教材音频，版权归 The Japan Times Publishing，不在本仓库里
- AI 声音 AI voices：用 [ElevenLabs](https://elevenlabs.io/) 的 eleven_v3 生成，五种声音是 ElevenLabs 声音库里的 Kyoko、Kenzo、Jun、Hina、Koume；生成的录音不在本仓库里
