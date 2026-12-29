// 作業用（dev・main には入れない）: 点検の案を仮に当てる（tf2_audit.js が PROTO=1 の時に使う）
// 作る画面の案
exports.make = () => {
  if (window.__tf2p) return; window.__tf2p = true;
  const st = document.createElement('style');
  st.textContent = `
  /* 2 小さな盤: 12px・角8px・真ん中 */
  .csp-map { gap: 4px !important; }
  .csp-map i { height: 30px !important; border-radius: 8px !important; font-size: 12px !important; display: flex !important; align-items: center; justify-content: center; padding: 0 !important; }
  /* 4 縦×横の空の欄の「自動」を収める */
  #ig-wrap .rp-num input::placeholder, #pb-list ~ * .rp-num input::placeholder, .pbg-size .rp-num input::placeholder { font-size: 12px; }
  /* 9 入口の3段: 名前を左に、切り替えの左の端をそろえる */
  #pb-style-tabs .pb-front-row .pb-front-k { width: 3.6em; }
  #creator-view.cm-on #pb-style-tabs { display: flex; flex-direction: column; gap: 8px; }
  /* 8 は解答者の画面 */
  `;
  document.head.appendChild(st);
  const fix = () => {
    // 9: 形・並べ方にも名前
    const tabs = document.getElementById('pb-style-tabs');
    if (tabs) [['pb-form-seg', '形'], ['pb-lay-seg', '並べ方']].forEach(([id, t]) => { const s = document.getElementById(id); if (s && !s.parentElement.classList.contains('pb-front-row')) { const r = document.createElement('div'); r.className = 'pb-front-row'; r.innerHTML = `<span class="pb-front-k">${t}</span>`; s.parentNode.insertBefore(r, s); r.appendChild(s); } });
    // 2: 小さな盤の幅
    document.querySelectorAll('.csp-map').forEach(m => { const n = (m.style.gridTemplateColumns.match(/repeat\((\d+)/) || [])[1]; if (n && !m.dataset.w) { m.dataset.w = 1; m.style.setProperty('--csp-map-w', Math.min(n * 46, 300) + 'px'); } });
    // 3: 並べ替えの盤も A〜D
    if (document.querySelector('#creator-form-container .sort-row')) document.querySelectorAll('#ig-wrap .pbg-cell[data-i] > b').forEach(b => { const i = Number(b.parentElement.dataset.i); const L = String.fromCharCode(65 + i); if (b.textContent !== L) b.textContent = L; });
    // 5: 縦×横と盤を「選択肢 … 正解」の見出しの上に
    const w = document.getElementById('ig-wrap'), sec = document.getElementById('cm-sec-form');
    if (w && sec && !sec.hidden && w.nextElementSibling !== sec && document.querySelector('#creator-view.cm-on')) { sec.parentNode.insertBefore(w, sec); try { window.App.CreatorMobile.alignSecRight(); } catch (e) {} }
    // 6: PC の択一の書く欄は1列（横いっぱい）
    const cl = document.getElementById('creator-choices-list');
    if (cl && !document.querySelector('#creator-view.cm-on') && cl.style.display === 'grid' && !(window.App.Creator || {}).oxMode) { cl.style.display = 'flex'; cl.style.flexDirection = 'column'; cl.style.gridTemplateColumns = ''; }
    // 1: スマホのマスの字は番号の下から、収まる行数だけ（半端な行を出さない）
    if (document.querySelector('#creator-view.cm-on')) document.querySelectorAll('.pbg-num .pbg-cell').forEach(c => {
      const b = c.querySelector(':scope > b'), s = c.querySelector(':scope > span'); if (!b || !s || !s.textContent.trim()) return;
      const ch = c.clientHeight, cw = c.clientWidth; const fs = cw < 72 ? 12 : 14; const lh = Math.round(fs * 1.25);
      const top = b.offsetTop + b.offsetHeight + 2; const n = Math.max(1, Math.floor((ch - top - 4) / lh));
      const want = `${fs}|${n}|${top}`; if (s.dataset.fit === want) return; s.dataset.fit = want;
      c.style.justifyContent = 'flex-start';
      Object.assign(s.style, { fontSize: fs + 'px', lineHeight: lh + 'px', paddingTop: '0', marginTop: (top - 4) + 'px', webkitLineClamp: String(n), maxHeight: n * lh + 'px', textAlign: 'center' });
    });
  };
  new MutationObserver(() => requestAnimationFrame(fix)).observe(document.body, { childList: true, subtree: true });
  fix();
};
// 遊ぶ画面の案（モニター・解答者）
exports.playCss = `
/* 7 表＝なしの盤: 取った後も点の札は同じ大きさで右上 */
.pbv-panel.pbv-numonly:not(:has(.pbv-big:not(:empty))) { container-type: normal !important; }
.pbv-fit.pbv-side .pbv-pts { top: var(--pbv-off) !important; transform: none !important; }
/* 8 解答者: 表の字は3行まで */
#player-panelboard .pbp-panel.has-label .pbp-label { -webkit-line-clamp: 3 !important; }
`;
