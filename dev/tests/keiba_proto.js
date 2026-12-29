// 作業用（dev・main には入れない）: 競馬の作る画面の案を、今の画面の上に仮に当てる（keiba_audit.js の PROTO=1）
window.__keibaProto = function () {
  const A = window.App, C = A && A.Creator, RP = A && A.RankPick;
  if (!C || C.currentType !== 'sort' || !C.rankPick) return 'not keiba';
  const cv = document.getElementById('creator-view'); const pc = !cv.classList.contains('cm-on');
  const tabs = document.getElementById('rank-style-tabs'); const bp = document.getElementById('rank-bet-pick');
  if (!document.getElementById('kp-css')) {
    const st = document.createElement('style'); st.id = 'kp-css';
    st.textContent = `
#kp-bets { margin: 16px 0 12px; }
#kp-bets .kp-h { display: flex; justify-content: space-between; color: var(--qc-sub, #8b8b95); font-size: var(--fs-sm); margin: 0 0 6px; }
#kp-bets .kp-row { display: flex; align-items: center; gap: 10px; min-height: 44px; }
#creator-view:not(.cm-on) #kp-bets .kp-row { min-height: 36px; }
#kp-bets .kp-l { flex: 1 1 auto; color: var(--qc-text, #e5e5e8); font-size: var(--fs-md); }
#creator-view:not(.cm-on) #kp-bets .kp-l { font-size: var(--fs-sm); }
#kp-bets .kp-x { flex: 0 0 auto; display: flex; align-items: center; gap: 4px; height: 36px; padding: 0 10px; border-radius: 8px; background: var(--qc-s2, #1e1e23); color: var(--qc-sub, #8b8b95); font-size: var(--fs-sm); }
#creator-view:not(.cm-on) #kp-bets .kp-x { height: 30px; }
#kp-bets .kp-x b { color: var(--qc-text, #ececef); font-weight: 400; font-size: var(--fs-md); min-width: 2.6em; text-align: right; }
#kp-bets .kp-row.off .kp-x { visibility: hidden; }
#kp-bets .kp-row.off .kp-l { color: var(--qc-dim, #5c5c66); }
#kp-bets .kp-sw { flex: 0 0 44px; width: 44px; height: 26px; border-radius: 13px; background: var(--qc-accent, #c9a24a); position: relative; }
#kp-bets .kp-sw::after { content: ''; position: absolute; top: 3px; right: 3px; width: 20px; height: 20px; border-radius: 50%; background: #111114; }
#kp-bets .kp-row.off .kp-sw { background: #34343c; }
#kp-bets .kp-row.off .kp-sw::after { right: auto; left: 3px; background: #8b8b95; }
#creator-choices-list .sort-rank-box.kp-e { box-shadow: inset 0 0 0 2px #3a3a42 !important; color: transparent !important; }
#creator-choices-list .sort-rank-box.kp-g { box-shadow: inset 0 0 0 2px #c9a24a !important; color: #c9a24a !important; }
#creator-choices-list .sort-rank-box.kp-s { box-shadow: inset 0 0 0 2px #3a3a42 !important; color: #8b8b95 !important; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col { display: grid !important; grid-template-columns: 1fr 1fr; column-gap: 12px; row-gap: 6px; align-content: start; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col .sort-row { margin: 0 !important; min-width: 0; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col .sort-rank-box { width: 28px !important; height: 28px !important; font-size: var(--fs-sm) !important; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col .sort-row { min-height: 34px !important; height: 34px; padding-top: 0 !important; padding-bottom: 0 !important; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col .sort-row > * { margin-top: 0 !important; margin-bottom: 0 !important; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col .sort-text-input { font-size: 15px !important; line-height: 1.3 !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis; height: 28px !important; min-height: 0 !important; padding-top: 4px !important; padding-bottom: 0 !important; min-width: 0; flex: 1 1 auto; }
#creator-view:not(.cm-on) #creator-choices-list.kp-2col :is(.sort-row > div, .sort-row > span):has(.sort-text-input) { min-height: 0 !important; height: 34px; padding-top: 3px !important; padding-bottom: 3px !important; display: flex; align-items: center; }
`;
    document.head.appendChild(st);
  }
  // 1 PC: 競馬／ルーレット／ヒット＆ブロー は問題文の上の切り替えの場所（通常／〇× と同じ形）
  if (pc && tabs) {
    const slot = document.getElementById('cp-mode-slot');
    if (slot) { slot.prepend(tabs); slot.classList.remove('hidden'); tabs.style.margin = '0'; const sg = tabs.querySelector('.seg-ctl'); if (sg) { sg.style.justifyContent = 'flex-start'; sg.style.width = 'auto'; } tabs.querySelectorAll('button[data-style]').forEach(b => { b.style.flex = '0 0 auto'; b.style.fontSize = 'var(--fs-sm)'; b.style.padding = '4px 2px'; }); }
  }
  // 2 券種の札・倍率の上限は問題文の上に出さない
  if (bp) bp.style.setProperty('display', 'none', 'important');
  if (C.rankPick !== 'bet') return 'ok';
  const list = document.getElementById('creator-choices-list');
  const rows = [...document.querySelectorAll('#creator-choices-list .sort-row')];
  const H = rows.length;
  // 4 着順の印: 空は灰色、1〜3着は金、4着からは灰色の数字（賭けは1〜3着、4着からは発表だけ）
  const boxes = [...document.querySelectorAll('#creator-choices-list .sort-rank-box')];
  if (!window.__kp4 && !boxes.some(b => b.textContent.trim() === '4') && boxes[3] && !boxes[3].textContent.trim()) { window.__kp4 = true; boxes[3].click(); }
  [...document.querySelectorAll('#creator-choices-list .sort-rank-box')].forEach(b => {
    const n = parseInt(b.textContent, 10);
    b.classList.remove('kp-e', 'kp-g', 'kp-s');
    b.classList.add(!n ? 'kp-e' : n <= 3 ? 'kp-g' : 'kp-s');
  });
  // 5 PC: 候補が7つ以上なら枠の中を2列（モニターと同じ）
  if (pc && list && H >= 7) { list.classList.add('kp-2col'); list.scrollTop = 0; let p = list.parentElement; for (let i = 0; i < 4 && p; i++, p = p.parentElement) p.scrollTop = 0; }
  // 3 見出し: 「候補 … 着順」（択一の「選択肢 … 正解」と同じ）。説明の言葉はやめる
  const secF = document.getElementById('cm-sec-form');
  if (secF && !pc) {
    secF.innerHTML = '<span>候補</span><span class="cm-sec-right" style="position:absolute;transform:translateX(-50%)">着順</span>';
    secF.style.position = 'relative';
    const box = document.querySelector('#creator-choices-list .sort-rank-box');
    if (box) { const r = box.getBoundingClientRect(), sr = secF.getBoundingClientRect(); secF.querySelector('.cm-sec-right').style.left = (r.left + r.width / 2 - sr.left) + 'px'; }
  }
  if (pc) {
    const walk = document.createTreeWalker(cv, NodeFilter.SHOW_TEXT);
    let n; while ((n = walk.nextNode())) { if (/当たりを上から順にチェック|候補（.*着/.test(n.textContent)) n.textContent = '着順'; }
  }
  // 6 シャッフルは1行（名前とスイッチ）
  const chk = document.getElementById('sort-shuffle-chk');
  const lb = chk && chk.closest('label');
  if (pc) {
    const w2 = document.createTreeWalker(cv, NodeFilter.SHOW_TEXT); let t2; const hits = [];
    while ((t2 = w2.nextNode())) if (t2.textContent.trim() === '候補をシャッフル') hits.push(t2.parentElement);
    hits.forEach(el => { let L = el.closest('label') || el.parentElement; for (const x of [L, L.parentElement]) { if (!x) continue; x.style.setProperty('display', 'flex', 'important'); x.style.setProperty('flex-direction', 'row', 'important'); x.style.setProperty('flex-wrap', 'nowrap', 'important'); x.style.setProperty('align-items', 'center', 'important'); x.style.setProperty('gap', '8px', 'important'); } el.style.setProperty('margin', '0', 'important'); el.style.setProperty('display', 'inline', 'important'); });
  }
  // 2 券種と倍率を1つの一覧に（候補の下・シャッフルの上）
  let blk = document.getElementById('kp-bets');
  if (!blk) { blk = document.createElement('div'); blk.id = 'kp-bets'; }
  const anchor = lb ? (lb.closest('div') || lb) : null;
  if (anchor && anchor.parentNode && blk.nextSibling !== anchor) anchor.parentNode.insertBefore(blk, anchor);
  else if (!anchor && list) list.after(blk);
  const on = (C.rankBets || ['tri']);
  const sold = RP.BETS.filter(b => on.includes(b[0]) || !H || RP.sells(b[0], H));
  const stake = RP.stakeOn(RP.cfg(), { rp: 'bet' });
  const draft = { type: 'sort', rp: 'bet', bets: sold.map(b => b[0]), c: Array.from({ length: H }, (_, i) => 'h' + i), correct: '' };
  const oddsOf = (k) => {
    try {
      if (k === 'waku' && !RP.oddsOf) {
        const W = RP.wakuOf(H), b = RP.bet('waku', 3, H); const size = (w) => W.filter(x => x === w).length; let c = 0;
        for (let a = 1; a <= 8; a++) for (let z = a; z <= 8; z++) if (a === z ? size(a) >= 2 : size(a) && size(z)) c++;
        return c && b ? Math.max(1.1, Math.floor(b.rate * c * 10) / 10) : '';
      }
      if (RP.oddsOf) { const v = RP.oddsOf(C, k); return v == null ? '' : v; } const v = RP.rawOdds ? RP.rawOdds(draft, k) : RP.odds(draft, k); return v == null ? '' : v;
    } catch (e) { return ''; }
  };
  blk.innerHTML = `<div class="kp-h"><span>券種</span>${stake ? '' : ''}</div>` + sold.map(b => {
    const k = b[0], o = on.includes(k), nm = (RP.bet(k, 3, H) || { name: b[1] }).name;
    return `<div class="kp-row${o ? '' : ' off'}"><span class="kp-l">${nm}</span>${stake ? `<span class="kp-x">×<b>${oddsOf(k)}</b></span>` : ''}<span class="kp-sw" role="switch" aria-checked="${o}"></span></div>`;
  }).join('');
  return 'ok';
};
