// 確認用: 陣取りのめくり方「表→答え／表→問題→答え」（スマホ）— 盤面のすぐ上で切り替え、書いた問題は切り替えても残る（2026-12-19 持ち主の指示）
const path = require('path');
const R=__dirname; const fs=require('fs'); const OUT=path.join(__dirname,'out'); fs.mkdirSync(OUT,{recursive:true});
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const W=390, H=844; const out=[];
  const ctx = await b.newContext(W<768?{ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }:{viewport:{width:W,height:H}});
  await ctx.addInitScript({ path: path.resolve(R,'../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto('file://' + path.resolve(R, '../../index.html')); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' || b.textContent.trim() === '盤面を作る')?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('#pb-style-tabs [data-style="territory"]')?.click()); await p.waitForTimeout(600);
  // 2026-12-29 入口は 1対1／1対多（前は 問題が表／ヒントが表／答えを開ける）。1対1 は A・問題・正解の3つ、1対多は A・正解の2つ。切り替えても書いた問題文は残る
  const seg = () => p.evaluate(() => [...document.querySelectorAll('#pb-form-seg button')].map(b=>b.textContent+(b.classList.contains('on')?'*':'')).join(' '));
  const n = () => p.evaluate(() => [...document.querySelectorAll('#pb-list .pb-row')][0].querySelectorAll('textarea').length);
  out.push(`最初: ${await seg()} 欄 ${await n()}`);
  await p.evaluate(() => { const r=document.querySelector('#pb-list .pb-row.pbg-sel') || document.querySelector('#pb-list .pb-row'); const set=(c,v)=>{const t=r.querySelector(c); t.value=v; t.dispatchEvent(new Event('input',{bubbles:true}));}; set('.pb-label','鮪'); set('.pb-pq','「鮪」の読み方は？'); set('.pb-answer','まぐろ'); });
  await p.waitForTimeout(300);
  out.push(await p.evaluate(() => { const d=App.Creator._readFormDataForPreview(); return `保存 表=${d.panelFront} 問題付き=${d.panelQ}`; }));
  await p.evaluate(() => document.querySelector('#pb-list .pb-row').scrollIntoView({block:'center'})); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/panel-step-seg.png` });
  await p.evaluate(() => document.querySelector('#pb-form-seg [data-f="many"]').click()); await p.waitForTimeout(500);
  out.push(`1対多: ${await seg()} 欄 ${await n()} 開ける=${await p.evaluate(() => App.Creator._readFormDataForPreview().panelSay)}`);
  await p.evaluate(() => document.querySelector('#pb-form-seg [data-f="one"]').click()); await p.waitForTimeout(500);
  out.push('戻して1対1: '+await p.evaluate(() => { const x=App.Creator._readFormDataForPreview().panels[0]; return `${x.label}/${x.pq}/${x.answer}`; }));
  console.log(out.join(' | '));
  await b.close();
})();
