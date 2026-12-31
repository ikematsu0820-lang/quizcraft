// 確認用: 画像だけの行（文字なし）を追加しても、画像が消えない（2026-12-19 持ち主 — 前は文字が空の行を捨て、画像も消えた）
// 多答のカードは形式選びから外した（パネル → 答えを開ける → 一覧）。カードが無い時は同じ遊び方の選び方を開く（2026-12-28）
//   スマホの作る画面で 択一・並べ替え・多答・連想 → 2行に画像だけ → 追加 → 開き直す
//   「画像だけの問題」: 問題文なし・問題の画像だけで一覧へ戻っても、問題が消えない
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  // 多答はパネルの1対多になった（2026-12-29）— パネルの画像は panel で見る
  for (const kind of ['choice', 'sort', 'assoc_group', 'qimg', 'panel_quiz']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate((k) => (document.querySelector(`#select-type-view .type-select-card[data-type="${k === 'qimg' ? 'free' : k}"]`) || { click: () => App.PlayStyle.open('multi_group', (pr) => App.PlayStyle.start('multi_group', pr)) }).click(), kind);
    await p.waitForTimeout(300); if (kind === 'panel_quiz') await FP.pick(p, 'one');
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    const r = await p.evaluate(async ([kind, DOT]) => {
      const C = window.App.Creator;
      if (kind === 'panel_quiz') {
        // パネル: 文字なし・画像だけのパネルも残る（盤面・一覧のどちらも）
        const PB = window.App.PanelBoard;
        const rows = [...document.querySelectorAll('#pbq-board .pbq-item, #pb-list .pb-row')];
        if (!rows.length) return 'panel: 行なし';
        rows[0]._img = DOT;
        const ps = PB.readPanels(false);
        return `panel: ${ps.filter(x => x.img).length}枚に画像`;
      }
      if (kind === 'qimg') {
        // 問題文は空・問題の画像だけ・答えあり → 「問題一覧」へ戻る
        window.App.QuestionImage.current = DOT;
        document.getElementById('creator-text-answer').value = 'はま寿司';
        const unsaved = C.hasUnsavedWork();
        window.App.CreatorMobile._fromSelect = false; // 2問目以降と同じ（1問目は形式選択へ戻る前に確かめる — unsaved）
        window.App.CreatorMobile.backToList();
        await new Promise(r => setTimeout(r, 400));
        const q = window.App.Data.createdQuestions[0] || {};
        return `qimg: 書きかけ=${unsaved ? 'あり' : 'なし'} 問題=${window.App.Data.createdQuestions.length}問 画像=${q.image ? '有' : '-'} 未完成=${window.App.QuizCheck.missing(q).join('・') || 'なし'}`;
      }
      document.getElementById('question-text').value = kind === 'sort' ? '古い順に' : 'ちいかわコラボは？';
      const sel = { sort: '.sort-row', multi_group: '.multi-row', assoc_group: '.assoc-row' }[kind] || '.choice-row';
      if (kind === 'assoc_group') document.getElementById('creator-assoc-answer').value = 'はま寿司';
      const rows = [...document.querySelectorAll(`#creator-form-container ${sel}`)];
      rows.slice(0, 2).forEach(row => { row._img = DOT; });
      if (kind === 'sort') rows.slice(0, 2).forEach((row, i) => { const o = row.querySelector('.sort-order-input'); if (o) o.value = String(2 - i); });
      if (kind !== 'choice') rows.slice(2).forEach(row => row.querySelector('.btn-remove-choice, [class^="btn-remove"]')?.click());
      else { const chk = rows[0].querySelector('.choice-correct-chk'); if (chk) chk.checked = true; }
      window.App.ItemImage.decorateAll();
      C.add();
      await new Promise(r => setTimeout(r, 400));
      const q = window.App.Data.createdQuestions[0] || {};
      C.edit(0);
      await new Promise(r => setTimeout(r, 500));
      const back = [...document.querySelectorAll(`#creator-form-container ${sel}`)].map(row => row._img ? '画像' : '-').join(',');
      const miss = window.App.QuizCheck.missing(q).join('・') || 'なし';
      return `${kind}: c=${JSON.stringify(q.c)} 画像=${(q.cImg || []).map(x => x ? '有' : '-').join(',')} 正解=${JSON.stringify(q.correct)} 未完成=${miss} 開き直し=${back}`;
    }, [kind, DOT]);
    out.push(r);
    if (kind === 'choice') await p.screenshot({ path: path.join(OUT, 'choice-img-only.png') });
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
