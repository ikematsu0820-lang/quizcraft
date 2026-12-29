// 作業用（dev・main には入れない）: 右の設定欄の案を仮に当てる（撮影用。本物の直し方ではない）
(function () {
  const css = `
  #cp-center-head{display:flex;align-items:center}
  #cp-center-head #creator-preview-slide-tabs{margin:0 0 0 auto !important;padding:0 !important;gap:18px !important;justify-content:flex-end !important;border:none !important}
  #cp-center-head #creator-preview-slide-tabs::before{content:none !important}
  .pp-row{display:flex;align-items:center;gap:10px;min-height:36px;margin:0;--btn-minh:30px}
  .pp-row + .pp-row{margin-top:2px}
  .pp-l{flex:0 0 72px;color:#8b8b95;font-size:var(--fs-sm);white-space:nowrap}
  .pp-c{flex:1 1 auto;display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:nowrap}
  #cp-right .pp-c .ds-chip{flex:0 0 28px;width:28px !important;height:28px !important;min-height:28px !important;align-self:center}
  #cp-right .pp-c .ds-seg button{min-height:28px !important;height:28px;padding:0 8px;white-space:nowrap}
  #cp-right .pp-c .ds-seg{flex:0 0 auto}
  .pp-val{display:flex;align-items:center;gap:6px;color:#e5e5e8;font-size:var(--fs-sm);height:32px;padding:0 4px;background:none;border:none}
  .pp-val svg{color:#8b8b95}
  #cp-right #design-subtab-body{padding:6px 12px 16px !important}
  #cp-right #design-subtab-body .ds-sec-h, #cp-right #design-subtab-body .ds-ihead{color:#e5e5e8 !important;font-size:var(--fs-sm) !important;margin:6px 0 4px !important}
  #cp-right #design-subtab-body .ds-sec + .ds-sec{margin-top:20px !important}
  #cp-right .rp-tile{white-space:nowrap;border:none !important;box-shadow:none !important;min-height:40px !important;height:40px !important;padding:0 4px !important;background:#1d1d22 !important;color:#c9c9cf !important}
  #cp-right .rp-tile.on{background:#2c2c33 !important;color:#fff !important}
  #cp-right .rp-tile .rp-tile-sub{display:none !important}
  #cp-right button[data-fx-key], #cp-right button[data-timer-style], #cp-right button[data-bridge-style]{background:#1d1d22 !important;color:#c9c9cf !important;padding:0 4px !important;height:40px}
  #cp-right button[data-fx-key][aria-pressed="true"], #cp-right button[data-timer-style][aria-pressed="true"], #cp-right button[data-bridge-style][aria-pressed="true"]{background:#2c2c33 !important;color:#fff !important}
  #cp-right [data-logo-pick], #cp-right [data-bgimg-pick], #cp-right .ds-qbg-pick{border:none !important;background:#222228 !important;height:32px !important;min-height:32px !important;width:auto !important;padding:0 12px !important}
  #cp-right .rv-flag small, #cp-right label small{display:none !important}
  #cp-right .rv-flag{display:flex !important;width:100%}
  #cp-right #design-look-details{display:none !important}
  #cp-right .rp-head{color:#8b8b95 !important}
  #creator-view:is([data-pp-scene=title],[data-pp-scene=bridge],[data-pp-scene=result]) #cp-right .design-subtab-btn[data-tab=reveal]{display:none !important}
  #cp-right [data-logo-pick]{white-space:nowrap}
  #cp-right .rp-tile .rp-tile-label{font-size:13px;white-space:nowrap}
  `;
  const chev = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
  const seg = (opts, cur) => `<div class="ds-seg" role="radiogroup">${opts.map(o => `<button type="button" class="${o === cur ? 'on' : ''}">${o}</button>`).join('')}</div>`;
  const val = (t) => `<span class="pp-val">${t}${chev}</span>`;
  const row = (l, inner) => { const d = document.createElement('div'); d.className = 'pp-row'; d.innerHTML = `<span class="pp-l">${l}</span><div class="pp-c"></div>`; if (typeof inner === 'string') d.lastChild.innerHTML = inner; else inner.forEach(n => d.lastChild.appendChild(n)); return d; };
  const selToCtl = (sel) => {
    const opts = [...sel.options].map(o => o.text.trim()); const cur = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text.trim() : '';
    const w = opts.join('').length;
    const t = document.createElement('div');
    t.innerHTML = (opts.length <= 4 && w <= 14) ? seg(opts, cur) : val(cur);
    return t.firstChild;
  };
  const SC = () => (window.App.Creator && window.App.Creator.previewSlide) || 'question';
  window.__rightProto = function () {
    try {
      if (!document.getElementById('pp-style')) { const s = document.createElement('style'); s.id = 'pp-style'; s.textContent = css; document.head.appendChild(s); }
      const R = document.getElementById('cp-right'); if (!R) return 'no right';
      // 1 場面の切り替えをプレビューの上へ
      const st = document.getElementById('creator-preview-slide-tabs'), head = document.getElementById('cp-center-head');
      if (st && head && st.parentNode !== head && R.contains(st)) head.appendChild(st);
      const cv = document.getElementById('creator-view'); if (cv) cv.dataset.ppScene = SC();
      // 2 正解発表は問題・正解の場面だけ
      const rv = R.querySelector('.design-subtab-btn[data-tab="reveal"]');
      if (rv) rv.style.display = ['title', 'bridge', 'result'].includes(SC()) ? 'none' : '';
      const body = R.querySelector('#design-subtab-body'); if (!body || body.classList.contains('hidden')) return 'ok';
      if (body.querySelector('.pp-mark')) return 'ok';
      const mk = document.createElement('i'); mk.className = 'pp-mark'; mk.hidden = true; body.appendChild(mk);
      // 5 編集中の行・説明の文
      body.querySelectorAll('.ds-target-tag').forEach(t => { const p = t.parentElement; if (p) p.remove(); });
      body.querySelectorAll('p').forEach(p => { if (/^※|空欄で|は、|できます|ます。/.test(p.textContent.trim())) p.remove(); });
      body.querySelectorAll('.rule-adv-note').forEach(p => p.remove());
      body.querySelectorAll('b + span').forEach(s => { if (/時$|瞬間$/.test(s.textContent.trim())) s.remove(); });
      body.querySelectorAll('b').forEach(b => { if (b.textContent.trim() === '正解発表') { const p = b.parentElement; if (p && p.children.length <= 2) p.remove(); else b.remove(); } });
      body.querySelectorAll('span').forEach(s => { if (/^番組ロゴやスポンサー/.test(s.textContent.trim())) s.remove(); });
      body.querySelectorAll('input[type=text]').forEach(i => { if (/^すみに出す|^空欄なら/.test(i.placeholder)) i.placeholder = ''; });
      // 4 文字（図の切り替え）にも名前を左に
      body.querySelectorAll('.ds-irow').forEach(ir => {
        const kids = [...ir.children]; const frag = document.createDocumentFragment();
        const NAME = { '文字色': '色', 'サイズ': '大きさ', '向き': '向き', '左右': '揃え', '上下': '揃え', '記号の色': '記号の色', '記号の種類': '記号' };
        const groups = [];
        kids.forEach(k => { const t = k.getAttribute('title') || k.getAttribute('aria-label') || ''; const n = NAME[t] || t || ''; const g = groups.find(x => x.n === n); if (g) g.k.push(k); else groups.push({ n, k: [k] }); });
        groups.forEach(g => frag.appendChild(row(g.n, g.k)));
        ir.replaceWith(frag);
      });
      // 3 色の四角＋下に名前＋プルダウン → 名前を左・操作を右の1行
      body.querySelectorAll('.ds-cell').forEach(cell => {
        const cap = [...cell.querySelectorAll(':scope > span, :scope > div > span')].pop();
        const label = cap ? cap.textContent.trim() : '';
        const ctl = cell.querySelector('select, button, input');
        if (!ctl) return;
        let node;
        if (ctl.tagName === 'SELECT') node = selToCtl(ctl);
        else if (ctl.tagName === 'BUTTON' && ctl.dataset.colorSwatchKey) { node = document.createElement('button'); node.className = 'ds-chip'; node.style.background = ctl.style.background || getComputedStyle(ctl).backgroundColor; }
        else node = ctl;
        const sec = cell.closest('.ds-sec'); const h = sec && sec.querySelector('.ds-sec-h'); const ht = h ? h.textContent.trim() : '';
        let lb = label; if (ht && lb.startsWith(ht)) lb = lb.slice(ht.length).replace(/^の/, ''); else if (ht && lb.startsWith(ht.replace(/文$/, ''))) lb = lb.slice(ht.replace(/文$/, '').length).replace(/^の/, '');
        cell.replaceWith(row(lb || label, [node]));
      });
      body.querySelectorAll('[data-bgimg-pick]').forEach(b => { let c = b; while (c.parentElement && !c.parentElement.querySelector(':scope > span, :scope > div > span') && c.parentElement !== body) c = c.parentElement; const box = c.parentElement && c.parentElement !== body ? c.parentElement : c; if (box.closest('.pp-row')) return; const lab = [...box.querySelectorAll('span')].find(x => x.textContent.trim() === '背景画像'); if (lab) { box.replaceWith(row('画像', [b])); } });
      // 画像を選ぶ（背景画像）とこの問題だけの背景
      body.querySelectorAll('.ds-qbg-label').forEach(l => { const p = l.parentElement; const b = p && p.querySelector('.ds-qbg-pick'); if (b) p.replaceWith(row('この問題だけ', [b])); });
      body.querySelectorAll('#design-grid-config-btn').forEach(b => { const sp = b.querySelectorAll('span'); const t = (sp.length ? sp[sp.length - 1].textContent : '') || '自動'; b.replaceWith(row('配置', val(t))); });
      body.querySelectorAll('select').forEach(sel => { if (sel.closest('.pp-row')) return; sel.replaceWith(selToCtl(sel)); });
      // 名前のない包みの行（div:has(> .pp-row)）を縦に
      body.querySelectorAll('div').forEach(d => { if ([...d.children].some(c => c.classList.contains('pp-row')) && !d.classList.contains('pp-c')) { d.style.display = 'block'; d.style.margin = '0'; } });
      // 8 詳細設定 → 文字・枠背景へ
      const tab = (R.querySelector('.design-subtab-btn.on') || {}).dataset?.tab;
      const box = body.querySelector('.ds-sec:last-of-type') || body;
      if (tab === 'text' && SC() === 'question') {
        const s = document.createElement('section'); s.className = 'ds-sec'; s.innerHTML = '<div class="ds-sec-h">書体・飾り</div>';
        [row('書体', val('標準')), row('飾り', val('なし')), row('縁', seg(['なし', '細い', '太い'], '')), row('影', val('テーマ標準'))].forEach(n => s.appendChild(n));
        body.appendChild(s);
      }
      if (tab === 'object' && SC() === 'question' && window.App.Creator && (window.App.Creator.currentType || '').startsWith('choice')) {
        const s = body.querySelector('.ds-sec:nth-of-type(2)') || body;
        [row('ボタンの形', val('シンプル')), row('並び', seg(['縦1列', '2×2', '横1列'], '縦1列')), row('色', seg(['テーマ色', '4色'], 'テーマ色'))].forEach(n => s.appendChild(n));
      }
      if (tab === 'object' && SC() === 'question') {
        const s = body.querySelector('.ds-sec') || body;
        const at = s.querySelector('.pp-row:nth-of-type(3)');
        [row('見せ方', val('枠'))].forEach(n => s.insertBefore(n, s.querySelector('.ds-sec-h') ? s.querySelector('.ds-sec-h').nextSibling : s.firstChild));
      }
      if (tab === 'theme') {
        const s = document.createElement('div'); s.style.marginTop = '16px';
        s.innerHTML = '<div class="ds-ihead" style="color:#e5e5e8">色</div>';
        [row('アクセント', '<button class="ds-chip" style="background:#c9a24a"></button>'), row('正解・不正解', '<button class="ds-chip" style="background:#3fae6a"></button><button class="ds-chip" style="background:#d9534f"></button>')].forEach(n => s.appendChild(n));
        const logo = body.querySelector('[data-logo-pick]'); if (logo) { const w = logo.parentElement; const r = row('ロゴ', [logo]); w.replaceWith(r); const inp = r.parentElement.querySelector('input[type=text]'); if (inp) { const r2 = row('すみの文字', []); inp.replaceWith(r2); r2.lastChild.appendChild(inp); inp.style.flex = '1 1 auto'; } }
        body.appendChild(s);
      }
      return 'ok';
    } catch (e) { return 'err ' + e.message; }
  };
})();
