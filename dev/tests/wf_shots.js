// 手元用: 前（8766）と後（8765）の写真。スマホは選んだ直後から0.45秒まで、‹ の後。PCは選んだ後だけ
const path=require('path'),fs=require('fs');const OUT=path.join(__dirname,'out','shots');fs.mkdirSync(OUT,{recursive:true});
const {chromium}=require(process.env.PLAYWRIGHT);
(async()=>{const b=await chromium.launch();
const jobs=[];for(const [n,port] of [['before',8766],['after',8765]])for(const mob of [true,false])for(const t of ['free','assoc_group','choice','sort','num_group','panel_quiz','panel_genre','panel_many','card_game','card_sum','rank_pick','rank_rl','rank_hb','slideshow','slide_flow','slide_two'])jobs.push([n,port,mob,t]);
await Promise.all([0,1,2,3].map(async()=>{for(let j;(j=jobs.shift());){const [n,port,mob,t]=j;if(!mob&&!['free','choice','panel_genre'].includes(t))continue;
const ctx=await b.newContext(mob?{viewport:{width:393,height:793},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}});
await ctx.addInitScript({path:path.resolve(__dirname,'../fakefb.js')});await ctx.addInitScript(()=>{window.__qcShowRuleScreen=false;
 if(location.search.includes('draft'))localStorage.setItem('qs_draft_S',JSON.stringify({v:1,savedAt:Date.now(),title:'',setId:null,groupType:'choice',currentType:'choice_single',questions:[{type:'choice_single',q:'a',c:['あ','い'],correct:[0]}],images:[],design:{},config:{}}));});
await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|googletagmanager/,r=>r.abort());
const p=await ctx.newPage();p.on('pageerror',e=>console.log('ERR',t,e.message));
await p.goto(`http://127.0.0.1:${port}/index.html`);await p.waitForTimeout(900);
await p.evaluate(()=>{App.State.currentShowId='S';App.Ui.showView('select-type-view');});await p.waitForTimeout(500);
await p.evaluate(t=>document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(),t);
await p.waitForTimeout(900);const nm=`${n}-${mob?'sp':'pc'}-${t}`;await p.screenshot({path:`${OUT}/${nm}-1.png`});
if(mob&&n==='after'){await p.evaluate(()=>[...document.querySelectorAll('.cs-eback, #cm-back-btn')].find(b=>b.getClientRects().length).click());await p.waitForTimeout(600);await p.screenshot({path:`${OUT}/${nm}-2.png`});}
await ctx.close();}}));
// 下書きがある時（択一）
for(const [n,port] of [['before',8766],['after',8765]]){const ctx=await b.newContext({viewport:{width:393,height:793},deviceScaleFactor:2,isMobile:true,hasTouch:true});await ctx.addInitScript({path:path.resolve(__dirname,'../fakefb.js')});
await ctx.addInitScript(()=>{window.__qcShowRuleScreen=false;localStorage.setItem('qs_draft_S',JSON.stringify({v:1,savedAt:Date.now(),title:'',setId:null,groupType:'choice',currentType:'choice_single',questions:[{type:'choice_single',q:'a',c:['あ','い'],correct:[0]}],images:[],design:{},config:{}}));});
await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|googletagmanager/,r=>r.abort());const p=await ctx.newPage();await p.goto(`http://127.0.0.1:${port}/index.html`);await p.waitForTimeout(900);
await p.evaluate(()=>{App.State.currentShowId='S';App.Ui.showView('select-type-view');});await p.waitForTimeout(500);await p.evaluate(()=>document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click());await p.waitForTimeout(900);
await p.screenshot({path:`${OUT}/${n}-draft-1.png`});await p.evaluate(()=>{const x=[...document.querySelectorAll('.cs-new')].find(b=>b.getClientRects().length);x&&x.click();});await p.waitForTimeout(700);await p.screenshot({path:`${OUT}/${n}-draft-2.png`});await ctx.close();}
await b.close();})();
