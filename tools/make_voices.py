#!/usr/bin/env python3
"""用 ElevenLabs 给五十音表上每一格做设置里「声音」的几种 AI 声音，一格一个 mp3，存到 audio/voices/<声音>/：
101 个假名，加上外来音 14 个、促音和长音的词 22 个（这 36 个从 kana.js 的 audioList() 里拿）。

用法（在 app 目录下运行）：
  set -a; source ~/Documents/duanju-handoff/keys.env; set +a
  python3 tools/make_voices.py                  # 全部声音；已经有的文件跳过
  python3 tools/make_voices.py child            # 只做这几种
  python3 tools/make_voices.py --redo child:は  # 重做「は」（这一行里只重做它）
  python3 tools/make_voices.py --tries 16       # 每行最多读几次（默认 8）

后加的格子（2026-12-17）：
- 外来音按片假名念，四个以内一行、尽量平均，和假名一样听写；ヴ 听成 ぶ 也算对（多数日本人读得和 ブ 一样），
  ウォ 听写成 を 也算对（wo 这个音）。
- 词按表上的一对一行（きて。きって。）。长短不交给听写（拍数它听得不稳）：听写只比去掉促音、长音以后的样子
  （きって 听成 きて 也算对），长短另外量（只算响的部分，气声、底噪不算）：促音比中间堵住的那一下停顿有多长，
  长音比整个词多出几拍（见 long_enough）。
  一对里没有短的（おかあさん／とけい、コーヒー／メール），就在这一行加上去掉长音的读法（おかさん、とけ、コヒ、メル）一起读，
  只拿来比长短，不存。量不够的那一次两个都不要，再读。

做法（2026-12-09 试出来的）：
- 五十音表一行（は。ひ。ふ。へ。ほ。）读一次，用 eleven_v3、指定日语：每个字单独念，中间有停顿。
  旧的 eleven_multilingual_v2 会把 ひゃ 念成 ひ-あ 两拍、把 ひ 念成 はい，不用它。
- 按停顿切开：每段声音归到时间戳里它所在的那个字；每段前面留 0.06 秒、后面最多 0.25 秒，不碰到相邻的字；
  响度调到和 GENKI 原声差不多（有声部分 -12 dBFS）；峰值超过 -1 dB 的那几毫秒用限幅器压下来，最多压 6 dB
  （只按峰值定音量的话，沙哑、峰值高的老年男声会比别的声音小 5 dB）。压成 mp3 以后峰值会冒出来一点（老年男声的 し・す・つ
  这种擦音能冒到 +1.9 dB，手机上破音），所以存完解开看一眼，超过 -0.5 dB 就把原始声音整体调小一点重新压。
- 切好的拼起来，让 Gemini（经 OpenRouter）不看答案地听写，每个字单独判：听成别的字（浊音念得像清音最常见，
  比如 ば 听着像 ぱ）、有杂音、拖得太长，都不要。判对的那几段再单独听写两遍，三次都对才要：边缘的音有时判对、有时判错
  （2026-12-09 第一批只听一遍，复查时 505 段里有 24 段判错，改成听两遍后复查还有 12 段；GENKI 原声这样复查两遍，都是全对，
  所以判得住）。同一行最多读 8 次，每次把顺序转一下（让每个字轮流排在前后不同的位置），每个字用第一段三次都判对的。
- 8 次都没判对的字就不写，最后报出来；再跑一次只补这些字（可以加 --tries 多读几次）。
- を・ぢ・づ 也跟着念（一行的节奏更自然），但不存：App 里它们用 お・じ・ず 的音频。
生成的音频和 GENKI 原声一样放在 audio/ 里，不上传 GitHub。每次读的整行原始录音存在 build/voices-raw/（不进 git），用完可以删。
"""
import base64
import functools
import http.client
import json
import os
import random
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
from scipy.ndimage import minimum_filter1d, uniform_filter1d

APP = Path(__file__).resolve().parent.parent
RAW = APP / 'build' / 'voices-raw'
SR = 44100

# 设置里的 id → ElevenLabs 声音库里的日语母语声音（2026-12-09 按描述、使用量和音高挑的）
VOICES = {
    'female': ('Kyoko - Warm, Clear and Natural', '4lOQ7A2l7HPuG7UIHiKA'),  # 温和女声
    'male': ('Kenzo - Calm, Soft and Measured', 'b34JylakFZPlGS0BnwyY'),   # 标准男声
    'elder': ('Jun - Calm, Clear and Husky', 'JOcmGzB8OFjY8MhjHHEf'),      # 老年男声
    'anime': ('Hina - cute and friendly', 'lhTvHflPVOqgSWyuWQry'),         # 动漫女声
    'child': ('Koume - Sweet & Playful', 'nvAEN8lxUT4UJcAyxcCQ'),          # 小孩（声音库里没有真正的童声，这个最像）
}
MODEL = 'eleven_v3'
JUDGE = '~google/gemini-pro-latest'
TRIES = 8
CONFIRMS = 2  # 第一次判对以后，再单独听写几遍

YOUON = 'きゃきゅきょ しゃしゅしょ ちゃちゅちょ にゃにゅにょ ひゃひゅひょ みゃみゅみょ りゃりゅりょ ぎゃぎゅぎょ じゃじゅじょ びゃびゅびょ ぴゃぴゅぴょ'
ROWS = [list(r) for r in 'あいうえお かきくけこ さしすせそ たちつてと なにぬねの はひふへほ まみむめも やゆよ らりるれろ わをん '
        'がぎぐげご ざじずぜぞ だぢづでど ばびぶべぼ ぱぴぷぺぽ'.split()] + [re.findall('..', r) for r in YOUON.split()]
SKIP = {'を', 'ぢ', 'づ'}  # 跟着念，不存（App 里用 お・じ・ず 的音频）
SAME = {'を': 'お', 'ぢ': 'じ', 'づ': 'ず'}
BASE_GROUPS = ('basic', 'dakuten', 'youon')  # audioList() 里这几块就是上面的 101 个假名
# 听写成这样也算对（比的是听写原样换成平假名，を 不当成 お）：多数日本人把 ヴ 读得和 ブ 一样；wo 这个音听写常写成 を
ALSO = {'ゔ': {'ぶ'}, 'うぉ': {'を'}}

SMALL = 'ぁぃぅぇぉゃゅょゎ'  # 跟前一个字合成一拍
VOWEL = {c: v for v, chars in zip('aiueo', ['あかさたなはまやらわがざだばぱぁゃゎ', 'いきしちにひみりぎじぢびぴぃゐ',
                                            'うくすつぬふむゆるぐずづぶぷゔぅゅ', 'えけせてねへめれげぜでべぺぇゑ',
                                            'おこそとのほもよろをごぞどぼぽぉょ']) for c in chars}

LEAD, TAIL = 0.06, 0.25        # 每段前后留的空白（秒）
LONGEST = 0.75                 # 一个字的声音超过这么长，多半带了别的声音，不要
TARGET_RMS, PEAK = -12.0, -1.0  # dBFS：GENKI 原声有声部分的响度中位数是 -11.6，峰值 -1.3
CLIP = -0.5                    # dBFS：存好的 mp3 解出来的峰值不能超过这个

PROMPT = ("You will hear Japanese kana syllables read one at a time, separated by pauses. Transcribe EXACTLY what you hear, one syllable per pause, "
          "in hiragana. Do not guess a pattern or 'fix' what you hear: if a syllable sounds voiceless (e.g. pa instead of ba), or like two beats "
          "(e.g. hi-a instead of hya), or unclear, write what it actually sounds like. Also mark a syllable as not clean if it has any extra sound "
          "(breath, laugh, click, a second syllable), is cut off, or is distorted. "
          'Reply with JSON only: {"heard": ["...", ...], "clean": [true, ...], "notes": ["", ...]} with one entry per syllable.')
WORD_PROMPT = ("You will hear Japanese words read one at a time, separated by pauses. Transcribe EXACTLY what you hear, one word per pause, "
               "in kana (hiragana or katakana), never kanji or romaji. Do not guess a word or 'fix' what you hear: if a consonant sounds "
               "voiceless (e.g. pa instead of ba) or different, or a sound is missing or added, write what it actually sounds like. Also mark "
               "a word as not clean if it has any extra sound (breath, laugh, click, an extra syllable), is cut off, or is distorted. "
               'Reply with JSON only: {"heard": ["...", ...], "clean": [true, ...], "notes": ["", ...]} with one entry per word.')


def request(url, *, data, headers, what, tries=5):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=180) as r:
                return json.load(r), r.headers
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors='replace')[:300]
            if e.code in (408, 429, 500, 502, 503, 504) and attempt + 1 < tries:
                time.sleep(5 * (attempt + 1))
                continue
            sys.exit(f'{what} 出错 {e.code}：{body}')
        except (urllib.error.URLError, http.client.HTTPException, OSError, ValueError) as e:  # 断线、只收到一半
            if attempt + 1 < tries:
                time.sleep(5 * (attempt + 1))
                continue
            sys.exit(f'连不上 {what}：{e}')


def say(voice_id, row, seed):
    """读一行，返回 (mp3 字节, 每个字的时间戳, 花的字符数)。"""
    body = {'text': '。'.join(row) + '。', 'model_id': MODEL, 'language_code': 'ja', 'seed': seed}
    d, headers = request(f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_128',
                         data=json.dumps(body).encode(), what='ElevenLabs',
                         headers={'xi-api-key': os.environ['ELEVENLABS_API_KEY'], 'Content-Type': 'application/json'})
    return base64.b64decode(d['audio_base64']), d['alignment'], int(headers.get('character-cost') or 0)


def judge(x, prompt=PROMPT):
    """Gemini 不看答案地听写一行切好的字（或词）：[(听成什么, 干不干净)]，听出来的个数不对返回 None；外加这次花的钱。"""
    body = {'model': JUDGE, 'temperature': 0, 'messages': [{'role': 'user', 'content': [
        {'type': 'text', 'text': prompt},
        {'type': 'input_audio', 'input_audio': {'data': base64.b64encode(wav(x)).decode(), 'format': 'wav'}}]}]}
    d, _ = request('https://openrouter.ai/api/v1/chat/completions', data=json.dumps(body).encode(), what='OpenRouter',
                   headers={'Authorization': 'Bearer ' + os.environ['OPENROUTER_API_KEY'], 'Content-Type': 'application/json'})
    cost = float((d.get('usage') or {}).get('cost') or 0)
    text = d['choices'][0]['message']['content'] or ''
    try:
        r = json.loads(text[text.find('{'): text.rfind('}') + 1])
        heard, clean = r['heard'], r.get('clean') or [True] * len(r['heard'])
    except (ValueError, KeyError, TypeError):
        return None, cost
    return list(zip(heard, clean)), cost


def hira(text):
    """片假名换成平假名（ー 留着）。"""
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in unicodedata.normalize('NFKC', text))


def normalize(text):
    """听写结果和这一行比较之前：去掉标点空格，片假名换成平假名，を・ぢ・づ 当成 お・じ・ず。"""
    text = re.sub(r'[\s。、．，,.!?！？・…ー「」]', '', hira(text))
    return ''.join(SAME.get(c, c) for c in text)


def morae(text):
    """几拍：小写的 ぁぃぅぇぉゃゅょ 跟前一个字算一拍，っ・ー・ん 各算一拍。"""
    return sum(1 for c in hira(text) if c not in SMALL)


def shorten(text):
    """去掉促音、长音以后的样子（平假名）：きって→きて、こうこう→ここ、とけい→とけ、コーヒー→こひ。"""
    out = ''
    for c in normalize(text):
        prev = VOWEL.get(out[-1]) if out else None
        if c == 'っ' or (prev and c in 'あいうえお' and (VOWEL[c] == prev or (prev, c) in (('o', 'う'), ('e', 'い')))):
            continue
        out += c
    return out


def is_long(k):
    return morae(k) > morae(shorten(k))


def heard_right(heard, k):
    """听写结果算不算对：单个假名要一模一样；词去掉促音、长音再比（听写听不出长短，长短另外量）。"""
    a, b = (shorten(heard), shorten(k)) if morae(k) > 1 else (normalize(heard), normalize(k))
    return a == b or re.sub(r'[\s。、．，,.!?！？・…「」]', '', hira(heard)) in ALSO.get(b, ())


def pairs(row):
    """一行里要比长短的 [(短的, 长的)]：长的是带促音或长音的词，短的是这一行里去掉它们以后一样的那个。"""
    return [(s, k) for k in row if is_long(k) for s in row if s != k and normalize(s) == shorten(k)]


def extra_beats(short, long_, short_len, long_len):
    """长的比短的多出几拍：一拍按两个里每拍较短的那个算（词前后都带一点余音，拿短的算一拍会偏长）。"""
    beat = min(short_len / morae(short), long_len / morae(long_))
    return (long_len - short_len) / beat


def long_enough(short, long_, ts, tl):
    """长的那个够不够长（ts、tl 是两个词的 timing）。
    促音：中间的停顿（堵住的那一下）要比短的长 0.04 秒以上、也是它的 1.35 倍以上；整个词多长不看（末尾的元音一次拖得长一次拖得短，
    2026-12-17 温和女声的 おと 有一次和 おっと 一样长，停顿却是 0.11 比 0.18 秒）。
    长音：整个词多出的拍数要有 0.75 ×（该多的拍数 − 0.5）：词越长每拍念得越快，量出来多的一般只有该多的四分之三左右
    （温和女声：多一拍的词量出来多 0.47～1.17 拍，こうこう 多 1.43～2.14 拍），少拖一拍的会落在这条线下面。"""
    if 'っ' in hira(long_):
        return tl[1] - ts[1] >= 0.04 and tl[1] >= 1.35 * ts[1]
    return extra_beats(short, long_, ts[0], tl[0]) >= need_beats(short, long_)


def need_beats(short, long_):
    return 0.75 * (morae(long_) - morae(short) - 0.5)


def timing(x):
    """一段声音响的部分（比它最响的地方低 20 dB 以内，10 毫秒一帧）：(从第一下响到最后一下响多少秒, 中间最长的停顿多少秒)。
    低 30 dB 上下的气声、底噪不算进去（有的录音整段都有，按 35 dB 算的话一个词能量出一秒多）；促音堵住的那一下就是中间的停顿。"""
    hop = SR // 100
    frames = x[: len(x) // hop * hop].reshape(-1, hop)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(1)) + 1e-9)
    loud = np.flatnonzero(db > db.max() - 20)
    gaps = np.diff(loud) - 1
    return (loud[-1] + 1 - loud[0]) / 100, (int(gaps.max()) if len(gaps) else 0) / 100


def longest(k):
    """一格的声音最长多少秒，再长多半带了别的声音：一个假名 LONGEST，词每多一拍多 0.25 秒。"""
    return LONGEST + 0.25 * (morae(k) - 1)


def decode(mp3):
    pcm = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', str(SR), '-f', 'f32le', 'pipe:1'],
                         input=mp3, capture_output=True, check=True).stdout
    return np.frombuffer(pcm, dtype=np.float32).copy()


def voiced(x):
    """有声音的段落 [(开始, 结束) 秒]：10 毫秒一帧，比最响的一帧低 35 dB 以内算有声；间隔不到 50 毫秒的连起来，短于 30 毫秒的丢掉。"""
    hop = SR // 100
    frames = x[: len(x) // hop * hop].reshape(-1, hop)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(1)) + 1e-9)
    on = db > max(db.max() - 35, -50)
    segs, start = [], None
    for i, v in enumerate(on):
        if v and start is None:
            start = i
        elif not v and start is not None:
            segs.append([start / 100, i / 100])
            start = None
    if start is not None:
        segs.append([start / 100, len(on) / 100])
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < 0.05:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    return [(a, b) for a, b in merged if b - a >= 0.03]


def split(x, row, alignment):
    """按停顿切开一行：每段声音归到时间戳里它中点所在的那个字。
    返回 [(切好的声音, 有声部分多长, timing)]（timing 用没调音量的原声算）；有的字没声音就返回 None。"""
    chars, starts = alignment['characters'], alignment['character_start_times_seconds']
    begin, pos = [], 0
    for k in row:  # 每个字在时间戳里从哪儿开始
        while chars[pos] != k[0]:
            pos += 1
        begin.append(starts[pos])
        pos += len(k)
    owner = lambda t: max(i for i in range(len(row)) if i == 0 or begin[i] <= t)
    groups = [[] for _ in row]
    for a, b in voiced(x):
        groups[owner((a + b) / 2)].append((a, b))
    if any(not g for g in groups):
        return None
    spans = [(g[0][0], g[-1][1]) for g in groups]
    clips, total = [], len(x) / SR
    for i, (a, b) in enumerate(spans):
        lo = max(a - LEAD, (spans[i - 1][1] + a) / 2 if i else 0)
        hi = min(b + TAIL, (b + spans[i + 1][0]) / 2 if i + 1 < len(spans) else total)
        cut = x[int(lo * SR): int(hi * SR)]
        clips.append((level(cut), b - a, timing(cut)))
    return clips


def limit(x, ceiling):
    """峰值限幅：超过 ceiling 的地方把音量压下来，前后 5 毫秒平滑过渡（先取附近要压得最多的，再平均，峰值不会漏过去）。"""
    need = np.minimum(1.0, ceiling / np.maximum(np.abs(x), 1e-9))
    w = int(0.005 * SR)
    return x * uniform_filter1d(minimum_filter1d(need, size=2 * w + 1), size=w)


def level(clip):
    """响度调到和 GENKI 原声差不多（有声部分 TARGET_RMS），峰值用限幅器压到 PEAK 以下（最多压 6 dB），两头淡入淡出防爆音。"""
    hop = SR // 100
    frames = clip[: len(clip) // hop * hop].reshape(-1, hop)
    rms = np.sqrt((frames ** 2).mean(1))
    loud = rms[rms > rms.max() * 10 ** (-30 / 20)]
    ceiling = 10 ** (PEAK / 20)
    gain = 10 ** ((TARGET_RMS - 20 * np.log10(np.sqrt((loud ** 2).mean()))) / 20)
    gain = min(gain, 2 * ceiling / np.abs(clip).max())  # 限幅最多压 6 dB，再多就整体小一点
    out = limit(clip * gain, ceiling)
    fade_in, fade_out = int(0.01 * SR), int(0.08 * SR)
    out[:fade_in] *= np.linspace(0, 1, fade_in)
    out[-fade_out:] *= np.linspace(1, 0, fade_out)
    return out.astype(np.float32)


def wav(x):
    return subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-f', 'wav', 'pipe:1'],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def save_mp3(x, out):
    """存成 mp3，再解开看峰值：超过 CLIP（mp3 压缩冒出来的）就把原始声音整体调小一点重新压，不是把 mp3 再压一遍。"""
    out.parent.mkdir(parents=True, exist_ok=True)
    for _ in range(5):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0',
                        '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', str(out)],
                       input=x.astype(np.float32).tobytes(), check=True)
        peak = 20 * np.log10(np.abs(decode(out.read_bytes())).max() + 1e-9)
        if peak <= CLIP:
            return
        x = x * 10 ** ((CLIP - 0.1 - peak) / 20)
    sys.exit(f'{out.name} 压成 mp3 以后峰值还是 {peak:.1f} dB')


@functools.cache
def extra_cells():
    """表上后来加的格子 [(文字, 哪一块)]：外来音（片假名）、促音和长音的词，顺序和表上一样。"""
    plan = json.loads(subprocess.run(['node', '-e', "process.stdout.write(JSON.stringify(require('./kana.js').audioList()))"],
                                     cwd=APP, capture_output=True, text=True, check=True).stdout)
    return [(it['text'], it['group']) for it in plan if it['kind'] == 'kana' and it['group'] not in BASE_GROUPS]


def to_script(short, like):
    """去掉长音的读法写成和原词一样的字：原词是片假名就换回片假名（コーヒー → コヒ）。"""
    return ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in short) if hira(like) != like else short


def extra_rows():
    """后加的格子怎么分行读：外来音四个以内一行、尽量平均（只剩两个单独一行的话念得不自然：2026-12-17 デュ・ヴ 读 8 次都没判对）；
    词按表上的一对一行（表上每行两个），没有短的那个就加上去掉长音的读法。"""
    foreign = [t for t, g in extra_cells() if g == 'foreign']
    rows = [[str(k) for k in r] for r in np.array_split(foreign, -(-len(foreign) // 4))]
    for group in ('sokuon', 'choon'):
        words = [t for t, g in extra_cells() if g == group]
        for i in range(0, len(words), 2):
            row = words[i:i + 2]
            row += [to_script(shorten(k), k) for k in row if is_long(k) and not any(s != k and normalize(s) == shorten(k) for s in row)]
            rows.append(row)
    return rows


def files(voice):
    """要存的每一格 → 文件路径（和 App 里 Kana.audioFile 一样）。を・ぢ・づ 和只拿来比长短的读法不在里面。"""
    cells = [k for row in ROWS for k in row if k not in SKIP] + [t for t, _ in extra_cells()]
    paths = json.loads(subprocess.run(
        ['node', '-e', f"const K=require('./kana.js'); process.stdout.write(JSON.stringify({json.dumps(cells, ensure_ascii=False)}.map(k => K.audioFile(k, 'kana', '{voice}'))))"],
        cwd=APP, capture_output=True, text=True, check=True).stdout)
    return {k: APP / p for k, p in zip(cells, paths)}


def make_row(voice, i, row0, need, dest, report, limit=TRIES):
    """读第 i 行（row0），直到 need 里的每一格都有一段判对的（最多 limit 次），判对的就写文件。"""
    prompt = WORD_PROMPT if any(morae(k) > 1 for k in row0) else PROMPT
    chosen, tries = {}, 0
    for attempt in range(limit):
        tries = attempt + 1
        turn = attempt % len(row0)
        row = row0[turn:] + row0[:turn]  # 每次换一个字打头
        mp3, alignment, cost = say(VOICES[voice][1], row, random.randrange(1, 2 ** 31))  # 每次换一个随机种子，不会重复读出同一段
        report['chars'] += cost
        raw = RAW / voice / f'{i:02d}-{attempt}.mp3'
        raw.parent.mkdir(parents=True, exist_ok=True)
        raw.write_bytes(mp3)
        clips = split(decode(mp3), row, alignment)
        if clips is None:
            continue
        t = {k: tk for k, (_, _, tk) in zip(row, clips)}
        short = set()  # 这一次长短不够的：一对两个都不要
        for s, k in pairs(row):
            ok = long_enough(s, k, t[s], t[k])
            if 'っ' in hira(k):
                print(f'    {k} 停顿 {t[k][1]:.2f}s / {s} {t[s][1]:.2f}s' + ('' if ok else '，不够'), flush=True)
            else:
                got = extra_beats(s, k, t[s][0], t[k][0])
                print(f'    {k} {t[k][0]:.2f}s / {s} {t[s][0]:.2f}s：多 {got:.2f} 拍（要 ≥ {need_beats(s, k):.2f}）' + ('' if ok else '，不够'), flush=True)
            if not ok:
                short |= {s, k}
        if all(k in chosen or k in short for k in need):
            continue
        gap = np.zeros(int(0.5 * SR), dtype=np.float32)
        verdict, usd = judge(np.concatenate([c for clip, *_ in clips for c in (clip, gap)]), prompt)
        report['usd'] += usd
        if verdict is None or len(verdict) != len(row):
            continue
        fresh = [(k, clip) for k, (clip, n, _), (heard, clean) in zip(row, clips, verdict)
                 if k in need and k not in chosen and k not in short and heard_right(heard, k) and clean and n <= longest(k)]
        for _ in range(CONFIRMS):  # 再单独听写几遍，每遍都判对才留下
            if not fresh:
                break
            again, usd = judge(np.concatenate([c for _, clip in fresh for c in (clip, gap)]), prompt)
            report['usd'] += usd
            if again is None or len(again) != len(fresh):
                fresh = []
                break
            fresh = [(k, clip) for (k, clip), (heard, clean) in zip(fresh, again) if heard_right(heard, k) and clean]
        chosen.update(fresh)
        if all(k in chosen for k in need):
            break
    for k in need:
        if k in chosen:
            save_mp3(chosen[k], dest[k])
            report['written'] += 1
    missing = [k for k in need if k not in chosen]
    print(f'  {voice} {" ".join(row0)}：读了 {tries} 次' + (f'，没判对：{" ".join(missing)}' if missing else ''), flush=True)
    report['missing'] += [f'{voice}:{k}' for k in missing]


def main():
    args = sys.argv[1:]
    limit = TRIES
    if '--tries' in args:
        at = args.index('--tries')
        limit = int(args[at + 1])
        del args[at:at + 2]
    redo = {}
    for a in args:
        if ':' in a:
            voice, kana = a.split(':', 1)
            redo.setdefault(voice, set()).add(kana)
    unknown = [a for a in args if not a.startswith('--') and ':' not in a and a not in VOICES]
    unknown += [v for v in redo if v not in VOICES]
    if unknown:
        sys.exit(f'不认识的声音：{unknown}；能做的有 {list(VOICES)}')
    voices = [a for a in args if a in VOICES] or (list(redo) if redo else list(VOICES))
    for key in ('ELEVENLABS_API_KEY', 'OPENROUTER_API_KEY'):
        if key not in os.environ:
            sys.exit('先加载密钥：set -a; source ~/Documents/duanju-handoff/keys.env; set +a')
    report = {'chars': 0, 'usd': 0.0, 'written': 0, 'missing': []}
    rows = ROWS + extra_rows()
    for voice in voices:
        dest = files(voice)
        print(f'{voice}（{VOICES[voice][0]}）', flush=True)
        for i, row in enumerate(rows):
            need = [k for k in row if k in dest and (k in redo.get(voice, ()) or not dest[k].exists())]
            if need:
                make_row(voice, i, row, need, dest, report, limit)
    print(f'写了 {report["written"]} 个文件；ElevenLabs 花了 {report["chars"]} 个字符，听写花了 ${report["usd"]:.3f}')
    if report['missing']:
        print(f'读了 {limit} 次都没判对、没写的字（可以再跑一次，或者加 --tries）：' + ' '.join(report['missing']))


if __name__ == '__main__':
    main()
