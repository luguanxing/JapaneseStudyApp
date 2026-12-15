#!/usr/bin/env python3
"""从 KanjiVG 取五十音表里用到的每个假名（含外来音）的笔顺，生成 strokes.js（详情页的「笔顺」用）。

用法（在 app 目录下运行）：python3 tools/make_strokes.py
来源：KanjiVG（https://kanjivg.tagaini.net），Copyright (C) 2009/2010/2011 Ulrich Apel，CC BY-SA 3.0。
固定用 RELEASE 这个版本，重新生成的结果不变。下载的内容只在内存里解析，检查过才写进 strokes.js。
"""
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
RELEASE = 'r20260714'
URL = 'https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@{release}/kanji/{code}.svg'
SAFE_PATH = re.compile(r'^M[\d.,\- MmCcSsLlHhVvZzQqTt]+$')  # 只许 SVG 路径用的字符，内联进页面也安全

HEADER = f"""/* 假名笔顺数据 —— 自动生成，别手改：python3 tools/make_strokes.py
 * 来自 KanjiVG（https://kanjivg.tagaini.net）{RELEASE} 版，Copyright (C) 2009/2010/2011 Ulrich Apel，
 * 按 CC BY-SA 3.0 授权（https://creativecommons.org/licenses/by-sa/3.0/）；本文件也按同样的协议提供。
 * 格式：{{ 字: [[SVG 路径, 编号 x, 编号 y], …] }}，按笔顺排；坐标是 109×109 的格子，路径从起笔点开始。
 * 浏览器里是全局变量 Strokes；Node 里 require('./strokes.js')（测试用）。 */"""


def chars_in_chart():
    js = ("const K=require('./kana.js'); const s=new Set();"
          "for (const sc of ['hira','kata']) for (const sec of K.chart(sc)) for (const row of sec.rows)"
          " for (const c of row) if (c && !c.word) for (const ch of c.kana) s.add(ch);"  # 促音、长音的词不用写笔顺
          "process.stdout.write(JSON.stringify([...s]))")
    return json.loads(subprocess.run(['node', '-e', js], cwd=APP, capture_output=True, text=True, check=True).stdout)


def fetch(code):
    req = urllib.request.Request(URL.format(release=RELEASE, code=code), headers={'User-Agent': 'kana-strokes-builder'})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read().decode('utf-8')


def parse(ch, svg):
    code = f'{ord(ch):05x}'
    paths = re.findall(rf'<path id="kvg:{code}-s(\d+)"[^>]*?\sd="([^"]+)"', svg)
    nums = re.findall(r'<text transform="matrix\(1 0 0 1 (-?[\d.]+) (-?[\d.]+)\)">(\d+)</text>', svg)
    if not paths or len(paths) != svg.count('<path '):
        sys.exit(f'{ch}（{code}）：笔画没解析全')
    strokes = sorted((int(n), d) for n, d in paths)
    order = list(range(1, len(strokes) + 1))
    pos = {int(n): (float(x), float(y)) for x, y, n in nums}
    if [n for n, _ in strokes] != order or sorted(pos) != order:
        sys.exit(f'{ch}（{code}）：笔画编号对不上')
    for _, d in strokes:
        if not SAFE_PATH.match(d):
            sys.exit(f'{ch}（{code}）：路径里有不认识的字符')
    return [[d, *pos[n]] for n, d in strokes]


def main():
    chars = chars_in_chart()
    data = {ch: parse(ch, fetch(f'{ord(ch):05x}')) for ch in chars}
    body = '\n'.join(f'    {json.dumps(ch, ensure_ascii=False)}: {json.dumps(data[ch], separators=(",", ":"))},' for ch in chars)
    js = (f"{HEADER}\n(function (root) {{\n  'use strict';\n  const STROKES = {{\n{body}\n  }};\n"
          "  if (typeof module === 'object' && module.exports) module.exports = STROKES;\n"
          "  else root.Strokes = STROKES;\n"
          "})(typeof window !== 'undefined' ? window : globalThis);\n")
    (APP / 'strokes.js').write_text(js, encoding='utf-8')
    print(f'写了 {len(data)} 个字的笔顺到 strokes.js（{len(js.encode()) // 1024} KB）')


if __name__ == '__main__':
    main()
