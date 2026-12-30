// F 欄を押したら、その1枚を表の上の端に合わせる（見出しが半分隠れない）
document.addEventListener('focusin', (e) => {
  const blk = e.target.closest && e.target.closest('#cs-pop .csp-blk');
  if (!blk) return;
  const body = blk.closest('.csp-body');
  const go = () => { if (blk.offsetHeight <= body.clientHeight) body.scrollTop = blk.offsetTop - body.offsetTop - 4; };
  requestAnimationFrame(go); setTimeout(go, 120);
}, true);
