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
run set_save_diff "diff all ok"
run save_big_set "big save ok"
run ui_guard
run buzz_pass "all wrong -> step 5"
run buzz_late "after wrong: はなこ"
run auto_close "+3.8s -> closed"
run final_reveal "3 1 はなこ 8点"
run final_player_ties "ties 1・2・2 . zero 1・1・1"
run test_rejoin "rejoin players 1 -> 1"
run panel_title_click "territory 書けた=テスト つまみ=なし . board 書けた=テスト つまみ=なし"
run rankpick_no_survival "順位予想=なし/score 択一=あり/survival"
run host_main_once "1280: 1回で=1 薄い=true 連打=2/0 . 390: 1回で=1 薄い=true 連打=2/0"
run trial_double "ダブルクリック: 0→1 | ゆっくり: 2 | ヒント: 0→1 | もう1回: 2"
run assoc_hint_main "1280: 出題中 正解を表示=控えめ | ヒント 0→1（ダブルクリック）→2 | 1つ開いた後 正解を表示=控えめ | 全部開いた後 正解を表示=金 || 390: 出題中 正解を表示=控えめ | ヒント 0→1（ダブルクリック）→2 | 1つ開いた後 正解を表示=控えめ | 全部開いた後 正解を表示=金"
run panel_bq_monitor "縦 点=収まる 帯=切れない . 横 点=収まる 帯=切れない"
run multi_host "buzz btns=〇✕ first=2,0 stillOpen=true final=4,2 step=4"
run final_ties "third_tie 3位を発表（2人） > 2位を発表 > 1位を発表 > 終える"
run switch_set "same room: true"
run ranked_written "scores: A=5 B=10"
run public_sets "plays after republish: 3"
run creator_script "saved: 日本一クイズ:4"
run auto_host "たろう=1"
run player_buzz_states "2番目に押しました"
run player_correct
run player_timer
run player_survival "score: あと2回ミスで脱落"
run host_lobby
run host_reveal
run viewer_reveal
run rules_tab
run edit_fields
run bulk_edit
run panel_paste_reopen "reopened: 3 filled"
run panel_tabs "cell has pbg-cell has on"
run assoc_drag_pc "4を上へ: 1圧 基 見,2形 語,3詞,4擬 態 的 保存=圧 基 見,形 語,詞,擬 態 的 \| 1を3へ: 1形 語,2詞,3圧 基 見,4擬 態 的"
run assoc_drag_mobile "入力画面: 1文字だけ(-),2青(blue),3緑(green),4赤(red) | 問題の形: 文字だけ,青,緑,赤 画像=-,blue,green,red | 保存先: 文字だけ,青,緑,赤 画像=,blue,green,red 2問目=兄,弟"
run theme_pop_stage "golden=同じ pop=同じ neon=同じ"
run card_tags_cap "4枚+44 / 3枚"
run loader_back "選ぶ画面: セット一覧 | 押した後: saved-items-view 部屋=TEST-6880 | 出題中: 出ない"
run panel_wrap_pc "表=全部 問題文=全部 裏=全部 空の行=1行"
run solo_ladder "result: walk 200"
run saved_list "sp 0 overlaps of 16 / short rows=0"
run saved_kinds "札: 一問一答,択一,カード,パネル,陣取りパネル,カード,並べ替え,多答,連想"
run saved_folders "結果: 本番 -,本番,本番,- | meta: 本番 | 戻る: 保存したセット | なくす: 0 -,-,-,- / -,-,-,- / 保存したセット"
run host_laptop "visible=true"
run pc_list_tags "undo 1"
run win_dq "miss1=1/true miss2=2/false"
run score_bonus "time 14,0,4,3,7 | all 7/1"
run sort_partial "赤井:win/4/0 青木:lose/2/2 黄田:lose/0/0"
run sort_partial_player "並べ替え: 部分点 +2 点 B〇A〇C✕D✕ 全体の線0 | 0個: 不正解 A✕B✕C✕D✕ 全体の線0 | 顔ぶれ: 部分点 +2 点 B〇A〇D✕ 全体の線0"
run sort_answer_wall "札 6 | 行 4,4,4,4,4,4 | 途中で折れた 0 | 〇✕ 0"
run judge_rules "無解答 なし: 赤井:win/6 青木:lose/3 黄田:lose/5"
run host_pts "rules=true .*〇=0点・正解1 はなこ15 札=15 戻す=0 | 札なし=なし | パネル〇=0 盤の点=はなこ15.* | スマホ 古い分=なし 新しい分=+15点 モニター=なし"
run hint_auto "hints 1 2 paused=2 3 | 押した人=x 点=5"
run kb_answer "input=true auto あなた:win 赤井:- 青木:win | after あなた:win 赤井:win 青木:lose | order あなた,赤井,青木 | opened 1/3"
run wiki_answer "judge あなた:win 赤井:lose 青木:win"
run wiki_create "phone: before false shown true"
run wiki_buzz "あなた:富士山:101:win"
run survival_flow "players シー | btn 最終結果へ | result 不正解 | final 1ディー勝ち残り,—シー脱落 / 脱落"
run panel_holes "モニター: 3列 3行"
run panel_holes "はさみなしの保存 まぐろ,_,_,_,さんま,_,_,_,いわし"
run panel_judge "選んだ後: たろう 2番 L1 正解：い 〇 ✕ / 盤面の〇✕ 0 | 〇の後: たろう20,はなこ0"
CASE=free run turn_skip "reveal_correct 解答者=- A（仮）:0/lose B（仮）:0 あなた:0"
CASE=free CONF='{"turnWrongAction":"next"}' run turn_skip "4 あなた さんの解答を判定"
BOTRIGHT=1 WAIT=6000 CASE=sort CONF='{"mode":"normal","gameType":"survival","survivalLives":1}' run turn_skip "win.* あなた:0脱落/lose"
run sort_unranked "番号なし: 正解「」 未完成 Q1: 並び順 | 2つ: 正解「」 未完成 Q1: 並び順 | 全部: 正解「DABC」 未完成 なし"
WAIT=4000 CASE=rank CONF='{"mode":"normal","rpBy":"host","rpN":3}' run turn_skip "当たり 1位 .*1〜3着（着順どおり）"
SEQ=ng,ok CASE=assoc CONF='{"mode":"nominate"}' run turn_skip "3 あなた さんの解答を判定"
SEQ=ng,ng,ok CASE=assoc run turn_skip "4 あなた さんの解答を判定"
WRITE=1 SEQ=ok,ok,ok CASE=assocw CONF='{"mode":"normal"}' run turn_skip "あなた:1/win"
# 多答（口頭）は遊ぶ時もパネルの1対多のマス目（2026-12-29 持ち主）— 司会は答えのマスを押して判定
STEPS=14 SEQ=ng,a0,a0,ng,a0 CASE=multi CONF='{"gameType":"survival","survivalLives":1}' run turn_skip "6 あなた さんの解答を判定 .*A（仮）:0脱落 B（仮）:1脱落"
STEPS=6 SEQ=ng,a0 CASE=multi CONF='{"mode":"nominate"}' run turn_skip "4 答える人を指名 .*不正解 指名待ち"
STEPS=6 SEQ=a0,show CASE=multi CONF='{"mode":"turn"}' run turn_skip "5  | 残りの答えを見せる .*A（仮）:1 B（仮）:1 あなた:1"
# 手書きは答えが届くまで〇✕を出さない（2026-12-22 夜 — 前は書く前から押せた）。2周目もまだ書いていないので「正解を表示」だけ
NOBOTS=1 WRITE=1 STEPS=5 SEQ=a0,a0 CASE=multiw run turn_skip "4 「正解を表示」を押すと.*あなた:1 .*あなたの番"
NOBOTS=1 WRITE=1 STEPS=4 SEQ=a0,a0 CASE=multiw run turn_skip "^3 .*あなたの画面: .*解答済み 1 ????? 2 ????? 3 ?????"
SEQ=ng,ok CASE=assoc CONF='{"mode":"nominate"}' run turn_skip "4 .*答える人を指名"
SEQ=a0,a0,ng,a0 CASE=multi run turn_skip "6  | 残りの答えを見せる .*A（仮）:2 B（仮）:1 あなた:0"
# 多答の早押しはパネル（1対多）になった。リハーサルの仮の参加者はパネルで早押ししないので、ここでは見ない（2026-12-29）
# HOLD=30 WAIT=2600 SEQ=a0,ng,a0 CASE=multi CONF='{"mode":"buzz"}' run turn_skip "answering 解答者=- .*/lose.* 1 りんご [AB]（仮） 2 "
KINDS=panel,pnom run trial_games "pnom 6 .*あなた:[123]0"
run game_switch_flow "card none | msg あなたの番 | res 不正解 | board false/false | dout アキラ>ベン>アキラ | judge hidden"
run near_pin "make 数字予想/normal/true/free_written exact=true | unit m | auto 赤井:lose 青木:lose 黄田:lose あなた:win | order あなた,青木,黄田,赤井 | pts 赤井:0 青木:0 黄田:0 あなた:3"
run near_rank "rules near/0/3/ | auto 赤井:lose 青木:win 黄田:win あなた:win | order あなた,青木,黄田,赤井 | pts 赤井:0 青木:3 黄田:3 あなた:7"
run near_date "typed 2:3月15日 .* pts 10/5/1/0"
run near_kind "幅OK | new 数字/a=decimal/単位=あり/日付=- | after1 数字/a=decimal/単位=あり/日付=- unit=m | date 日付/a=-/単位=-/日付=日付を選ぶ -> 日付/a=-/単位=-/日付=3月15日 | after2 日付/a=-/単位=-/日付=日付を選ぶ | saved 3776m | 3月15日 | reopen1 数字/a=decimal/単位=あり/日付=- 3776+m"
run turn_rules "指名する人: 1問目 司会者 | 2問目 たろう | 解答者 あなたが指名する番/じろう さんが指名中/司会者の指名を待っています"
run turn_rules "最初の人: 青木（順番 赤井・青木・黄田）"
run flow_quiz "流れた フランス,ブラジル,エジプト,カナダ | 答え 2/0 | 点 赤井:lose:0 青木:lose:0 あなた:win:1"
run slideshow "タブ: 一問一答\*/流れる4択 | nonstop順番 free_oral/turn/on/0/-/ノンストップ・順番・1問10秒/end: ゲームスタイル,答える人,正解の発表,1問,正解,その場の点 | relay free_oral/turn/off/10/pass/リレー・1人10秒: ゲームスタイル,答える時間,正解,その場の点"
run slide_turn "口頭×順番: 赤井→青木→黄田 | 1周で発表 true | 書く×一斉: closed | 司会者の画像 true | 解答者の画像 1 | ノンストップ×順番: Q1:赤井 Q1:赤井 Q2:青木"
run slide_relay_judge "時間切れ 時計=青木 判定=青木 点=0,0,0 step=2 . 〇 時計=- .* 点=0,1,0 step=5"
run sort_preview_enter "見本 混ぜる=混ざる 混ぜない=北海道,東京,大阪,沖縄 . Enter 未完成: 増えた=0 値=.*x.* . 完成: 増えた=1 欄=question-text 値=y . 画像の組=true"
run choice_turn_taken "^A琵琶湖 B霞ヶ浦× C浜名湖 D宍道湖$"
run slide_flow "札: スライドショー | 開始前の切り替え false | 進み: Q1:問題を表示する → Q1:解答オープン → Q1:正解を表示 → Q1:次の問題へ → Q2:問題を表示する → Q2:解答オープン → Q2:正解を表示 → Q2:最終結果へ | 自動で進行中・止める | 赤井 2点 | 押すと 自動 停止中・再開 | 塗り true"
run slide_noreveal "書く×全員: 問題3 間1\.[01]/1\.[01] 第◯問=1 正解の画面 false 点=1,0 最後=最終結果へ | 口頭×順番: 問題3 間1\.[456]/1\.[456] 第◯問=1 正解の画面 false 点=1,0 最後=最終結果へ 〇=true"
run creator_reset "前: bulk/wrong/書く欄なし | 次のセット: home/main/書く欄 | 開いたセット: home/main/書く欄"
run creator_open_other "Bを開く: 欄「」見出し「」未保存=false | 書きかけのあとA: 欄「」見出し「」未保存=false"
run note_wrap "連想: textarea 全文=true 複数行=true 画面内=true | 書き足し: 伸びた=true 写る=true | 短い: 高さ42 | 一問一答: textarea 全文=true 複数行=true 画面内=true"
run win_short "主=2問×1点では届かない 3点=なし 2点=2問×2点では届かない 詳細=2問×2点では届かない"
run bet "max 3,3,3,3,10 | lobby 日本史 / 持ち点 0点・3点まで | 3点まで > 3点 賭けました | count 2 / 3 | pts あなた:3 赤井:3 青木:0 | q2 true/-/第2問 0 / 3"
PENS=otetski run buzz_wrong_self "otetski 並びなし: answerer=undefined | 自分のボタン: (ボタンなし)"
LOADER=1 run lobby_count "after start: 2"
SIZES=1440x900 run assoc_wide "重なり=なし"
run nominate_steal "次の問題: nominate,nominate"
run multi_keep "時間後: win,"
run sudden_death "同点なし: q=1 only=null"
run panel_pick "選んだ後: 2,,true"
run panel_line "そろった: 3,0-4-8,10,13"
run panel_line3 "三目: 0 0 5 0 0 5 | 4,0-1-2|0-5-10,5,16"
run panel_rule_pts "board: その場の点 | territory: 得点/点のないマス/連続正解/その場の点 | パネルの点: 得点/点のないマス/連続正解/その場の点 | 枚数: 得点/その場の点"
run panel_rules "パネルのルール: 書く画面に設定: 0 | 答え方の下: none | 写す: close,5 | ルール: 次のパネル/取ったマス/はさみ/1列ボーナス/並べる数/誤答のパネル | 始める: close,5"
run panel_size "pb-phone after 10cells cols=2 10マス 10 panels / design 5x2"
run panel_flip "裏返し: 1,2,3,0,済済済,false"
run panel_step_seg "最初: 1対1. 1対多 欄 3 | 保存 表=a 問題付き=true | 1対多: 1対1 1対多. 欄 2 開ける=true | 戻して1対1: 鮪/「鮪」の読み方は？/まぐろ"
run panel_say "作る: 1対多 保存=true はさみ=なし 盤=0x0 戻す=なし | 伏せ ,,西 | 司会 ✕だけ=true | 〇 東京 枚=1 | ✕ 印=あり 点=0 | 解答者 押せる=0 答え漏れ=なし | 1つ戻る=伏せ 残り=東京 枚=1 | 全部 ボード終了"
run panel_forms "作る: 1対1. 1対多 マス目. ジャンル×点 なし A. 問題文 はさみ=なし 1列=なし 取ったマス=answer .*モニター ポーカー: 切れ=なし .*モニター ポーカー縦: 切れ=なし .*モニター 問題が表: 切れ=なし .*動く枠=あり .*狙い: 司会=5 枠=1 モニター=1 解答者=1 | 開いた: 動く枠=1 狙い=null"
run multi_in_panel "pc 多答: 1対1 1対多. panel=あり 開ける=1 正解=赤,青,黄 A=,, 問題文=.*pc ランキング: 1対1 1対多. panel=あり 開ける=1 正解=東京,神奈川,大阪 A=1位,2位,3位.*遊ぶ: マス=3 開ける=true 元=そのまま ランキングA=1位,2位 パネルはそのまま=true"
run panel_flip_q "選んだ: 問題 「鮪」の読み方は？ 盤 鮪,鰯,鯖 | 正解: 問題 なし 盤 まぐろ鮪"
run panel_score "下の欄: たろう 40点 はなこ 20点 | 得点: たろう40,はなこ20 | 札: ボード終了 | 〇✕: なし"
run panel_drag "スマホ: ジャンル2/30/良ちゃん | 選択 1-2 | タップ 2-1"
run typewriter "押した後: 13 日本で一番高い山は富士山／"
run survival_undo "脱落: false,true,false"
run survival_all_miss "全員外れ: true,true"
ALLOUT=1 run survival_all_miss "全員外れ: false,false"
run assoc_buzz_wait "開く前=× 開いた後= . 外した後=.* step=5"
run assoc_long_hint "q4 390x664: 解答者 はみ出し=0/4"
RETRY=1 run assoc_buzz_wait "開く前=× 開いた後= . 外した後=.* step=2 次のヒント=$"
run timer_reopen "再開: closed answering 解答受付中"
run out_banner "脱落の知らせ: 1 0"
run draft_type "結果: なし なし"
run sort_rows "並べ替え: 帯 true,true | 空: - | 光る: 4 | …: true | 四角: true"
run nested_folders "作る 年末›予選 . 名前 年末2026›予選 . 移す 催し›年末2026›予選 . 戻る 年末2026,催し,保存したセット . なくす 催し›予選,催し . 同名 催し›予選"
run saved_newfolder "新しいフォルダ: なんとかクイズ:-,作りかけ:未完成2問,練習:未完成1問 | / \[年末 未完成あり 2セット\] なんとかクイズ | meta: 0,2,1"
run saved_sort "並び順: 新しい順:うえお,あいう,いろは | 古い順:いろは,あいう,うえお | 名前順:あいう,いろは,うえお | 形式順:うえお,あいう,いろは | 覚える:名前順"
run list_light "1回目: 前のセット,画像あり / saved_sets/S | 2回目: 前のセット,画像あり / 中身なし | 押す: saved_sets/S/k0 / 2問 | 出題: 前のセット（1問）,画像あり（2問） /"
run cm_double_tap "2回: 写し0・入力・…1 | 戻ってすぐ: 写し0・入力・…1 | 戻る: 写し0・一覧・…1"
run embed_choice_img "embed: 画像2・壊れ0・届いた022"
run test_mainbar "司会:出ない 「」 元「第1問 開始」 judge:false | モニター:出る 「第1問 開始」 元「第1問 開始」 judge:false | 押した後:出る 「問題を表示する」 元「問題を表示する」 judge:false | 解答者:出る 「問題を表示する」"
run lobby_title "board shown: none room: true"
run assoc_pop "一覧で押す:浮かない・入力 | ヒントを押す:ヒント（問題文0・ヒント3・正解0）書く所「弟」 | 正解を押す:正解（問題文0・ヒント0・正解1）書く所「ドパガキ5」 | 長い正解:折り返す・全部見える | 問題文を押す:問題文（問題文1・ヒント0・正解0）書く所「」 | 入力画面:閉じた・兄/年上/ゲーム・ドパガキ | 位置:同じ"
run rehearsal_count "盤:見える | 打った後:4 | 解答者:4人・4人"
run hb_turn "始め:A（仮） さんの番／司会:A（仮） さんの番・0行 | 押せる:false | A送った:A（仮） さんの予想・発表待ち／司会:A（仮） さんの予想・1行・結果を出す | 待っても:A（仮） さんの予想・発表待ち | 出す:結果を出す | 出した後:B（仮） さんの番 | 自分の番:あなたの番・上位3位を順にタップ | 送る:true | 送った後:発表待ち・[A-E] [A-E] [A-E]・発表待ち | 結果:A（仮） さんの番・1ヒット 2ブロー | 飛ばした後:あなたの番・上位3位を順にタップ | 記録:A／B／あなた1ヒット 2ブロー／Aパス／B | 送る:true | 当てる前:発表待ち | 当てた:当たり／司会:当たり あなた・6行・解答オープン | モニター:当たり あなた・6行・[A-E] [A-E] [A-E]"
run item_pop "choice 問題文:問題文（）「日本一高い山は？」 印:浮かない 正解:○・○・ 行:選択肢（ABCD）「北岳」 入力画面:富士山!(正解)/奥穂高岳(正解)/間ノ岳/新 | multi 問題文:問題文（）「山手線の駅」 行:正解（123）「品川」 入力画面:東京!/渋谷/新 | sort 問題文:問題文（）「高い順に」 印:浮かない 行:項目（ABC）「北岳」 入力画面:富士山!/奥穂高岳/新"
run game_pop "開いた時:なし・下の欄出ない | ドボン:カード4枚・2（カード・ドボン・画像）・ここに書く | マス:2すいか・ドボン・次:3めろん | 下の欄:出ない | カウントアップ:カード4枚・3（項目名・数）・ここに書く | マス:7ラーメン | パネル開いた時:なし・下の欄出ない | 陣取り:パネル25枚・7（見出し・問題・正解・点・画像）・ここに書く | マス:7果物・次:8野菜 | 下の欄:出ない | ジャンルのマス:true | ジャンル:パネル16枚・2（問題・答え・点・画像）・ここに書く | マス:H2O"
run saved_smooth "なめらか: 1回目 すぐ0件 並び\[新しい,古い\] | 日付を足す: number | 2回目 すぐ2件 並び\[新しい,古い\]"
run card_grid "saved \[{\"c\":\[\"札1\",\"札2\",\"札3\",\"札4\",\"札5\"\],\"correct\":\[3\]}\]"
run card_one_tap "ダウト1回タップ: 送った 1 | 択一1回タップ: 送った 1"
run near_reveal "正解 3776 | ピタリ賞あり | 1位 赤井 3776 ピタリ！ / 2位 青木 3800 差 24 / 3位 白石 3700 差 76 / 4位 緑川 4000 差 224 / 5位 黄田 3500 差 276"
run card_monitor "1枚目: めくれた 1 印 セーフ ドボン 0 | 2枚目: めくれた ドボン ドボン 1 | 正解発表: 濃い 2 薄い 6 薄いドボン 1"
run monitor_grow "2択 1.60倍 切れ0 | 4択 1.30倍 切れ0 | カード8枚 1.30倍 切れ0 | 大きさ指定 -倍 切れ0"
run player_pc "早押し: 上の帯 9[0-9]% 押せる所 横[0-9]*% 左[0-9]* | 並べ替え5つ: 上の帯 9[0-9]% 送信 画面の中"
run player_color "金の早押し: PUSH 金 | 金の並べ替え: 札 rgb(212, 175, 55) 決定 rgb(212, 175, 55) 字 rgb(17, 17, 17) | 標準のセットの早押し: PUSH 標準の金"
run rank_pick "hb judge あなた:win/6/3回 外れ:lose/0 順違い:lose/0 早当て:win/10/1回"
run sort_slot_undo "2番を押す=.___ 押せる=3 選び直し=[A-D]\{4\}"
run rank_rules_live "券種を足す=欄あり ヒット＆ブロー=欄あり"
run rank_bet "判定: あなた:umatan:win/24 x:umatan:lose/0 y:umatan:lose/0 z:fuku:lose/0 w:fuku:win/2 v:tri:win/3"
run rank_bet "作る: 競馬\* ルーレット ヒット＆ブロー | 券種 単勝 .*3連単\*"
run rank_desk "選ぶ: 馬単あなた,複勝太郎,花子 | あなた 馬単：メロン → いちご"
run rank_keiba "4頭:tan,umaren,wide,umatan,trio,tri | 9頭:tan,fuku,waku,umaren,wide,umatan,trio,tri | 枠10:1234567788 | 複勝7頭3着:x 複勝8頭3着:o | 枠連18:o 枠連81:o 枠連17:x | 倍率8頭 単勝6.4 馬単42 3連単100 .* 賭け 5 ×42 → +205点 .*判定 .*x:tan:2:lose/2 y:fuku:3:win/3 あなた:umatan:5:win/215"
run rank_rl "東日本o 東北o 秋田o 関東x | 倍率 東日本2 東北7.8 秋田47 | ルーレット 項目37 赤o 偶数x 赤倍率2 数字倍率37 | 道 東日本›東北›秋田 || 作る 正解の候補47 一覧隠れた rp:rl correct:秋田 足りない:なし | 戻す 一覧見える 小窓なし || 段 東西2/地方8 → 東西2/地方8/都道府県6 || 賭け 3 ×47 → +138点 || 判定 x:0:東日本:win/6 y:1:関東:lose/4 あなた:2:秋田:win/148 || 正解 東日本 › 東北 › 秋田"
run rank_order "倍率 単勝3.2 ワイド4 馬連5.1 馬単6.4 3連複8 3連単10 || 発表 解答オープン→reveal_player:0/0 / 4位以下を発表→reveal_correct:1/4r\[発表中\] / 3位を発表→reveal_correct:2/4r\[ハズレ確定\] / 2位を発表→reveal_correct:3/4r\[ハズレ確定\] / 1位を発表→reveal_correct:4/4r.* || 判定 x:lose/3 y:win/16 あなた:lose/0 || ハズレ確定 1:tanB,wideIB 2:tanB,tanI,umarenIA,wideIB,triDIA 3:tanB,tanI,umatanAD,umarenIA,wideIB,triDIA || モニター 4位以下6 上位□□□ / 4位以下6 上位□□漏 / 4位以下6 上位高雨漏 || 一度に すぐ待つ 0.9秒待つ 3.5秒出す"
run rl_reveal "道 東西東日本›地方東北›都道府県秋田 | 当赤井秋田+138 / 当青木東日本+2 / 外黄田関東"
run ox_labels "モニター: 赤井 赤井 〇 青木 青木 ✕ | 司会者: 〇赤井,✕青木 | 青木 ✕"
run choice_img_only "choice: c=.* 画像=有,有 正解=.0. 未完成=なし 開き直し=画像,画像 | sort: c=.* 画像=有,有 正解=.BA. 未完成=なし 開き直し=画像,画像 | assoc_group: c=.* 画像=有,有 .* 未完成=なし 開き直し=画像,画像 | qimg: 書きかけ=あり 問題=1問 画像=有 未完成=なし | panel: 1枚に画像"
run folder_pick "見出し: フォルダに入れる | 【コピー】お試し：連想クイズ || qd-row:【検証】形式別テスト 2026-12-19 2セット / qd-row:年末クイズ用 1セット / qd-add:新しいフォルダ / qd-cancel:やめる"
run img_button "choice: 問題文=ic-image→写真 行=ic-image→写真 | free: 問題文=ic-dots→メニュー"
run choice_img_place "normal: 中央 3[0-6]%,中央 3[0-6]% | fill: 中央 9[0-9]%,中央 9[0-9]% | reveal: 中央 [0-9]*%,中央 [0-9]*% | text: 中央 [0-9]*%,中央 [0-9]*% | panel: 中央 9[0-9]%,中央 9[0-9]%$"
run player_cols "img2: モニター2×1 解答者2×1 | img4: モニター4×1 解答者2×2 | txt6: モニター2×3 解答者2×3 | txt4: モニター1×4 解答者1×4 | grid22: モニター2×2 解答者2×2"
run save_btn "choice: 保存=保存 印=あり 地=あり | free: 保存=保存 印=あり 地=あり"
run answer_wrap "欄=textarea 行=[3-9] 切れ=なし | 追加=..ナフサの影響を受けて、カルビー[^,]* | 連想: 書く欄=あり"
run time_rules "直し方: normal/skip→close buzz/skip→skip turn/skip→skip buzz/bomb→close turn/bomb→bomb nominate/bomb→bomb | 全体×一斉: closed/Q1 | 点 1 | 次へでセット終了 true | 文字送り: 無/answering → 無/answering → 時計/answering → 時計/closed | 画面: normal: 締め切り | nominate: 締め切り/スルー/爆弾"
run panel_board_rows "sorted rows\[5,10,20,30,40\] 5:_ 10:_ 20:_ 30:熊谷正寿 40:_"
run card_rules "dobon play 赤井>青木(ドボン)>黄田>赤井>黄田 | 赤井:4 青木:0/脱落 黄田:4 step5"
CASE=zero run card_rules "dobon zero 赤井>青木>黄田>赤井(ドボン)>青木 | 赤井:0 青木:4 黄田:2 step5"
SIZES=390x844 run host_final "ボタン「終える」 問題の欄: 隠れる"
run lite_pages "軽いページ: 全部同じ"
run written_space "multi: 題名=なし 一覧=全部 空き=小 重なり=なし 判定「〇✕」 答え=見える . free: 題名=なし 一覧=なし 空き=小 .* 答え=見える . buzz: .* 重なり=なし .* 答え=見える"
run early_correct_btn "same=true early=true overlap=false afterTap=reveal_player"
W=1280 run early_correct_btn "same=true early=true overlap=false afterTap=reveal_player"
run choice_change_btn "answered .*change=1/1 . next0 .*reveal_player .*change=0/0 . next1 .*change=0/0"
run turn_back_auto "back: step=2 turn=人a host=\([0-9.]*\) player=\1 .*re-answer correct: .*\"a\":\[[0-9],\"win\"\]"
run sw_offline "電波なし: 見た目あり 動きあり"
run sound_builtin_files "defaults true"
run design_sizes "司会390 小さい=0 | モニター16:10 上下=同じ.* | スペース=押した | PC択一 幅=760以下 | キー2=B.* | 375送信=画面の中 | 入った行の線=なし | カード名=15px以上 | 司会パネル390 小さい=0 | パネル列=3"
run list_keep_pos "free: 完了=同じ ‹=同じ 上へ2回=Q22の場所に見える | choice: 完了=同じ ‹=同じ 上へ2回=Q22の場所に見える"
run set_send "set send all ok"
run monitor_pair "PC: 番号=true 部屋=true | つないだ後: 隠れた AAA234 題名あり | 替えた後: BBB234 題名あり 受け取り口=5 . 司会: ついていく=true 行=4821"
wait
for f in "$OUT"/*; do cat "$f"; grep -q "^NG" "$f" && fail=1; done
exit $fail
