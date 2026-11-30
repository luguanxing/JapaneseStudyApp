#!/bin/sh
# 打一个给 Sideloadly 用的安装包 JapaneseStudy.ipa（不签名：Sideloadly 安装时用你的 Apple ID 签）。
# 用法：ios/make_ipa.sh [输出路径]；不写就放在 ios/JapaneseStudy.ipa
set -eu
umask 022
OUT="${1:-$(dirname "$0")/JapaneseStudy.ipa}"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac
cd "$(dirname "$0")"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

xcodebuild -project JapaneseStudy.xcodeproj -scheme JapaneseStudy -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath "$WORK/build" \
  CODE_SIGNING_ALLOWED=NO -quiet build
mkdir "$WORK/Payload"
cp -R "$WORK/build/Build/Products/Release-iphoneos/JapaneseStudy.app" "$WORK/Payload/"
rm -f "$OUT"
(cd "$WORK" && zip -qry "$OUT" Payload)
echo "$OUT"
