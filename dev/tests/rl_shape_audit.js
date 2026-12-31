// 作業用（dev・main には入れない）: ルーレットの盤の形 — 今（8766 = dev）と案（8765 = この枝）を撮る
const path=require('path'),fs=require('fs'),OUT=path.join(__dirname,'out','shot');fs.mkdirSync(OUT,{recursive:true});
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const NOW='http://127.0.0.1:8766/index.html',NEW='http://127.0.0.1:8765/index.html';
const SZ={390:[390,844,1],375:[375,667,1],1280:[1280,800,0],1920:[1920,1080,0]};
const log=(...a)=>console.log(...a);
(async()=>{const b=await chromium.launch();
const open=async(app,w)=>{const [W,H,m]=SZ[w];const ctx=await b.newContext({viewport:{width:W,height:H},isMobile:!!m,hasTouch:!!m,deviceScaleFactor:m?2:1});
 await ctx.addInitScript({path:path.resolve(__dirname,'../fakefb.js')});await ctx.route(/gstatic\.com\/firebase|jsdelivr|googletagmanager/,r=>r.abort());
 const p=await ctx.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>log('ERR',app===NOW?'now':'new',w,e.message));await p.goto(app,{timeout:30000});await p.waitForTimeout(1200);return p;};
const make=async p=>{await p.evaluate(()=>{App.State.currentShowId='S';App.Ui.showView(App.Ui.views.selectType);document.querySelector('#select-type-view .type-select-card[data-type="rank_rl"]').click();});await p.waitForTimeout(900);
 await p.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.offsetParent&&x.textContent.trim()==='問題作成')?.click());await p.waitForTimeout(700);
 await p.evaluate(()=>{const q=document.getElementById('question-text');q.value='夏の言葉といえば？';q.dispatchEvent(new Event('input',{bubbles:true}));});};
const shot=async(p,n)=>{await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/${n}.png`});};
const shape=p=>p.evaluate(()=>App.Creator._readFormDataForPreview().rlBoard.b.map(x=>`${x.s?'+':''}×${x.x}[${x.r}x${x.c}]${x.w.join('/')}`).join(' ')+' 正解 '+App.Creator._readFormDataForPreview().correct);
const lines=(p,sel)=>p.evaluate(sel=>{const root=[...document.querySelectorAll(sel)].filter(e=>e.offsetParent).pop();if(!root)return 'なし';return [...root.querySelectorAll('.rlb-line')].map(l=>[...new Set([...l.querySelectorAll('.rlb-c')].flatMap(c=>{const r=c.getBoundingClientRect();return[Math.round(r.left*10)/10,Math.round(r.right*10)/10];}))].join(',')).join(' | ');},sel);
const W1=['夏','海','太陽','花火','すいか','かき氷','浴衣','セミ','プール','祭り','風鈴','線香花火','宿題','ひまわり','麦わら帽子'];
const step=async(p,id,d,n=1)=>{for(let i=0;i<n;i++){await p.evaluate(([id,d])=>document.getElementById(id).parentNode.querySelector(`[data-step="${d}"]`).click(),[id,d]);await p.waitForTimeout(120);}};
const jobs=[];const ONLY=(process.env.ONLY||'').split(',').filter(Boolean);const job=(n,f)=>!(ONLY.length&&!ONLY.some(o=>n.startsWith(o)))&&jobs.push(f().catch(e=>log('FAIL',n,e.message.split('\n').slice(0,3).join(' '))));
// ---- 今
for(const w of[390,1280])job('now'+w,async()=>{const p=await open(NOW,w);await make(p);await shot(p,`now-blank-${w}`);
 await p.evaluate(()=>document.querySelector('.rle-face [data-face="h"]').click());
 await p.locator('#rl-board .rle-c').nth(0)[w<768?'tap':'click']();
 for(let i=0;i<3;i++){await p.evaluate(()=>document.querySelector('.rle-cut').click());await p.waitForTimeout(100);log('now cut',i+1,await shape(p));if(w===390)await shot(p,`now-cut${i+1}-390`);}
 await step(p,'rle-c',1,2);await step(p,'rle-n',-1,3);await step(p,'rle-n',1,4);log('now photo',await shape(p));
 await p.evaluate(()=>{const c=document.querySelectorAll('#rl-board .rle-c');c[4].click();c[5].click();});await shot(p,`now-photo-${w}`);log('now lines',w,await lines(p,'#rl-board'));await p.context().close();});
job('now-write',async()=>{const p=await open(NOW,390);await make(p);await p.locator('#rl-board .rle-c').nth(0).tap();await p.waitForTimeout(400);for(const w of W1.slice(0,4)){await p.keyboard.type(w);await p.keyboard.press('Enter');await p.waitForTimeout(60);}await p.evaluate(()=>document.querySelector('#pc-ov [data-face="h"]').click());await p.waitForTimeout(200);await p.locator('#pc-ov [data-k]').nth(0).tap();await shot(p,'now-hit-390');await p.context().close();});
const HOLE={type:'sort',rp:'rl',q:'夏の言葉といえば？',c:[],rlBoard:{b:[{x:2,r:1,c:1,w:['夏']},{x:3,r:1,c:2,w:['海','太陽']},{x:5,r:2,c:4,w:['花火','すいか','かき氷','浴衣','セミ','プール','','']},{x:10,r:1,c:4,w:['線香花火','風鈴','','']}]},correct:'0:0,2:2'};
const REF={type:'sort',rp:'rl',q:'夏の言葉といえば？',c:[],rlBoard:{b:[{x:2,r:1,c:1,w:['夏']},{x:3,r:1,c:2,w:['海','太陽']},{x:5,r:2,c:4,w:W1.slice(3,11)},{x:10,r:1,c:2,w:['線香花火','墓参り']},{x:20,r:1,c:1,w:['クリスマス'],s:1},{x:30,r:1,c:1,w:['宿題'],s:1}]},correct:'0:0,2:2,5:0'};
const PHOTO={type:'sort',rp:'rl',q:'夏の言葉といえば？',c:[],rlBoard:{b:[{x:2,r:1,c:1,w:['夏']},{x:3,r:1,c:1,w:['海'],s:1},{x:5,r:1,c:1,w:['山'],s:1},{x:10,r:1,c:3,w:['花火','祭り','浴衣'],s:1},{x:20,r:1,c:4,w:['セミ','プール','風鈴','宿題']}]},correct:'0:0,3:2'};
const BIG={type:'sort',rp:'rl',q:'夏の言葉といえば？',c:[],rlBoard:{b:[{x:2,r:1,c:1,w:['夏']},{x:3,r:2,c:4,w:['海','ビーチ','サマー','太陽','砂浜','波','島','素肌']},{x:4,r:2,c:8,w:'セミ 渚 花畑 プール 岬 江ノ島 汗 陽射し 花火 サーファー 南風 水着 スイカ 灯台 日焼け 小麦色'.split(' ')},{x:20,r:1,c:4,w:['線香花火','ウォータースライダー','蚊取り線香','墓参り']},{x:30,r:1,c:3,w:['宿題','ラジオ体操','麦わら帽子'],s:1},{x:100,r:1,c:1,w:['クリスマス'],s:1}]},correct:'0:0,2:9,5:0'};
const mon=async(p,q)=>{await p.evaluate(q=>{const V=App.Viewer;App.Ui.showView(App.Ui.views.viewerMain);V.config={mode:'normal',rpStake:'stake'};V.questions=[q];V.roomId='R';window.__fakeDb.ref('rooms/R/players').set({a:{name:'さくら',lastAnswer:'0:0',lastResult:'win',lastGain:2,rpStake:2}});V.render({step:'standby',qIndex:0});V.render({step:'reveal_q',qIndex:0});},q);await p.waitForTimeout(900);};
for(const [t,app] of[['new',NEW]])for(const [n,q] of[['hole',HOLE],['ref',REF],['photo',PHOTO],['big',BIG]])job(`mon-${t}-${n}`,async()=>{
 let p=await open(app,1920);await mon(p,q);await shot(p,`${t}-mon-${n}`);log(t,'mon',n,await lines(p,'.rlb-stage'));await p.context().close();
 for(const w of[390,1280]){p=await open(app,w);await make(p);await p.evaluate(q=>App.Creator.renderForm('sort',q),q);await p.waitForTimeout(700);await p.evaluate(()=>window.scrollTo(0,0));await shot(p,`${t}-make-${n}-${w}`);log(t,'make',n,w,await lines(p,'#rl-board'));await p.context().close();}
 if(n!=='hole'){for(const w of[390,375,1280]){p=await open(app,w);await p.evaluate(q=>{document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));document.getElementById('player-game-view').classList.remove('hidden');document.getElementById('player-quiz-area').classList.remove('hidden');roomConfig={rpStake:'stake'};App.Roulette.renderPlayer(document.getElementById('player-input-container'),q,'R','P');},q);await shot(p,`${t}-play-${n}-${w}`);log(t,'play',n,w,await lines(p,'.rlb-play'));await p.context().close();}}
});
for(const w of[390,1280])job('host'+w,async()=>{const p=await open(NEW,w);await p.evaluate(q=>{window.open=()=>null;App.State.currentShowId='S';App.Studio.quickStart({title:'T',config:{mode:'normal',scoreType:'uniform',rpStake:'stake'},questions:[q]});},HOLE);await p.waitForTimeout(1100);const room=await p.evaluate(()=>App.State.currentRoomId);await p.evaluate(room=>window.__fakeDb.ref(`rooms/${room}/players/x`).set({name:'けんた',isAlive:true,periodScore:4,joinedAt:1}),room);for(let i=0;i<4;i++){if(await p.evaluate(()=>App.Studio.currentStepId)>=2)break;await p.evaluate(()=>document.getElementById('console-btn-phase-main').click());await p.waitForTimeout(400);}await p.evaluate(room=>window.__fakeDb.ref(`rooms/${room}/players/x`).update({lastAnswer:'0:0',rpBet:'rl',rpStake:4,answerTime:1}),room);await shot(p,`new-host-${w}`);await p.context().close();});
// ---- 案
for(const w of[390,375,1280])job('new'+w,async()=>{const p=await open(NEW,w),tap=w<768?'tap':'click';await make(p);await shot(p,`new-blank-${w}`);
 await p.evaluate(()=>window.__y=document.querySelector('#rl-board').getBoundingClientRect().top);
 const X=n=>p.locator('#rl-board .rlb-line').nth(n).locator('.rle-xb').first()[tap]();
 await X(0);await p.waitForTimeout(500);await shot(p,`new-sheet1-${w}`);
 for(const c of[2,4]){await p.locator(`.rle-sheet [data-c="${c}"]`)[tap]();await p.waitForTimeout(100);log('new cols',c,await shape(p));}
 await p.locator('.rle-sheet [data-cut="2"]')[tap]();await p.waitForTimeout(100);log('new cut2',await shape(p));await shot(p,`new-sheetcut-${w}`);
 await p.locator('.rle-sheet [data-cut="3"]')[tap]();await p.waitForTimeout(100);log('new cut3',await shape(p));
 await p.locator('.rle-sheet [data-cut="2"]')[tap]();await p.locator('.rle-sheet [data-cut="3"]')[tap]();await p.waitForTimeout(100);log('new join',await shape(p));
 await p.locator('.rle-sheet [data-cut="2"]')[tap]();await p.locator('.rle-done')[tap]();await p.waitForTimeout(500);await shot(p,`new-cut-${w}`);log('new lines',w,await lines(p,'#rl-board'));
 for(let i=0;i<12;i++){const on=await p.evaluate(()=>{const u=document.querySelector('.rle-undo');if(u.classList.contains('is-off'))return false;u.click();return true;});await p.waitForTimeout(60);if(!on){log('undo',i,await shape(p));break;}}
 if(w<768){await p.locator('#rl-board .rle-c').nth(0).tap();await p.waitForTimeout(500);for(const x of W1){await p.keyboard.type(x);await p.keyboard.press('Enter');await p.waitForTimeout(60);}
  await p.waitForTimeout(700);await shot(p,`new-made-${w}`);await p.locator('#rl-board .rle-c').nth(0).tap();await p.waitForTimeout(500);
  for(const k of[0,5]){if(k)await p.locator('#pc-ov [data-k]').nth(k).tap();await p.waitForTimeout(150);if(k===5)await shot(p,`new-write0-${w}`);await p.locator('#pc-ov .pc-ok').tap();await p.waitForTimeout(150);}
  await shot(p,`new-write-${w}`);await p.setViewportSize({width:SZ[w][0],height:SZ[w][1]-330});await shot(p,`new-writekb-${w}`);await p.setViewportSize({width:SZ[w][0],height:SZ[w][1]});
  await p.locator('#pc-ov [data-h="x"]').nth(1).tap();await p.waitForTimeout(700);await shot(p,`new-x-${w}`);for(const k of['4'])await p.locator(`#np-ov .np-k[data-k="${k}"]`).tap();await p.locator('#np-ov .np-ok').tap();await p.waitForTimeout(400);
  await p.locator('#pc-ov .pc-done').tap();await p.waitForTimeout(500);await X(2);await shot(p,`new-sheet3-${w}`);await p.locator('.rle-done').tap();await p.waitForTimeout(400);
 }else{await p.locator('#rl-board .rle-c').nth(0).click();for(const x of W1){await p.keyboard.type(x);await p.keyboard.press('Enter');}
  for(const k of[0,5]){await p.locator('#rl-board .rle-c').nth(k).hover();await p.locator('#rl-board .rle-ok').nth(k).click();}
  await p.locator('#rl-board .rle-c').nth(4).hover();await shot(p,`new-hover-${w}`);await p.locator('#rl-board .rle-c').nth(4).click();await shot(p,`new-edit-${w}`);await p.mouse.move(5,5);}
 log('new written',w,await shape(p));log('動いた',await p.evaluate(()=>document.querySelector('#rl-board').getBoundingClientRect().top-window.__y));await shot(p,`new-done-${w}`);
 // 開き直し・2問目
 const same=await p.evaluate(()=>{const d=App.Creator._readFormDataForPreview();App.Creator.renderForm('sort',{...d,type:'sort'});const e=App.Creator._readFormDataForPreview();return JSON.stringify([d.rlBoard,d.correct])===JSON.stringify([e.rlBoard,e.correct]);});log('開き直し同じ',same);
 // 言葉のある段の横を減らす
 await p.waitForTimeout(500);await X(2);await p.waitForTimeout(500);await p.locator('.rle-sheet [data-c="2"]')[tap]();await p.waitForTimeout(200);log('言葉のある段の横2',await shape(p));await p.locator('.rle-sheet [data-c="4"]')[tap]();await p.waitForTimeout(200);log('横4',await shape(p));await shot(p,`new-sheetw-${w}`);
 await p.context().close();});
for(const w of[390,1280])job('same'+w,async()=>{const p=await open(NEW,w),tap=w<768?'tap':'click';await make(p);
 for(let i=0;i<4;i++){}
 await p.locator('#rl-board .rlb-line').nth(0).locator('.rle-xb').first()[tap]();await p.waitForTimeout(500);await p.locator('.rle-sheet [data-c="4"]')[tap]();for(const c of[1,2,3]){await p.locator(`.rle-sheet [data-cut="${c}"]`)[tap]();await p.waitForTimeout(80);}
 await shot(p,`same-sheet-${w}`);await p.locator('.rle-done')[tap]();await p.waitForTimeout(400);await step(p,'rle-n',-1,3);await step(p,'rle-n',1,4);log('same',w,await shape(p),await lines(p,'#rl-board'));await shot(p,`same-board-${w}`);
 await p.evaluate(()=>document.querySelector('.rle-undo').click());await p.waitForTimeout(100);log('undo1',await shape(p));await p.context().close();});
// ---- もう1つの案: 盤ぜんぶ同じ縦×横
for(const w of[390,1280])job('alt'+w,async()=>{const p=await open(NEW,w);await make(p);await p.evaluate(()=>{const E=App.RouletteEdit,C=App.Creator,st=E.state(C);const W=['夏','海','太陽','','花火','すいか','かき氷','浴衣','セミ','プール','祭り','風鈴','線香花火','宿題','ひまわり','麦わら帽子'];st.lines=[2,3,5,10].map((x,i)=>({c:4,r:1,p:[{x,n:4}],cells:W.slice(i*4,i*4+4).map((t,k)=>({t,h:i*4+k===0||i*4+k===6}))}));E.changed(C,document.getElementById('rank-bet-pick'));
  const top=document.querySelector('.rle-top'),u=top.querySelector('.rle-undo');top.innerHTML=App.ItemGrid.countHtml('縦','ax',{value:4,max:12})+'<span class="pbg-size-k pbg-size-x">×</span>'+App.ItemGrid.countHtml('横','ay',{value:4,max:10});top.appendChild(u);const s=document.createElement('style');s.textContent='.rle-xb i{display:none!important}.rlb{gap:2px!important}';document.head.appendChild(s);});await shot(p,`alt-same-${w}`);await p.context().close();});
for(const w of[390,1280])job('altw'+w,async()=>{const p=await open(NOW,w);await make(p);await p.evaluate(q=>App.Creator.renderForm('sort',q),{...HOLE,rlBoard:{b:[HOLE.rlBoard.b[0],HOLE.rlBoard.b[1],{x:5,r:2,c:4,w:W1.slice(3,11)},{x:10,r:1,c:4,w:W1.slice(11)}]}});await p.waitForTimeout(600);await p.evaluate(()=>{const b=document.querySelectorAll('.rle-face button');b[0].textContent='書く';b[1].textContent='正解';b[1].click();document.querySelector('.rle-size').style.display='none';});await shot(p,`alt-word-${w}`);await p.context().close();});
await Promise.all(jobs);await b.close();log('done');})();
