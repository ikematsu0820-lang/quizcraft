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
run buzz_pass "all wrong -> step 5"
run final_reveal "3 1 はなこ 8点"
run test_rejoin "rejoin players 1 -> 1"
run host_main_once "1280: 1回で=1 薄い=true 連打=2/0 . 390: 1回で=1 薄い=true 連打=2/0"
run multi_host "buzz btns=〇✕ first=2,0 stillOpen=true final=4,2 step=4"
run ranked_written "scores: A=5 B=10"
run rules_tab
run score_bonus "time 14,0,4,3,7 | all 7/1"
run sort_partial "赤井:win/4/0 青木:lose/2/2 黄田:lose/0/0"
run judge_rules "無解答 なし: 赤井:win/6 青木:lose/3 黄田:lose/5"
run host_pts
CASE=free run turn_skip "reveal_correct 解答者=- A（仮）:0/lose B（仮）:0 あなた:0"
CASE=free CONF='{"turnWrongAction":"next"}' run turn_skip "4 あなた さんの解答を判定"
BOTRIGHT=1 WAIT=6000 CASE=sort CONF='{"mode":"normal","gameType":"survival","survivalLives":1}' run turn_skip "win.* あなた:0脱落/lose"
WAIT=4000 CASE=rank CONF='{"mode":"normal","rpBy":"host","rpN":3}' run turn_skip "当たり 1位 .*1〜3着（着順どおり）"
SEQ=ng,ok CASE=assoc CONF='{"mode":"nominate"}' run turn_skip "3 あなた さんの解答を判定"
SEQ=ng,ng,ok CASE=assoc run turn_skip "4 あなた さんの解答を判定"
WRITE=1 SEQ=ok,ok,ok CASE=assocw CONF='{"mode":"normal"}' run turn_skip "あなた:1/win"
STEPS=14 SEQ=ng,a0,a0,ng,a0 CASE=multi CONF='{"gameType":"survival","survivalLives":1}' run turn_skip "6 「正解者を表示」を押すと.*A（仮）:0脱落 B（仮）:1脱落"
STEPS=6 SEQ=ng,a0 CASE=multi CONF='{"mode":"nominate"}' run turn_skip "不正解 次の指名で再挑戦"
STEPS=6 SEQ=a0,show CASE=multi CONF='{"mode":"turn"}' run turn_skip "4 「正解者を表示」を押すと.*reveal_correct 解答者=B（仮）"
# 手書きは答えが届くまで〇✕を出さない（2026-12-22 夜 — 前は書く前から押せた）。2周目もまだ書いていないので「正解を表示」だけ
NOBOTS=1 WRITE=1 STEPS=5 SEQ=a0,a0 CASE=multiw run turn_skip "4 「正解を表示」を押すと.*あなた:1 .*あなたの番"
NOBOTS=1 WRITE=1 STEPS=4 SEQ=a0,a0 CASE=multiw run turn_skip "^3 .*あなたの画面: .*解答済み 1 ????? 2 ????? 3 ?????"
SEQ=ng,ok CASE=assoc CONF='{"mode":"nominate"}' run turn_skip "4 .*答える人を指名"
SEQ=a0,a0,ng,a0 CASE=multi run turn_skip "reveal_player 解答者=- A（仮）:2/win B（仮）:1/win あなた:0"
HOLD=30 WAIT=2600 SEQ=a0,ng,a0 CASE=multi CONF='{"mode":"buzz"}' run turn_skip "answering 解答者=- .*/lose.* 1 りんご [AB]（仮） 2 "
KINDS=panel,pnom run trial_games "pnom 6 .*あなた:[123]0"
PENS=otetski run buzz_wrong_self "otetski 並びなし: answerer=undefined | 自分のボタン: (ボタンなし)"
LOADER=1 run lobby_count "after start: 2"
SIZES=1440x900 run assoc_wide "重なり=なし"
run panel_flip "裏返し: 1,2,3,0,済済済,false"
ALLOUT=1 run survival_all_miss "全員外れ: false,false"
RETRY=1 run assoc_buzz_wait "開く前=× 開いた後= . 外した後=.* step=2 次のヒント=$"
run rank_bet "判定: あなた:umatan:win/24 x:umatan:lose/0 y:umatan:lose/0 z:fuku:lose/0 w:fuku:win/2 v:tri:win/3"
run rank_bet "作る: 競馬\* ルーレット ヒット＆ブロー | 券種 単勝 .*3連単\*"
run rank_keiba "4頭:tan,umaren,wide,umatan,trio,tri | 9頭:tan,fuku,waku,umaren,wide,umatan,trio,tri | 枠10:1234567788 | 複勝7頭3着:x 複勝8頭3着:o | 枠連18:o 枠連81:o 枠連17:x | 倍率8頭 単勝6.4 馬単42 3連単100 .* 賭け 5 ×42 → +205点 .*判定 .*x:tan:2:lose/2 y:fuku:3:win/3 あなた:umatan:5:win/215"
run card_rules "dobon play 赤井>青木(ドボン)>黄田>赤井>黄田 | 赤井:4 青木:0/脱落 黄田:4 step5"
CASE=zero run card_rules "dobon zero 赤井>青木>黄田>赤井(ドボン)>青木 | 赤井:0 青木:4 黄田:2 step5"
SIZES=390x844 run host_final "ボタン「終える」 問題の欄: 隠れる"
W=1280 run early_correct_btn "same=true early=true overlap=false afterTap=reveal_player"
wait
for f in "$OUT"/*; do cat "$f"; grep -q "^NG" "$f" && fail=1; done
exit $fail
