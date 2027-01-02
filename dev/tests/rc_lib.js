// 作業用（dev に入れない）: 効かなそうなルール6つを、本当の司会者・モニター・解答者で動かす
const { launch, open } = require('./open_lib.js'); const L = require('./scene_real_lib'); const OUT = process.env.OUT || __dirname + '/out';
const NAMES = ['赤', '青'];
exports.L = L; exports.OUT = OUT; exports.launch = launch; exports.open = open;
const pool = async (n, jobs) => { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const j = q.shift(); try { await j(); } catch (e) { console.log('STOP', e.message.split('\n')[0]); } } })); };
exports.pool = pool;
// 形式を「新しいセット」から選んだ時の最初のルール
exports.confs = async (b, cards) => { const p = await open(b, 1280, 800), o = {}; for (const c of cards) o[c] = (await L.pick(p, c)).conf; await p.context().close(); return o; };
exports.game = async (b, conf, qs, tag, names = NAMES) => {
  const p = await open(b, 1280, 800);
  await p.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.RuleEngine.normalize(c, qs); window.__rcConf = JSON.parse(JSON.stringify(c)); App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]);
  await p.waitForTimeout(1200);
  await p.evaluate((names) => { const room = App.State.currentRoomId, add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:2147483647`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); };
    add('vr-m', `vcode=${room}`, 1280, 720); names.forEach((n, i) => add(`vr-p${i}`, `room=${room}&autoName=${encodeURIComponent(n)}`, 390, 844)); }, names);
  const db = (k) => p.evaluate((k) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/${k}`), k);
  for (let i = 0; i < 40 && Object.keys(await db('players') || {}).length < names.length; i++) await p.waitForTimeout(250);
  await p.waitForTimeout(900);
  const fr = async (id) => (await (await p.$('#' + id)).contentFrame());
  const g = { p, db, names, tag, wait: (t) => p.waitForTimeout(t), P: await Promise.all(names.map((_, i) => fr(`vr-p${i}`))), M: await fr('vr-m'),
    step: () => p.evaluate(() => App.Studio.currentStepId),
    main: async (t = 800) => { const s = await p.evaluate(() => { const ok = document.querySelector('.tos-ok'); if (ok && ok.offsetParent && !ok.disabled) ok.click(); const b = document.getElementById('console-btn-phase-main'), s = b.textContent.trim(); b.click(); return s; }); await p.waitForTimeout(350); await p.evaluate(() => document.querySelector('.qd-ov:not(.sh-out) .qd-ok')?.click()); await p.waitForTimeout(t - 350); return s; },
    to: async (n) => { for (let i = 0; i < 9 && await g.step() < n; i++) await g.main(); await p.waitForTimeout(500); },
    pl: async () => { const ps = await db('players') || {}; return names.map(n => { const [id, x] = Object.entries(ps).find(([, x]) => x.name === n); return { id, ...x }; }); },
    // スマホの見えているボタンと文字
    see: (f) => f.evaluate(() => { const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && c.display !== 'none' && e.getClientRects().length; }; const v = document.getElementById('player-game-view') || document.body; return { btn: [...document.querySelectorAll('button')].filter(vis).filter(e => !e.disabled).map(e => e.textContent.replace(/\s+/g, ' ').trim() || e.id || e.getAttribute('aria-label')).join('／'), text: (v.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 220) }; }),
    tap: (f, sel, text) => f.evaluate(([sel, text]) => { const e = [...document.querySelectorAll(sel)].find(e => e.getClientRects().length && !e.disabled && (text === undefined || text === null || e.textContent.trim().includes(text))); if (!e) return false; e.click(); return true; }, [sel, text]),
    shot: async (id, n) => { if (id) await p.evaluate((id) => { document.getElementById(id).style.left = '0'; }, id); await p.waitForTimeout(150); const s = id ? await p.evaluate((id) => { const f = document.getElementById(id); return [f.offsetWidth, f.offsetHeight]; }, id) : [1280, 800]; if (id) await p.setViewportSize({ width: 1280, height: 860 }); await p.screenshot({ path: `${OUT}/${tag}_${n}.png`, clip: { x: 0, y: 0, width: s[0], height: s[1] } }); if (id) { await p.evaluate((id) => { document.getElementById(id).style.left = '-3000px'; }, id); await p.setViewportSize({ width: 1280, height: 800 }); } },
    close: () => p.context().close() };
  return g;
};
