// 確認用: 1対多の答え方「手書き」と「時間内は何個でも」（2026-12-29 持ち主「回答形式を広げて、マージ」— 一覧の多答をマス目にまとめた）
//   作る: 前の手書きの多答を開くと 1対多・答え方=手書き（保存は multi_written＋panel）
//   手書き: 自分の番の解答者に書く板と送信。送ると司会の盤の上に書いた答え。司会がマスを押すと〇でマスが開き、書いた答えは消えて次の人へ
//   何個でも（指名）: 〇・✕の後も同じ人のまま。時間が来たら減点なしで交代
//   http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const A = ['赤', '緑', '青', '黄'];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  // 作る画面
  {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => { App.State.currentShowId = 'S'; App.Creator.initWithType('multi_group'); App.Creator.renderForm('multi_written', { type: 'multi_written', q: '色', c: ['赤', '緑'], correct: ['赤', '緑'] }); });
    await c.waitForTimeout(700);
    const form = () => c.evaluate(() => document.querySelector('.fp-now')?.textContent || 'なし');
    // 解答形式はルールの「解答」（2026-12-31 — 前は書く画面の切り替え）
    const rule = async () => { await c.evaluate(() => App.CreatorMobile.openSheet('rules')); await c.waitForTimeout(600); return c.evaluate(() => [...document.querySelectorAll('[data-rp="pbWrite"]')].map(x => x.textContent.trim() + (x.classList.contains('on') ? '*' : '')).join(' ') || 'なし'); };
    out.push(`作る: 形=${await form()} 答え方=${await rule()} 保存=${await c.evaluate(() => { const d = App.Creator._readFormDataForPreview(); return `${d.type}/${d.panel ? 'パネル' : '一覧'}`; })}`);
    await c.evaluate(() => document.querySelector('[data-rp="pbWrite"][data-val="oral"]').click()); await c.waitForTimeout(300);
    out.push(`口頭に: ${await c.evaluate(() => App.Creator._readFormDataForPreview().type)}`);
    await ctx.close();
  }
  for (const [name, conf] of [['write', { mode: 'turn' }], ['keep', { mode: 'nominate', multiKeep: true, answerSec: 30 }]]) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.addInitScript(() => { if (window !== window.parent) { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const h = await ctx.newPage(); h.on('pageerror', e => console.log('ERR', e.message));
    await h.goto(APP); await h.waitForTimeout(800);
    const q = name === 'write' ? { type: 'multi_written', q: '色の名前', c: A, correct: A } : { type: 'multi_oral', q: '色の名前', c: A, correct: A };
    await h.evaluate(([conf, q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.State.reuseRoomId = 'TEST-1'; App.State.reuseQuiet = true; App.Studio.quickStart({ title: 'テスト', config: conf, questions: [q] }); App._showTestNavBar('TEST-1', 2); }, [conf, q]);
    await h.waitForTimeout(1500);
    const tab = async (t) => { await h.click(`#test-nav [data-tab="${t}"]`); await h.waitForTimeout(900); };
    const sub = async (i) => { await h.click(`#test-subnav [data-p="${i}"]`); await h.waitForTimeout(900); };
    await tab('player'); await sub(0); await sub(1); await h.waitForTimeout(1200);
    const pf = (i) => h.frames().filter(f => /autoName/.test(f.url()))[i];
    await tab('host');
    for (let i = 0; i < 8 && !(await h.evaluate(() => !!App.Studio._pb)); i++) {
      await h.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled); if (ok) ok.click(); document.getElementById('console-btn-phase-main')?.click(); });
      await h.waitForTimeout(700);
    }
    const who = () => h.evaluate(() => App.Studio.pbAnswerer() || '-');
    if (name === 'keep') { await h.evaluate(() => document.querySelector('[data-pb-nom]')?.click()); await h.waitForTimeout(700); }
    const first = await who();
    if (name === 'write') {
      await tab('player');
      let me = 0; for (const i of [0, 1]) { if (await pf(i).evaluate(() => { const w = document.getElementById('pbp-write'); return !!w && !w.hidden; })) { me = i; break; } }
      await sub(me);
      const pads = await Promise.all([0, 1].map(i => pf(i).evaluate(() => { const w = document.getElementById('pbp-write'); return !!w && !w.hidden; })));
      const cv = await pf(me).$('#pbp-write .hw-canvas');
      const bb = cv && await cv.boundingBox();
      if (bb) { await h.mouse.move(bb.x + 30, bb.y + 30); await h.mouse.down(); await h.mouse.move(bb.x + 140, bb.y + 90, { steps: 6 }); await h.mouse.up(); }
      await pf(me).evaluate(() => document.querySelector('#pbp-write .pbp-send')?.click());
      await h.waitForTimeout(1200);
      await h.screenshot({ path: `${OUT}/panel-write-player.png` });
      await tab('host'); await h.waitForTimeout(600);
      await h.screenshot({ path: `${OUT}/panel-write-host.png` });
      const ink = await h.evaluate(() => !!document.querySelector('#panel-console .pbc-ink img'));
      await h.evaluate(() => document.querySelector('#panel-console [data-pb-idx="0"]').click()); await h.waitForTimeout(900);
      const r = await h.evaluate(() => (App.Studio._pb.status[0] || {}).r || '-');
      const ink2 = await h.evaluate(() => !!document.querySelector('#panel-console .pbc-ink img'));
      out.push(`手書き: 板=${pads.filter(Boolean).length}人 書いた答え=${ink ? 'あり' : 'なし'} マス=${r} 判定後の答え=${ink2 ? 'あり' : 'なし'} 次=${(await who()) !== first ? '別の人' : '同じ'}`);
    } else {
      await h.evaluate(() => document.querySelector('#panel-console [data-pb-idx="0"]').click()); await h.waitForTimeout(700);
      const a1 = await who();
      await h.evaluate(() => document.getElementById('pb-ng').click()); await h.waitForTimeout(700);
      const a2 = await who();
      await h.evaluate((pid) => App.Studio.pbKeepTimeUp(pid), first); await h.waitForTimeout(700);
      const a3 = await who();
      out.push(`何個でも: 〇の後=${a1 === first ? '同じ' : '交代'} ✕の後=${a2 === first ? '同じ' : '交代'} 時間=${a3 === '-' ? '交代' : '同じ'} 開いた=${await h.evaluate(() => Object.values(App.Studio._pb.status).filter(x => x.r === 'ok').length)}`);
    }
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
