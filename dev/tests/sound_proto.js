// 作業用（dev・main には入れない）: サウンドの点検の案を仮に当てる（番号はページと同じ）
(() => {
  const css = `
  /* 1 PC: サウンドを開いても右の欄を広げない（長い名前は…で切る） */
  #cp-right .ds-acc .ds-tabs > #design-subtab-body { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
  #cp-right .snd-in-panel, #cp-right .snd-in-panel .snd-row { min-width: 0; max-width: 100%; }
  #cp-right .snd-in-panel .snd-row-main { overflow: hidden; }
  /* 2 サウンド編集の上の切り替えをなくす（追加した音の一覧だけ） */
  #sound-library-body .snd-tabs { display: none; }
  /* 3 標準の行・金の点をやめ、今の音を白い字で */
  .snd-set-head { display: none !important; }
  .snd-in-panel .snd-name, .snd-in-panel .snd-name.is-set { color: var(--qc-text); }
  .snd-in-panel .snd-name.is-set::before { display: none; }
  .snd-in-panel .snd-name.is-none { color: var(--qc-dim); }
  .snd-reset-p { display: flex; align-items: center; height: 44px; margin-top: 8px; padding: 0; background: none; border: 0; color: var(--qc-sub); font: inherit; font-size: var(--fs-sm); cursor: pointer; }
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
    // 2: いつも一覧
    const SL = window.App && window.App.SoundLibrary;
    const lib = document.getElementById('sound-library-view');
    if (SL && lib && !lib.classList.contains('hidden') && SL._tab !== 'pool') { SL._tab = 'pool'; SL.render(); }
    // 3: 一番下に「最初の音に戻す」
    document.querySelectorAll('.snd-in-panel').forEach(list => {
      const vols = list.parentElement.querySelector('.snd-vols, .ds-row:has([data-ds-pick="sfxVol"])');
      const host = list.parentElement;
      if (!host.querySelector('.snd-reset-p')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'snd-reset-p'; b.textContent = '最初の音に戻す'; host.appendChild(b); }
    });
    // 3: シートの「標準（…）」をやめ、今の音に印
    const sh = document.querySelector('#snd-sheet .snd-sheet-body');
    if (sh) {
      const first = sh.querySelector('.snd-opt');
      if (first && /^標準/.test(first.textContent.trim())) {
        const m = first.textContent.trim().match(/標準（(.+)）/);
        first.remove();
        if (m) sh.querySelectorAll('.snd-opt').forEach(o => {
          if (o.querySelector('.snd-opt-name').textContent.trim() === m[1]) { o.classList.add('on'); o.querySelector('.snd-check').innerHTML = window.App.Icons ? window.App.Icons.svg('check', 16) : '✓'; }
        });
      }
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
