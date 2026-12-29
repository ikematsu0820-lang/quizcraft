// 作業用（dev・main には入れない）: サウンドの点検の案を仮に当てる（番号はページと同じ）
(() => {
  const css = `
  /* 1 PC: サウンドを開いても右の欄を広げない（長い名前は…で切る） */
  #cp-right .ds-acc .ds-tabs > #design-subtab-body { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
  #cp-right .snd-in-panel, #cp-right .snd-in-panel .snd-row { min-width: 0; max-width: 100%; }
  #cp-right .snd-in-panel .snd-row-main { overflow: hidden; }
  /* 4 選ぶシートの … をやめる */
  #snd-sheet .snd-more { display: none; }
  /* 5 PC: 選ぶシートの選んだ印は白い字と少し明るい地 */
  @media (min-width: 768px) {
    .snd-opt.on { background: var(--qc-s3); }
    .snd-opt.on .snd-opt-name, .snd-opt.on .snd-check { color: var(--qc-text); }
  }
  /* 7 場面の欄を広げる */
  .snd-scene { width: 100px; }
  `;
  const st = document.createElement('style'); st.textContent = css;
  const add = () => document.head.appendChild(st);
  if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  window.__soundProto = () => {
    const sh = document.querySelector('#snd-sheet .snd-sheet-body');
    if (sh) {
      // 8: スマホで下のシートと重なる時はぴったり重ねる（つまみ1本）
      const under = document.querySelector('#cm-sheet');
      const top = document.querySelector('#snd-sheet .snd-sheet');
      if (under && top && innerWidth < 768) {
        const box = [...under.querySelectorAll('*')].find(e => /cm-sheet-(in|panel|box)/.test(e.className) ) || under.firstElementChild;
        const t = (box || under).getBoundingClientRect().top;
        if (t > 0) { top.style.height = (innerHeight - t) + 'px'; top.style.maxHeight = 'none'; }
      }
    }
    // 6: スマホの「サウンド／演出」の切り替え: 線の外枠をやめ、選んだ方を金
    document.querySelectorAll('#cm-sheet-body .design-subtab-btn').forEach(b => {
      const wrap = b.parentElement; wrap.style.border = '0'; wrap.style.boxShadow = 'none'; wrap.style.background = 'none';
      b.style.border = '0'; b.style.boxShadow = 'none';
      const on = b.classList.contains('on');
      b.style.background = on ? 'rgba(201, 162, 74, 0.14)' : 'transparent';
      b.style.color = on ? 'var(--qc-accent)' : 'var(--qc-sub)';
    });
    // 1 の原因を探す
    const r = document.querySelector('#cp-right [data-snd-rows]');
    if (r) { const w = []; let e = r; for (let i = 0; i < 6 && e; i++, e = e.parentElement) w.push((e.id || e.className || e.tagName).toString().slice(0, 30) + ':' + Math.round(e.getBoundingClientRect().width) + ':' + getComputedStyle(e).display); console.log('W ' + w.join(' < ')); const row = r.querySelector('.snd-row'); if (row) console.log('W row ' + [...row.querySelectorAll('*')].slice(0,8).map(e => (e.className.baseVal === undefined ? e.className : 'svg') + ':' + Math.round(e.getBoundingClientRect().width) + '/' + e.scrollWidth).join(' ')); }
    return 'ok';
  };
})();
