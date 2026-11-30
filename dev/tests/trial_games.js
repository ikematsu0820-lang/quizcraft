// 確認用: ゲームのお試しが最後まで進むか（数字予想・パネルクイズの指名）。http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const CASES = {
  choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '日本一大きい湖は？', c: ['琵琶湖', '霞ヶ浦', '浜名湖', '宍道湖'], correct: [0], correctIndex: 0 }] },
  numgame: { conf: { mode: 'turn' }, qs: [{ type: 'numgame', q: '山の高さ', ngRule: 'blackjack', target: 6000, unit: 'm', items: [{ name: '富士山', value: 3776 }, { name: '槍ヶ岳', value: 3180 }, { name: '御嶽山', value: 3067 }, { name: '高尾山', value: 599 }, { name: '筑波山', value: 877 }, { name: '大山', value: 1729 }] }] },
  panel: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panelStyle: 'board', panel: true, q: 'パネルクイズ', panels: [{ label: '文学', pts: 10, pq: '吾輩は猫であるの作者は？', answer: '夏目漱石' }, { label: '文学', pts: 20, pq: '雪国の作者は？', answer: '川端康成' }, { label: '社会', pts: 10, pq: '日本の首都は？', answer: '東京' }, { label: '社会', pts: 20, pq: '一番大きい湖は？', answer: '琵琶湖' }], c: ['夏目漱石', '川端康成', '東京', '琵琶湖'], correct: ['夏目漱石', '川端康成', '東京', '琵琶湖'] }] },
  pnom: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', panel: true, q: '果物の名前', panels: [{ label: '赤', pts: 10, answer: 'りんご' }, { label: '黄', pts: 20, answer: 'バナナ' }, { label: '紫', pts: 30, answer: 'ぶどう' }], c: ['りんご', 'バナナ', 'ぶどう'], correct: ['りんご', 'バナナ', 'ぶどう'] }] },
};
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const kind of (process.env.KINDS || 'numgame,panel').split(',')) {
    const cs = CASES[kind];
    const ctx = await b.newContext({ viewport: { width: Number(process.env.W || 1280), height: Number(process.env.H || 900) } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, cs);
    await p.waitForTimeout(3000);
    const bar = () => p.evaluate(() => (document.querySelector('#trial-ov .tr-hint')?.textContent || '') + ' | ' + [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent).join(' / '));
    const st = () => p.evaluate(() => { const s = window.__trialStore; const id = Object.keys(s.root.rooms)[0]; const r = s.root.rooms[id]; return JSON.stringify({ step: r.status.step, ans: r.status.currentAnswererName || null, ng: r.status.ng ? { turn: r.status.ng.turn, totals: r.status.ng.totals, fin: r.status.ng.finished } : null, pb: r.status.pb ? { sel: r.status.pb.sel, fin: r.status.pb.finished } : null }); });
    for (let i = 0; i < 14; i++) {
      const t = await bar();
      console.log(kind, i, t, '|', await st(), '|', await p.evaluate(() => { const s = window.__trialStore; const id = Object.keys(s.root.rooms)[0]; return Object.values(s.root.rooms[id].players || {}).map(x => x.name + ':' + (x.periodScore || 0)).join(' '); }));
      if (/もう一度/.test(t)) break;
      // 押す物を選ぶ: 指名があれば「あなた」、数字予想であなたの番ならスマホで選ぶ、ほかは最初のボタン
      const did = await p.evaluate(() => {
        const bs = [...document.querySelectorAll('#trial-ov .tr-b')];
        const nom = bs.find(x => /あなた を指名/.test(x.textContent));
        if (nom) { nom.click(); return 'nominate'; }
        // パネルを選んだあとの判定は〇（正解）を押す — パネルが裏返って点が入るか見る
        const okb = bs.find(x => /〇 正解/.test(x.textContent));
        if (okb && window.__lastPick === 'panel') { window.__lastPick = ''; okb.click(); return 'ok'; }
        return '';
      });
      if (!did) {
        const pf = p.frames().find(f => /autoName/.test(f.url()));
        const picked = pf ? await pf.evaluate(() => { const c = [...document.querySelectorAll('#player-numgame [data-ng-idx], #player-numgame button')].find(x => !x.disabled && x.offsetParent); if (c) { c.click(); return true; } const pc = [...document.querySelectorAll('#player-panelboard .pbp-panel')].find(x => x.offsetParent && !x.disabled && !x.classList.contains('sel')); if (pc) { pc.click(); return 'panel'; } return false; }).catch(() => false) : false;
        if (picked === 'panel') await p.evaluate(() => { window.__lastPick = 'panel'; });
        if (!picked) await p.evaluate(() => document.querySelectorAll('#trial-ov .tr-b')[0]?.click());
      }
      await p.waitForTimeout(2600);
    }
    await p.screenshot({ path: `${OUT}/trial-${kind}.png` });
    const pf2 = p.frames().find(f => /autoName/.test(f.url()));
    if (pf2) { const el = await p.$('#trial-ov .tr-f-pl'); if (el) await el.screenshot({ path: `${OUT}/trial-${kind}-player.png` }); }
    await ctx.close();
  }
  await b.close();
})();
