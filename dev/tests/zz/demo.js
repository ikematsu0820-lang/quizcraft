// 見本: 組み替えた形のモニター（問題・正解）
const { launch, open } = require('../open_lib.js'), L = require('../scene_real_lib.js'), ART = require('./pics.js');
(async () => {
  const b = await launch(), p = await open(b, 1280, 720, { desktop: true }); await p.evaluate(() => { const h = document.createElement('div'); h.id = 'plh'; h.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;z-index:999999;background:#000'; document.body.append(h); });
  const { conf, look } = await L.pick(p, 'choice'), q = { ...look, ...L.FIX.choice, image: ART.LAKE };
  const items = [{ id: 'num', k: 'num', x: 32, y: 28, w: 190, h: 62, look: 'tag' }, { id: 'photo', k: 'photo', x: 40, y: 120, w: 800, h: 480, fit: 'contain' }, { id: 'q', k: 'q', x: 32, y: 630, w: 1536, h: 160, look: 'plate' },
    ...[0, 1, 2, 3].map(i => ({ id: 'c' + i, k: 'choice', i, x: 880, y: 120 + i * 124, w: 688, h: 108 })), { id: 'x1', k: 'text', t: 'ボーナス問題', look: 'band', x: 560, y: 24, w: 480, h: 74 }, { id: 'x2', k: 'text', t: '滋賀県にある', look: 'tag', x: 240, y: 530, w: 400, h: 80, on: 'ans' }];
  for (const th of ['golden', 'izakaya']) for (const scene of ['question', 'answer']) {
    await p.evaluate(async ([q0, conf, scene, items, th]) => { const q = JSON.parse(JSON.stringify(q0)), d = q.design = { ...App.Design.defaults, ...(q.design || {}) }; App.Themes.apply(d, th); d.put = { on: true, items }; App.MonitorStage.show(document.getElementById('plh'), { questions: [q], idx: 0, conf: { timeLimitEnabled: 'off', ...conf }, scene, title: '年末クイズ大会' }); }, [q, conf, scene, items, th]);
    await p.waitForTimeout(3500); await p.evaluate(() => App.MonitorStage.settle(document.getElementById('plh'))); await p.waitForTimeout(200);
    await p.screenshot({ path: `${process.env.SHOTS}/demo-${th}-${scene}.jpg`, type: 'jpeg', quality: 88 });
  }
  await b.close(); console.log('demo ok');
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
