// 確認用。node dev/tests/sound_look.js で動かし、写真は dev/tests/out/ に出る
// 2026-12-29 持ち主「全部はい」（サウンド編集の見た目の点検 1〜6）:
//   1 PCの右の欄: 長い名前の音を選んでも欄が広がらない（名前は … で切る）
//   2 音を選ぶシートに「…」（名前を変える・消す）を出さない（サウンド編集だけ）
//   3 選ぶシートの選んだ物は、PCもスマホも薄い金の地に金の文字（12/29 はPCだけ白。2026-12-31 持ち主「はい」でほかの選ぶ画面とそろえた）
//   4 スマホのシートの横の切り替え（サウンド／演出）は線の枠なし、選んだ方は金
//   5 場面の名前の欄は 100px（「解答オープン」が音の名前にくっつかない）
//   6 スマホでシートの上に選ぶシートを出す時は同じ高さから重ねる（つまみが2本並ばない）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const LONG = 'オープニングのジングル長いバージョン';

async function open(b, w, h) {
  const mobile = w < 768;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate((n) => window.db.ref('sound_library/shelf/a1').set({ name: n, data: 'data:audio/mpeg;base64,AAAA', at: 2 }), LONG);
  await p.waitForFunction(() => window.App.Sound.pool.length > 0, null, { timeout: 5000 }).catch(() => {});
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  return p;
}
const pickLong = async (p) => {
  await p.evaluate((n) => { const o = [...document.querySelectorAll('#snd-sheet .snd-opt-main')].find(x => x.textContent.includes(n)); o && o.click(); }, LONG);
  await p.waitForTimeout(500);
};

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  // ---- PC ----
  let p = await open(b, 1280, 800);
  await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]')?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => { const t = document.querySelector('#cp-right .design-subtab-btn[data-tab="sound"]'); if (t && (!t.classList.contains('on') || t.classList.contains('ds-closed'))) t.click(); }); await p.waitForTimeout(600);
  const w0 = await p.evaluate(() => Math.round(document.querySelector('#cp-right .ds-tabs').getBoundingClientRect().width));
  await p.evaluate(() => document.querySelector('#cp-right [data-snd-rows] [data-scene="seCorrect"]').click()); await p.waitForTimeout(500);
  const pcSheet = await p.evaluate(() => {
    const on = document.querySelector('#snd-sheet .snd-opt.on .snd-opt-name');
    const text = getComputedStyle(document.documentElement).getPropertyValue('--qc-text').trim();
    const c = on ? getComputedStyle(on).color : '';
    const probe = document.createElement('span'); probe.style.color = text; document.body.appendChild(probe); const tc = getComputedStyle(probe).color; probe.remove();
    return { more: document.querySelectorAll('#snd-sheet .snd-more').length, white: c === tc };
  });
  await p.screenshot({ path: `${OUT}/sound_look-pc-sheet.png` });
  await pickLong(p);
  const pc = await p.evaluate(() => {
    const tabs = document.querySelector('#cp-right .ds-tabs').getBoundingClientRect();
    const body = document.querySelector('#cp-right #design-subtab-body').getBoundingClientRect();
    const right = document.getElementById('cp-right').getBoundingClientRect().right;
    const plays = [...document.querySelectorAll('#cp-right .snd-play')].map(x => x.getBoundingClientRect().right);
    const t = document.querySelector('#cp-right .snd-name.is-set .snd-name-t');
    return { tabsW: Math.round(tabs.width), bodyW: Math.round(body.width), inside: plays.length > 0 && plays.every(r => r <= right + 0.5), cut: !!t && t.scrollWidth > t.clientWidth };
  });
  await p.screenshot({ path: `${OUT}/sound_look-pc.png` });
  out.push(`pc: 幅=${pc.tabsW === w0 && pc.bodyW <= pc.tabsW ? '同じ' : `${w0}→${pc.tabsW}/${pc.bodyW}`} ▶=${pc.inside ? '中' : '外'} 名前=${pc.cut ? '切る' : 'そのまま'} …=${pcSheet.more} 印=${pcSheet.white ? '白' : '金'}`);
  await p.context().close();
  // ---- スマホ ----
  p = await open(b, 390, 844);
  await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(700);
  await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'fx')); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('#cm-sheet .design-subtab-btn[data-tab="sound"]')?.click()); await p.waitForTimeout(500);
  const sp = await p.evaluate(() => {
    const tabs = document.querySelector('#cm-sheet .ds-tabs');
    const on = tabs && tabs.querySelector('.design-subtab-btn.on');
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--qc-accent').trim();
    const probe = document.createElement('span'); probe.style.color = acc; document.body.appendChild(probe); const ac = getComputedStyle(probe).color; probe.remove();
    const cs = tabs ? getComputedStyle(tabs) : null;
    const sc = document.querySelector('#cm-sheet .snd-scene');
    return { gold: !!on && getComputedStyle(on).color === ac, line: cs ? (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0) : true, scene: sc ? Math.round(sc.getBoundingClientRect().width) : 0 };
  });
  await p.screenshot({ path: `${OUT}/sound_look-sp.png` });
  await p.evaluate(() => document.querySelector('#cm-sheet [data-snd-rows] [data-scene="seCorrect"]').click()); await p.waitForTimeout(500);
  const stack = await p.evaluate(() => {
    const a = document.querySelector('#cm-sheet .cm-sheet-panel').getBoundingClientRect().top;
    const s = document.querySelector('#snd-sheet .snd-sheet').getBoundingClientRect();
    return { same: Math.abs(a - s.top) <= 1, bottom: Math.round(s.bottom) <= innerHeight + 1, more: document.querySelectorAll('#snd-sheet .snd-more').length };
  });
  await p.screenshot({ path: `${OUT}/sound_look-sp-sheet.png` });
  out.push(`sp: 切り替え=${sp.gold ? '金' : '金でない'} 線=${sp.line ? 'あり' : 'なし'} 場面=${sp.scene} 重なり=${stack.same && stack.bottom ? '同じ高さ' : 'ずれる'} …=${stack.more}`);
  console.log(out.join(' | '));
  await b.close();
})();
