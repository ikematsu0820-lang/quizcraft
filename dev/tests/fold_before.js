const path=require('path'),fs=require('fs');const {chromium}=require('playwright');const ROOT=process.argv[2],OUT=process.argv[3],TAG=process.argv[4];fs.mkdirSync(OUT,{recursive:true});
(async()=>{const b=await chromium.launch();for(const t of ['free','choice','panel_quiz','rank_rl'])for(const[n,w,h]of[['390',390,844],['375',375,667]]){
 const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true});await c.addInitScript({path:path.join(ROOT,'dev/fakefb.js')});const p=await c.newPage();await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/,r=>r.abort());
 await p.goto('file://'+path.join(ROOT,'index.html'));await p.waitForTimeout(800);
 await p.evaluate(()=>{App.State.currentShowId='S';App.Ui.showView(App.Ui.views.selectType)});
 const ok=await p.evaluate(t=>{const e=document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`);if(!e)return [...document.querySelectorAll('#select-type-view .type-select-card')].map(x=>x.dataset.type).join();e.click();return 1},t);if(ok!==1){console.log(t,ok);continue}
 await p.waitForTimeout(500);await p.evaluate(()=>document.querySelector('#ps-overlay .ps-go')?.click());await p.waitForTimeout(700);
 await p.evaluate(()=>App.CreatorMobile.openSheet('rules'));await p.waitForTimeout(700);await p.screenshot({path:`${OUT}/${TAG}-${t}-${n}.png`});
 if(TAG==='後'){await p.evaluate(()=>document.querySelector('#creator-rules-sub-correct > .rp-sec-head').click());await p.waitForTimeout(200);await p.screenshot({path:`${OUT}/${TAG}-点-${t}-${n}.png`});
  await p.evaluate(()=>App.CreatorMobile.openSheet('rules','win'));await p.waitForTimeout(700);await p.screenshot({path:`${OUT}/${TAG}-勝敗から-${t}-${n}.png`});}
 if(TAG==='前'){for(const k of ['look']){await p.evaluate(()=>App.CreatorMobile.openSheet('design','look'));await p.waitForTimeout(900);await p.screenshot({path:`${OUT}/デザイン-${t}-${n}.png`});await p.evaluate(()=>{document.querySelector('#cm-sheet [data-free="on"]')?.click()});await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/デザイン自由-${t}-${n}.png`});}}
 await c.close()}await b.close()})();
