#!/usr/bin/env bash
# 変更のたびに GitHub で動かす試験（.github/workflows/tests.yml）— 手元でも同じように動かせる
#   ・どの試験も、画面のエラー（ERR）が1つでも出たら失敗
#   ・いくつかの試験は、結果の文字も確かめる（早押しで次の人に解答権が移る、全員が答えたら締め切る など）
#   使い方: リポジトリの一番上で  bash dev/tests/ci.sh
set -u
cd "$(dirname "$0")/../.."
python3 -m http.server 8765 >/dev/null 2>&1 &
SERVER=$!
disown $SERVER 2>/dev/null # 試験の数え方・最後の wait に入れない
sleep 1
fail=0
# 同時に流す数（CI_JOBS で変えられる。既定は CPU の数、多くても4）— 1本ずつだと40分かかっていた
JOBS=${CI_JOBS:-$(nproc 2>/dev/null || echo 2)}; [ "$JOBS" -gt 4 ] && JOBS=4
OUT=$(mktemp -d); n=0
trap 'kill $SERVER 2>/dev/null; rm -rf "$OUT"' EXIT
one() { # 試験の名前 [出てほしい文字]
  local t=$1; local want=${2:-}
  local out; out=$(timeout 300 node "dev/tests/$t.js" 2>&1)
  local code=$?
  if echo "$out" | grep -q "^ERR "; then echo "NG  $t（画面のエラー）"; echo "$out" | grep "^ERR " | head -5; return; fi
  if [ $code -ne 0 ]; then echo "NG  $t（止まった: $code）"; echo "$out" | tail -25; return; fi
  if [ -n "$want" ] && ! echo "$out" | grep -q "$want"; then echo "NG  $t（「$want」が出ない）"; echo "$out" | tail -25; return; fi
  echo "OK  $t"
}
run() { # 前に付けた CASE=… などは、そのまま同時に流す試験へ渡る
  n=$((n+1))
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n 2>/dev/null || sleep 0.2; done
  one "$@" > "$OUT/$(printf %04d $n)" &
}
run host_pts "ZZZ"
# 手書きは答えが届くまで〇✕を出さない（2026-12-22 夜 — 前は書く前から押せた）。2周目もまだ書いていないので「正解を表示」だけ
wait
for f in "$OUT"/*; do cat "$f"; grep -q "^NG" "$f" && fail=1; done
exit $fail
