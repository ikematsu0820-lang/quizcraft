// 作業用（dev・main には入れない）: 案の見た目を作る画面に仮に当てる（撮影のためだけ。本番の直し方は元の行を直す）
window.__rulesProto = function () {
  const root = document.getElementById('creator-inline-rules'); if (!root) return 'no root';
  const $ = (s, r) => (r || root).querySelector(s), $$ = (s, r) => [...(r || root).querySelectorAll(s)];
  const wrap = (k) => document.getElementById('creator-rules-sub-' + k);
  const body = (k) => document.getElementById({ format: 'creator-inline-mode-body', correct: 'creator-inline-correct', wrong: 'creator-inline-wrong-body', win: 'creator-inline-gametype', time: 'creator-inline-timelimit' }[k] || ('rp-sec-' + k));
  const rowBy = (label, r) => $$('.rp-row', r || root).find(x => ((x.querySelector(':scope > .rp-row-label') || {}).textContent || '').trim() === label);
  const head = (k) => wrap(k) && wrap(k).querySelector(':scope > .rp-sec-head');
  const bar = document.getElementById('creator-rules-subtabs');
  const kind = window.App.RulePanel.secKind();
  const isPhone = !!(window.App.CreatorMobile && window.App.CreatorMobile.isMobile());
  const seg = (items, on) => `<div class="rp-tiles rp-seg" data-n="${items.length}">${items.map(t => `<button type="button" class="rp-tile${t === on ? ' on' : ''}"><span class="rp-tile-label">${t}</span></button>`).join('')}</div>`;
  const setBar = () => {
    if (!bar) return;
    const ws = [...root.querySelectorAll('[id^="creator-rules-sub-"]')].filter(w => w !== bar && !w.classList.contains('hidden') && w.querySelector(':scope > .rp-sec-head'));
    bar.innerHTML = ws.map((w, i) => `<button type="button" class="creator-rules-subtab-btn${i ? '' : ' on'}">${w.querySelector(':scope > .rp-sec-head').textContent}</button>`).join('');
  };
  const timeAfterFormat = () => { if (wrap('time') && wrap('format')) wrap('format').after(wrap('time')); };
  if (kind === 'panel') {
    // 2 盤のルールを「盤」へ
    const b = body('board'), w = wrap('board');
    if (b && w) {
      ['#rp-pb-flip', '#rp-pb-line', '#rp-pb-len'].forEach(s => {
        const el = $(s); const r = el && el.closest('.rp-row');
        if (r) { const nx = r.nextElementSibling; b.appendChild(r); if (nx && nx.matches('.rp-result')) b.appendChild(nx); }
      });
      w.classList.remove('hidden'); w.dataset.rpSec = 'board'; if (head('board')) head('board').textContent = '盤';
    }
    // 3 パネルの点を1行に
    const cb = body('correct');
    const hai = rowBy('配点', cb), sei = rowBy('正解', cb), tok = rowBy('得点', cb);
    if (tok) {
      tok.querySelector('.rp-row-body').innerHTML = seg(['マスの点', '枚数', '司会が決める'], 'マスの点');
      if (sei) { sei.querySelector('.rp-row-label').textContent = '点のないマス'; tok.after(sei); }
      if (hai) hai.remove();
    }
    // 4 取ったマスの言葉
    const tm = rowBy('取ったマス');
    if (tm) tm.querySelector('.rp-row-body').innerHTML = seg(['答え', '済', '正解'], '答え');
    // 1 並び: 盤・解答・時間・誤答・取り方
    timeAfterFormat();
    if (wrap('wrong') && wrap('time')) wrap('time').after(wrap('wrong'));
    if (wrap('correct') && wrap('wrong')) wrap('wrong').after(wrap('correct'));
    if (wrap('board') && wrap('format')) wrap('format').before(wrap('board'));
  }
  if (kind === 'card' || kind === 'rank' || kind === 'slide') timeAfterFormat();
  // 13 カードの言葉
  if (kind === 'card') { const r = rowBy('引く順番'); if (r) r.querySelector('.rp-row-label').textContent = '最初の人'; }
  // 5 答える時間を1行に
  $$('.rp-head, .cfg-row-head').forEach(h => {
    if (h.textContent.trim() !== '答える時間') return;
    const r = h.nextElementSibling; h.remove();
    const l = r && r.querySelector('.rp-row-label'); if (l) l.textContent = '答える時間';
  });
  // 6 その場の点を点の見出しの一番下へ
  const hp = $('.rp-host-pts');
  if (hp) { const sec = hp.closest('[id^="creator-inline-"], [id^="rp-sec-"]'); if (sec && sec !== root) sec.appendChild(hp); }
  // 7・8 予想
  if (kind === 'rank') {
    if (rowBy('解答権', body('format')) && !rowBy('入れる時', body('format')) && head('format')) head('format').textContent = '解答';
    const rv = body('reveal'); const r = rv && rv.querySelector('.rp-row');
    if (r && !r.querySelector(':scope > .rp-row-label')) { r.classList.remove('rp-row-full'); r.insertAdjacentHTML('afterbegin', '<span class="rp-row-label">開け方</span>'); }
  }
  // 9 一覧（前の多答）をパネルの見出しに
  if (kind === 'quiz' && document.querySelector('#pb-lay-seg [data-lay="list"].on')) {
    if (head('correct')) head('correct').textContent = '取り方';
    const sh = rowBy('指名した人', body('wrong')); if (sh) body('format').appendChild(sh);
  }
  // 10 PC でも短い選択は横の切り替え
  if (!isPhone) {
    $$('select').forEach(sel => {
      const o = [...sel.options]; if (o.length < 2 || o.length > 3 || o.some(x => x.text.trim().length > 7)) return;
      const r = sel.closest('.rp-row-body'); if (!r) return;
      const pk = sel.nextElementSibling && sel.nextElementSibling.matches('.rp-pick') ? sel.nextElementSibling : null;
      sel.insertAdjacentHTML('afterend', seg(o.map(x => x.text.trim()), (o.find(x => x.selected) || o[0]).text.trim()));
      sel.style.display = 'none'; if (pk) pk.style.display = 'none';
    });
    $$('.rp-pick-list').forEach(t => {
      if (t.querySelectorAll('.rp-tile').length > 4) return;
      t.classList.remove('rp-pick-list'); t.classList.add('rp-seg'); t.style.display = '';
      const pk = t.previousElementSibling; if (pk && pk.matches('.rp-pick')) pk.style.display = 'none';
    });
  }
  // 11 補足の1行の色
  const st = document.createElement('style'); st.textContent = '.rp-result{color:var(--qc-sub)}'; document.head.appendChild(st);
  setBar();
  root.dataset.proto = '1';
  return 'ok ' + kind;
};
// 14 PC の一覧: 3つの切り替えを枠の上にまとめる（形・並べ方・通常/ランキング）
window.__protoListTop = function () {
  const tabs = document.getElementById('pb-style-tabs'), ms = document.getElementById('multi-mode-seg');
  const mon = document.getElementById('creator-monitor-preview'); const frame = mon && mon.parentNode;
  if (!tabs || !frame || !frame.parentNode) return 'no';
  frame.parentNode.insertBefore(tabs, frame);
  if (ms) tabs.appendChild(ms.closest('.pb-style-tabs, div') === tabs ? ms : ms);
  return 'ok';
};
