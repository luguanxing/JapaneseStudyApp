#!/bin/sh
# Xcode 构建 App 时自动运行（Build Phases 里的「Copy web page」）：
# 把上一层 app/ 里的网页拷进 App 的 web/ 文件夹，手机上不联网也能用。
# 只拷网页用得到的：index.html（首页）、gojuon.html（五十音）、themes.css（风格）、kana.js、strokes.js、audio/、设置里换图标用的小图，
# 还有只在本地用的功能（local/，不上传 GitHub，有才拷）；Google 字体换成 App 里带的 Klee One。
set -eu
umask 022
SRC="$SRCROOT/.."
DST="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/web"

rm -rf "$DST"
mkdir -p "$DST/fonts"
cp "$SRC/index.html" "$SRC/themes.css" "$SRC/kana.js" "$SRC/strokes.js" "$DST/"
if [ -d "$SRC/audio" ]; then
  cp -R "$SRC/audio" "$DST/audio"
fi
find "$DST" -name .DS_Store -delete
cp "$SRCROOT/JapaneseStudy/fonts/KleeOne-SemiBold.ttf" "$SRCROOT/JapaneseStudy/fonts/OFL.txt" "$DST/fonts/"

# 设置里「App 图标」那一组的小图：每个图标的 180 像素那张，默认的就是主图标
mkdir "$DST/icons"
cp "$SRCROOT/JapaneseStudy/AppIcon60x60@3x.png" "$DST/icons/default.png"
for icon in "$SRCROOT"/JapaneseStudy/icons/Icon-*@3x.png; do
  name="$(basename "$icon" @3x.png)"
  cp "$icon" "$DST/icons/${name#Icon-}.png"
done
sed -e '/rel="preconnect"/d' \
    -e 's#<link rel="stylesheet" href="https://fonts.googleapis.com/[^>]*>#<style>@font-face { font-family: "Klee One"; font-weight: 600; src: url("fonts/KleeOne-SemiBold.ttf"); }</style>#' \
    "$SRC/gojuon.html" > "$DST/gojuon.html"

# gojuon.html 里的字体链接要是改过，上面就换不掉了：直接报错，免得 App 悄悄变回系统字体
if grep -q 'fonts.googleapis.com' "$DST/gojuon.html" || ! grep -q 'fonts/KleeOne-SemiBold.ttf' "$DST/gojuon.html"; then
  echo "error: copy_web.sh 没能把 gojuon.html 里的 Google 字体换成 App 里带的 Klee One" >&2
  exit 1
fi

# 只在本地用的功能（local/）：工具、测试、*.py、*.md、隐藏文件不拷；里面的网页一样把 Google 字体换成 App 里带的（字体在上一层的 fonts/）
if [ -d "$SRC/local" ]; then
  rsync -a --exclude '.*' --exclude 'tools/' --exclude 'tests/' --exclude '*.py' --exclude '*.md' "$SRC/local/" "$DST/local/"
  for page in "$DST"/local/*.html; do
    [ -f "$page" ] || continue
    sed -i '' -e '/rel="preconnect"/d' \
        -e 's#<link rel="stylesheet" href="https://fonts.googleapis.com/[^>]*>#<style>@font-face { font-family: "Klee One"; font-weight: 600; src: url("../fonts/KleeOne-SemiBold.ttf"); }</style>#' \
        "$page"
    if grep -q 'fonts.googleapis.com' "$page"; then
      echo "error: copy_web.sh 没能把 $page 里的 Google 字体换成 App 里带的 Klee One" >&2
      exit 1
    fi
  done
fi

# 手机上 App 里的文件归系统，App 自己是另一个用户：全部改成人人能读，不然读不了的页面打开就是一片白
chmod -R a+rX "$DST"
