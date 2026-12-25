// 確認用: テストでモニター・解答者を見ている間も、帯の上に司会の進行ボタン（司会者の画面のボタンの写し）。押すと司会が進む（2026-12-25 持ち主）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await ctx.addInitScript({path:FAKEFB});await ctx.route(/^https:\/\/[^/]*(gstatic|googleapis\.com\/(?!css)|jsdelivr)/,r=>r.abort());const h=await ctx.newPage();h.on('pageerror',e=>console.log('ERR',e.message));await h.goto(APP);await h.waitForTimeout(800);
await h.evaluate(()=>{window.open=()=>null;App.State.currentShowId='S';App.State.reuseRoomId='TEST-6658';App.State.reuseQuiet=true;App.Studio.quickStart({title:'t',config:{mode:'buzz'},questions:[{type:'free_oral',q:'日本一高い山は？',correct:['富士山']},{type:'free_oral',q:'Q2',correct:['A']}]});App._showTestNavBar('TEST-6658',2);});await h.waitForTimeout(2500);
const st=()=>h.evaluate(()=>{const m=document.querySelector('#test-mainbar .tn-main');const src=document.getElementById('console-btn-phase-main');return `${document.body.classList.contains('tn-main')?'出る':'出ない'} 「${m.classList.contains('hidden')?'':m.textContent}」 元「${src.textContent}」 judge:${!document.querySelector('#test-mainbar .tn-judge').classList.contains('hidden')}`});
const out=[];out.push('司会:'+await st());
await h.click('#test-nav [data-tab=viewer]');await h.waitForTimeout(800);out.push('モニター:'+await st());
await h.click('#test-mainbar .tn-main');await h.waitForTimeout(900);out.push('押した後:'+await st());
await h.click('#test-nav [data-tab=player]');await h.waitForTimeout(1500);out.push('解答者:'+await st());console.log(out.join(' | '));
await b.close()})()
