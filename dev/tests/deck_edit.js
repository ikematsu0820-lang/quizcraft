// フリー（deck_edit.js）の作る画面: 置く・動かす・元に戻す・画像・選択肢・デザイン・保存・開き直し・下書き。SIZE=phone / pc
//   ほかの形式の作る画面に残らないこと、開いただけでは保存を聞かないことも
const path = require('path');
const L = require('./scene_real_lib');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const mob = process.env.SIZE !== 'pc', bad = [], ok = (t, c, x) => { if (!c) bad.push(`${t}${x === undefined ? '' : ` ${x}`}`); };
(async () => {
const b = await chromium.launch(), ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => bad.push(`エラー ${e.stack.slice(0, 300)}`));
await p.goto(APP); await p.waitForTimeout(900);
try {
const Q=()=>p.evaluate(()=>JSON.parse(JSON.stringify(App.Data.createdQuestions)));
await p.evaluate(()=>{App.State.currentShowId='S';App.Ui.showView(App.Ui.views.selectType)});
ok('「新しいセット」に並ばない（形式でなく、問題のデザインの話 2027-01-02 持ち主）',!(await p.locator('.type-select-card[data-type="deck"]').count()));await L.start(p,'deck');await p.waitForTimeout(700);
ok('開いただけでは保存を聞かない',!(await p.evaluate(()=>App.Creator.hasUnsavedWork())));
const tab=v=>p.click(`#deck-ed [data-a=tab][data-v=${v}]`), act=(a,v)=>p.click(`#deck-ed [data-a=${a}]${v!==undefined?`[data-v="${v}"]`:''}`);
const add=async k=>{await act('newslide');await p.waitForTimeout(350);await p.click(`.de-kt [data-k="${k}"]`);await p.waitForTimeout(350)};
const cv=await p.locator('#deck-ed .de-cv').boundingBox();const X=(x,y)=>[cv.x+cv.width*x/1600,cv.y+cv.height*y/900];
const drag=async(a,c)=>{const [x,y]=X(...a),[u,v]=X(...c);await p.mouse.move(x,y);await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(x+(u-x)*i/8,y+(v-y)*i/8);await p.mouse.up();await p.waitForTimeout(60)};
await add(3); // 写真と問題
let q=(await Q())[1];ok('2枚目は早押し',q.type==='free_oral'&&q.points===10);
await drag([800,170],[700,260]);let q2=(await Q())[1];ok('動く',q2.dk.items[0].x!==80||q2.dk.items[0].y!==70,JSON.stringify(q2.dk.items[0]));
await act('undo');q2=(await Q())[1];ok('元に戻す',q2.dk.items[0].x===80&&q2.dk.items[0].y===70);
await act('redo');await act('undo');
await p.fill('#de-t','この山の名前は？\n3文字で');ok('題名',(await Q())[1].q==='この山の名前は？ 3文字で');
// 画像を選ぶ
const png=Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=700;const x=c.getContext('2d');x.fillStyle='#2a7';x.beginPath();x.moveTo(450,50);x.lineTo(850,650);x.lineTo(50,650);x.fill();return c.toDataURL('image/png').split(',')[1]}),'base64');
p.on('filechooser',()=>{});await p.waitForTimeout(150);const fc=p.waitForEvent('filechooser');{const [x,y]=X(800,550);if(mob)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);}
await (await fc).setFiles({name:'a.png',mimeType:'image/png',buffer:png});await p.waitForFunction(()=>App.Data.createdQuestions[1].dk.items[1].src);
q=(await Q())[1];ok('画像が入る・透明のまま',/^data:image\/(webp|png)/.test(q.dk.items[1].src||''),(q.dk.items[1].src||'').slice(0,30));
await tab('on');await act('on','1');await act('fx','pop');ok('順番',(await Q())[1].dk.items[1].on===1);

await add(4);
await p.mouse.click(...X(50,880)).catch(()=>{});await tab('ans');
for(const [i,t] of ['東京','大阪','名古屋','札幌'].entries())await p.fill(`#de-c${i}`,t);
await act('ok','2');await act('pt','10');q=(await Q())[2];ok('選択',q.correctIndex===2&&q.correct[0]===2&&q.points===20&&q.c[3]==='札幌');
await p.click('#deck-ed .de-ch [data-a=delc][data-v="0"]');q=(await Q())[2];ok('1つ消すと札も消えて正解がずれない',q.c.length===3&&q.correctIndex===1&&q.dk.items.filter(i=>i.k==='choice').length===3);
await act('undo');q=(await Q())[2];ok('戻ると4つ',q.c.length===4&&q.correctIndex===2);
await act('kind','buzz');await act('kind','choice');q=(await Q())[2];ok('答え方を替えて戻しても残る',q.c[2]==='名古屋'&&q.correctIndex===2&&q.points===20&&!q.dk.c);

// デザイン
await tab('design');await p.waitForTimeout(300);{const f=p.locator('.de-ds .ds-fold[data-tab="theme"].fold-shut > .fold-head');if(await f.count())await f.click();await p.waitForTimeout(200);} // PCは▾の見出し（最初はたたむ）
await p.click('.de-ds [data-theme-id]:nth-child(3)');await p.waitForTimeout(300);
const th=await p.evaluate(()=>App.Data.currentDesign.themeId);await act('undo');ok('テーマも戻る',(await p.evaluate(()=>App.Data.currentDesign.themeId))==='golden',th);await act('redo');
// 下書き
await p.waitForTimeout(700);const d=await p.evaluate(()=>{const k=App.CreatorDraft.key(),r=JSON.parse(localStorage.getItem(k));return [r&&r.groupType,r&&r.questions.length,r&&r.big]});ok('下書き',d[0]==='deck'&&d[1]===3,JSON.stringify(d));
// 保存
await p.evaluate(()=>{App.Creator.editingTitle='地理クイズ';App.Creator.renderSetTitle()});await act('save');await p.waitForTimeout(900);
ok('保存したら聞かない',!(await p.evaluate(()=>App.Creator.hasUnsavedWork())));
const sv=await p.evaluate(async()=>{const k=App.State.editingSetId;const s=(await db.ref('saved_sets/S/'+k).once('value')).val(),m=(await db.ref('saved_sets_meta/S/'+k).once('value')).val();return {k,t:s.formType,n:s.questions.length,im:(s.images||[]).length,src:s.questions[1].dk.items[1].src,m}});
ok('保存の中身',sv.t==='deck'&&sv.n===3&&sv.im>=1&&/^@img/.test(sv.src)&&sv.m.format==='フリー'&&sv.m.countLabel==='3画面',JSON.stringify(sv).slice(0,300));
// 開き直し
await p.evaluate(async k=>{const s=(await db.ref('saved_sets/S/'+k).once('value')).val();App.Ui.showView(App.Ui.views.selectType);App.Creator.initWithType('choice');App.Ui.showView(App.Ui.views.selectType);App.Creator.loadSet(k,s)},sv.k);await p.waitForTimeout(700);
q=await Q();ok('開き直し',q.length===3&&/^data:/.test(q[1].dk.items[1].src)&&await p.evaluate(()=>App.DeckEdit.on&&!App.Creator.hasUnsavedWork()));
// ほかの形式に残らない
await p.evaluate(()=>{App.Ui.showView(App.Ui.views.selectType);App.Creator.initWithType('choice')});await p.waitForTimeout(500);
ok('ほかの形式は今まで通り',await p.evaluate(()=>!App.DeckEdit.on&&!document.getElementById('creator-view').classList.contains('deck-on')&&!!document.getElementById('question-text').offsetParent));
// 大きい下書き
const big=await p.evaluate(async()=>{App.Ui.showView(App.Ui.views.selectType);App.Creator.initWithType('deck');const q=App.Data.createdQuestions;for(let i=0;i<8;i++){const s=App.DeckEdit.KATA[3][1]();s.dk.items[1].src='data:image/jpeg;base64,'+String.fromCharCode(65+i).repeat(1200000);q.push(s)}App.DeckEdit.rev++;App.CreatorDraft.saveNow();for(let i=0;i<80&&!(App.CreatorDraft.read()||{}).big;i++)await new Promise(r=>setTimeout(r,100));const d=App.CreatorDraft.read();App.Ui.showView(App.Ui.views.selectType);App.Creator.initWithType('deck');await new Promise(r=>setTimeout(r,300));const bar=document.getElementById('cm-draft-banner');return [d.big,d.count,!bar.classList.contains('hidden'),bar.textContent.trim().slice(0,40)]});
ok('写真の多い下書き',big[0]&&big[1]===9&&big[2],JSON.stringify(big));
await p.click('#cm-draft-banner [data-draft=restore]');await p.waitForTimeout(600);q=await Q();ok('復元',q.length===9&&q[8].dk.items[1].src.length>1e6&&await p.evaluate(()=>App.Creator.hasUnsavedWork()));
} catch (e) { bad.push(`止まった ${String(e).slice(0, 400)}`); }
await b.close();
bad.forEach(x => console.log('NG', x));
console.log(bad.length ? `deck edit NG ${bad.length}` : `deck edit ${mob ? 'phone' : 'pc'} ok`);
process.exit(bad.length ? 1 : 0);
})();
