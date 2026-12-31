// 確認用: 同じ重さのボタンが並ぶ所で、1つだけ金にしない（2027-01-01 持ち主「1個だけ黄色いと誘導になる」）
//   窓の答え・保存したセットの下のボタン・フォルダの帯・司会の小さな並び。文字列の見張りは ui_guard.js oneGold
//   終わりの窓の外側を押しても部屋は閉じない・書きかけの窓の外側を押しても消えない（前は外側＝左のボタンだった）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (W, H) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: W < 768, hasTouch: W < 768 });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; });
    return p;
  };
  // 並びの色（地・文字）。全部同じなら「同じ」
  const row = (p, sel) => p.evaluate((sel) => {
    const l = [...document.querySelectorAll(sel)].filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
    const c = new Set(l.map(e => { const s = getComputedStyle(e); return `${s.backgroundColor} ${s.color}`; }));
    return `${l.length}つ${c.size === 1 ? '同じ' : [...c].join('/')}`;
  }, sel);
  const WIN = '.qd-ov:not(.sh-out) .qd-btn:not(.qd-cancel)';
  const out = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(350); };

  const list = async (W, H) => {
    const p = await open(W, H);
    await p.evaluate(() => {
      localStorage.setItem('qc_meta_bf1_S', '1');
      const F = (q) => ({ type: 'free_oral', q, correct: ['A'], design: {} });
      const sets = { a1: { title: '早①', folder: '早押し', createdAt: 2, config: { mode: 'buzz' }, questions: [F('一')] }, a2: { title: '早②', folder: '早押し', createdAt: 1, config: { mode: 'buzz' }, questions: [F('二')] } };
      const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = window.App.Dashboard.buildSetMeta(s); });
      window.__fakeDb.ref('saved_sets/S').set(sets); window.__fakeDb.ref('saved_sets_meta/S').set(meta);
      window.App.Dashboard._folder = '早押し'; window.App.Dashboard.openSavedItems();
    });
    await p.waitForTimeout(700);
    const bar = await row(p, '#dash-folder-bar button');
    await p.screenshot({ path: `${OUT}/one-gold-${W}-folder.png` });
    await p.evaluate(() => { document.querySelector('.sp-pick').click(); document.querySelector('#dash-set-list .dash-list-item').click(); });
    await p.waitForTimeout(200);
    const pick = (await row(p, '#sp-bar button')).replace(/^\d+つ/, ''); // 下のボタンの数は変わってもよい
    // セットのメニュー・みんなのセット・メニューの大きな2つ
    await p.evaluate(() => { document.querySelector('.sp-pick').click(); document.querySelector('#dash-set-list .dash-list-item').click(); }); await p.waitForTimeout(500);
    const menu = await row(p, '#item-menu-modal .im-box button:not(.im-close, .im-danger)');
    await p.screenshot({ path: `${OUT}/one-gold-${W}-set.png` });
    await out(p);
    await p.evaluate(() => { const S = window.App.PublicSets; S._items = { x: { id: 'x', title: '年末クイズ', qCount: 20, author: 'まさき', auto: true, typeCat: 'choice', allowCopy: true } }; S.openMenu('x'); }); await p.waitForTimeout(500);
    const pub = await row(p, '#item-menu-modal .im-box button:not(.im-close)');
    await p.screenshot({ path: `${OUT}/one-gold-${W}-pub.png` });
    await out(p);
    await p.evaluate(() => window.App.Dashboard.enter()); await p.waitForTimeout(400);
    const top = await row(p, '.qc-menu-big');
    await p.screenshot({ path: `${OUT}/one-gold-${W}-menu.png` });
    const s = (v) => v.replace(/^\d+つ/, '');
    return `${W} フォルダ=${bar} 選択=${pick} メニュー=${top} セット=${s(menu)} みんな=${s(pub)}`;
  };
  const host = async () => {
    const p = await open(390, 844);
    await p.evaluate(() => window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [1, 2].map(n => ({ type: 'choice', q: 'Q' + n, c: ['a', 'b'], correct: [0] })) }));
    await p.waitForTimeout(1500);
    const code = await p.evaluate(() => window.App.State.currentRoomId);
    const res = [];
    for (let i = 0; i < 9; i++) {
      const s = await row(p, '#host-control-view .hc-row .hc-back:not(.hidden)');
      if (/^[2-9]つ/.test(s)) { res.push(s); await p.screenshot({ path: `${OUT}/one-gold-row${res.length}.png` }); }
      await p.evaluate(() => document.getElementById('console-btn-phase-main')?.click()); await p.waitForTimeout(450);
    }
    await out(p); await p.waitForTimeout(200);
    await p.evaluate(() => { window.App.Studio._askAfterFinal(); }); await p.waitForTimeout(600);
    const fin = await row(p, WIN);
    await p.screenshot({ path: `${OUT}/one-gold-final.png` });
    await out(p);
    const kept = await p.evaluate((c) => window.App.State.currentRoomId === c && window.__fakeDb._get(`rooms/${c}/status/step`) !== 'host_ended', code);
    await p.evaluate(() => { window.App.Studio._askAfterFinal(); }); await p.waitForTimeout(600);
    await p.evaluate(() => [...document.querySelectorAll('.qd-ov:not(.sh-out) .qd-btn')].find(x => /次のセット/.test(x.textContent)).click()); await p.waitForTimeout(500);
    const carry = await row(p, WIN);
    await p.screenshot({ path: `${OUT}/one-gold-carry.png` });
    await out(p);
    const kept2 = await p.evaluate((c) => window.App.State.currentRoomId === c, code);
    return `司会 並び=${[...new Set(res)].map(s => s.replace(/^\d+つ/, '')).join() || 'なし'} 終わり=${fin} 外側=${kept && kept2 ? '部屋はそのまま' : '閉じた'} 点数=${carry}`;
  };
  const draft = async () => {
    const p = await open(1280, 800);
    await p.evaluate(() => { const C = window.App.Creator || {}; const D = window.App.CreatorDesktop; window.__d = D; D.C = () => ({ editingIndex: null, hasDraftQ: () => true, add: () => {} }); D.settleDraft().then(v => { window.__r = v; }); });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/one-gold-draft.png` });
    await out(p);
    return `書きかけ 外側=${await p.evaluate(() => window.__r) === false ? '移らない' : '消える'}`;
  };
  console.log((await Promise.all([list(390, 844), list(1280, 800), host(), draft()])).join(' | '));
  await b.close();
})();
