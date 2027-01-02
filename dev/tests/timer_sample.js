// 確認用: デザインの「演出」の「残りわずか」の見本は、見本のモニターの中の時計だけが動く（2027-01-02 持ち主「収める」。PCで、時計が書く画面の右下に大きく出て設定に重なっていた）
//   「新しいセット」の全部の形式（時間あり）で、PCは右上の見本・スマホはシートの上の見本。①見本の外に時計が出ない ②見本の時計が動く ③見本の枠からはみ出さない ④演出を閉じると、場面の時間に戻る
const { OUT, launch, open } = require('./open_lib.js');
const L = require('./scene_real_lib.js');
const seen = (p, id) => p.evaluate((id) => {
  const out = [...document.querySelectorAll('.tv-root')].length, h = document.getElementById(id), d = h && h._ms && h._ms.frame.contentDocument, r = d && d.querySelector('#viewer-content > .tv-root');
  const S = r && d.getElementById('viewer-content').getBoundingClientRect(), R = r && r.getBoundingClientRect();
  return { out, clock: !!r, frac: r ? Number(r.style.getPropertyValue('--tv-frac')) : null, in: !r || (R.left >= S.left - 2 && R.top >= S.top - 2 && R.right <= S.right + 2 && R.bottom <= S.bottom + 2) };
}, id);
(async () => {
  const b = await launch(), bad = []; let n = 0, styles = 0;
  const p0 = await open(b, 1280, 800), types = await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not([data-type="deck"])')].map(x => x.dataset.type)); await p0.context().close();
  const one = async (t, pc) => {
    const p = await open(b, pc ? 1280 : 390, pc ? 800 : 844), id = pc ? 'cp-thumb-stage' : 'cm-sheet-stage', at = `${pc ? 'PC' : 'スマホ'} ${t}`; await L.pick(p, t);
    const has = await p.evaluate(async ([pc, q]) => {
      const c = App.Data.currentConfig; c.timeLimitEnabled = 'on'; if (!Number(c.timeLimitSeconds)) c.timeLimitSeconds = 20;
      if (pc) { const x = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!x.classList.contains('cp-tab-on')) x.click(); App.Creator.renderActivePanelContent('design'); App.CreatorDesktop.renderThumb(); }
      else { App.Data.createdQuestions = [q]; App.CreatorMobile.showList(); App.CreatorMobile.openSheet('design', 'fx'); }
      await new Promise(r => setTimeout(r, 1500)); return true;
    }, [pc, L.FIX[t]]);
    const rest = await seen(p, id);
    const fold = () => p.evaluate(() => { const x = document.querySelector('.design-subtab-btn[data-tab="timer"]'); if (x) x.click(); return !!document.getElementById('design-timer-demo'); });
    const on = await fold(); await p.waitForTimeout(300);
    const a = await seen(p, id); await p.waitForTimeout(700); const z = await seen(p, id);
    if (a.out || z.out) bad.push(`${at}: 見本の外に時計が出る`);
    if (on && rest.clock) { n++; if (a.frac === z.frac) bad.push(`${at}: 見本の時計が動かない`); if (!a.in || !z.in) bad.push(`${at}: 見本の枠からはみ出す`); }
    if (on !== rest.clock) console.log(`${at}: 欄 ${on}・見本の時計 ${rest.clock}`);
    if (on && t === 'slide_flow') {
      for (const s of await p.evaluate(() => App.TimerView.STYLES.map(x => x.id))) { // 時計の形を替えた時も
        await p.evaluate((s) => document.querySelector(`[data-timer-style="${s}"]`).click(), s); await p.waitForTimeout(700);
        const x = await seen(p, id), kind = await p.evaluate((id) => document.getElementById(id)._ms.frame.contentDocument.querySelector('#viewer-content > .tv-root')?.dataset.style, id); styles++;
        if (x.out || !x.in || kind !== s) bad.push(`${at} ${s}: 外 ${x.out}・枠の中 ${x.in}・形 ${kind}`);
      }
      await p.screenshot({ path: `${OUT}/timer-sample-${pc ? 'pc' : 'phone'}.png` });
    }
    await p.evaluate((pc) => (pc ? document.querySelector('.design-subtab-btn[data-tab="timer"]') : document.querySelector('.design-subtab-btn[data-tab="sound"]')).click(), pc); await p.waitForTimeout(400);
    const end = await seen(p, id);
    if (end.frac !== rest.frac || end.out) bad.push(`${at}: 閉じても戻らない（${rest.frac} → ${end.frac}・外 ${end.out}）`);
    await p.context().close();
  };
  const jobs = types.flatMap(t => [[t, true], [t, false]]);
  await Promise.all([0, 1, 2, 3].map(async k => { for (let i = k; i < jobs.length; i += 4) await one(...jobs[i]); }));
  if (n < 10 || styles < 10) bad.push(`見た数が足りない（形式 ${n}・形 ${styles}）`);
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : `timer sample ok（${n}か所・時計の形 ${styles}）`); process.exit(bad.length ? 1 : 0);
})();
