// 作業用の撮影: パネルの作る画面（入口・縦×横・小さな盤）と、択一・並べ替えの作る画面を、スマホと PC で撮る
//   TAG=now（今）/ new（案）。写真は dev/tests/out/tf-<TAG>-<端末>-<名前>.png
//   http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const TAG = process.env.TAG || 'new';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const IP_A = ['京都てるほー', '5万人の規模が想定', '6月9日に86歳で', '葛飾区で運営', '100mを9秒32', '100人を超える社員', '食中毒', '今年の漢字は', '新しい紙幣の顔', '日本で初めて'];
const IP_B = IP_A.map((a, i) => `「${a}」から始まるニュースで話題になったのは？`);
const IP_C = ['RYO', '万博', '長嶋茂雄', '図書館', 'ロボット', '広告会社', 'ノロウイルス', '米', '渋沢栄一', '博覧会'];
const QS = ['日本一高い山は？', '日本一長い川は？', '日本一広い湖は？', '日本一大きい島は？', '日本一深い湖は？', '日本一人口の多い市は？', '日本一面積の広い県は？', '日本一小さい県は？', '日本一古い寺は？'];
const QA = ['富士山', '信濃川', '琵琶湖', '本州', '田沢湖', '横浜市', '北海道', '香川県', '飛鳥寺'];
const MULTI = ['トヨタ', 'ソニー', 'ホンダ', '日立', 'ユニクロ', '任天堂', 'キヤノン', '花王', 'スズキ'];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const log = [];
  for (const [dev, vp] of [['sp', { width: 393, height: 852, isMobile: true, hasTouch: true }], ['pc', { width: 1280, height: 800 }]]) {
    const { width, height, ...rest } = vp;
    const ctx = await b.newContext({ viewport: { width, height }, ...rest });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => log.push(`ERR ${dev} ${e.message}`));
    await c.goto(APP); await c.waitForTimeout(800);
    const shot = async (n, full) => { await c.waitForTimeout(400); await c.screenshot({ path: `${OUT}/tf-${TAG}-${dev}-${n}.png`, fullPage: !!full }); };
    const tabs = () => c.evaluate(() => [...document.querySelectorAll('#pb-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ') || 'なし');
    const open = async (type) => {
      await c.evaluate((t) => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type);
      await c.waitForTimeout(900);
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
      await c.waitForTimeout(700);
      // 択一などは先にルールの画面
      if (await c.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'このルールで作成'); if (b) b.click(); return !!b; })) await c.waitForTimeout(900);
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '＋ 問題作成', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
      await c.waitForTimeout(700);
    };
    const dlg = () => c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '消して切り替え')?.click());
    const closePop = () => c.evaluate(() => { const d = document.querySelector('#cs-pop .csp-done'); if (d) d.click(); });
    const top = () => c.evaluate(() => { const e = document.getElementById('pb-style-tabs') || document.getElementById('pb-form-seg') || document.getElementById('question-text'); e?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
    const clickQ = (sel) => c.evaluate((s) => document.querySelector(s)?.click(), sel);
    const fill = (data, grid) => c.evaluate(([d, g]) => {
      const des = App.Data.currentDesign || (App.Data.currentDesign = {});
      if (g) { des.gridRows = g[0]; des.gridCols = g[1]; } else { delete des.gridRows; delete des.gridCols; }
      const cur = App.Creator._readFormDataForPreview();
      App.Creator.renderForm('multi_oral', { ...cur, ...d });
      const qt = document.getElementById('question-text'); if (qt && d.q) qt.value = d.q;
    }, [data, grid]);
    const pickCell = async (k, name) => {
      await c.evaluate((k) => document.querySelectorAll('.pbg-num .pbg-cell')[k]?.click(), k); await c.waitForTimeout(600);
      if (await c.evaluate(() => !!document.getElementById('cs-pop'))) { if (name) await shot(name + '-pop'); await closePop(); await c.waitForTimeout(400); }
    };

    // ---------- パネル ----------
    await open('panel_quiz');
    log.push(`${dev} 入口: ${await tabs()}`);
    await top(); await shot('p00-entry');
    if (TAG === 'now') {
      // 問題が表（3×3）
      await clickQ('#pb-step-seg [data-q="0"]'); await c.waitForTimeout(500);
      await fill({ panels: QS.map((q, i) => ({ label: q, answer: QA[i], pts: '' })) }, [3, 3]); await c.waitForTimeout(600);
      await top(); await shot('p01-qfront', dev === 'sp'); await pickCell(4, 'p01-qfront'); await top(); await shot('p01-qfront-sel', dev === 'sp');
      // ヒントが表（インディアンポーカー 5×2）
      await clickQ('#pb-step-seg [data-q="1"]'); await c.waitForTimeout(500);
      await fill({ panelQ: true, panels: IP_A.map((a, i) => ({ label: a, pq: IP_B[i], answer: IP_C[i], pts: '' })) }, [5, 2]); await c.waitForTimeout(600);
      await top(); await shot('p02-hint', dev === 'sp'); await pickCell(3, 'p02-hint'); await top(); await shot('p02-hint-sel', dev === 'sp');
      // ジャンル×点
      await clickQ('#pb-lay-seg [data-lay="board"]'); await c.waitForTimeout(800);
      await top(); await shot('p03-board', dev === 'sp');
      // 答えを開ける（3×3）
      await clickQ('#pb-step-seg [data-q="say"]'); await c.waitForTimeout(800); await dlg(); await c.waitForTimeout(500);
      await fill({ panelSay: true, q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })) }, [3, 3]); await c.waitForTimeout(600);
      await top(); await shot('p04-say', dev === 'sp'); await pickCell(2, 'p04-say'); await top(); await shot('p04-say-sel', dev === 'sp');
      // 一覧（多答）
      if (await c.evaluate(() => !!document.querySelector('#pb-lay-seg [data-lay="list"]'))) {
        await clickQ('#pb-lay-seg [data-lay="list"]'); await c.waitForTimeout(900);
        await dlg(); await c.waitForTimeout(600);
        await c.evaluate((m) => { App.Creator.renderForm('multi_oral', { type: 'multi_oral', panel: false, q: '日本の大企業を答えて', c: m, correct: m }); }, MULTI.slice(0, 5)); await c.waitForTimeout(600);
        await top(); await shot('p05-list', dev === 'sp');
      }
    } else {
      // 案: 1対1（表に出すもの A）— インディアンポーカー 5×2
      await clickQ('#pb-form-seg [data-f="one"]'); await c.waitForTimeout(500);
      await fill({ panels: IP_A.map((a, i) => ({ label: a, pq: IP_B[i], answer: IP_C[i], pts: '' })) }, [5, 2]); await c.waitForTimeout(600);
      await top(); await shot('p01-one-a', dev === 'sp'); await pickCell(3, 'p01-one-a'); await top(); await shot('p01-one-a-sel', dev === 'sp');
      // 1対1 の表に出すもの: 問題文
      await clickQ('#pb-front-seg [data-front="q"]'); await c.waitForTimeout(500);
      await fill({ panels: QS.map((q, i) => ({ label: '', pq: q, answer: QA[i], pts: '' })) }, [3, 3]); await c.waitForTimeout(600);
      await top(); await shot('p02-one-q', dev === 'sp'); await pickCell(4, 'p02-one-q'); await top(); await shot('p02-one-q-sel', dev === 'sp');
      await clickQ('#pb-front-seg [data-front="none"]'); await c.waitForTimeout(500);
      await top(); await shot('p03-one-none', dev === 'sp');
      // ジャンル×点
      await clickQ('#pb-front-seg [data-front="a"]'); await c.waitForTimeout(300);
      await clickQ('#pb-lay-seg [data-lay="board"]'); await c.waitForTimeout(800);
      await top(); await shot('p04-board', dev === 'sp');
      // 1対多
      await clickQ('#pb-form-seg [data-f="many"]'); await c.waitForTimeout(800);
      await c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '消して切り替え')?.click()); await c.waitForTimeout(600);
      await fill({ q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })) }, [3, 3]); await c.waitForTimeout(600);
      await top(); await shot('p05-many', dev === 'sp'); await pickCell(2, 'p05-many'); await top(); await shot('p05-many-sel', dev === 'sp');
    }
    // デザインのシート（スマホ）/ デザインの欄（PC）に配置が残っているか
    log.push(`${dev} 配置のボタン: ${await c.evaluate(() => [...document.querySelectorAll('.grid-layout-btn')].filter(e => e.offsetParent).length)}`);
    if (dev === 'sp') {
      await c.evaluate(() => document.querySelector('[data-cm-sheet=design]')?.click()); await c.waitForTimeout(700);
      await shot('p09-design');
      await c.goto(APP); await c.waitForTimeout(800);
    }

    // ---------- 択一 ----------
    await open('choice');
    await c.evaluate(() => {
      const qt = document.getElementById('question-text'); if (qt) qt.value = '日本一高い山は？';
      ['富士山', '北岳', '奥穂高岳', '間ノ岳'].forEach((t, i) => { const el = document.querySelectorAll('#creator-form-container .choice-text-input')[i]; if (el) { el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); } });
    });
    await c.evaluate(() => document.getElementById('question-text')?.scrollIntoView({ block: 'start' }));
    await shot('c01-choice', dev === 'sp');
    const setGrid = async (r, k) => { await c.evaluate(([r, k]) => { const a = document.getElementById('ig-rows'), b = document.getElementById('ig-cols'); if (!a || !b) return; a.value = r; b.value = k; b.dispatchEvent(new Event('change', { bubbles: true })); }, [r, k]); await c.waitForTimeout(600); };
    if (TAG === 'new') { await setGrid(2, 2); await c.evaluate(() => document.querySelectorAll('#creator-form-container .choice-text-input')[1]?.focus()); await c.waitForTimeout(400); await c.evaluate(() => document.getElementById('question-text')?.scrollIntoView({ block: 'start' })); await shot('c05-choice-2x2', dev === 'sp');
      if (dev === 'sp') { await c.evaluate(() => document.querySelectorAll('#ig-wrap .pbg-cell[data-i]')[2]?.click()); await c.waitForTimeout(700); await shot('c06-choice-2x2-pop'); await closePop(); await c.waitForTimeout(400); } }
    log.push(`${dev} 択一の配置のボタン: ${await c.evaluate(() => [...document.querySelectorAll('.grid-layout-btn')].filter(e => e.offsetParent).length)} 盤=${await c.evaluate(() => !!document.querySelector('.lay-mini'))}`);
    if (dev === 'sp') {
      await c.evaluate(() => document.querySelector('#creator-view .choice-row')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
      await c.evaluate(() => document.querySelector('#creator-view .choice-row .choice-text-input')?.click()); await c.waitForTimeout(700);
      await shot('c03-choice-pop'); await closePop(); await c.waitForTimeout(400);
      await c.evaluate(() => document.querySelector('[data-cm-sheet=design]')?.click()); await c.waitForTimeout(700); await shot('c02-choice-design');
      await c.evaluate(() => { const t = [...document.querySelectorAll('button, [role=tab]')].find(b => b.offsetParent && b.textContent.trim() === '枠・背景'); if (t) t.click(); }); await c.waitForTimeout(500); await shot('c04-choice-design-obj');
      await c.goto(APP); await c.waitForTimeout(800);
    } else {
      await c.evaluate(() => { const t = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'デザイン'); if (t) t.click(); }); await c.waitForTimeout(500);
      await c.evaluate(() => { const t = [...document.querySelectorAll('button, [role=tab]')].find(b => b.offsetParent && b.textContent.trim() === '枠・背景'); if (t) t.click(); }); await c.waitForTimeout(500);
      await shot('c02-choice-design');
    }

    // ---------- 並べ替え ----------
    await open('sort');
    await c.evaluate(() => {
      const qt = document.getElementById('question-text'); if (qt) qt.value = '古い順に並べて';
      ['平安', '鎌倉', '室町', '江戸'].forEach((t, i) => { const el = document.querySelectorAll('#creator-form-container .row-input')[i]; if (el) { el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); } });
    });
    await c.evaluate(() => document.getElementById('question-text')?.scrollIntoView({ block: 'start' }));
    await shot('s01-sort', dev === 'sp');
    if (TAG === 'new') { await c.evaluate(() => { const a = document.getElementById('ig-rows'), b = document.getElementById('ig-cols'); if (a && b) { a.value = 2; b.value = 2; b.dispatchEvent(new Event('change', { bubbles: true })); } }); await c.waitForTimeout(600); await c.evaluate(() => document.getElementById('question-text')?.scrollIntoView({ block: 'start' })); await shot('s02-sort-2x2', dev === 'sp'); }
    log.push(`${dev} 並べ替えの配置のボタン: ${await c.evaluate(() => [...document.querySelectorAll('.grid-layout-btn')].filter(e => e.offsetParent).length)}`);
    await ctx.close();
  }
  console.log(log.join('\n'));
  await b.close();
})();
