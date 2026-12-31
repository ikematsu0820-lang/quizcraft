// 確認用: 待合室の「タイトル」を外すと、モニターの待合室の画面に題名を出さない（部屋コードはそのまま 2026-12-25 持ち主）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await ctx.addInitScript({path:FAKEFB});await ctx.addInitScript(()=>{window.__qcSkipJoin=false});await ctx.route(/^https:\/\/[^/]*(gstatic|googleapis\.com\/(?!css)|jsdelivr)/,r=>r.abort());const h=await ctx.newPage();h.on('pageerror',e=>console.log('ERR',e.message));await h.goto(APP);await h.waitForTimeout(800);
await h.evaluate(()=>{window.open=()=>null;App.State.currentShowId='S';App.Studio.quickStart({title:'早押しクイズ④芸能テレビ映画編',config:{mode:'buzz'},questions:[{type:'free_oral',q:'Q',correct:['A']}]});});await h.waitForTimeout(2500);
console.log('row:',await h.evaluate(()=>!!document.querySelector('.hl-ttl-chk')));
await h.evaluate(()=>{const c=document.querySelector('.hl-ttl-chk');c.checked=false;c.dispatchEvent(new Event('change'))});await h.waitForTimeout(300);
const code=await h.evaluate(()=>App.State.currentRoomId);console.log('status titleOff:',await h.evaluate(c=>JSON.stringify(window.__fakeDb._get(`rooms/${c}/status`).titleOff),code));

const v=await ctx.newPage();await v.goto('about:blank');
const data=await h.evaluate(c=>JSON.stringify(window.__fakeDb._get(`rooms/${c}`)),code);
await v.addInitScript(([d,c])=>{window.addEventListener('DOMContentLoaded',()=>{window.__fakeDb.ref('rooms/'+c).set(JSON.parse(d))})},[data,code]);
await v.setViewportSize({width:800,height:450});await v.goto(APP+'?vcode='+code+'&embed=1');await v.waitForTimeout(2500);
console.log('board shown:',await v.evaluate(()=>{const e=document.querySelector('.tt-board');return e?getComputedStyle(e).display:'none-el'}), 'room:',await v.evaluate(()=>!!document.querySelector('.tt-room')));

await b.close()})()
