// 作業用（dev・main には入れない）: 右の欄の見た目の案 a・b・c を今の画面に当てる
window.__protoCss = `
#creator-view.cp-on #cp-right.px { --px-l:#a3a3ad; --px-v:#f2f2f4; --px-d:#85858f; --px-f:rgba(255,255,255,.055); --px-on:rgba(255,255,255,.13); }
.px .cp-tabs { gap: 20px !important; padding: 0 !important; margin: 0 0 6px !important; box-shadow: none !important; }
.px .cp-tab { flex: 0 0 auto !important; padding: 0 !important; font-size: 16px !important; min-height: 36px !important; }
.px .cp-tab:not(.cp-tab-on) { color: var(--px-d) !important; }
.px #creator-rules-subtabs { display: none !important; }
/* 見出し: 小さく静かに */
.px :is(.rp-sec-head, .ds-sec-h, .px-h) { margin: 22px 0 4px !important; font-size: 12px !important; font-weight: 500 !important; letter-spacing: .06em; color: var(--px-d) !important; line-height: 18px !important; }
.px #cp-right-slot [id^="creator-rules-sub-"]:not(.hidden) ~ [id^="creator-rules-sub-"] .rp-sec-head { margin-top: 22px !important; }
.px #creator-inline-rules { padding-top: 0 !important; }
/* 行: 名前は左、操作は右の端 */
.px :is(.rp-row, .ds-row, .rp-check, .ds-flag, .rv-flag) { display: flex !important; align-items: center; justify-content: space-between; gap: 12px !important; min-height: var(--px-rh, 36px) !important; margin: 0 !important; padding: 0 !important; width: 100%; box-sizing: border-box; }
.px :is(.rp-row-label, .ds-row-l, .cfg-row-head) { flex: 0 1 auto !important; width: auto !important; font-size: 14px !important; color: var(--px-l) !important; white-space: nowrap; }
.px :is(.rp-row-body, .ds-row-c) { flex: 0 1 auto !important; margin-left: auto; display: flex; justify-content: flex-end; align-items: center; gap: 6px; min-width: 0; }
.px div:has(> .ds-row) { display: block !important; margin: 0 !important; }
.px :is(.rp-check, .ds-flag, .rv-flag) { flex-direction: row-reverse; font-size: 14px !important; color: var(--px-l) !important; }
.px :is(.rp-check, .ds-flag, .rv-flag) > span { flex: 0 1 auto; margin-right: auto; color: var(--px-l) !important; font-size: 14px !important; }
html body .px.px.px.px#cp-right input[type="checkbox"]:not(.choice-correct-chk):not(#x *) { width: 34px !important; min-width: 34px !important; flex: 0 0 34px !important; height: 20px !important; max-height: 20px !important; }
html body .px.px.px.px#cp-right input[type="checkbox"]:not(.choice-correct-chk):not(#x *)::before { width: 16px !important; height: 16px !important; top: 2px !important; left: 2px !important; }
html body .px.px.px.px#cp-right input[type="checkbox"]:not(.choice-correct-chk):not(#x *):checked::before { transform: translateX(14px) !important; }
/* 今の値と › */
.px :is(.rp-pick, .ds-pick) { width: auto !important; min-height: 28px !important; height: 28px !important; padding: 0 !important; gap: 4px !important; background: none !important; color: var(--px-v) !important; font-size: 14px !important; justify-content: flex-end !important; }
.px :is(.rp-pick, .ds-pick) svg { width: 13px; height: 13px; margin-right: -3px; color: var(--px-d) !important; }
.px .px-none > span { color: var(--px-d); }
/* 横の切り替え */
.px :is(.rp-tiles.rp-seg, .ds-seg:not(.cs-seg)) { display: inline-flex !important; flex: 0 0 auto; gap: 0 !important; padding: 2px !important; margin: 0 !important; background: var(--px-f) !important; border-radius: 7px !important; box-shadow: none !important; }
.px :is(.rp-seg .rp-tile, .ds-seg:not(.cs-seg) button) { flex: 0 0 auto !important; min-height: 24px !important; height: 24px !important; padding: 0 10px !important; border-radius: 5px !important; background: transparent !important; color: var(--px-l) !important; font-size: 13px !important; box-shadow: none !important; }
.px .rp-seg .rp-tile-label { font-size: 13px !important; white-space: nowrap !important; }
.px :is(.rp-seg .rp-tile.on, .ds-seg:not(.cs-seg) button.on) { background: var(--px-on) !important; color: #fff !important; }
.px .rp-tile::before { display: none !important; }
.px .ds-seg:not(.cs-seg) button:has(> svg) { padding: 0 6px !important; }
/* 数 */
.px .rp-num { flex-wrap: nowrap; }
.px#cp-right.px .rp-num-box { display: inline-flex !important; align-items: center; height: 28px !important; min-width: 116px; background: var(--px-f) !important; border-radius: 7px !important; box-shadow: none !important; }
.px#cp-right.px .rp-num-box .rp-step { width: 28px !important; height: 28px !important; font-size: 14px !important; color: var(--px-l) !important; }
.px#cp-right.px .rp-num-box .px-v { flex: 1; display: flex; align-items: baseline; justify-content: center; gap: 2px; }
.px#cp-right.px .rp-num-box .px-v input[type="number"] { height: 28px !important; line-height: 28px !important; width: var(--n, 2ch) !important; font-family: inherit !important; font-variant-numeric: tabular-nums; font-size: 14px !important; font-weight: 500 !important; padding: 0 !important; color: var(--px-v) !important; }
.px#cp-right.px .rp-num-box .px-v input:placeholder-shown { width: 60px !important; }
.px#cp-right.px .rp-num-box .px-v input::placeholder { color: var(--px-d) !important; opacity: 1; font-size: 14px !important; font-weight: 400; }
.px .rp-num-unit { font-size: 12px !important; color: var(--px-l) !important; }
.px input:placeholder-shown + .rp-num-unit { display: none !important; }
/* 色 */
.px .ds-chip { width: 34px !important; height: 20px !important; min-height: 0 !important; border-radius: 6px !important; }
/* デザインの見出し */
.px#cp-right.px .ds-acc .ds-tabs .design-subtab-btn { padding: 0 !important; height: 40px !important; color: var(--px-l) !important; background: transparent !important; box-shadow: none !important; }
.px#cp-right.px .ds-acc .ds-tabs .design-subtab-btn.on:not(.ds-closed) { color: #fff !important; font-weight: 500 !important; }
.px#cp-right.px .ds-acc .ds-tabs .design-subtab-btn::after { right: 3px !important; width: 6px !important; height: 6px !important; border-color: var(--px-d) !important; }
.px#cp-right.px .ds-acc #design-subtab-body { padding: 0 0 14px !important; }
.px .ds-sec { margin: 0 !important; }
.px .ds-sec:first-child .ds-sec-h, .px #design-subtab-body > .px-h:first-child { margin-top: 2px !important; }
.px :is(.px-sub, .csp-head, .ds-ihead, .rp-head) { margin: 10px 0 6px !important; font-size: 12px !important; color: var(--px-l) !important; letter-spacing: 0 !important; font-weight: 400 !important; }
/* 並べて選ぶ物（書体・演出・形） */
.px .px-grid { display: grid !important; gap: 4px !important; margin: 0 0 6px !important; padding: 0 !important; background: none !important; }
.px .px-grid > button { min-height: 32px !important; padding: 4px 6px !important; border-radius: 7px !important; background: var(--px-f) !important; color: var(--px-l) !important; font-size: 13px !important; border: none !important; }
.px .px-grid > button.px-on { background: var(--px-on) !important; color: #fff !important; }
/* 音 */
.px .snd-row { background: none !important; min-height: 36px !important; margin: 0 !important; }
.px .snd-row-main { padding: 0 !important; background: none !important; min-height: 36px !important; }
.px .snd-scene { color: var(--px-l) !important; } .px .snd-play { background: none !important; min-height: 36px !important; }
.px .snd-list { gap: 0 !important; } .px .snd-set-head { display: none !important; }
.px :is(.ds-row-in, input[type="text"]) { height: 30px !important; min-height: 0 !important; background: var(--px-f) !important; border-radius: 7px !important; }

/* B: まとまりを面で */
.px-b [id^="creator-rules-sub-"]:not(.hidden) > *:not(.rp-sec-head):not([style*="display:none"]), .px-b .px-card { background: #1f1f25; border-radius: 10px; padding: 4px 12px !important; }
.px-b { --px-rh: 40px; }
.px-b :is(.rp-sec-head, .ds-sec-h, .px-h) { margin: 18px 0 6px 12px !important; }
.px-b#cp-right.px .cp-tabs { padding-left: 12px !important; }
.px-b#cp-right.px .ds-acc .ds-tabs .design-subtab-btn { padding: 0 12px !important; }
.px-b#cp-right.px .ds-acc .ds-tabs .design-subtab-btn::after { right: 15px !important; }
.px-b { --px-f: rgba(0,0,0,.28) !important; } #creator-view.cp-on #cp-right.px-b { --px-f: rgba(0,0,0,.28); --px-on: rgba(255,255,255,.15); }

/* C: 今の値だけを2列に */
.px-c [id^="creator-rules-sub-"]:not(.hidden), .px-c .ds-sec, .px-c .px-cgrid { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.px-c [id^="creator-rules-sub-"] > div:not(.rp-sec-head):not([style*="display:none"]), .px-c :is(.rp-adv-in, .rp-host-pts, .rp-panel-block), .px-c .ds-sec div:has(> .ds-row) { display: contents !important; }
.px-c :is(.rp-sec-head, .ds-sec-h, .px-h) { grid-column: 1 / -1; margin: 14px 0 0 !important; }
.px-c :is(.px-sub, .px-grid, .csp-head, .ds-ihead, .rp-head, .ds-decor, .rp-result, .rp-ranks) { grid-column: 1 / -1; }
.px-c :is(.rp-row, .ds-row, .rp-check, .ds-flag, .rv-flag) { flex-direction: column !important; align-items: flex-start !important; justify-content: center !important; gap: 4px !important; min-height: 58px !important; padding: 8px 12px !important; background: #1f1f25; border-radius: 8px; }
.px-c :is(.rp-check, .ds-flag, .rv-flag) { flex-direction: row-reverse !important; align-items: center !important; justify-content: space-between !important; }
.px-c :is(.rp-row-label, .ds-row-l, .rp-check > span, .ds-flag > span) { font-size: 12px !important; line-height: 16px !important; white-space: normal !important; }
.px-c :is(.rp-row-body, .ds-row-c) { width: 100%; margin: 0 !important; justify-content: flex-start !important; min-height: 24px; }
.px-c :is(.rp-pick, .ds-pick) { width: 100% !important; justify-content: flex-start !important; height: 24px !important; min-height: 24px !important; font-size: 16px !important; } .px-c .rp-pick span, .px-c .ds-pick span { font-size: 16px; font-weight: 500; white-space: nowrap; }
.px-c :is(.rp-pick, .ds-pick) svg { display: none; }
.px-c :is(.rp-tiles.rp-seg, .ds-seg:not(.cs-seg)) { background: none !important; padding: 0 !important; }
.px-c :is(.rp-seg .rp-tile:not(.on), .ds-seg:not(.cs-seg) button:not(.on)) { display: none !important; }
.px-c :is(.rp-seg .rp-tile.on, .ds-seg:not(.cs-seg) button.on) { background: none !important; padding: 0 !important; } .px-c .rp-seg .rp-tile-label, .px-c .ds-seg:not(.cs-seg) button.on { font-size: 16px !important; font-weight: 500 !important; }
.px-c .ds-seg:not(.cs-seg) button:has(> svg) { padding: 0 6px 0 0 !important; }
.px-c .rp-num { width: 100%; }
.px-c#cp-right.px .rp-num-box { width: 100%; min-width: 0; background: none !important; height: 24px !important; }
.px-c#cp-right.px .rp-num-box .px-v { order: -1; justify-content: flex-start; }
.px-c#cp-right.px .rp-num-box .px-v input[type="number"] { font-size: 20px !important; height: 24px !important; line-height: 24px !important; text-align: left !important; }
.px-c#cp-right.px .rp-num-box .px-v input::placeholder { font-size: 16px !important; }
.px-c#cp-right.px .rp-num-box .rp-step { width: 24px !important; height: 24px !important; border-radius: 6px !important; background: var(--px-f) !important; margin-left: 4px !important; }

/* 2回目の直し */
.px#cp-right.px#cp-right :is(.ds-sec-h, .px-h) { font-size: 12px !important; color: var(--px-d) !important; }
.px#cp-right.px#cp-right :is(.px-sub, .csp-head, .ds-ihead, .rp-head) { margin: 12px 0 6px !important; font-size: 12px !important; color: var(--px-d) !important; }
.px#cp-right.px#cp-right .ds-row, .px#cp-right.px#cp-right .rp-row { min-height: var(--px-rh, 36px) !important; margin: 0 !important; }
.px .rp-adv-in { margin: 0 !important; }
.px#cp-right.px#cp-right label:has(> input[type="checkbox"]):not(.hidden) { display: flex !important; flex-direction: row-reverse; align-items: center; justify-content: space-between !important; gap: 12px !important; width: 100%; min-height: var(--px-rh, 36px) !important; margin: 0 !important; padding: 0 !important; box-sizing: border-box; font-size: 14px !important; color: var(--px-l) !important; }
.px#cp-right.px#cp-right div:has(> label > input[data-design-flag]) { gap: 0 !important; margin: 0 !important; }
.px#cp-right.px#cp-right #creator-inline-rules .rp-num-box input[type="number"] { --rp-in-w: var(--n, 2.4ch); width: var(--n, 2.4ch) !important; height: 28px !important; line-height: 28px !important; font-family: inherit !important; font-size: 14px !important; font-weight: 500 !important; font-variant-numeric: tabular-nums; background: none !important; padding: 0 !important; }
.px#cp-right.px#cp-right #creator-inline-rules .rp-num-box input:placeholder-shown { width: 60px !important; }
.px#cp-right.px#cp-right #creator-inline-rules .rp-num-box .rp-step { background: none !important; }
.px#cp-right.px#cp-right .rp-num-unit { font-size: 12px !important; }
.px .snd-row { display: flex !important; padding: 0 !important; } .px#cp-right .snd-row-main { flex: 1 !important; background: none !important; height: 36px !important; } .px#cp-right .snd-play { flex: 0 0 28px; width: 28px !important; min-height: 28px !important; height: 28px !important; background: var(--px-f) !important; }
.px#cp-right .snd-play svg { width: 11px; height: 11px; } .px#cp-right .snd-play-gap { width: 28px !important; flex: 0 0 28px; } .px#cp-right .snd-scene { flex: 1 1 auto; } .px#cp-right .snd-name { flex: 0 1 auto; order: 2; color: var(--px-v); } .px#cp-right .snd-name.is-none { color: var(--px-d); } .px#cp-right .snd-where { order: 1; } .px#cp-right .snd-group { padding: 0 !important; }
.px#cp-right .px-hit { background: none !important; border: none !important; }
.px-c#cp-right.px#cp-right :is(.rp-row, .ds-row) { min-height: 58px !important; }
.px-c#cp-right.px#cp-right label:has(> input[type="checkbox"]):not(.hidden) { min-height: 58px !important; padding: 8px 12px !important; background: #1f1f25; border-radius: 8px; font-size: 12px !important; }
.px-c#cp-right.px#cp-right div:has(> label > input[data-design-flag]) { display: contents !important; }
.px-c .rp-row-label { text-align: left; align-self: flex-start; }
.px-c#cp-right.px#cp-right .rp-seg .rp-tile.on { background: none !important; padding: 0 !important; justify-content: flex-start !important; }
.px-c .rp-num { display: flex !important; }
.px-c#cp-right.px#cp-right #creator-inline-rules .rp-num-box { display: flex !important; width: 100% !important; padding: 0 !important; }
.px-c#cp-right.px#cp-right #creator-inline-rules .rp-num-box .px-v { justify-content: flex-start; }
.px-c#cp-right.px#cp-right #creator-inline-rules .rp-num-box input[type="number"] { font-size: 20px !important; text-align: left !important; height: 24px !important; line-height: 24px !important; }
.px-c#cp-right.px#cp-right #creator-inline-rules .rp-num-box .rp-step { background: var(--px-f) !important; width: 24px !important; height: 24px !important; border-radius: 6px !important; }
.px-c .px-wide { grid-column: 1 / -1; }

/* 3回目の直し */
.px#cp-right.px#cp-right .rp-num-box { --qc-bg: transparent; }
.px .design-subtab-btn { transition: none !important; }
.px .px-grid > button { padding: 4px 2px !important; }
.px#cp-right.px#cp-right .cfg-hint-lbl { flex: 1 1 auto !important; width: auto !important; font-size: 14px !important; color: var(--px-l) !important; }
.px#cp-right .px-hint { display: flex !important; align-items: center; gap: 6px !important; padding: 0 !important; margin: 0 !important; min-height: 32px; }
.px#cp-right.px#cp-right .px-hint input { width: 56px !important; height: 28px !important; min-height: 0 !important; margin: 0 !important; border-radius: 7px !important; text-align: center; }
.px#cp-right.px#cp-right .ds-row-c > button:has(> svg):not(.ds-pick) { background: none !important; padding: 0 !important; width: auto !important; font-size: 14px !important; color: var(--px-v) !important; }
.px-c#cp-right.px#cp-right :is(.rp-row-label, .ds-row-l) { align-self: flex-start !important; }
.px-c #design-subtab-body > .ds-row, .px-c #design-subtab-body > div > .ds-row { margin-bottom: 6px !important; }
.px-c .px-h { margin: 14px 0 6px !important; }
.px-c .ds-sec > div:has(input[type="range"]) { grid-column: 1 / -1; }
`;
window.__proto = function (look) {
  const R = document.getElementById('cp-right'); if (!R) return 'no right';
  if (!document.getElementById('px-css')) { const s = document.createElement('style'); s.id = 'px-css'; s.textContent = window.__protoCss; document.head.appendChild(s); }
  R.classList.remove('px-a', 'px-b', 'px-c'); R.classList.add('px', 'px-' + look);
  // 単位を数の箱の中へ
  R.querySelectorAll('.rp-num').forEach(n => {
    const box = n.querySelector('.rp-num-box'), inp = n.querySelector('input'); if (!box || !inp || box.querySelector('.px-v')) return;
    const v = document.createElement('span'); v.className = 'px-v'; inp.before(v); v.appendChild(inp);
    const u = n.querySelector('.rp-num-unit'); if (u) v.appendChild(u);
    if (inp.value) v.style.setProperty('--n', (inp.value.length + 0.6) + 'ch');
  });
  R.querySelectorAll('.cfg-row-head').forEach(h => {
    const r = h.parentElement; if (r.matches('.rp-row')) return; r.classList.add('rp-row'); r.style.cssText = ''; h.classList.add('rp-row-label');
    const b = document.createElement('div'); b.className = 'rp-row-body'; [...r.childNodes].forEach(n => { if (n !== h) b.appendChild(n); }); r.appendChild(b); b.querySelectorAll('div').forEach(d => { if (d.style.width || d.style.flex) { d.style.width = 'auto'; d.style.flex = '0 1 auto'; } });
  });
  R.querySelectorAll('.cfg-hint-lbl').forEach(l => l.parentElement.classList.add('px-hint'));
  R.querySelectorAll('.rp-pick, .ds-pick').forEach(p => p.classList.toggle('px-none', /^(なし|手動|しない|表示なし|テーマ標準)$/.test(p.textContent.trim())));
  // デザインの中の、直に書いた見出しと並べて選ぶ物
  const B = document.getElementById('design-subtab-body');
  if (B) {
    B.querySelectorAll('div').forEach(d => {
      const st = d.getAttribute('style') || '';
      if (!d.children.length && d.textContent.trim() && /#8b8b95/.test(st) && /margin/.test(st)) d.classList.add(d.closest('.ds-sec') ? 'px-sub' : 'px-h');
      const btn = [...d.children].filter(x => x.tagName === 'BUTTON');
      if (btn.length > 1 && btn.length === d.children.length && !d.matches('.rp-tiles, .ds-tabs, .snd-row') && !btn[0].matches('.ds-theme') && !(d.matches('.ds-seg') && !d.matches('.cs-seg'))) {
        d.classList.add('px-grid');
        btn.forEach(b => b.classList.toggle('px-on', b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || /ds-on-bg/.test(b.getAttribute('style') || '')));
      }
    });
    B.querySelectorAll('.snd-group').forEach(g => g.classList.add('px-h'));
    // 2〜3つで収まる物は、名前を左・切り替えを右の1行に
    B.querySelectorAll('.px-grid').forEach(g => {
      const bs = [...g.children], h = g.previousElementSibling, len = bs.reduce((n, b) => n + b.textContent.trim().length, 0);
      if (g.dataset.pxDone) return; g.dataset.pxDone = 1;
      if (g.matches('.cs-seg')) g.style.setProperty('grid-template-columns', `repeat(${Math.min(3, bs.length)}, minmax(0, 1fr))`, 'important');
      if (bs.length > 3 || !h || !h.matches('.px-h, .px-sub, .csp-head') || h.textContent.trim().length * 14 + len * 13 + bs.length * 20 > 316) return;
      const r = document.createElement('div'); r.className = 'ds-row'; r.innerHTML = `<span class="ds-row-l">${h.textContent.trim()}</span><div class="ds-row-c"><div class="ds-seg"></div></div>`;
      const s = r.querySelector('.ds-seg'); bs.forEach(b => { const on = b.classList.contains('px-on'); b.removeAttribute('style'); b.className = on ? 'on' : ''; s.appendChild(b); });
      h.remove(); g.replaceWith(r);
    });
    const go = B.querySelector('[data-goto-rules-time]');
    if (go && !go.closest('.ds-row')) { const h = go.previousElementSibling, r = document.createElement('div'); r.className = 'ds-row'; r.innerHTML = '<span class="ds-row-l">残りわずか</span><div class="ds-row-c"><button type="button" class="ds-pick px-none"><span>制限時間なし</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></button></div>'; if (h) h.remove(); go.replaceWith(r); }
    B.querySelectorAll('div').forEach(d => { if (!d.children.length && /^解答の進み具合/.test(d.textContent.trim())) { d.classList.add('px-h'); d.style.borderTop = 'none'; d.style.paddingTop = '0'; if (d.parentElement !== B) { d.parentElement.style.borderTop = 'none'; } } });
    if (look === 'b') {
      B.querySelectorAll('.ds-sec').forEach(s => { if (s.querySelector('.px-card')) return; const c = document.createElement('div'); c.className = 'px-card'; [...s.children].forEach(x => { if (!x.matches('.ds-sec-h')) c.appendChild(x); }); s.appendChild(c); });
      const wrap = (root) => { if (!root || root.querySelector(':scope > .px-card')) return; let c = null; [...root.children].forEach(x => { if (x.matches('.px-h, .rp-head, section, .snd-set-head, .snd-list')) { c = null; return; } if (!c) { c = document.createElement('div'); c.className = 'px-card'; x.before(c); } c.appendChild(x); }); };
      if (!B.querySelector('.ds-sec') && !B.querySelector('.ds-theme')) { wrap(B); wrap(B.querySelector('.snd-list')); }
    }
    if (look === 'c' && B.querySelector('#ds-reveal')) B.querySelector('#ds-reveal').classList.add('px-cgrid');
  }
  if (look === 'c') R.querySelectorAll('[id^="creator-rules-sub-"]:not(.hidden), .ds-sec, .px-cgrid').forEach(s => {
    let n = 0, last = null; const vis = e => e.getClientRects().length;
    s.querySelectorAll('.px-wide').forEach(x => x.classList.remove('px-wide'));
    const all = [...s.querySelectorAll('.rp-row, .ds-row, label, .rp-sec-head, .ds-sec-h, .px-sub, .px-grid, .csp-head, .ds-ihead, .rp-head')].filter(vis);
    all.forEach(e => { if (e.matches('.rp-row, .ds-row, label')) { n++; last = e; } else { if (n % 2 && last) last.classList.add('px-wide'); n = 0; last = null; } });
    if (n % 2 && last) last.classList.add('px-wide');
  });
  return 'ok';
};
