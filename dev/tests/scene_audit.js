// 作業用（dev・main には入れない）: 本番の場面とプレビューの場面を、形式ごとに撮って並べる
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'scenes'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const L = require('./scene_real_lib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
(async () => {
  const b = await chromium.launch(); const rep = {};
  const jobs = [...Object.keys(L.FIX).map(k => [k, k, {}, {}]), ...L.MORE].filter(j => !ONLY.length || ONLY.includes(j[0]));
  const one = async ([name, card, cf, qf], n) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    const id = `${String(n).padStart(2, '0')}-${name.replace(/\s+/g, '_')}`;
    p.on('pageerror', e => console.log('ERR', id, e.message.slice(0, 200)));
    try {
      await p.goto(APP); await p.waitForTimeout(900);
      const { conf, design } = await L.pick(p, card);
      Object.assign(conf, cf);
      const q = { ...JSON.parse(JSON.stringify(L.FIX[card])), ...qf, design }; Object.keys(q).forEach(k => q[k] === null && delete q[k]);
      const log = await L.run(p, conf, [q], '見本のセット', async (k) => { const f = `${id}-real-${String(k).padStart(2, '0')}.jpg`; await p.screenshot({ path: `${OUT}/${f}`, clip: { x: 0, y: 0, width: 1280, height: 720 }, type: 'jpeg', quality: 60, scale: 'css' }); return f; });
      const pv = [];
      await p.evaluate(([conf, q]) => { App.Data.currentConfig = conf; App.Data.createdQuestions = [q]; App.Creator.editingIndex = 0; App.Creator.editingTitle = '見本のセット'; const S = App.MonitorStage; if (!S._src0) S._src0 = S.source; S.source = () => ({ questions: [JSON.parse(JSON.stringify(q))], at: 0, conf, title: '見本のセット' }); App.Preview.open(); }, [conf, q]);
      await p.waitForTimeout(2500);
      const tabs = await p.evaluate(() => [...document.querySelectorAll('#pv-ov [data-scene]')].map(x => [x.dataset.scene, x.textContent]));
      for (const [k, t] of tabs) {
        await p.evaluate(k => document.querySelector(`#pv-ov [data-scene="${k}"]`).click(), k); await p.waitForTimeout(1900);
        const f = `${id}-pv-${String(pv.length + 1).padStart(2, '0')}.jpg`;
        await p.locator('#pv-ov .pv-monitor').screenshot({ path: `${OUT}/${f}`, type: 'jpeg', quality: 60 });
        const st = await p.evaluate(() => { const h = document.querySelector('#pv-ov .pv-monitor')._ms; return h.store.root.rooms[h.id].status; });
        pv.push({ k, t, status: st, shot: f });
      }
      rep[id] = { conf, q: { ...q, design: undefined }, real: log.map(x => ({ step: x.step, btn: x.btn, acts: x.acts, shot: x.shot, status: x.status })), pv };
      console.log(id, '| 本番', log.map(x => `${x.status.step}[${x.btn}]→${(x.acts || []).join(',')}`).join(' ・ '), '| プレビュー', tabs.map(x => x[1]).join('・'));
    } catch (e) { console.log('STOP', id, e.message.slice(0, 300)); await p.screenshot({ path: `${OUT}/${id}-stop.png` }).catch(() => {}); }
    await ctx.close();
  };
  const list = jobs.map((j, i) => [j, i]);
  await Promise.all([0, 1, 2, 3].map(async () => { while (list.length) await one(...list.shift()); }));
  fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(rep, null, 1)); await b.close(); console.log('done');
})();
