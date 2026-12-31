(() => {
  const D = window.App.Dialog; const ch = D.choose;
  D.choose = function (m, b, o) {
    const conf = window.App.Data.currentConfig || {}; const now = Number(conf.qNumBase) || 0;
    if (o && o.title === '最初の番号' && b.some(x => x.value === 'other' && x.kind === 'ok')) b = [...b.filter(x => x.value !== 'other'), { label: `第${now + 1}問`, value: now, kind: 'ok' }, { label: 'ほかの番号', value: 'other', kind: 'plain' }];
    const r = ch.call(this, m, b, o); if (!m && b.some(x => x.kind === 'ok')) { const all = document.querySelectorAll('.qd-ov'); all[all.length - 1].classList.add('qd-now'); } return r; };
  const L = window.App.HostLobby; const rn = L.render;
  L.render = function () { const r = rn.apply(this, arguments); const gl = document.querySelector('#host-lobby .hl-guide-link:not(.hl-mon):not(.hl-set-row)'); if (gl) gl.onclick = () => D.alert((window.App.HostLobby.conf() || {}).playerGuide || '', { title: '今回の遊び方', ok: '閉じる' }); return r; };
})();
