// 案（作業用）
(function () {
  // スマホの問題文の欄に改行のボタン（押すと書いている所に改行。Enter は今どおり次の欄へ）
  const setup = () => {
  const wrap = document.querySelector('#cs-screen .cs-qwrap');
  if (wrap && !wrap.querySelector('.cs-qbr')) {
    const q = wrap.querySelector('.cs-q');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cs-qbr'; b.textContent = '改行';
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 欄から焦点を外さない
    b.addEventListener('click', () => {
      const s = q.selectionStart, t = q.selectionEnd;
      q.setRangeText('\n', s, t, 'end'); q.dispatchEvent(new Event('input', { bubbles: true })); q.focus();
    });
    wrap.appendChild(b);
    q.addEventListener('focus', () => wrap.classList.add('lb-on'));
    q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== q) wrap.classList.remove('lb-on'); }, 0));
    if (document.activeElement === q) wrap.classList.add('lb-on');
  }
  };
  setup();
  new MutationObserver(setup).observe(document.body, { childList: true, subtree: true });
  // モニターのパネルの問題: 行ごとに数えて、一番大きな字に
  const PB = window.App && window.App.PanelBoard;
  if (PB && PB._pbQFit && !PB._lbPatched) {
    PB._lbPatched = true;
    const orig = PB._pbQFit;
    PB._pbQFit = function (root) {
      orig.call(this, root);
      const card = root.querySelector('.pbv .pbv-qcard:not(.mini)'), txt = card && card.querySelector('.pbv-qtext'), th = root.querySelector('.pbv .pbv-theme');
      if (!txt || !th || !/\n/.test(txt.textContent)) return;
      const k = parseFloat(getComputedStyle(th).fontSize) / 5;
      const cs = getComputedStyle(card), img = card.querySelector('.pbv-qimg');
      const w = (card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / k;
      const h = (card.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / k * (img ? 0.5 : 1) - (img ? 3 : 0);
      const Ls = txt.textContent.split('\n').map(l => Math.max(1, [...l].reduce((n, ch) => n + (/[ -~｡-ﾟ]/.test(ch) ? 0.55 : 1), 0)));
      const ok = (f) => Ls.reduce((n, L) => n + Math.max(1, Math.ceil(L * f / (w * 0.94))), 0) * f * 1.35 <= h;
      let lo = 1, hi = 12;
      if (ok(hi)) lo = hi; else for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
      txt.style.fontSize = `${lo.toFixed(2)}cqh`;
      const room = h * k, hh = txt.offsetHeight;
      if (hh > room && hh > 0) txt.style.fontSize = `${(lo * Math.max(0.5, Math.sqrt(room / hh)) * 0.97).toFixed(2)}cqh`;
    };
  }
})();
