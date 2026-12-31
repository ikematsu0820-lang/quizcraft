// 確認用: パネルの「答えで開く」— 作る画面で選ぶ・司会者が言った答えのマスを押すと正解して開く・盤に無ければ✕・解答者はマスを押せない（2026-12-22 持ち主の希望）
//   http で開く（python3 -m http.server 8765）。写真は dev/tests/out/panel-say-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.addInitScript(() => { if (window !== window.parent) { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const out = [];
  // 作る画面
  const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); }); await c.waitForTimeout(800); await FP.pick(c, 'one');
  await c.evaluate(() => [...document.querySelectorAll('button')].find(b => ['問題作成', '盤面を作る'].includes(b.textContent.trim()))?.click()); await c.waitForTimeout(600);
  // 2026-12-29 入口は 1対1／1対多（答えを開ける＝1対多）
  const seg = async (q) => { await FP.swap(c, q); };
  await seg('many');
  await c.evaluate(() => { document.getElementById('question-text').value = '首都を答えて'; const r = document.querySelector('#pb-list .pb-row'); const t = r.querySelector('.pb-answer'); t.value = '東京'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await c.evaluate(() => document.querySelector('.fp-now').scrollIntoView({ block: 'center' })); await c.waitForTimeout(300);
  await c.screenshot({ path: `${OUT}/panel-say-make.png` });
  const mk = await c.evaluate(() => { const q = App.Creator._readFormDataForPreview(); const n = (k) => document.getElementById('pbg-' + k).value, s = { rows: n('rows'), cols: n('cols') }; return `${document.querySelector('.fp-now').textContent} 保存=${q.panelSay} はさみ=${App.Data.currentConfig.panelFlip ? 'あり' : 'なし'} 盤=${s.rows}x${s.cols}`; });
  await seg('one');
  out.push(`作る: ${mk} 戻す=${await c.evaluate(() => (App.Data.currentConfig.panelFlip ? 'あり' : 'なし'))}`);
  await c.close();
  // 遊ぶ
  const h = await ctx.newPage(); h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const A = ['札幌', '仙台', '名古屋', '東京', '大阪', '福岡'];
  const Q = { type: 'multi_oral', q: '新幹線が停まる大きな街は？', c: A, correct: A, panel: true, panelSay: true, panels: A.map((a, i) => ({ label: i === 2 ? '西' : '', answer: a, pts: '' })), design: { gridRows: 2, gridCols: 3 } };
  await h.evaluate(([Q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.State.reuseRoomId = 'TEST-1'; App.State.reuseQuiet = true; App.Studio.quickStart({ title: 'T', config: { mode: 'turn', panelScore: 'count', panelOpen: 'done' }, questions: [Q] }); App._showTestNavBar('TEST-1', 2); }, [Q]);
  await h.waitForTimeout(1200);
  const tab = async (t) => { await h.click(`#test-nav [data-tab="${t}"]`); await h.waitForTimeout(1100); };
  await tab('player'); await h.click('#test-subnav [data-p="1"]'); await h.waitForTimeout(1500);
  await tab('viewer'); await tab('host');
  for (let i = 0; i < 8; i++) {
    if (await h.evaluate(() => !!App.Studio._pb)) break;
    await h.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled); if (ok) ok.click(); document.getElementById('console-btn-phase-main').click(); });
    await h.waitForTimeout(700);
  }
  const mon = () => h.frames().find(f => /vcode=/.test(f.url())), pl = () => h.frames().filter(f => /autoName/.test(f.url()));
  const cells = () => mon().evaluate(() => [...document.querySelectorAll('.pbv-panel')].map(e => e.innerText.replace(/\s+/g, '')));
  const pts = () => h.evaluate(() => Object.values(window.__fakeDb._get('rooms/TEST-1/players')).reduce((a, p) => a + (p.periodScore || 0), 0));
  await h.waitForTimeout(600);
  out.push(`伏せ ${(await cells()).slice(0, 3).join(',')}`);
  out.push(`司会 ✕だけ=${await h.evaluate(() => [...document.querySelectorAll('#hc-judge .hc-judge-btns button')].filter(x => x.offsetParent).map(x => x.textContent.trim()).join('') === '✕')}`);
  await h.screenshot({ path: `${OUT}/panel-say-host.png` });
  await h.click('.pbc-tile[data-pb-idx="3"]'); await h.waitForTimeout(900);
  out.push(`〇 ${(await cells())[3].replace(/テスト\d/, '')} 枚=${await pts()}`);
  await h.waitForTimeout(500); await h.evaluate(() => document.querySelector('#hc-judge .hc-judge-ng').click()); await h.waitForTimeout(500);
  const miss = await mon().evaluate(() => !!document.querySelector('.pbv-miss'));
  await tab('viewer'); await h.screenshot({ path: `${OUT}/panel-say-mon.png` });
  out.push(`✕ 印=${miss ? 'あり' : 'なし'} 点=${await pts() - 1}`);
  await tab('player'); await h.screenshot({ path: `${OUT}/panel-say-player.png` });
  const f = pl().slice(0, 2); let can = 0, leak = false;
  for (const x of f) { const r = await x.evaluate(() => [document.querySelectorAll('.pbp-panel:not([disabled])').length, document.getElementById('player-panelboard').innerText]); can += r[0]; if (/札幌|大阪/.test(r[1])) leak = true; }
  out.push(`解答者 押せる=${can} 答え漏れ=${leak ? 'あり' : 'なし'}`);
  await tab('host');
  await h.click('.pbc-tile[data-pb-idx="0"]'); await h.waitForTimeout(700);
  await h.evaluate(() => App.HostConsole.back()); await h.waitForTimeout(900);
  out.push(`1つ戻る=${(await cells())[0] === '' ? '伏せ' : (await cells())[0]} 残り=${(await cells())[3] ? '東京' : 'なし'} 枚=${await pts()}`);
  for (const i of [0, 1, 2, 4, 5]) { await h.evaluate((i) => App.Studio.pbSelect(i), i); await h.waitForTimeout(400); }
  out.push(`全部 ${await h.evaluate(() => (document.querySelector('.pbc-who') || {}).textContent)}`);
  console.log(out.join(' | '));
  await b.close();
})();
