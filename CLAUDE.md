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
4. 終わったら、`docs/HISTORY.md` に1〜2行で記録を足す。
