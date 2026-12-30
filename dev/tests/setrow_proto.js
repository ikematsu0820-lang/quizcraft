(() => {
  const D = window.App.Dialog; const ch = D.choose;
  D.choose = function (m, b, o) { const r = ch.call(this, m, b, o); if (!m && b.some(x => x.kind === 'ok')) { const all = document.querySelectorAll('.qd-ov'); all[all.length - 1].classList.add('qd-now'); } return r; };
  const L = window.App.HostLobby; const sr = L.setRows;
  L.setRows = function (c) { const rows = sr.call(this, c); const qs = window.App.Data.studioQuestions || []; const board = qs.length && qs.every(q => q && q.panel && (q.type === 'choice' || /^multi/.test(q.type || ''))); return board ? rows.filter(r => r.k !== 'num') : rows; };
})();
