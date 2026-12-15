#!/usr/bin/env python3
"""把 GENKI I 课本「日本語の文字」那几轨原声切成一个假名一个 mp3，存到 audio/kana/。

用法（在 app 目录下运行）：python3 tools/slice_genki.py
来源：GENKI I Textbook / 00 Japanese Writing System / JWS_01（清音 46）、JWS_02（浊音・半浊音 25）、JWS_03（拗音 33）、
JWS_13（外来音 13 个：每个组合念完接一个例词，例词跳过不存）。
每轨开头有报题，先跳过；剩下的按停顿切开，段数必须和课本表格对得上，对不上就停下不写。
朗读顺序就是课本表格的顺序（2026-11-16 用 Gemini 逐段听写核对过）。拗音先念左边的表（きゃ…りょ），再念右边（ぎゃ じゃ びゃ ぴゃ）。
GENKI 原声有版权，只给自己学习用。
"""
import json
import re
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
SRC = Path.home() / 'Documents/日语/genki/Audio/GENKI I Textbook/00 Japanese Writing System'

YOUON = 'きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ にゃ にゅ にょ ひゃ ひゅ ひょ みゃ みゅ みょ りゃ りゅ りょ ぎゃ ぎゅ ぎょ じゃ じゅ じょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ'
# 外来音：组合（平假名做键，和 kana.js 一样）后面跟一段课本例词（None = 这段不存）
FOREIGN = 'うぃ うぇ うぉ しぇ じぇ ちぇ ふぁ ふぃ ふぇ ふぉ てぃ でぃ でゅ'
TRACKS = [  # (文件, 开头报题的段数, 念的顺序；None 是要跳过的段)
    ('JWS_01.mp3', 5, list('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん')),
    ('JWS_02.mp3', 2, list('がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ')),
    ('JWS_03.mp3', 2, YOUON.split()),
    ('JWS_13.mp3', 2, [k for combo in FOREIGN.split() for k in (combo, None)]),
]


def ffmpeg_stderr(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *args, '-f', 'null', '-'], capture_output=True, text=True).stderr


def segments(path):
    total = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                                 capture_output=True, text=True).stdout)
    out = ffmpeg_stderr('-i', str(path), '-af', 'silencedetect=noise=-35dB:d=0.3')
    starts = [float(x) for x in re.findall(r'silence_start: (-?[\d.]+)', out)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', out)]
    segs, cursor = [], 0.0
    for i, s in enumerate(starts):
        if s - cursor > 0.08:
            segs.append((cursor, s))
        cursor = ends[i] if i < len(ends) else total
    if total - cursor > 0.08:
        segs.append((cursor, total))
    return segs, total


def cut(src, start, end, out):
    """剪一段：峰值归一到 -1 dB，两头淡入淡出防爆音；保留原始采样率。"""
    m = re.search(r'max_volume: (-?[\d.]+) dB', ffmpeg_stderr('-i', str(src), '-af', f'atrim={start:.3f}:{end:.3f},volumedetect'))
    gain = -1.0 - (float(m.group(1)) if m else -1.0)
    af = (f'atrim={start:.3f}:{end:.3f},asetpts=PTS-STARTPTS,volume={gain:.2f}dB,'
          'afade=t=in:d=0.02,areverse,afade=t=in:d=0.1,areverse')
    # -map 0:a / -map_metadata -1：只要声音，不要原文件里嵌的专辑封面和标签（否则每个文件多出一百多 KB）
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-map', '0:a', '-map_metadata', '-1', '-af', af,
                    '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', str(out)], check=True)


def main():
    kana = [k for _, _, order in TRACKS for k in order if k]
    files = json.loads(subprocess.run(
        ['node', '-e', f"const K=require('./kana.js'); process.stdout.write(JSON.stringify({json.dumps(kana, ensure_ascii=False)}.map(k => K.audioFile(k))))"],
        cwd=APP, capture_output=True, text=True, check=True).stdout)
    dest = dict(zip(kana, files))

    plans = []
    for name, intro, order in TRACKS:
        segs, total = segments(SRC / name)
        segs = segs[intro:]
        if len(segs) != len(order):
            sys.exit(f'{name}：切出 {len(segs)} 段，课本表格是 {len(order)} 个，对不上，没有写任何文件')
        for i, (k, (s, e)) in enumerate(zip(order, segs)):
            if k is None:  # 课本例词，不存
                continue
            # 前后多留一点，但不碰到相邻那一段
            lo = (segs[i - 1][1] + s) / 2 if i else max(0.0, s - 0.3)
            hi = (e + segs[i + 1][0]) / 2 if i + 1 < len(segs) else min(total, e + 0.4)
            plans.append((k, SRC / name, max(lo, s - 0.1), min(hi, e + 0.3)))

    written = set()
    for k, src, start, end in plans:
        out = APP / dest[k]
        if out in written:  # を・ぢ・づ 和 お・じ・ず 共用一个文件，保留先念的那个
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        cut(src, start, end, out)
        written.add(out)
    print(f'写了 {len(written)} 个假名音频到 audio/kana/')


if __name__ == '__main__':
    main()
