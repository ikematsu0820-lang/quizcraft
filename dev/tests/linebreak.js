// 見張り: 問題文の改行（2026-12-30 持ち主「改行できるといいんだけど」）
//   ・スマホの作る画面: 問題文を書いている間だけ「改行」が出て、押すと改行が入り、保存した問題に残る（Enter は今どおり正解の欄へ）
//   ・PCの作る画面: Shift+Enter の改行は問題文だけ（選択肢は1行）
//   ・司会者（問題の欄・パネルの選んだ問題）・解答者（パネルの札）・モニター（パネルの問題）で改行がそのまま。モニターの文は枠に収まる
//   ・モニターの文字送りは改行を1字に数えない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const BR = /一行目\s*\n\s*二行目/;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  const ctxOf = async (vp, mobile) => {
    const ctx = await b.newContext({ viewport: vp, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    return { ctx, p };
  };
  const create = async (p, type) => {
    await p.evaluate(() => { window.App.State.currentShowId = 'U1'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(700);
  };
  { // スマホの作る画面
    const { ctx, p } = await ctxOf({ width: 390, height: 844 }, true);
    await create(p, 'free');
    await p.click('#cs-screen .cs-new'); await p.waitForTimeout(400);
    const shown = () => p.evaluate(() => getComputedStyle(document.querySelector('#cs-screen .cs-qbr')).visibility === 'visible');
    await p.focus('#cs-screen .cs-q'); await p.keyboard.type('一行目'); await p.waitForTimeout(100);
    const on = await shown();
    await p.click('#cs-screen .cs-qbr'); await p.keyboard.type('二行目'); await p.waitForTimeout(100);
    const focusQ = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('cs-q'));
    await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    const inA = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('cs-a'));
    const off = !(await shown());
    await p.keyboard.type('答え'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    const saved = await p.evaluate(() => ((window.App.Data.createdQuestions || [])[0] || {}).q || '');
    out.push(`スマホ ボタン=${on && off ? '書く間だけ' : `on${on}/off${off}`} 焦点=${focusQ ? '問題文のまま' : '外れた'} Enter=${inA ? '正解へ' : 'ちがう'} 保存=${BR.test(saved) ? '改行あり' : JSON.stringify(saved)}`);
    await ctx.close();
  }
  { // PCの作る画面: 問題文は改行、選択肢は1行
    const { ctx, p } = await ctxOf({ width: 1280, height: 800 });
    await create(p, 'free');
    await p.click('#question-text'); await p.keyboard.type('一行目'); await p.keyboard.press('Shift+Enter'); await p.keyboard.type('二行目');
    const q = await p.inputValue('#question-text');
    await ctx.close();
    const { ctx: ctx2, p: p2 } = await ctxOf({ width: 1280, height: 800 });
    await create(p2, 'choice');
    const ta = await p2.$('textarea.choice-text-input');
    await ta.click(); await p2.keyboard.type('あ'); await p2.keyboard.press('Shift+Enter'); await p2.keyboard.type('い');
    const c = await ta.inputValue();
    out.push(`PC 問題文=${BR.test(q) ? '改行あり' : JSON.stringify(q)} 選択肢=${/\n/.test(c) ? '改行あり' : '1行'}`);
    await ctx2.close();
  }
  { // 本番の3画面（お試し）
    const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
    const RX = { pl: /autoName/, mon: /vcode=/, host: /testHost=/ };
    const run = async (conf, qs, after) => {
      const { ctx, p } = await ctxOf({ width: 1920, height: 1080 });
      await p.evaluate(([c, q]) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(c, q); }, [conf, qs]);
      await p.waitForTimeout(3500);
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
      for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()); await p.waitForTimeout(2200); }
      const size = async (who, w, h) => {
        await p.evaluate(([sel, w, h]) => { document.querySelectorAll('#trial-ov iframe.au').forEach(f => f.classList.remove('au')); const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
        await p.waitForTimeout(900);
        return p.frames().find(f => RX[who].test(f.url()));
      };
      await after(p, size);
      await ctx.close();
    };
    const keeps = (fr, sel) => fr.evaluate(([sel, src]) => { const e = document.querySelector(sel); return e ? (new RegExp(src).test(e.innerText) ? '改行あり' : '空白') : 'なし'; }, [sel, BR.source]);
    await run({ mode: 'buzz' }, [{ type: 'free_oral', q: '一行目\n二行目の問題文', correct: ['答え'] }], async (p, size) => {
      out.push(`司会390 問題=${await keeps(await size('host', 390, 844), '#console-card-question')}`);
    });
    const P = ['あ', 'い', 'う', 'え'].map((a, i) => ({ label: '見出し' + (i + 1), pts: 10, answer: a, pq: i === 0 ? '一行目\n二行目の問題文はここまで' : '問題' + i }));
    await run({ mode: 'buzz', panelOpen: 'done', panelWrong: 'close' }, [{ type: 'multi_oral', panel: true, panelQ: true, panelFront: 'a', q: '冒頭文', panels: P, c: P.map(x => x.answer), correct: P.map(x => x.answer), design: { gridRows: 2, gridCols: 2 } }], async (p, size) => {
      const hf = p.frames().find(f => RX.host.test(f.url()));
      await hf.evaluate(() => window.App.Studio.pbSelect(0)); await p.waitForTimeout(1500);
      out.push(`司会パネル=${await keeps(await size('host', 390, 844), '.pbc-pq')}`);
      out.push(`解答者パネル=${await keeps(await size('pl', 390, 844), '.pbp-q')}`);
      for (const [w, h] of [[1920, 1080], [1280, 800]]) {
        const mf = await size('mon', w, h);
        const fit = await mf.evaluate(() => { const c = document.querySelector('.pbv-qcard'), t = c && c.querySelector('.pbv-qtext'); if (!t) return 'なし'; const cr = c.getBoundingClientRect(), tr = t.getBoundingClientRect(); return tr.top >= cr.top - 1 && tr.bottom <= cr.bottom + 1 && t.scrollWidth <= t.clientWidth + 1 ? '収まる' : 'はみ出す'; });
        out.push(`モニター${w}=${await keeps(mf, '.pbv-qtext')}・${fit}`);
      }
    });
  }
  { // 文字送り: 2字/秒で 2.25秒 → 4字読んだ所。改行を数えなければ「え」まで出る
    const { ctx, p } = await ctxOf({ width: 1280, height: 720 });
    const read = await p.evaluate(async () => {
      const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' };
      V.questions = [{ type: 'free_oral', q: 'あいう\nえおかきく', correct: ['x'] }]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 });
      V.render({ step: 'answering', qIndex: 0, typeAt: Date.now() - 2250, typeCps: 2 });
      await new Promise(r => setTimeout(r, 50));
      const a = document.querySelector('.q-area'), r = a.querySelector('.tw-rest');
      return a.textContent.slice(0, a.textContent.length - (r ? r.textContent.length : 0));
    });
    out.push(`文字送り=${read === 'あいう\nえ' ? '改行を数えない' : JSON.stringify(read)}`);
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
