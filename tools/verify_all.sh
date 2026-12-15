#!/usr/bin/env bash
# 全チェックポイント(①〜⑱)を実行する。どれか失敗したら最後の行が FAILED で終了コード 1。
#   使い方: bash tools/verify_all.sh [keio_elevated_3d.html] [--jobs N] [--only 6,11-13] [--failfast] [--keep]
# 2026-12 から段を同時に走らせる(tools/verify_all.py。同時に走らせる数は既定でコアの数とメモリから。VERIFY_JOBS か --jobs で
# 変える。--jobs 1 は従来どおり順に走らせ、落ちたらそこで止まる)。段の一覧・見出し・目安の時間は verify_all.py の STEPS。
# ⑩⑫⑮⑯⑰ はブラウザで描くので、環境変数 K8_PW(playwright-core のある node_modules)と K8_THREE(three.min.js)を
# 渡したときだけ走る(渡さなければ各段が SKIP と出す)。⑯ の位置合わせは地理院タイルに繋がるときだけ。
cd "$(dirname "$0")/.."
exec python3 tools/verify_all.py "$@"
