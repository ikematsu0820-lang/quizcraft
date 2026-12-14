// 確認用: Wiki検索の書き方（wiki_search.js）— 一斉: 入力前は候補なし・検索・押して仮に選ぶ・文字を変えたら外れる・送信・記事の番号で〇✕
//   ウィキペディアにはつながないので、偽の検索結果を返す（ja.wikipedia.org を横取り）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const pv = (n) => ({ '2026-12-07': n, '2026-12-08': null, '2026-12-09': n });
const PAGES = [
  { pageid: 101, title: '富士山', description: '静岡県と山梨県にまたがる山', extract: '富士山（ふじさん）は、静岡県と山梨県にまたがる活火山である。', index: 1, pageviews: pv(40000) },
  { pageid: 102, title: '富士山 (曖昧さ回避)', description: 'ウィキメディアの曖昧さ回避ページ', pageprops: { disambiguation: '' }, index: 2 },
  { pageid: 103, title: '富士山 (映画)', description: '日本の映画', index: 3, pageviews: pv(300) },
  { pageid: 104, title: '富士山本宮浅間大社', description: '静岡県の神社', index: 4, pageviews: pv(3000) },
  { pageid: 105, title: '日本の山の一覧', description: '', index: 5 },
  // 2026-12-13 候補の絞り込み: 一覧・登場人物は外す、派生（富士山の…）は下げる、5件まで
  { pageid: 106, title: '富士山の一覧', description: '', index: 6, pageviews: pv(50) },
  { pageid: 107, title: '富士市', description: '静岡県の市', index: 7, pageviews: pv(9000) },
  { pageid: 108, title: '富士急ハイランド', description: '山梨県の遊園地', index: 8, pageviews: pv(12000) },
  { pageid: 109, title: '富士山の自然', description: '', index: 9, pageviews: pv(200) },
  { pageid: 110, title: '富士フイルム', description: '日本の企業', index: 10, pageviews: pv(15000) },
  { pageid: 111, title: '富士見', description: '', index: 11, pageviews: pv(2) },
  // 2026-12-13 文字の盤: ひらがなで打つとカタカナの形でも探す・同じ記事が重なって返っても1つ
  // 2026-12-13 かなで打った時は本文も探し、書き出しの読みで漢字の記事を上に（「ふじさん」→ 富士山）
  { pageid: 112, title: 'ふじさん', description: '', index: 14, pageviews: pv(30) },
  { pageid: 113, title: 'ふじさん特急', description: '', extract: 'ふじさん特急（ふじさんとっきゅう）は、富士急行の列車。', index: 15, pageviews: pv(400) },
  { pageid: 120, title: 'ジャイアント馬場', description: '日本のプロレスラー', index: 12, pageviews: pv(5000) },
  { pageid: 120, title: 'ジャイアント馬場', description: '日本のプロレスラー', index: 13, pageviews: pv(5000) },
];
async function fakeWiki(ctx, log) {
  await ctx.route(/ja\.wikipedia\.org/, r => {
    const u = new URL(r.request().url());
    const q = u.searchParams.get('gpssearch') || (u.searchParams.get('gsrsearch') || '').replace(/^intitle:/, '');
    if (log) log.push(`${u.searchParams.get('generator')}:${q}`);
    const text = u.searchParams.get('gsrsearch') && !/^intitle:/.test(u.searchParams.get('gsrsearch'));
    const pages = PAGES.filter(p => text ? (p.extract || '').includes(q) : p.title.startsWith(q.slice(0, 2)) || p.title.includes(q.slice(0, 2)));
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ query: { pages } }) });
  });
}
module.exports = { fakeWiki, PAGES };
if (require.main !== module) return;
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const calls = [];
  await fakeWiki(ctx, calls);
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'normal', writeBy: 'search' };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: '日本で一番高い山は？', correct: ['富士山'], wiki: { ids: [101], titles: ['富士山'], desc: false, dab: true } }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  const pl = h;
  await pl.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await pl.waitForTimeout(1500);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() }), room); await h.waitForTimeout(600);
  const st = () => pl.evaluate(() => ({
    items: [...document.querySelectorAll('.ws-player .ws-item')].map(e => e.querySelector('.ws-title').textContent + (e.classList.contains('on') ? '*' : '') + (e.querySelector('.ws-desc') ? '+d' : '')).join(','),
    send: document.getElementById('written-submit-btn')?.disabled === false,
  }));
  const s0 = await st();
  // 欄は読むだけ（端末のキーボードは出さない）。漢字は盤にないので、文字を直に入れて試す
  const fill = (v) => pl.evaluate((v) => { const i = document.querySelector('#player-input-container .ws-input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const pad = await pl.evaluate(() => ({ on: !!document.querySelector('.sp-pad'), ro: document.querySelector('#player-input-container .ws-input').readOnly }));
  // 盤で「じゃいあんと」: し → ゛゜ → や → 小 → い → あ → ん → と
  const tap = async (sel) => { await pl.tap(sel); await pl.waitForTimeout(40); };
  for (const k of ['し']) await tap(`.sp-k[data-k="${k}"]`);
  await tap('.sp-k[data-op="daku"]'); await tap('.sp-k[data-k="や"]'); await tap('.sp-k[data-op="small"]');
  for (const k of ['い', 'あ', 'ん', 'と']) await tap(`.sp-k[data-k="${k}"]`);
  await pl.waitForTimeout(800);
  const kana = await pl.evaluate(() => ({ v: document.querySelector('#player-input-container .ws-input').value, items: [...document.querySelectorAll('.ws-player .ws-item .ws-title')].map(e => e.textContent).join(',') }));
  await pl.screenshot({ path: `${OUT}/wiki-pad.png` });
  await tap('.sp-tab[data-mode="abc"]'); await tap('.sp-k[data-k="Q"]'); await tap('.sp-k[data-op="del"]');
  await tap('.sp-tab[data-mode="num"]'); await pl.screenshot({ path: `${OUT}/wiki-pad-num.png` }); await tap('.sp-tab[data-mode="kana"]');
  for (let i = 0; i < 7; i++) await tap('.sp-k[data-op="del"]');
  for (const k of ['ふ', 'し']) await tap(`.sp-k[data-k="${k}"]`);
  await tap('.sp-k[data-op="daku"]');
  for (const k of ['さ', 'ん']) await tap(`.sp-k[data-k="${k}"]`);
  await pl.waitForTimeout(800);
  const fuji = await pl.evaluate(() => [...document.querySelectorAll('.ws-player .ws-item .ws-title')].map(e => e.textContent).join(','));
  await pl.screenshot({ path: `${OUT}/wiki-pad-fuji.png` });
  for (let i = 0; i < 4; i++) await tap('.sp-k[data-op="del"]');
  console.log(`ふじさん ${fuji}`);
  console.log(`pad ${JSON.stringify(pad)} | kana ${JSON.stringify(kana)} | cleared "${await pl.evaluate(() => document.querySelector('#player-input-container .ws-input').value)}"`);
  await fill('富'); await pl.waitForTimeout(150);
  await fill('富士'); await pl.waitForTimeout(800);
  const s1 = await st();
  await pl.evaluate(() => document.querySelectorAll('.ws-player .ws-item')[0].click()); await pl.waitForTimeout(100);
  const s2 = await st();
  await pl.screenshot({ path: `${OUT}/wiki-player.png` });
  await fill('富士山'); await pl.waitForTimeout(800);
  const s3 = await st();
  await pl.evaluate(() => document.querySelectorAll('.ws-player .ws-item')[0].click()); await pl.waitForTimeout(100);
  await pl.evaluate(() => document.getElementById('written-submit-btn').click()); await pl.waitForTimeout(500);
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
  // ほかの人: 映画の記事（番号ちがい → ✕）・名前だけ同じ（記事がまとめられた時 → 〇）
  await h.evaluate((room) => { const t = Date.now(); window.__fakeDb.ref(`rooms/${room}/players/x1`).set({ name: '赤井', periodScore: 0, lastAnswer: '富士山 (映画)', lastWikiId: 103, lastWikiTitle: '富士山 (映画)', answerTime: t + 50 }); window.__fakeDb.ref(`rooms/${room}/players/x2`).set({ name: '青木', periodScore: 0, lastAnswer: '富士山', lastWikiId: 999, lastWikiTitle: '富士山', answerTime: t + 90 }); }, room);
  await h.waitForTimeout(800);
  const res = await h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(p => `${p.name}:${p.pendingResult || p.lastResult || '-'}`).join(' '), room);
  await h.screenshot({ path: `${OUT}/wiki-host.png` });
  console.log(`before ${JSON.stringify(s0)} | search ${JSON.stringify(s1)} | pick ${JSON.stringify(s2)} | retype ${JSON.stringify(s3)} | judge ${res} | calls ${calls.length}`);
  await b.close();
})();
