// 確認用。node dev/tests/sound_per_set.js で動かし、写真は dev/tests/out/ に出る
// 2026-12-29 持ち主「サウンドはクイズセットごとに決めたい」:
//   ・メニューのサウンド編集は追加した音の一覧だけ（場面の行は出さない）
//   ・新しいセットは最初からある音で始まる（前のアプリ全体の標準は使わない）
//   ・前のセットは、前のサウンド編集の音（sound_library/standard）を写して引き継ぐ（鳴る音は同じ）
//   ・選ぶシートに「標準」は出さない。今鳴る音に印、選ぶとそのセットだけ変わる
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log(name, ok ? 'ok' : 'NG', extra === undefined ? '' : extra); };

async function open(b, w, h) {
  const mobile = w < 768;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  // 前のアプリ全体の標準（12/29 より前にサウンド編集で選んだ音）
  await p.evaluate(() => Promise.all([
    window.db.ref('sound_library/standard/seBuzz').set({ v: '@b:bell', name: '' }),
    window.db.ref('sound_library/standard/seCorrect').set({ v: '@b:buzzer', name: '' }),
    window.db.ref('sound_library/standard/seTick').set({ v: '@b:chime', name: '' }),
    window.db.ref('sound_library/shelf/a1').set({ name: '拍手', data: 'data:audio/mpeg;base64,AAAA', at: 2 }),
    window.db.ref('sound_library/shelf/a2').set({ name: 'ドラ', data: 'data:audio/mpeg;base64,BBBB', at: 1 }),
  ]));
  await p.waitForFunction(() => window.App.Sound.stdReady && window.App.Sound.std.seBuzz, null, { timeout: 5000 }).catch(() => {});
  return p;
}
async function newSet(p) {
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
}

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});

  // ---- 決め方（App.Sound）----
  let p = await open(b, 390, 844);
  const logic = await p.evaluate(() => {
    const S = window.App.Sound;
    const old = {}; // 前のセット（音を何も選んでいない）
    const before = ['seBuzz', 'seCorrect', 'seWrong', 'seQNum'].map(k => S.resolve(old, k).v).join(',');
    const copied = S.own(old);
    const after = ['seBuzz', 'seCorrect', 'seWrong', 'seQNum'].map(k => S.resolve(old, k).v).join(',');
    const own = { sndOwn: 1 }; // 新しいセット
    const fresh = ['seBuzz', 'seCorrect', 'seWrong', 'seQNum', 'seTick'].map(k => S.resolve(own, k).v).join(',');
    const tickOld = {}; S.own(tickOld); // 残りわずかのスイッチがオフのセットは、写しても鳴らない
    const tickOn = { timerTickSound: true }; S.own(tickOn);
    return { before, after, copied, sndOwn: old.sndOwn, seBuzz: old.seBuzz, fresh, tickOff: S.resolve(tickOld, 'seTick').v + '/' + (tickOld.seTick || ''), tickOn: S.resolve(tickOn, 'seTick').v, again: S.own(old) };
  });
  check('old set sounds kept', logic.before === logic.after && logic.before === '@b:bell,@b:buzzer,@b:buzzer,@b:jaran', logic.before + ' -> ' + logic.after);
  check('old set copied', logic.copied === true && logic.sndOwn === 1 && logic.seBuzz === '@b:bell' && logic.again === false);
  check('new set builtin', logic.fresh === '@b:chime,@b:bell,@b:buzzer,@b:jaran,@none', logic.fresh);
  check('timer off stays off', logic.tickOff === '@none/', logic.tickOff);
  check('timer on copied', logic.tickOn === '@b:chime', logic.tickOn);

  // ---- メニューのサウンド編集: 追加した音の一覧だけ ----
  await p.evaluate(() => document.getElementById('menu-btn-sound-library').click()); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/sps-menu-390.png' });
  const menu = await p.evaluate(() => {
    const box = document.getElementById('sound-library-body');
    return { scenes: box.querySelectorAll('[data-scene]').length, tabs: box.querySelectorAll('.snd-tab').length, pool: [...box.querySelectorAll('.snd-pool-name')].map(e => e.textContent).join('/'), add: !!box.querySelector('.snd-add') };
  });
  check('menu is pool only', menu.scenes === 0 && menu.tabs === 0 && menu.pool === '拍手/ドラ' && menu.add, JSON.stringify(menu));

  // ---- 新しいセット（スマホ）: 最初からある音で始まる。前の標準（早押しは電気ベル）は使わない ----
  await newSet(p);
  const d0 = await p.evaluate(() => ({ own: window.App.Data.currentDesign.sndOwn, buzz: window.App.Sound.resolve(window.App.Data.currentDesign, 'seBuzz').v, tick: window.App.Sound.resolve(window.App.Data.currentDesign, 'seTick').v, up: window.App.Sound.resolve(window.App.Data.currentDesign, 'seTimeUp').v }));
  check('new set own', d0.own === 1 && d0.buzz === '@b:chime' && d0.tick === '@b:kachi' && d0.up === '@b:longbuzz', JSON.stringify(d0));
  await p.evaluate(() => window.App.CreatorMobile.openSheet('menu')); await p.waitForTimeout(300);
  const fxRow = await p.evaluate(() => document.querySelector('#cm-sheet-menu [data-set-key="fx"]')?.textContent.replace(/\s+/g, ' ').trim());
  check('summary row', /最初からある音/.test(fxRow || ''), fxRow);
  await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'fx')); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/sps-set-390.png' });
  const head0 = await p.evaluate(() => document.querySelector('.snd-set-head')?.textContent.trim());
  check('panel head start', head0 === '最初からある音', head0);
  await p.evaluate(() => document.querySelector('[data-snd-rows] [data-scene="seBuzz"]').click()); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/sps-sheet-390.png' });
  const sheet = await p.evaluate(() => ({
    names: [...document.querySelectorAll('#snd-sheet .snd-opt-name')].map(e => e.textContent.trim()),
    on: document.querySelector('#snd-sheet .snd-opt.on .snd-opt-name')?.textContent.trim(),
  }));
  check('sheet no standard', !sheet.names.some(n => n.startsWith('標準')) && sheet.names.includes('拍手'), sheet.names.join('/'));
  check('sheet marks current', sheet.on === 'ピン・ポーン', sheet.on);
  await p.evaluate(() => { const o = [...document.querySelectorAll('#snd-sheet .snd-opt')].find(x => x.textContent.includes('電気ブザー')); o.querySelector('[data-pick]').click(); });
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/sps-set-changed-390.png' });
  const d1 = await p.evaluate(() => ({ buzz: window.App.Data.currentDesign.seBuzz, head: document.querySelector('.snd-set-head span')?.textContent.trim(), gold: document.querySelectorAll('[data-snd-rows] .snd-name.is-set').length }));
  check('changed one', d1.buzz === '@b:buzzer' && d1.head === '変えた所 1' && d1.gold === 1, JSON.stringify(d1));
  await p.evaluate(() => document.querySelector('[data-snd-reset]').click()); await p.waitForTimeout(300);
  const d2 = await p.evaluate(() => ({ buzz: window.App.Data.currentDesign.seBuzz, own: window.App.Data.currentDesign.sndOwn, head: document.querySelector('.snd-set-head')?.textContent.trim() }));
  check('reset to builtin', d2.buzz === '' && d2.own === 1 && d2.head === '最初からある音', JSON.stringify(d2));
  await p.evaluate(() => window.App.CreatorMobile.closeSheet && window.App.CreatorMobile.closeSheet());

  // ---- 前のセットを開く: 前のサウンド編集の音を写す ----
  const loaded = await p.evaluate(() => {
    window.App.Creator.loadSet('oldset', { title: '前のセット', config: {}, questions: [{ type: 'free_oral', q: '問題', correct: ['答え'], design: { seQNum: '@none' } }] });
    const d = window.App.Data.currentDesign;
    return { own: d.sndOwn, buzz: d.seBuzz, correct: d.seCorrect, qnum: d.seQNum, wrong: window.App.Sound.resolve(d, 'seWrong').v };
  });
  check('old set loaded', loaded.own === 1 && loaded.buzz === '@b:bell' && loaded.correct === '@b:buzzer' && loaded.qnum === '@none' && loaded.wrong === '@b:buzzer', JSON.stringify(loaded));
  await p.context().close();

  // ---- PC: セットのサウンドの欄 ----
  p = await open(b, 1280, 800);
  await newSet(p);
  const pc = await p.evaluate(async () => {
    window.App.Design._tabsMode = null;
    window.App.Design._activeDesignTab = 'theme'; // PCは開閉の見出し。サウンドを押して開く
    window.App.Design._dsCollapsed = false;
    if (window.App.Creator.activeInlinePanel !== 'design') window.App.Creator.toggleInlinePanel('design');
    await new Promise(r => setTimeout(r, 400));
    document.querySelector('.design-subtab-btn[data-tab="sound"]')?.click();
    await new Promise(r => setTimeout(r, 400));
    const rows = document.querySelector('[data-snd-rows]');
    if (rows) rows.scrollIntoView({ block: 'center' });
    return { rows: rows ? rows.querySelectorAll('[data-scene]').length : 0, head: document.querySelector('.snd-set-head')?.textContent.trim(), seen: !!(rows && rows.offsetParent) };
  });
  await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + '/sps-set-1280.png' });
  check('pc panel', pc.rows === 12 && pc.seen && pc.head === '最初からある音', JSON.stringify(pc));
  await p.evaluate(() => document.getElementById('menu-btn-sound-library') && (window.App.Ui.showView('sound-library-view'), window.App.SoundLibrary.init())); await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + '/sps-menu-1280.png' });
  await b.close();
  const ng = results.filter(x => !x).length;
  console.log(ng ? `sound per set NG ${ng}` : 'sound per set ok');
  process.exit(ng ? 1 : 0);
})();
