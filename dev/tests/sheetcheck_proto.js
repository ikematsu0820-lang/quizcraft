(() => {
  const D = window.App.Dialog, ch = D.choose;
  D.choose = function (m, b, o) { o = o || {}; if (!o.list) b = b.map(x => (x.value === null && x.kind === 'plain' ? { ...x, kind: 'cancel' } : x)); return ch.call(D, m, b, o); };
  const SL = window.App.SoundLibrary;
  SL.itemMenu = (it) => D.choose('', [{ label: '名前を変える', value: 1, kind: 'plain' }, { label: '消す', value: 2, kind: 'danger' }, { label: 'やめる', value: null, kind: 'cancel' }], { title: it.name, list: true });
  const DB = window.App.Dashboard, om = DB.openItemMenu;
  DB.openItemMenu = function () { const r = om.apply(DB, arguments); document.querySelectorAll('.im-note').forEach(e => { const f = (e.textContent.match(/^今「(.+)」$/) || [])[1]; if (f && f.includes('›')) e.textContent = `今「${f.split('›').pop().trim()}」`; }); return r; };
})();
