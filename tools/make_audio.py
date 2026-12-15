#!/usr/bin/env python3
"""用 Gemini 语音合成生成五十音和例词的读音（mp3），再让 Gemini 逐段听一遍核对。

用法（在 app 目录下运行）：
  set -a; source keys.env; set +a             # keys.env 里写 GOOGLE_API_KEY=…（密钥文件不上传）
  python3 tools/make_audio.py                 # 只生成还没有的
  python3 tools/make_audio.py --only あ,あめ    # 只做这几个（试跑用）
  python3 tools/make_audio.py --redo あ,あめ    # 已有的也重新生成

需要 ffmpeg 和 GOOGLE_API_KEY；有 GOOGLE_API_KEY_2 的话两个轮流用（免费档每个 key 每分钟只能请求 3 次）。
做法：一次请求念 8 个、每个之间停顿 → 按停顿切开 → 每段让 Gemini 听一遍，确认正好是这个读音、没有多余的词
→ 不对的单个重做（最多 3 次）。要生成哪些、存成什么文件名，都来自 kana.js 的 audioList()。
"""
import argparse
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
TTS_MODEL = 'gemini-3.8-flash-tts'
CHECK_MODELS = ['gemini-3.6-flash', 'gemini-3.7-flash', 'gemini-flash-latest', 'gemini-3.8-flash']
VOICE = 'Kore'
BATCH = 8
TTS_GAP = 21      # 秒；免费档每个 key 每分钟 3 次
CHECK_GAP = 7
MAX_TRIES = 3

KEYS = [k for k in (os.environ.get('GOOGLE_API_KEY'), os.environ.get('GOOGLE_API_KEY_2')) if k]
next_ok = {}      # (key, model) → 这个时间之后才能再用
dead = set()      # 当天额度用完的 (key, model)


def log(msg):
    print(msg, flush=True)


def post(model, body, gap, timeout=120):
    for attempt in range(10):
        keys = [k for k in KEYS if (k, model) not in dead]
        if not keys:
            raise RuntimeError(f'{model}：所有 key 今天的额度都用完了')
        key = min(keys, key=lambda k: next_ok.get((k, model), 0))
        wait = next_ok.get((key, model), 0) - time.time()
        if wait > 0:
            time.sleep(wait)
        next_ok[(key, model)] = time.time() + gap
        req = urllib.request.Request(
            f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
            data=json.dumps(body).encode(), headers={'x-goog-api-key': key, 'Content-Type': 'application/json'})
        try:
            return json.load(urllib.request.urlopen(req, timeout=timeout))
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors='replace')
            if e.code == 429:
                if 'PerDay' in detail:
                    dead.add((key, model))
                    log(f'  {model}：有一个 key 今天的额度用完了')
                    continue
                m = re.search(r'"retryDelay":\s*"(\d+)', detail)
                next_ok[(key, model)] = time.time() + (int(m.group(1)) + 1 if m else 30)
                continue
            if e.code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f'{model} HTTP {e.code}: {detail[:200]}')
        except (TimeoutError, urllib.error.URLError) as e:
            log(f'  {model} 网络超时，重试（{e}）')
            time.sleep(5)
    raise RuntimeError(f'{model} 连续失败')


def tts_prompt(items):
    notes = [
        "### DIRECTOR'S NOTES",
        'Style: a friendly Japanese teacher recording a pronunciation drill for a beginner; calm, warm and very clear.',
        'Rules: read only the lines in the transcript, exactly as written and in order. Do not add greetings, numbers, はい, or any other words.',
        'Accent: standard Tokyo Japanese.',
    ]
    if items[0]['kind'] == 'kana':
        notes += [
            'Pacing: slow and sustained. Say each kana as its own utterance and hold the sound gently for about 0.7 seconds, '
            'the way a teacher models a sound for a student to repeat; then pause for about one and a half seconds.',
            'Each line is one kana read on its own, not a particle: は is "ha", へ is "he".',
        ]
    else:
        notes += [
            'Pacing: noticeably slower than conversation (about 70% speed) but smooth and connected, not syllable by syllable; '
            'each word is its own utterance, then pause for about one and a half seconds.',
            'Meanings, for a natural accent: ' + '; '.join(f"{it['text']} = {it['meaning']}" for it in items),
        ]
    return '\n'.join(notes) + '\n\n#### TRANSCRIPT\n' + '\n'.join(it['text'] + '。' for it in items)


def synthesize(items, wav):
    body = {
        'contents': [{'parts': [{'text': tts_prompt(items)}]}],
        'generationConfig': {'responseModalities': ['AUDIO'],
                             'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': VOICE}}}},
    }
    r = post(TTS_MODEL, body, TTS_GAP)
    wav.write_bytes(base64.b64decode(r['candidates'][0]['content']['parts'][0]['inlineData']['data']))


def ffmpeg_stderr(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *args, '-f', 'null', '-'],
                          capture_output=True, text=True).stderr


def duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                         capture_output=True, text=True).stdout
    return float(out)


def speech_segments(wav, want):
    """按停顿切开，返回 want 段 (开始, 结束)；切不出正好 want 段就返回 None。"""
    total = duration(wav)
    for noise, min_gap in [(-40, 0.45), (-35, 0.45), (-45, 0.45), (-40, 0.6), (-40, 0.35), (-30, 0.45)]:
        out = ffmpeg_stderr('-i', str(wav), '-af', f'silencedetect=noise={noise}dB:d={min_gap}')
        starts = [float(x) for x in re.findall(r'silence_start: (-?[\d.]+)', out)]
        ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', out)]
        segs, cursor = [], 0.0
        for i, s in enumerate(starts):
            if s - cursor > 0.08:
                segs.append((cursor, s))
            cursor = ends[i] if i < len(ends) else total
        if total - cursor > 0.08:
            segs.append((cursor, total))
        if len(segs) == want:
            return segs
    return None


def cut_clip(wav, start, end, out):
    """剪出一段：前后留一点余量，峰值归一到 -1 dB，两头淡入淡出防爆音，存成 mp3。"""
    s, e = max(0.0, start - 0.06), end + 0.2
    m = re.search(r'max_volume: (-?[\d.]+) dB', ffmpeg_stderr('-i', str(wav), '-af', f'atrim={s:.3f}:{e:.3f},volumedetect'))
    gain = -1.0 - (float(m.group(1)) if m else -1.0)
    af = (f'atrim={s:.3f}:{e:.3f},asetpts=PTS-STARTPTS,volume={gain:.2f}dB,'
          'afade=t=in:d=0.02,areverse,afade=t=in:d=0.08,areverse')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-af', af,
                    '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', str(out)], check=True)


def expected(it):
    if it['kind'] == 'kana':
        return f'the single kana "{it["text"]}", pronounced "{it["romaji"]}"'
    return f'the word "{it["text"]}" ({it["meaning"]})'


def verify(items, clips):
    parts = [{'text': (
        'You are checking pronunciation audio for a Japanese course for beginners. For each clip, decide whether it says '
        'exactly the expected text and nothing else: no extra words (such as はい), nothing cut off, the right sound '
        '(for example は must be "ha", not "wa"). Reply with a JSON array, one object per clip, in order: '
        '{"ok": true or false, "heard": "<what you heard, in kana>"}.')}]
    for i, (it, clip) in enumerate(zip(items, clips), 1):
        parts += [{'text': f'Clip {i}, expected {expected(it)}:'},
                  {'inlineData': {'mimeType': 'audio/mp3', 'data': base64.b64encode(clip.read_bytes()).decode()}}]
    for model in CHECK_MODELS:
        try:
            r = post(model, {'contents': [{'parts': parts}], 'generationConfig': {'responseMimeType': 'application/json'}},
                     CHECK_GAP, timeout=120)
            result = json.loads(r['candidates'][0]['content']['parts'][0]['text'])
            if isinstance(result, list) and len(result) == len(items):
                return result
            log(f'  核对模型 {model} 返回条数不对，换一个')
        except Exception as e:  # 换下一个核对模型
            log(f'  核对模型 {model} 失败：{str(e)[:120]}')
    raise RuntimeError('所有核对模型都失败了')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', help='只做这些（逗号分隔）')
    ap.add_argument('--redo', help='重新生成这些（逗号分隔），已有的也覆盖')
    args = ap.parse_args()
    if not KEYS:
        sys.exit('没有 GOOGLE_API_KEY：先 set -a; source keys.env; set +a')

    manifest = json.loads(subprocess.run(['node', '-e', "process.stdout.write(JSON.stringify(require('./kana.js').audioList()))"],
                                         cwd=APP, capture_output=True, text=True, check=True).stdout)
    # GENKI 原声没录过的（ヴ、促音和长音的词）只用 AI 声音录（tools/make_voices.py），这里不生成
    manifest = [it for it in manifest if it.get('genki', True)]
    redo = set(args.redo.split(',')) if args.redo else set()
    only = set(args.only.split(',')) if args.only else None
    if redo and only is None:
        only = redo  # 只给 --redo 时只处理这几个，不顺带生成别的（免得一下用光当天额度）
    todo = [it for it in manifest
            if (only is None or it['text'] in only) and (it['text'] in redo or not (APP / it['file']).exists())]
    log(f'要生成 {len(todo)} 个（共 {len(manifest)} 个），用 {len(KEYS)} 个 key')

    queue = []
    for kind in ('kana', 'word'):
        group = [it for it in todo if it['kind'] == kind]
        queue += [group[i:i + BATCH] for i in range(0, len(group), BATCH)]
    tries, failed, done = {}, [], 0
    work = Path(tempfile.mkdtemp(prefix='kana-audio-'))
    try:
        while queue:
            batch = queue.pop(0)
            names = '、'.join(it['text'] for it in batch)
            wav = work / 'batch.wav'
            synthesize(batch, wav)
            segs = speech_segments(wav, len(batch))
            if segs is None:
                if len(batch) > 1:  # 切不准：拆成两半重来
                    half = len(batch) // 2
                    queue[:0] = [batch[:half], batch[half:]]
                    log(f'  切不出 {len(batch)} 段（{names}），拆开重做')
                    continue
                segs = None
            clips = []
            if segs:
                for i, (s, e) in enumerate(segs):
                    clip = work / f'clip{i}.mp3'
                    cut_clip(wav, s, e, clip)
                    clips.append(clip)
                results = verify(batch, clips)
            else:
                results = [{'ok': False, 'heard': '（单个也切不出一段）'}]
            for it, res, clip in zip(batch, results, clips or [None]):
                if res.get('ok') and clip is not None:
                    dest = APP / it['file']
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(clip), dest)
                    done += 1
                    continue
                tries[it['text']] = tries.get(it['text'], 0) + 1
                if tries[it['text']] < MAX_TRIES:
                    queue.append([it])
                    log(f'  ✗ {it["text"]}：听到「{res.get("heard")}」，单独重做')
                else:
                    failed.append(it['text'])
                    log(f'  ✗ {it["text"]}：试了 {MAX_TRIES} 次都不对，放弃（页面会退回系统语音）')
            log(f'[{done}/{len(todo)}] {names}')
    finally:
        shutil.rmtree(work, ignore_errors=True)
    log(f'完成：生成 {done} 个，失败 {len(failed)} 个' + (f'：{"、".join(failed)}' if failed else ''))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
