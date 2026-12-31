// 確認用: 保存したセットのメニューの並び（2027-01-01 持ち主 はい）— 遊ぶ／直す／しまう・渡す／消す。間は細い線、フォルダの右は名前だけ
//   どの形でも（未完成あり・番組・フォルダなし・公開中）順番が同じで、空のまとまりや余分な線を残さない
//   出力: 全部よければ「set menu ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const Q = { type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳'], correct: [0] };
const SETS = {
  full: { title: '年末クイズ', folder: '早押し', questions: [Q], config: { mode: 'normal' } },
  pub: { title: '公開中のセット', isPublic: true, questions: [Q], config: { mode: 'normal' } },
  bad: { title: '未完成', questions: [Q, { type: 'choice', q: '', c: ['', ''], correct: [] }], config: { mode: 'normal' } },
};
const WANT = {
  full: '遊ぶ:スタート / リハーサル / 編集する,名前を変える / 複製する,フォルダに入れる(早押し),公開する / 削除する',
  pub: '遊ぶ:スタート / リハーサル / 編集する,名前を変える / 複製する,フォルダに入れる,公開をやめる(公開中) / 削除する',
  bad: '遊ぶ:未完成1問を直す / 編集する,名前を変える / 複製する,フォルダに入れる,公開する / 削除する',
  prog: '遊ぶ:スタート / リハーサル / 編集する,名前を変える / 複製する / 削除する',
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  await Promise.all([[390, 844], [375, 667], [844, 390], [1280, 800]].map(async ([w, h]) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => process.env.SHOTDIR && /fonts/.test(r.request().url()) ? r.continue() : r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((SETS) => {
      window.App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1');
      Object.entries(SETS).forEach(([k, s], i) => { s.createdAt = Date.now() - i; window.__fakeDb.ref('saved_sets/S/' + k).set(s); window.__fakeDb.ref('saved_sets_meta/S/' + k).set(window.App.Dashboard.buildSetMeta(s)); });
      window.App.Dashboard.openSavedItems();
    }, SETS);
    await p.waitForTimeout(900);
    for (const k of Object.keys(WANT)) {
      const r = await p.evaluate(async ([k, SETS]) => {
        const D = window.App.Dashboard; if (SETS[k]) D.itemCache[k] = Object.assign({ key: k }, SETS[k]); // フォルダの中のセットは、開くまで一覧に無い
        if (k === 'prog') { D.itemCache.prog = { title: '番組', playlist: [{ title: 'A', questions: [] }] }; D.openItemMenu('prog', 'prog'); } else D.openItemMenu(k, 'set');
        for (let i = 0; i < 20 && !document.getElementById('item-menu-modal'); i++) await new Promise(f => setTimeout(f, 60));
        for (let i = 0, y = null; i < 40; i++) { const t = document.querySelector('#item-menu-modal .im-box')?.getBoundingClientRect().top; await new Promise(f => setTimeout(f, 120)); if (y !== null && t === y) break; y = t; } // せり上がりが終わるまで
        await Promise.all(document.getElementById('item-menu-modal')?.getAnimations({ subtree: true }).map(a => a.finished.catch(() => 0)) || []);
        const m = document.getElementById('item-menu-modal'); if (!m) return { text: 'メニューが出ない', out: [] };
        const row = (e) => e.querySelector('span').textContent + (e.querySelector('.im-note') ? `(${e.querySelector('.im-note').textContent})` : '');
        const gs = [...m.querySelectorAll('.im-group')], rows = [...m.querySelectorAll('.im-row')], out = [];
        if (rows.some(e => !e.closest('.im-group'))) out.push('まとまりの外の行');
        const line = gs.map(g => parseFloat(getComputedStyle(g).borderTopWidth));
        if (line[0] || line.slice(1).some(x => !x)) out.push(`線 ${line}`);
        const box = m.querySelector('.im-box'), R = box.getBoundingClientRect();
        if (R.top < 0 || R.bottom > innerHeight + 1) out.push('画面の外');
        if (innerHeight > 600 && box.scrollHeight > box.clientHeight + 1) out.push('1画面に入らない');
        if (new Set(rows.map(e => Math.round(e.getBoundingClientRect().left))).size > 1) out.push('行の左がずれる');
        return { text: `遊ぶ:${m.querySelector('.im-start span').textContent} / ${gs.map(g => [...g.children].map(row).join(',')).join(' / ')}`, out };
      }, [k, SETS]);
      if (r.text !== WANT[k]) bad.push(`${w} ${k}: ${r.text}`);
      if (r.out.length) bad.push(`${w} ${k}: ${r.out.join('・')}`);
      if (process.env.SHOTDIR) await p.screenshot({ path: `${OUT}/menu-${w}-${k}.png` });
      await p.evaluate(() => document.getElementById('item-menu-modal')?.remove());
    }
    await ctx.close();
  }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `set menu NG ${bad.length}` : 'set menu ok');
})();
