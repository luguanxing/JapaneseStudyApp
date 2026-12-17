#!/usr/bin/env python3
"""tools/make_voices.py 里不联网的几步：表上后来加的格子怎么分行读、听写怎么比、促音长音的长短怎么量。
运行：python3 tests/make_voices_test.py（要 numpy、scipy，和生成录音时一样）"""
import importlib.util
import pathlib
import unittest

import numpy as np

APP = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('make_voices', APP / 'tools' / 'make_voices.py')
mv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mv)


class Rows(unittest.TestCase):
    def test_extra_rows(self):
        # 外来音四个以内一行、尽量平均（剩两个单独一行，念得不自然，2026-12-17 デュ・ヴ 读 8 次都没判对）；
        # 词按表上的一对一行；一对里没有短的（おかあさん、コーヒー…）就加上去掉长音的读法，只拿来比长短
        self.assertEqual(mv.extra_rows(), [
            ['ファ', 'フィ', 'フェ', 'フォ'], ['ウィ', 'ウェ', 'ウォ', 'シェ'], ['ジェ', 'チェ', 'ティ'], ['ディ', 'デュ', 'ヴ'],
            ['きて', 'きって'], ['おと', 'おっと'], ['かこ', 'かっこ'], ['ハト', 'ハット'],
            ['いえ', 'いいえ'], ['ゆき', 'ゆうき'], ['とり', 'とおり'], ['ここ', 'こうこう'],
            ['おかあさん', 'とけい', 'おかさん', 'とけ'], ['ビル', 'ビール'], ['コーヒー', 'メール', 'コヒ', 'メル'],
        ])

    def test_files_are_every_cell_and_no_reference(self):
        dest = mv.files('female')
        self.assertEqual(len(dest), 137)  # 101 个假名 + 外来音 14 + 促音长音的词 22
        for ref in ('おかさん', 'とけ', 'コヒ', 'メル', 'を', 'ぢ', 'づ'):
            self.assertNotIn(ref, dest)
        self.assertEqual(dest['きって'], APP / 'audio/voices/female/304d-3063-3066.mp3')
        self.assertEqual(dest['ヴ'], APP / 'audio/voices/female/3094.mp3')


class Hearing(unittest.TestCase):
    def test_shorten(self):
        cases = {'きって': 'きて', 'バッグ': 'ばぐ', 'いいえ': 'いえ', 'ゆうき': 'ゆき', 'とおり': 'とり', 'こうこう': 'ここ',
                 'おかあさん': 'おかさん', 'とけい': 'とけ', 'ビール': 'びる', 'コーヒー': 'こひ', 'メール': 'める',
                 'いえ': 'いえ', 'きて': 'きて', 'ゆき': 'ゆき', 'ここ': 'ここ', 'おと': 'おと'}
        for word, short in cases.items():
            self.assertEqual(mv.shorten(word), short, word)

    def test_morae(self):
        for text, n in {'きって': 3, 'コーヒー': 4, 'おかあさん': 5, 'ファ': 1, 'デュ': 1, 'ヴ': 1, 'きゃ': 1, 'は': 1}.items():
            self.assertEqual(mv.morae(text), n, text)

    def test_heard_right(self):
        self.assertTrue(mv.heard_right('きて', 'きって'))       # 长短听不出来，另外量
        self.assertTrue(mv.heard_right('こおひい', 'コーヒー'))
        self.assertTrue(mv.heard_right('バッグ', 'バッグ'))
        self.assertFalse(mv.heard_right('ぱぐ', 'バグ'))        # 浊音念成清音还是不要
        self.assertFalse(mv.heard_right('きた', 'きって'))
        self.assertTrue(mv.heard_right('ぶ', 'ヴ'))             # 多数人把 ヴ 读得和 ブ 一样
        self.assertTrue(mv.heard_right('ゔ', 'ヴ'))
        self.assertFalse(mv.heard_right('う', 'ヴ'))
        self.assertTrue(mv.heard_right('を', 'ウォ'))           # 听写把 wo 写成 を（小孩的 ウォ，2026-12-17）
        self.assertTrue(mv.heard_right('ヲ', 'ウォ'))
        self.assertFalse(mv.heard_right('お', 'ウォ'))
        self.assertFalse(mv.heard_right('わ', 'ウォ'))
        self.assertTrue(mv.heard_right('ふぁ', 'ファ'))
        self.assertFalse(mv.heard_right('ふあ', 'ファ'))        # 两拍不行
        self.assertFalse(mv.heard_right('はあ', 'は'))          # 单个假名还是要一模一样
        self.assertTrue(mv.heard_right('お', 'を'))


class Length(unittest.TestCase):
    def test_pairs(self):
        self.assertEqual(mv.pairs(['きて', 'きって']), [('きて', 'きって')])
        self.assertEqual(mv.pairs(['おかあさん', 'とけい', 'おかさん', 'とけ']), [('おかさん', 'おかあさん'), ('とけ', 'とけい')])
        self.assertEqual(mv.pairs(['コーヒー', 'メール', 'コヒ', 'メル']), [('コヒ', 'コーヒー'), ('メル', 'メール')])
        self.assertEqual(mv.pairs(['ファ', 'フィ']), [])

    def test_timing(self):
        # 只算响的部分（比这个词最响处低 20 dB 以内）：前后低 30 dB 左右的气声、底噪不算进长度
        sr, rng = mv.SR, np.random.default_rng(0)
        tone = lambda s: (0.5 * np.sin(2 * np.pi * 220 * np.arange(int(s * sr)) / sr)).astype(np.float32)
        hiss = lambda s: (0.015 * rng.standard_normal(int(s * sr))).astype(np.float32)
        x = np.concatenate([hiss(0.1), tone(0.12), np.zeros(int(0.2 * sr), np.float32), tone(0.15), hiss(0.6)])
        span, closure = mv.timing(x)
        self.assertAlmostEqual(span, 0.47, delta=0.025)
        self.assertAlmostEqual(closure, 0.2, delta=0.025)
        self.assertEqual(mv.timing(tone(0.3))[1], 0)  # 中间没有停顿

    def test_long_enough(self):
        # 促音：长的那个中间的停顿（堵住的那一下）要比短的长 0.04 秒以上、1.35 倍以上；整个词的长短不看（末尾拖音忽长忽短）
        self.assertTrue(mv.long_enough('おと', 'おっと', (0.42, 0.11), (0.42, 0.18)))
        self.assertFalse(mv.long_enough('かこ', 'かっこ', (0.35, 0.10), (0.47, 0.11)))
        self.assertTrue(mv.long_enough('バグ', 'バッグ', (0.30, 0.0), (0.45, 0.19)))
        # 长音：整个词多出的拍数要有 0.75 ×（该多的拍数 − 0.5），一拍按两个词里每拍较短的那个算。
        # 词越长每拍念得越快，量出来多的一般只有该多的四分之三左右（温和女声：多一拍的 0.47～1.17，こうこう 1.43～2.14）
        self.assertTrue(mv.long_enough('ゆき', 'ゆうき', (0.35, 0.08), (0.50, 0.08)))
        self.assertFalse(mv.long_enough('ゆき', 'ゆうき', (0.35, 0.08), (0.37, 0.08)))
        self.assertTrue(mv.long_enough('とけ', 'とけい', (0.43, 0.08), (0.51, 0.08)))      # 温和女声实测，多 0.47 拍
        self.assertTrue(mv.long_enough('ここ', 'こうこう', (0.34, 0.1), (0.53, 0.1)))      # 温和女声实测，多 1.43 拍
        self.assertFalse(mv.long_enough('ここ', 'こうこう', (0.36, 0.1), (0.48, 0.1)))     # 只拖了一个：多 1.0 拍
        self.assertTrue(mv.long_enough('ここ', 'こうこう', (0.36, 0.1), (0.62, 0.1)))


if __name__ == '__main__':
    unittest.main()
