// ルールの画面に、どの形式・どの解答権で、どの欄が出るか（新しいセット／問題のある保存したセット）
const { launch, open, L, OUT } = require('./rc_lib.js');
(async () => {
  const b = await launch(), types = Object.keys(L.FIX).filter(t => t !== 'deck');
  const dump = (p) => p.evaluate(() => { const t = (e) => e.textContent.replace(/\s+/g, ' ').trim(); return ['format', 'correct', 'wrong', 'win', 'time', 'q', 'board', 'reveal'].map(k => { const w = document.getElementById('creator-rules-sub-' + k); if (!w || w.classList.contains('hidden')) return ''; const body = App.RulePanel.secBody(k); if (!body) return '';
    const rows = [...body.querySelectorAll('.rp-row, .cfg-tap')].filter(r => !r.parentElement.closest('.rp-row')).map(r => { if (r.matches('.cfg-tap')) return t(r); const l = r.querySelector('.rp-row-label, .cfg-row-head'), o = [...r.querySelectorAll('.rp-tile')].map(x => t(x) + (x.classList.contains('on') ? '*' : '')), s = [...r.querySelectorAll('select')].flatMap(x => [...x.options].map(y => y.text + (y.selected ? '*' : ''))); return `${l ? t(l) : '—'}:${[...new Set(o.length ? o : s)].join('/')}`; });
    return `${k}{${rows.join(' ')}}`; }).filter(Boolean).join(' '); });
  await Promise.all([0, 1, 2].map(async (k) => { const p = await open(b, 1440, 900); for (const t of types.filter((_, i) => i % 3 === k)) for (const kind of ['新しい', '保存した']) { try {
    const { conf } = await L.pick(p, t); let cf = conf;
    if (kind === '保存した') { await p.evaluate(([q, c, t]) => { App.Creator.loadSet('k_' + t, { title: 'T', config: c, questions: [q, q], createdAt: 1 }); }, [L.FIX[t], conf, t]); await p.waitForTimeout(900); }
    const open1 = async () => { await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'ルール' && x.offsetParent)?.click(); }); await p.waitForTimeout(350); };
    await open1(); const ms = await p.evaluate(() => [...document.querySelectorAll('#creator-view [data-rp="mode"]')].map(x => x.dataset.val)); const all = ms.length ? [...new Set(ms)] : ['—'];
    for (const m of all) { if (m !== '—') { await p.evaluate((m) => { const e = document.querySelector(`#creator-view [data-rp="mode"][data-val="${m}"]`); if (e) e.click(); }, m); await p.waitForTimeout(350); await p.evaluate(() => document.querySelector('.qd-ov:not(.sh-out) .qd-ok')?.click()); await p.waitForTimeout(150); }
      console.log(`[R] ${t}｜${kind}｜${m}｜${await dump(p)}`);
      const want = { 'free|normal': ['format'], 'assoc_group|normal': ['format'], 'sort|normal': ['format'], 'choice|normal': ['format'], 'panel_quiz|buzz': ['wrong'], 'panel_genre|nominate': ['format', 'wrong'], 'rank_hb|—': ['win', 'reveal'], 'rank_pick|—': ['win', 'reveal'] }[`${t}|${m}`];
      if (want && kind === '保存した') { await p.evaluate((w) => { ['format', 'correct', 'wrong', 'win', 'time', 'q', 'board', 'reveal'].forEach(k => App.RulePanel.fold(k, w.includes(k))); App.RulePanel.secWrap(w[0]).scrollIntoView({ block: 'start' }); }, want); await p.waitForTimeout(350); const r = await p.$('#cp-right'); await (r || p).screenshot({ path: `${OUT}/R_${t}_${m === '—' ? 'rule' : m}.png` }); }
    } } catch (e) { console.log('STOP', t, kind, e.message.split('\n')[0]); } } await p.context().close(); }));
  await b.close(); console.log('done');
})();
