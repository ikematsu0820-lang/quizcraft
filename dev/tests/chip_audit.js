// 作業用（dev・main には入れない）: モニターの「解答中」の札で多答・カードの盤が伸び縮みするか、切り替え中の題名
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'chip'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const rep = [];
(async () => {
  const b = await chromium.launch();
  for (const [W, H] of [[1280, 800], [1920, 1080]]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript({ path: FAKEFB });
    const m = await ctx.newPage();
    m.on('pageerror', e => rep.push(`${W} ERR ${e.message}`));
    await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await m.goto(APP); await m.waitForTimeout(800);
    const tag = `${W}x${H}`;
    const multi = { type: 'multi_oral', q: '東北地方と関東地方の県', c: ['青森', '岩手', '宮城', '秋田', '山形', '福島', '茨城', '栃木', '群馬', '埼玉', '千葉', '東京'], correct: ['青森', '岩手', '宮城', '秋田', '山形', '福島', '茨城', '栃木', '群馬', '埼玉', '千葉', '東京'] };
    const card = { type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '中野区'], correct: [2, 5] };
    const meas = () => m.evaluate(() => {
      const r = (s) => { const n = document.querySelector(s); if (!n || !n.offsetParent) return null; const b = n.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`; };
      const items = [...document.querySelectorAll('#viewer-main-text .choice-item, #viewer-main-text .multi-item, #viewer-main-text [class*="mt-cell"], #viewer-main-text li')];
      const first = items[0] && items[0].getBoundingClientRect(), last = items[items.length - 1] && items[items.length - 1].getBoundingClientRect();
      const chip = document.getElementById('viewer-answerer-chip'); const cs = chip && getComputedStyle(chip);
      return `main ${r('#viewer-main-text')} items ${items.length} first ${first ? Math.round(first.y) + ' h' + Math.round(first.height) : '-'} last ${last ? Math.round(last.y + last.height) : '-'} chip ${r('#viewer-answerer-chip')} chipBorder ${cs ? cs.border : '-'} vc-chip ${document.getElementById('viewer-content').classList.contains('vc-chip')}`;
    });
    for (const [name, q, mode, base] of [['multi', multi, 'buzz', { revealedMulti: { 0: true, 3: true }, multiBy: { 0: 'たろう', 3: 'はなこ' } }], ['card', card, 'buzz', { takenChoices: [0] }]]) {
      await m.evaluate(([q, mode]) => { const d = {}; window.App.Themes.apply(d, 'classic'); q.design = d; const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode }; V.questions = [q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); window.App.Themes.applyToElement(document.getElementById('viewer-main-view'), d); }, [q, mode]);
      await m.evaluate((base) => window.App.Viewer.render(Object.assign({ step: 'answering', qIndex: 0 }, base)), base); await m.waitForTimeout(1200);
      rep.push(`${tag} ${name} 札なし: ${await meas()}`); await m.screenshot({ path: `${OUT}/${tag}-${name}-1-nochip.png` });
      await m.evaluate((base) => window.App.Viewer.render(Object.assign({ step: 'answering', qIndex: 0, currentAnswerer: 'p1', currentAnswererName: 'たろう' }, base)), base); await m.waitForTimeout(1200);
      rep.push(`${tag} ${name} 札あり: ${await meas()}`); await m.screenshot({ path: `${OUT}/${tag}-${name}-2-chip.png` });
      await m.evaluate((base) => window.App.Viewer.render(Object.assign({ step: 'answering', qIndex: 0 }, base)), base); await m.waitForTimeout(1200);
      rep.push(`${tag} ${name} 札が消えた: ${await meas()}`); await m.screenshot({ path: `${OUT}/${tag}-${name}-3-gone.png` });
    }
    // 切り替え中の待機
    await m.evaluate(() => { const V = window.App.Viewer; V.config = { mode: 'buzz' }; V.questions = []; V.render({ step: 'standby', qIndex: 0, switching: true, programTitle: '次のクイズを準備しています' }); });
    await m.waitForTimeout(1200);
    rep.push(`${tag} 切り替え中: ${await m.evaluate(() => (document.getElementById('viewer-main-view') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 200))}`);
    await m.screenshot({ path: `${OUT}/${tag}-switching.png` });
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(`${OUT}/report.txt`, rep.join('\n')); console.log(rep.join('\n'));
})();
