// プレビューの項目（scenes.js）と、本番で映る画面が同じかを、全部の形式で確かめる
//   本物の司会者の画面を最後まで進めて、部屋に書かれた中身を順に取り、App.Scenes.list の1行ずつと比べる。
//   落ちる時: 形式を足した（見本が無い）／進行・場面・中身を変えたのに片方だけ／プレビューの下の項目が一覧と違う
//   SHOTS=1 で両方の写真を dev/tests/out/scenes/ に撮る。ONLY=名前,名前 で一部だけ。SHARD=1/3 で手分け
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'scenes'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const L = require('./scene_real_lib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), SHOTS = !!process.env.SHOTS;

// 時刻・残り時間・端末あての合図・使っていない前の盤（panels）など、場面の違いでない物
const SKIP = ['previewSeq', 'timer', 'answerTimer', 'typeAt', 'typeCps', 'answerOpenAt', 'judgeCue', 'panels'];
const clean = (v, top) => {
  if (Array.isArray(v)) return v.map(x => clean(x));
  if (!v || typeof v !== 'object') return v;
  const o = {};
  if (top && v.speedRanking) v = { ...v, speedRanking: v.speedRanking.map(x => x.name).sort() }; // 早い順は、試験の人は同時に答える
  Object.keys(v).sort().forEach(k => { if (top && SKIP.includes(k)) return; const x = clean(v[k]); if (x === null || x === undefined || x === false || x === '' || (typeof x === 'object' && !Object.keys(x).length)) return; o[k] = x; });
  return o;
};
const diff = (pv, real) => [...new Set([...Object.keys(pv), ...Object.keys(real)])].filter(k => JSON.stringify(pv[k]) !== JSON.stringify(real[k]));
const uniq = (l) => l.filter((x, i) => x !== l[i - 1]);

(async () => {
  const b = await chromium.launch(), bad = [], rep = {};
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.setDefaultNavigationTimeout(60000); // 混んでいる時は開くのも遅い
    await p.goto(APP); await p.waitForTimeout(900);
    return p;
  };
  { const p = await page();
    const cards = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card')].map(x => x.dataset.type));
    const none = cards.filter(t => !L.FIX[t]), lost = Object.keys(L.FIX).filter(t => cards.includes(t) === L.OLD.includes(t));
    if (lost.length) bad.push(`「新しいセット」に並ぶ物と見本が合わない: ${lost.join('・')}`);
    if (none.length) bad.push(`見本が無い形式: ${none.join('・')}（scene_real_lib.js の FIX に足す）`);
    console.log('形式', cards.length);
    await p.context().close(); }
  const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number); // 手分け（1/3 など）
  const jobs = [...Object.keys(L.FIX).map(k => [k, k, {}, {}]), ...L.MORE].filter((j, i) => (ONLY.length ? ONLY.includes(j[0]) : i % parts === part - 1));
  const one = async ([name, card, cf, qf], n) => {
    const id = `${String(n).padStart(2, '0')}-${name.replace(/\s+/g, '_')}`, say = (t) => bad.push(`${name}: ${t}`);
    const p = await page();
    p.on('pageerror', e => say(`エラー ${e.message.slice(0, 200)}`));
    try {
      const { conf, look } = await L.pick(p, card);
      Object.assign(conf, cf);
      const q = { ...look, ...JSON.parse(JSON.stringify(L.FIX[card])), ...qf }; Object.keys(q).forEach(k => q[k] === null && delete q[k]);
      const shot = SHOTS ? async (k) => { const f = `${id}-real-${String(k).padStart(2, '0')}.jpg`; await p.screenshot({ path: `${OUT}/${f}`, clip: { x: 0, y: 0, width: 1280, height: 720 }, type: 'jpeg', quality: 60, scale: 'css' }); return f; } : null;
      const log = await L.run(p, conf, [q], '見本のセット', shot);
      const real = log.events.map(e => ({ s: clean(e.status, true), p: e.players }));
      const pv = await p.evaluate(([conf, q]) => {
        const S = App.MonitorStage, src = { questions: [q], at: 0, conf, title: '見本のセット' };
        S.source = () => JSON.parse(JSON.stringify(src));
        App.Preview.open();
        const c = { ...conf, mode: conf.mode || 'normal', periodTitle: src.title }, pq = S.prepare(q, conf);
        return S.list(pq, c, 0, src.questions, src.title).map(x => ({ k: x.k, t: x.t, status: JSON.parse(JSON.stringify(x.status)), players: S.players(pq, c, x.ps) }));
      }, [conf, q]);
      // 1. 項目は、その順番で本番に映る。中身も同じ
      let at = 0;
      const miss = [];
      pv.forEach(x => {
        const s = clean(x.status, true);
        let best = null;
        for (let i = at; i < real.length; i++) {
          const d = real[i].s.step === s.step ? diff(s, real[i].s) : ['step', ...Object.keys(s), ...Object.keys(real[i].s)];
          if (!best || d.length < best.d.length) best = { d, i };
          if (!d.length) break;
        }
        x.real = best && best.i;
        if (!best || best.d.length) { miss.push({ t: x.t, d: best && best.d, pv: s, real: best && real[best.i].s }); say(`「${x.t}」と同じ画面が本番に無い（違う所 ${best && best.d[0] === 'step' ? '段ごと' : best ? best.d.map(k => `${k}: ${JSON.stringify(s[k])} ⇔ ${JSON.stringify(real[best.i].s[k])}`).join(' / ').slice(0, 900) : '全部'}）`); return; }
        at = best.i;
        const who = (l) => Object.keys(l).filter(k => l[k].lastResult === 'win').sort().join();
        // 正解した人は、場面が出た少し後に書かれる（判定は別の書き込み）。同じ場面が続いている間に、そろえばよい
        let w = best.i;
        for (let i = best.i; i < real.length && !(real[i].s.step === s.step ? diff(s, real[i].s) : [1]).length; i++) { w = i; if (who(real[i].p) === who(x.players)) break; }
        if (who(x.players) !== who(real[w].p)) say(`「${x.t}」の正解した人が違う（${who(x.players)} ⇔ ${who(real[w].p)}）`);
      });
      // 2. 本番に映る段は、どれも項目にある
      const a = uniq(pv.map(x => x.status.step)).join(' → '), r = uniq(real.map(x => x.s.step)).join(' → ');
      if (a !== r) say(`場面の並びが違う プレビュー ${a} ／ 本番 ${r}`);
      // 3. 画面の下の項目が、一覧のまま
      await p.waitForTimeout(400);
      const tabs = await p.evaluate(() => [...document.querySelectorAll('#pv-ov [data-scene]')].map(x => [x.dataset.scene, x.textContent]));
      if (JSON.stringify(tabs) !== JSON.stringify(pv.map(x => [x.k, x.t]))) say(`下の項目が一覧と違う ${tabs.map(x => x[1]).join('・')}`);
      if (!pv.some(x => x.k === 'question') || new Set(pv.map(x => x.k)).size !== pv.length) say('印 question が無いか、印が重なっている');
      if (SHOTS) {
        await p.waitForTimeout(2200);
        for (const role of ['monitor', 'player']) {
          await p.evaluate(r => document.querySelector(`#pv-ov [data-role="${r}"]`).click(), role); if (role === 'player') await p.waitForTimeout(3500);
          for (const [i, x] of pv.entries()) {
            await p.evaluate(k => document.querySelector(`#pv-ov [data-scene="${k}"]`).click(), x.k); await p.waitForTimeout(1900);
            const f = `${id}-${role === 'monitor' ? 'pv' : 'pl'}-${String(i + 1).padStart(2, '0')}.jpg`;
            await p.locator(`#pv-ov .pv-${role}`).screenshot({ path: `${OUT}/${f}`, type: 'jpeg', quality: 60 });
            x[role] = f;
          }
        }
      }
      rep[id] = { conf, q: { ...q, design: undefined }, miss, pv, real: log.map(x => ({ step: x.step, btn: x.btn, acts: x.acts, shot: x.shot, status: x.status })) };
      console.log(name, '|', pv.map(x => x.t).join('・'));
    } catch (e) { say(`止まった ${e.message.slice(0, 300)}`); await p.screenshot({ path: `${OUT}/${id}-stop.png` }).catch(() => {}); }
    await p.context().close();
  };
  const all = [...Object.keys(L.FIX), ...L.MORE.map(m => m[0])];
  const list = jobs.map(j => [j, all.indexOf(j[0])]);
  await Promise.all([0, 1, 2].map(async () => { while (list.length) await one(...list.shift()); }));
  fs.writeFileSync(`${OUT}/report-${part}.json`, JSON.stringify(rep, null, 1)); await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `scene match NG ${bad.length}` : `scene match ok ${jobs.length}`);
  process.exit(bad.length ? 1 : 0);
})();
