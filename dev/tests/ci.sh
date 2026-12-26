#!/usr/bin/env bash
# 一時（調べる用のブランチだけ）
cd "$(dirname "$0")/../.."
python3 -m http.server 8765 >/dev/null 2>&1 &
sleep 1
for t in assoc_drag_mobile assoc_drag_pc assoc_pop item_pop; do echo "== $t"; timeout 250 node dev/tests/$t.js 2>&1 | tail -8; done
echo "== PNG"; base64 -w0 dev/tests/out/assoc-drag-mobile.png; echo; echo "== END"
exit 0
