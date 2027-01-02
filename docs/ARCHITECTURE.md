# しくみ（ファイル・データ・進行・確かめ方）

## 1. 作り

- `index.html` の1ページに全部の画面（view）がある。
  - 画面の切り替えは `App.Ui.showView(App.Ui.views.xxx)`。
  - 画面の名前の例: `selectType`, `creator`, `hostControl`, `viewerMain`, `playerGame`
- ビルドは無い。素のJSとCSSを `<script>` / `<link>` で読み込む。読み込む順に意味があり、後から読むものが前のものに手を足す形が多い。
- **キャッシュ対策**: `?v=N` の数字を、変えたファイルの分だけ上げる。
  ```
  for f in a.js b.css; do v=$(grep -o "$f?v=[0-9]*" index.html | head -1 | cut -d= -f2); sed -i "s/$f?v=$v\"/$f?v=$((v+1))\"/" index.html; done
  ```
- **端末にしまう**（`sw.js`）: 一度読んだファイルを端末に置き、電波が弱くても画面が崩れないようにする。`?v=N` 付きはしまった物をすぐ使う（だから `?v=N` を上げ忘れると古いままになる）。画面（index.html）は先に取りに行き、4秒で来なければしまった物。Firebase などほかのサイトはさわらない。試験は `dev/tests/sw_offline.js`。
- **軽いページ**（index.html の `qcHost`）: 部屋コード付き（`?room=`）の解答者と `?vcode=` のモニターには、作る画面・司会者の画面の動きのファイル（host_studio.js・host_creator.js など18個）を読まない（`window.QC_LITE`）。見た目のファイルは全部読む（style_host.css に解答者の画面の決まりも混ざっているため）。軽いページから解答者・モニター以外の画面へ移る時は、全部を読むページに開き直す（host_core.js `showView`）。新しいファイルを足す時、解答者・モニターで使わない物だけ `<script>qcHost("…")</script>` にする。試験は `dev/tests/lite_pages.js`（全部を読んだ時と画面が1画素も違わないか）。
- **公開**: `main` に push すると、GitHub Actions（`.github/workflows/firebase-hosting-merge.yml`）が Firebase Hosting の本番に出す。プルリクエストでは、お試しのURLが出る。

## 2. 主なオブジェクトとファイル

| 役割 | オブジェクト | ファイル |
|---|---|---|
| 共通の土台・画面切り替え・画像の受け渡し・伸びる入力欄 | `App.Ui`, `App.State`, `App.Data`, `App.SetImages`, `App.GrowText` | host_core.js |
| 作成画面（共通） | `App.Creator` | host_creator.js |
| 作成画面（スマホ） | `App.CreatorMobile`（一覧・1問の入力・セットの設定・下から出るシート） | creator_mobile.js |
| 問題を書く画面の部品（スマホ・PC共通） | `App.MakeParts`（並び・見出し・足す行・解説）、数は `App.ItemGrid` の `spec`、見た目は make_parts.css | make_parts.js・item_grid.js |
| 作成画面（PC 3列） | `App.CreatorDesktop` | creator_desktop.js |
| ルール設定（形式の次） | `App.PlayStyle` | play_style.js |
| ルールの相性・得点・順位・今のルールの文 | `App.RuleEngine` | rule_engine.js |
| 1位同点の「サドンデス」（どれが同点用か・何問が本編か・呼び名・その間のルール） | `App.Sudden` | sudden.js（進め方は host_studio.js の `_sd…`） |
| ルールのシート（見出しは▾で開け閉め） | `App.RulePanel`（部品: tiles/row/select/num/note） | rule_panel.js |
| ▾の見出しの開け閉め（ルール、PCのデザイン） | `App.Fold` | fold.js |
| ルールの古い部品（早押しの細かい設定など） | `App.Config` | host_config.js |
| デザインのシート | `App.Design` | host_design.js |
| デザインの設定と形式の表（出す／出さない） | `App.DesignKeys` | design_keys.js |
| デザインの「テーマ／形と色」・形の見本 | `App.FreeBuild` | free_build.js, free_build.css |
| 名前を付けて残したデザイン（`saved_sets/<本人>/_looks`・`_lookpics`。「_」で始まる鍵はセットではない） | `App.MyLooks` | my_looks.js |
| テーマ・書体・文字の飾り・テーマの値 | `App.Themes`（`apply`, `applyToElement`, `setTokens`, `forQuestion`, `FONTS`, `TEXT_FX`） | theme_presets.js |
| 択一の見せ方 | `App.ChoiceSkin` | choice_skin.js |
| 正解表示・判定演出・問題ごとの欄 | `App.Reveal` | reveal.js |
| 司会者の進行 | `App.Studio`（`setStep`, `judgeBuzz`, `goNext` …） | host_studio.js |
| 司会者の本番中の部品（時計・判定・1つ戻る・得点） | `App.HostConsole` | host_console.js |
| 司会の「？」・待合室の「配点とルール」・解答者の待合室の札・司会者の「その場の点」 | `App.RuleCard` | rule_card.js |
| 待合室 | `App.HostLobby` | host_lobby.js |
| モニター | `App.Viewer`（`render(st)`, `renderQuestionLayout`, `renderDecor` …） | viewer.js |
| 解答者 | 関数の集まり | player.js |
| 解答者が同じ人として戻る | App.Rejoin | rejoin.js（退出した行を司会者の画面が left に取り置き、「戻りたい」の行 players/bk_{pid}__… を見て元の行に戻す・持ち主 uid を付け替える） |
| パネル指名・パネル | `App.PanelBoard` | panel_board.js |
| Wiki検索の書き方（一問一答） | `App.WikiSearch` | wiki_search.js・wiki_search.css |
| 陣取りパネル | `App.Territory` | territory.js |
| バラエティ枠 | `App.VarietyFrame` | variety_frame.js |
| 形式「フリー」の描き方（作る画面・一覧の小さい絵・モニター・スマホ。**描く所は `draw` の1か所**） | `App.Deck` | deck.js, deck.css |
| 形式「フリー」の司会の進行（「次を出す」、画面ごとの答え方と点） | `App.DeckHost` | deck_host.js |
| 形式「フリー」の作る画面 | `App.DeckEdit`（操作は全部 `done()` を通り、元に戻す・描き直し・下書きをまとめて行う） | deck_edit.js, deck_edit.css |
| デザインの「配置 › 自由」（使える形式・初めの形・足りない物の補い・モニターの絵） | `App.Place`。描くのは `App.Deck.draw`、動かす画面は `App.DeckEdit.place` を借りる | place.js |
| 別のセットからの取り込み | `App.SetMerge` | set_merge.js |
| 一問一答の問題をパネルのマスへ（項目の行き先の表 `FIELDS` と、空いているマスへの入れ方。取り込み・送る・まとめて送る・貼り付けが同じ物を使う） | `App.QaCells` | qa_cells.js |
| ルーレットの盤（読み方 `grid`・描き方 `boardHtml`・当たりと倍率。前の盤 `conf.rlText` も）／作る画面 | `App.Roulette` / `App.RouletteEdit` | roulette.js / roulette_edit.js / roulette.css |
| 別のセットへ送る（コピー／移動） | `App.SetSend` | set_send.js |
| 保存したセットを何個か選んで、まとめてフォルダへ・削除 | `App.SetPick` | set_pick.js |
| 画面の中のダイアログ | `App.Dialog`（`confirm` / `alert` / `prompt` / `number`） | dialog.js |
| プレビュー（本番のモニターそのもの。作る画面の小さなモニター・場面・プレビューは全部これ） | `App.MonitorStage` / `App.Preview` | monitor_stage.js |
| モニターの箱の並び（新しい配置。いまは択一の見本だけ） | `App.StageBoxes` | stage_boxes.js |
| 1問の場面（順番・名前・中身。司会者の進行とプレビューの元） | `App.Scenes` | scenes.js |
| お試し（プレビューの「再生」— 1問をその場で遊ぶ） | `App.Trial` | trial.js |
| 公開セット（みんなのセット）— 公開する・やめる、一覧、司会者として遊ぶ・複製 | `App.PublicSets` | public_sets.js |
| 司会者なしで自動で進める（始めた人の端末が見えない所で司会者の画面を動かし、本人は解答者として参加） | `App.AutoHost` | auto_host.js |
| スライドショーを司会者ありで遊ぶ時の自動の進行（第1問 開始のあとは、締め切り→解答→正解→次の問題を自動で押す。進行ボタンの下で止める・再開。「1つ戻る」でも止まる） | `App.SlideFlow` | slide_flow.js |
| 端末の中だけのデータベース（お試し用） | `LocalDb`（`createStore` / `client`） | local_db.js |
| アイコン | `App.Icons.svg(name)` | icons.js |
| スマホかPCかの判定（767px以下がスマホ・1100px以上が広いPC） | `App.Device.isPhone()`, `isWide()` | device.js |
| 作る側・出す側の見た目（最後に読むCSS。旧 style_refine / style_script / style_shell をまとめた） | — | style_app.css |
| タイマーの見た目 | `App.TimerView` | timer_view.js |
| 部屋の状態（status）への書き込みを、1つの場面につき1回にまとめる（進行の関数の一覧は host_studio.js・panel_board.js の最後） | `App.RoomStatus`（`together` / `bundle` / `flush`） | room_status.js |
| 第○問の演出 | `App.BridgeView` | bridge_view.js |

CSS:
- `style_common.css`: モニター・プレビュー共通、テーマ固有の形、文字の飾り
- `style_host.css`: 作成画面・司会者画面
- `style_viewer.css`: モニター。テーマの値で描く画面、正解表示
- `style_player.css`: 解答者
- `choice_skin.css`, `panel_board.css`, `rule_panel.css`

## 3. データ（Firebase Realtime Database）

```
rooms/{roomId}/
  config        … セットのルール（currentConfig。正解表示の値もここ）
  questions[]   … 問題（各問題に design がコピーされる。画像は '@img:N' の参照）
  images[]      … 背景・ロゴ・音の data URL（App.SetImages.pack / unpack）
  status        … 進行の状態（下の表）
  players/{pid} … name, periodScore, totalScore, lastAnswer, lastResult('win'|'lose'), buzzTime, isAlive …
  left/{pid} … 退出した人の行（戻ると players に移る。「0点から」の時は消す）
saved_sets/{showId}/{key}     … 保存したセット（title, config, questions, images）
saved_sets_meta/{showId}      … 一覧用
public_sets/{uid}_{key}       … 公開したセットの写し（owner, set, updatedAt）。直せるのは作った人だけ
public_sets_meta/{uid}_{key}  … みんなのセットの一覧用（title, qCount, typeCat, auto＝司会者なしで進められるか）
saved_programs/{showId}       … 番組（セットの並び）
rooms/MV-{部屋}/players/{印} … 開いているモニターと、音が出るか（name: on / off。monitor_sound.js。閉じると消える）
sound_library, app_defaults   … 音の候補・既定（sound_library/standard = 前のアプリ全体の標準の音（2026-12-29 から読むだけ。音はセットの design、sndOwn の無い前のセットだけがここを使う・写す）、shelf = 上げた音。場面の表は sound_scenes.js）
```

- `showId` は「番組ID」（ログインが無いので、今はこれが持ち主の代わり）。
- **書き込む値に `undefined` を入れない**。Firebase がエラーにする。消したい時は `null` を入れる。保存の前に `stripUndef` を通している。

**`status.step`（司会者の setStep と対応）**

| step | 中身 |
|---|---|
| `standby` | 参加の画面（`ready` なし: QR・部屋コード・参加者）／準備画面（`ready: true`: 題名と「まもなく始まります」）。決めるのは host_studio.js の `_ready` だけ |
| `reveal_q_num` | 第○問（ブリッジ） |
| `reveal_q` / `answering` | 出題中（`currentAnswerer`, `isBuzzActive`, `timer`, `answerTimer`, `judgeCue` …） |
| `closed` | 締め切り（TIME UP） |
| `reveal_player` | 正解者発表（`resultShowWinners`, `resultWinners`）／解答オープン（`displayMode`: `flip` / `distribution`） |
| `reveal_correct` | 正解表示（`correct`, `commentary`, `revealWinners`, `revealGains`, `revealedMulti`） |
| `intermediate_ranking` / `final_ranking` / `elimination` | 順位・脱落（`eliminationData`） |
| `panelboard`, `numgame`, `bj_result` … | ゲームごと |

司会者側の `setStep(n)`:
- 0: タイトル
- 1: 第○問
- 2: 出題中（3: 締め切り）
- 4: 解答オープン／正解者発表
- 5: 正解表示
- そのあと結果、`goNext()` で次の問題へ

## 4. 正解表示のつながり（例）

1. 司会者が `judgeBuzz(true)` を呼ぶ。
2. 得点が入り、`recordWinner(pid, name, gain)` が記録する。
3. `sendJudgeCue(true, name)` が判定演出の合図を送る。
4. `setStep(stepAfterCorrect())` で、正解者発表（4）か正解表示（5）へ進む。
5. 5では、`status` に `step: 'reveal_correct'`, `correct`, `revealWinners`, `revealGains` を書く。
6. モニターの `Viewer.render` は、`Reveal.resetFor` と `Reveal.judgeFlash` を通ってから、次のどれかで描く。
   - 答えが文字の形式: `Reveal.holding`（ため演出）→ `Reveal.render`
   - 択一: 光らせてから `Reveal.choiceExtras`
   - 並べ替え: `renderSortReveal` → `choiceExtras`
7. 解答者の答えが届くと、`Reveal.updateLive` が人数を差し替える。

## 5. 確かめ方（dev/）

- `dev/fakefb.js` … メモリ上の偽の Firebase（`window.db.ref(...)` の `on` / `once` / `set` / `update` / `push` / `remove` / `transaction`）。`window.__fakeDb` で中身を触れる。1ページの中だけで動くので、司会者・解答者・モニターを試す時は、同じページで画面を切り替えて試す。
- `dev/tests/` … 確認用の Playwright スクリプト。
  - 例: `node dev/tests/viewer_reveal.js`
  - 写真は `dev/tests/out/` に出る（git には入れない）。
  - よく使う形:
    - 作成画面: `showView(selectType)` → 形式カードを押す → `#ps-overlay .ps-go`
    - 司会者: `App.Studio.quickStart({ title, config, questions })` → `#console-btn-phase-main` を押して進める → `__fakeDb.ref('rooms/'+room+'/players').update(...)` で解答者を足す → `judgeBuzz(true)`
    - モニター: `App.Viewer.questions = [...]`, `App.Viewer.config = {...}`, `App.Viewer.render({ step, qIndex, ... })`
  - スマホは `{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }`。
  - 外の通信は `page.route(/gstatic|googleapis|jsdelivr/, r => r.abort())` で止める。
- **全部の試験の流し方**（2027-01-01 持ち主「4台に分けて、30分を10分ほどに縮める？」→「はい」）: GitHub では `tests.yml` が4台に分けて同時に流す。合格か不合格かは「test」1か所で、落ちた試験・本数・長い順もそこに並ぶ。
  - 試験を足す時は、`ci.sh` に `run` の行を1つ足すだけ。どの台で流すかは `ci_split.js` が決め、表は書かない。流さない物は、ファイルの1行目を「// 確認用」「// 手元用」「// 試験の部品」で始める。
  - 「test」（`ci_gather.js`）が落とす物: 落ちた試験・どの台でも流れなかった試験・2回流れた試験・`ci.sh` に書き忘れた試験のファイル。
  - 手元では今までどおり: 全部は `bash dev/tests/ci.sh`、1本は `node dev/tests/名前.js`、1台分は `CI_PART=2/4 bash dev/tests/ci.sh`。
  - 台の時間がずれてきたら、「test」の記録を `node dev/tests/ci_split.js times < 記録.txt` に渡して `ci_times.txt` を書き直す（古いままでも、流れない試験は出ない）。
  - 隣で何が流れるかは変わるので、試験は決まった秒だけ待って測らず、見たい物がそろうまで待つ。重さは時計の時間でなく CPU の時間で測る（`letter_pick`・`pc_panel49`）。
- 画面の言葉を全部拾うときは、`dev/tests/words.js`（作る画面を順に開いて、見えている文字を集める）。

## 6. プレビューとお試し（monitor_stage.js / trial.js / local_db.js）

- プレビューは描き直さない。本番のモニターのページ（`?vcode=`）を1280×720の枠で開き、端末の中のデータベースに司会者と同じ合図（status）を書いて映す。見え方を直す時は viewer.js だけを直す。
- **場面の順番・名前・中身は `scenes.js`（`App.Scenes`）1か所**（2026-12-31）。司会者の進行（host_studio.js `setStep`・`pushNumGame`、panel_board.js `pbPush`、territory.js `push`）とプレビュー・作る画面の場面の切り替えが、同じ物を使う。
  - `order` … 司会の段の並び（はさまない場面の決まりも）。`st`・`ng`・`PanelBoard.payload`・`Territory.payload` … 各段で部屋へ書く中身。`list` … プレビューに出す項目（印・名前・その時の中身）。
  - 形式を足す・進行を変える時は、ここを直す。プレビューの側に場面を書き足さない。
  - 試験: `dev/tests/scene_match.js` が、形式選びの札の全部と、ルールの組み合わせで、本物の司会者の画面を最後まで進め、`list` の順番・名前・中身と比べる。違えば落ちる。形式を足した時は `scene_real_lib.js` の `FIX` に見本を足す（無いと落ちる）。
- 開くと全部の問題の「問題」「正解」を裏で映し、文字が切れる問題を「文字切れ Q3」と番号の印で知らせる（`App.MonitorStage.scan`）。
- モニターの文字は `App.Viewer.keepVisible` が最後に測り、はみ出す時だけ縮める。測る位置は `topIn`（動きの途中でも変わらない並びの位置）。
- 試験: `dev/tests/preview_real.js`（プレビューと再生の、場所と文字の大きさが同じか）。

- プレビューの「お試し」で、今書いている1問を、その場で遊べる。
- 本番と同じ `index.html` を iframe で3つ開き、通信の代わりに、親のページの `LocalDb` の置き場（`window.__trialStore`）でつなぐ。
  - 司会者: `?local=1&testHost=ID`。見えない所に置き、進行ボタン・〇✕・確認を下の「司会者バー」に写す（`Trial.mirror`）。
  - モニター: `?local=1&vcode=ID`
  - 解答者（あなた）: `?local=1&room=ID&autoName=あなた`
- `firebase.js` は、`?local=1` で親に置き場があれば `window.db = LocalDb.client(parent.__trialStore)` を使う。部屋IDは `TEST-T…`（テスト扱い。参加中として覚えない）。
- **購読の外し方**: `off()` は、外した画面の購読だけを外す（`owner`）。全部の画面の購読を外すと、ほかの画面が止まってしまう。
- **全画面**: 解答者は、iframe の中では全画面にしない（`requestLandscape`）。全画面にすると、枠いっぱいに広がってしまう。
- **仮の参加者**（`Trial.BOTS`）は、少し遅れて動く。
  - 早押し: 押す
  - 一斉: 答える（半分くらい当たる）
  - 順番・指名: 何もしない
- 1問が終わると、セットの終わりの案内の代わりに「もう一度／問題に戻る」を出す。
- 陣取りパネルは、盤面無しで問題だけを試す（`gameType` を `score` にする）。
- **確かめ方**: iframe を同じページとして扱うため、http で開く。
  - リポジトリの一番上で `python3 -m http.server 8765` を起動してから、`node dev/tests/trial.js choice` / `node dev/tests/trial_buzz.js` を動かす。
  - `file://` で開くと、iframe が親に触れない。
