// 確認用: セットのコピーは名前の後ろに（コピー）— 名前順で元のすぐ下に並ぶ（前は頭に【コピー】で一番上へ行った 2026-12-29 持ち主）
//   2回目は（コピー2）、コピーをコピーしても（コピー）（コピー）と重ねない。前からある【コピー】の名前はそのまま
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const out = await p.evaluate(async () => {
    const D = window.App.Dashboard; const S = window.App.State;
    S.currentShowId = 'SHOWX';
    const base = { questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }], folder: 'G' };
    const seed = { a: 'G②/タイムショック', b: '【コピー】G②/早押し', c: 'G②/タイムショック2' };
    for (const [k, t] of Object.entries(seed)) await window.db.ref(`saved_sets/SHOWX/${k}`).set({ ...base, title: t, createdAt: 1 });
    D.loadItems = () => {}; D.updateFlowProgress = () => {};
    const titles = async () => Object.values((await window.db.ref('saved_sets/SHOWX').once('value')).val() || {}).map(d => d.title);
    const sync = async () => { const v = (await window.db.ref('saved_sets/SHOWX').once('value')).val() || {}; D.setsData = Object.keys(v).map(k => ({ key: k, title: v[k].title })); };
    const keyOf = async (t) => { const v = (await window.db.ref('saved_sets/SHOWX').once('value')).val() || {}; return Object.keys(v).find(k => v[k].title === t); };
    const copy = async (k) => { await sync(); D.copySet(k); await new Promise(r => setTimeout(r, 400)); };
    await copy('a'); await copy('a');
    await copy(await keyOf('G②/タイムショック（コピー）'));
    await copy('b');
    const all = await titles();
    const sorted = [...all].sort((x, y) => x.localeCompare(y, 'ja', { numeric: true }));
    const metaTitle = ((await window.db.ref('saved_sets_meta/SHOWX').once('value')).val() || {});
    return { sorted, metaN: Object.values(metaTitle).filter(m => /（コピー/.test(m.title || '')).length, keep: all.includes('【コピー】G②/早押し') };
  });
  console.log('名前順: ' + out.sorted.join(' / '));
  console.log(`一覧の札=${out.metaN} 前の名前そのまま=${out.keep}`);
  await b.close();
})();
