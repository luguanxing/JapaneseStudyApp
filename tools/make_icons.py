#!/usr/bin/env python3
"""设置里能换的 App 图标：把生成的方图做成 iPhone 主屏幕用的图标。

    python3 tools/make_icons.py 名字=原图.png …
    → ios/JapaneseStudy/icons/Icon-名字@2x.png（120 像素）和 Icon-名字@3x.png（180 像素）

生成的图是一张圆角卡片，卡片四个角外面涂成黑色（有的四边还留了一圈白边）。
iPhone 会自己把图标切成圆角，所以图标要铺满整个方块、不能透明：
  1. 四边有白边的，先沿卡片的边裁掉；
  2. 卡片四个角外面的黑色（白色）是生成时画的底。iPhone 切的圆角和它不完全一样，留着就会在角上露出一点黑边，
     所以用旁边的颜色补满。
名字要和 index.html 里的 ICONS、ios/JapaneseStudy/Info.plist 里的 CFBundleAlternateIcons 一致（tests/icons.test.js 会查）。
需要 Pillow、numpy、scipy。
"""
import pathlib
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

OUT = pathlib.Path(__file__).resolve().parent.parent / 'ios' / 'JapaneseStudy' / 'icons'
SIZES = {'@2x': 120, '@3x': 180}  # 主屏幕上的图标是 60pt


def background(rgb):
    """卡片外面的底色是黑还是白：看左上角"""
    return 'white' if rgb[0, 0].mean() > 128 else 'black'


def is_background(rgb, kind):
    return rgb.max(axis=2) < 40 if kind == 'black' else rgb.min(axis=2) > 235


def card_box(bg):
    """卡片的四条边：在每条边中间那一半上，找离边最近的、不是底色的像素"""
    h, w = bg.shape
    def inset(lines):
        return min(int(np.argmax(~line)) for line in lines)
    left = inset(bg[h // 4:3 * h // 4, :])
    right = inset(bg[h // 4:3 * h // 4, ::-1])
    top = inset(bg[:, w // 4:3 * w // 4].T)
    bottom = inset(bg[::-1, w // 4:3 * w // 4].T)
    return left, top, w - right, h - bottom


def fill_corners(rgb, kind):
    """卡片四个角外面的底色，连同边上和底色混在一起的几个像素，换成离它最近的卡片上的颜色，再稍微糊一下，不留一道道的条纹"""
    size = rgb.shape[0]
    bg = is_background(rgb, kind)
    corner = np.zeros_like(bg)
    q = int(size * 0.3)  # 只在四个角上找，图里面的黑线不动
    for ys in (slice(0, q), slice(size - q, size)):
        for xs in (slice(0, q), slice(size - q, size)):
            corner[ys, xs] = True
    labels, _ = ndimage.label(bg & corner)
    touching = {labels[y, x] for y in (0, size - 1) for x in (0, size - 1)} - {0}
    outside = np.isin(labels, list(touching))
    outside = ndimage.binary_dilation(outside, iterations=4) & corner
    _, (iy, ix) = ndimage.distance_transform_edt(outside, return_indices=True)
    filled = rgb[iy, ix]
    smooth = np.asarray(Image.fromarray(filled).filter(ImageFilter.GaussianBlur(6)))
    filled[outside] = smooth[outside]
    return filled


def make_icon(src):
    rgb = np.asarray(Image.open(src).convert('RGB'))
    kind = background(rgb)
    left, top, right, bottom = card_box(is_background(rgb, kind))
    card = Image.fromarray(rgb[top:bottom, left:right])
    side = round((card.width + card.height) / 2)
    card = np.asarray(card.resize((side, side), Image.LANCZOS))  # 白边两边差一两个像素，拉成正方形
    return Image.fromarray(fill_corners(card, kind))


def main(pairs):
    OUT.mkdir(parents=True, exist_ok=True)
    for pair in pairs:
        name, src = pair.split('=', 1)
        icon = make_icon(src)
        for suffix, px in SIZES.items():
            path = OUT / f'Icon-{name}{suffix}.png'
            icon.resize((px, px), Image.LANCZOS).save(path, optimize=True)
            path.chmod(0o644)  # 装进 App 后要人人能读（见 tests/ios_test.py）
            print(path)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
