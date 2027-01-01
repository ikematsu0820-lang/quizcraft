// 確認用: モニターの選択肢の画像 — 枠の真ん中に、いつも枠いっぱいに出す（2026-12-19・2027-01-01 持ち主）。fill … 前のセットの大きさの値が残っていても同じ
//   中・いっぱい・正解発表・文字あり。写真は dev/tests/out/choice-img-place-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const svg = (bg, fg, t) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="${bg}"/><text x="160" y="130" font-size="90" text-anchor="middle" fill="${fg}">${t}</text></svg>`);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [name, vw, vh, size, step, txt, skin] of [['normal', 1280, 720, '', 'reveal_q', ''], ['fill', 1280, 720, 'fill', 'reveal_q', ''], ['reveal', 1280, 720, '', 'reveal_correct', ''], ['text', 1280, 720, '', 'reveal_q', 'はま寿司'], ['panel', 1280, 720, 'fill', 'reveal_q', '', 'panel']]) {
    const m = await b.newPage({ viewport: { width: vw, height: vh } });
    await m.addInitScript({ path: FAKEFB });
    m.on('pageerror', e => console.log('ERR', e.message));
    await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await m.goto(APP); await m.waitForTimeout(800);
    const Q = { type: 'choice', q: 'ちいかわコラボは？', c: [txt, txt], cImg: [svg('#1d3b6b', '#fff', 'は'), svg('#fff', '#000', 'くら')], correct: [1], correctIndex: 1, design: Object.assign(size ? { cImgSize: size } : {}, skin ? { cSkin: skin, qSkin: 'telop' } : {}) };
    await m.evaluate(([Q, step]) => {
      const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
      V.config = { mode: 'normal' }; V.questions = [Q]; V.roomId = 'R';
      window.__fakeDb.ref('rooms/R/players').set({ a: { name: '赤井', lastAnswer: 1 } });
      V.render({ step: 'standby', qIndex: 0 }); V.render({ step, qIndex: 0 });
    }, [Q, step]);
    await m.waitForTimeout(1500);
    const r = await m.evaluate(() => [...document.querySelectorAll('.choice-item.has-c-img')].map(el => {
      const a = el.getBoundingClientRect(), i = el.querySelector('.c-img').getBoundingClientRect();
      const mid = Math.abs((i.top + i.bottom) / 2 - (a.top + a.bottom) / 2) <= a.height * 0.08 ? '中央' : 'ずれ';
      // 札（A・B）が画像に隠れていないか — 札の真ん中で一番手前にある物
      const pr = el.querySelector('.choice-prefix'); const pb = pr && pr.getBoundingClientRect();
      const top = pb ? document.elementFromPoint(pb.x + pb.width / 2, pb.y + pb.height / 2) : null;
      const vis = top && pr.contains(top) ? '' : ' 札が隠れる';
      return `${mid} ${Math.round(100 * i.height / a.height)}%${vis}`;
    }).join(','));
    out.push(`${name}: ${r}`);
    await m.screenshot({ path: `${OUT}/choice-img-place-${name}.png` });
    await m.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
