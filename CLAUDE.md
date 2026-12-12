# QuizCraft — 作業を始める前に

1. `docs/HANDOFF.md` を読む（持ち主の好み・作業の約束・いまの状態）。
2. 必要に応じて次を読む。
   - `docs/DESIGN.md`（設計思想・言葉の決まり）
   - `docs/FORMATS.md`（形式ごとのルールと見え方）
   - `docs/ARCHITECTURE.md`（ファイル・データ・進行・確かめ方）
   - `docs/TODO.md`（次にやること）
3. 作業の約束（要点）:
   - 返事は日本語で平易に。
   - `main` に直接コミットして push する。push すると本番に出る（…/quizcraft/）。
   - 大きな変更・データベースの決まりは、先に `dev` ブランチに push して開発用（…/quizcraft/dev/、データベースは quizcraft-567e3）で試す。公開の仕組みは `.github/workflows/pages.yml`、データベースの切り替えは `firebase.js`。
   - 変えたファイルの `?v=N` を `index.html` で1つ上げる。
   - 直したら `dev/tests/` の形で画面を撮って確かめる。
   - 選べない物は出さない。
   - 絵文字とブラウザ標準のポップアップは使わない。
   - 言葉は DESIGN.md の決まりに従う（名詞で止める・クイズの用語・難しくしすぎない）。
4. **決まりは見張りが守る（言われなくても必ず）**:
   - `node dev/tests/style_guard.js` と `node dev/tests/ui_guard.js` が、作業を終えるたびに動く（`.claude/settings.json` の Stop フック）。GitHub の試験（`dev/tests/ci.sh`）でも動く。
   - 失敗したら、上限（`style_budget.json`・`ui_budget.json`）を上げて逃げずに、元の行を直す。上限は下げる方向にだけ変える。
   - 見張りが止めるもの: 説明的な文（「〜してください」「〜できます」「〜ます。」・40文字以上の文）、線で囲んだボタン・札・タブ、破線、絵文字、ブラウザ標準のポップアップ、前の呼び名（回答・見た目・プレイヤー・タイムアップ・ターン・スコア・OK など）、`!important`・決まり以外の文字の大きさ・太字。
   - 大きく作り直す時ほど、前の形（説明文を添えたボタン・枠線のカード・前のルールの選び方）に戻しやすい。DESIGN.md「7. 判断の基準」と「10. やめたもの」を先に読む。ルールの相性は `rule_engine.js` だけで決める（画面ごとに書かない）。
   - スマホの作る画面（767px以下）は仕上がっている。PCを直す時は `@media (min-width: 768px)` か `#creator-view:not(.cm-on)` の中だけで直し、スマホの画面を撮って変わっていないことを確かめる。
5. 終わったら、`docs/HISTORY.md` に1〜2行で記録を足す。
