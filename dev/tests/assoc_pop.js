// 確認用: スマホの作る画面の連想で、入力画面の欄（問題文・ヒント・正解）を押すと、問題の表ごと上に浮き上がって書ける
//   （その場で書くとキーボードで画面がずれた 2026-12-25 持ち主）。完了で入力画面の欄に戻る。一覧のカードを押した時は今まで通り入力画面へ
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const SHOT = process.env.SHOT || '';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const qs = []; for (let i = 0; i < 8; i++) qs.push({ type: 'assoc_oral', q: 'ヒントから連想されるものは？', c: ['兄', '弟', '年上'], correct: ['ドパガキ' + i] });
    const set = { title: '連想', createdAt: Date.now(), config: { mode: 'buzz' }, questions: qs };
    window.__fakeDb.ref('saved_sets/S/k0').set(set);
    window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
    localStorage.setItem('qc_meta_bf1_S', '1');
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
  await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click());
  await p.waitForSelector('#cs-screen .cs-card .cs-card-in', { state: 'visible' }); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[5].click());
  await p.waitForTimeout(1200);
  const out = [];
  out.push('一覧で押す:' + await p.evaluate(() => `${document.getElementById('cs-pop') ? '浮く' : '浮かない'}・${document.querySelector('#creator-view').classList.contains('cm-edit') ? '入力' : '一覧'}`));
  const y0 = await p.evaluate(() => window.scrollY);
  const hint = p.locator('#creator-view .assoc-text-input').nth(1);
  await hint.tap(); await p.waitForTimeout(500);
  out.push('ヒントを押す:' + await p.evaluate(() => { const o = document.getElementById('cs-pop'); return o ? `${o.querySelector('.csp-head b').textContent}・ヒント${o.querySelectorAll('.csp-row').length}・書く所「${document.activeElement.value}」` : 'なし'; }));
  if (SHOT) await p.screenshot({ path: SHOT });
  await p.evaluate(() => {
    const o = document.getElementById('cs-pop');
    o.querySelector('.csp-add').click();
    const rows = o.querySelectorAll('.csp-row textarea');
    rows[3].value = 'ゲーム';
    o.querySelector('.csp-ans input').value = 'ドパガキ';
    rows[1].closest('.csp-row').querySelector('.csp-x').click();
    o.querySelector('.csp-done').click();
  });
  await p.waitForTimeout(500);
  out.push('完了:' + await p.evaluate(() => `${document.getElementById('cs-pop') ? '残る' : '閉じた'}・${[...document.querySelectorAll('#creator-view .assoc-text-input')].map(x => x.value).join('/')}・${document.getElementById('creator-assoc-answer').value}`));
  out.push('位置:' + (await p.evaluate(() => window.scrollY) === y0 ? '同じ' : 'ずれた'));
  await p.locator('#creator-view #creator-assoc-answer').tap(); await p.waitForTimeout(500);
  out.push('正解を押す:' + await p.evaluate(() => document.getElementById('cs-pop') && document.activeElement.closest('.csp-ans') ? '正解の欄' : 'ちがう'));
  await p.evaluate(() => document.getElementById('cs-pop')._close()); await p.waitForTimeout(400);
  await b.close();
  console.log(out.join(' | '));
})();
