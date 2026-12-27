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
run style_guard
run ui_guard
# 手書きは答えが届くまで〇✕を出さない（2026-12-22 夜 — 前は書く前から押せた）。2周目もまだ書いていないので「正解を表示」だけ
run near_date "typed 2:3月15日 .* pts 10/5/1/0"
run rank_bet "判定: あなた:umatan:win/24 x:umatan:lose/0 y:umatan:lose/0 z:fuku:lose/0 w:fuku:win/2 v:tri:win/3"
run rank_bet "作る: 競馬\* ルーレット ヒット＆ブロー | 券種 単勝 .*3連単\*"
run rank_keiba "4頭:tan,umaren,wide,umatan,trio,tri | 9頭:tan,fuku,waku,umaren,wide,umatan,trio,tri | 枠10:1234567788 | 複勝7頭3着:x 複勝8頭3着:o | 枠連18:o 枠連81:o 枠連17:x | 倍率8頭 単勝6.4 馬単42 3連単243.6 .* 賭け 5 ×42 → 210点 .*判定 .*x:tan:2:lose/2 y:fuku:3:win/3 あなた:umatan:5:win/215"
run rank_rl "東日本o 東北o 秋田o 関東x | 倍率 東日本2 東北7.8 秋田47 | ルーレット 項目37 赤o 偶数x 赤倍率2 数字倍率37 | 道 東日本›東北›秋田 || 作る 正解の候補47 一覧隠れた rp:rl correct:秋田 足りない:なし | 戻す 一覧見える 小窓なし || 段 東西2/地方8 → 東西2/地方8/都道府県6 || 賭け 3 ×47 → 141点 || 判定 x:0:東日本:win/6 y:1:関東:lose/4 あなた:2:秋田:win/148 || 正解 東日本 › 東北 › 秋田"
run rl_reveal "道 東西東日本›地方東北›都道府県秋田 | 当赤井秋田+138 / 当青木東日本+2 / 外黄田関東"
wait
for f in "$OUT"/*; do cat "$f"; grep -q "^NG" "$f" && fail=1; done
exit $fail
