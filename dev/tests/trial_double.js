// 確認用: 作る画面の「再生」の下のボタンは、ダブルクリックしても1段だけ進む・ヒントも1つだけ開く（2026-12-25 確かめ直し C12）
//   ゆっくり2回押せば2回効く。http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Trial.bots = false; window.App.Trial.begin({ mode: 'buzz' }, [{ type: 'assoc', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き', '南国'], correct: ['バナナ'] }]); });
  await p.waitForTimeout(3000);
  const W = 'document.querySelector("#trial-ov .tr-f-host").contentWindow';
  const step = () => p.evaluate(`${W}.App.Studio.currentStepId`);
  const opened = () => p.evaluate(`Object.values(${W}.App.Studio.revealedMultiIndices || {}).filter(Boolean).length`);
  const btn = (re) => p.locator('#trial-ov .tr-b').filter({ hasText: re }).first();
  const out = [];
  const s0 = await step();
  await btn(/第1問|開始/).dblclick(); await p.waitForTimeout(1500);
  out.push(`ダブルクリック: ${s0}→${await step()}`);
  await btn(/問題を表示|早押しを出す/).click(); await p.waitForTimeout(700);
  await btn(/問題を表示|早押しを出す/).click({ timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(1200);
  out.push(`ゆっくり: ${await step()}`);
  // 1つ目のヒントは問題を読んだ後に自動では開かない（手動）。ダブルクリックで1つだけ
  const o0 = await opened();
  await btn(/ヒント\d+を開く/).dblclick(); await p.waitForTimeout(1200);
  out.push(`ヒント: ${o0}→${await opened()}`);
  await p.waitForTimeout(500);
  await btn(/ヒント\d+を開く/).click(); await p.waitForTimeout(1000);
  out.push(`もう1回: ${await opened()}`);
  console.log(out.join(' | '));
  await b.close();
})();
