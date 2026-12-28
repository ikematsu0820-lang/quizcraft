// 確認用: 編集画面で別のセットを開いた時、前のセットの問題文が新しい問題の欄に残らない（2026-12-26 2択ビーチフラッグで見つかった・12/28 直し）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { App.State.currentShowId = 'S'; sessionStorage.setItem('qs_show_id', 'S'); });
  const A = { title: 'A', config: { mode: 'normal' }, questions: [{ type: 'choice', q: '年上なのは？', title: '見出しA', c: ['a', 'b'], correct: [0] }, { type: 'choice', q: '正しいのは？', c: ['c', 'd'], correct: [1] }] };
  const B = { title: 'B', config: { mode: 'normal' }, questions: [{ type: 'free_oral', q: '日本一高い山は？', c: ['富士山'] }] };
  const st = () => p.evaluate(() => `欄「${document.getElementById('question-text').value}」見出し「${(document.getElementById('question-title') || {}).value || ''}」未保存=${App.Creator.hasUnsavedWork()}`);
  const out = [];
  // 1. セットAを開いて1問目を編集の欄に出す → 戻る → セットBを開く
  await p.evaluate((A) => App.Creator.loadSet('kA', JSON.parse(JSON.stringify(A))), A); await p.waitForTimeout(600);
  await p.evaluate(() => App.Creator.edit(0)); await p.waitForTimeout(400);
  out.push('A編集中: ' + await st());
  await p.evaluate((B) => App.Creator.loadSet('kB', JSON.parse(JSON.stringify(B))), B); await p.waitForTimeout(600);
  out.push('Bを開く: ' + await st());
  // 2. 新しい問題の欄に書きかけ → 別のセットを開く
  await p.evaluate(() => { document.getElementById('question-text').value = '書きかけ'; });
  await p.evaluate((A) => App.Creator.loadSet('kA', JSON.parse(JSON.stringify(A))), A); await p.waitForTimeout(600);
  out.push('書きかけのあとA: ' + await st());
  console.log(out.join(' | '));
  await b.close();
})();
