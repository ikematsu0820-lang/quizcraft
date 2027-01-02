// スマホの下から出るシート: 上に留める帯（見出し・デザインの見本）は、シートの端から端まで・すき間なし・シートと同じ地（2027-01-02 持ち主「テーマは3つともはい」の1つ目）
//   前は中身の幅だけだったので、下を通る選んだ印の金の枠（外へ4px）が、見本の左に出ていた。
//   ・シートは全部（デザインの2つの側の全部の見出し・音と演出・ルール・まとめ作成・セットの設定）、形式は全部、大きさは2つ
//   ・選んだ印の枠は、シートの端で切れない
const { launch, open } = require('./open_lib.js'), L = require('./scene_real_lib.js');
(async () => {
  const b = await launch(), bad = new Set(); let seen = 0, rings = 0;
  for (const [W, H] of [[390, 844], [375, 667]]) {
    const p = await open(b, W, H);
    const forms = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type));
    for (const t of W === 390 ? forms : ['choice', 'panel_quiz', 'deck']) {
      await L.pick(p, t);
      const r = await p.evaluate(async ([q, t]) => {
        const M = App.CreatorMobile, D = App.Data, out = [], wait = (n) => new Promise(r => setTimeout(r, n)); let n = 0, k = 0;
        D.createdQuestions = [q]; M.showList();
        const panel = () => document.querySelector('#cm-sheet .cm-sheet-panel');
        const look = async (name) => {
          const P = panel(), box = P.getBoundingClientRect(), R = box.left + P.clientWidth; n++;
          const pins = [...P.querySelectorAll('*')].filter(e => getComputedStyle(e).position === 'sticky' && e.getClientRects().length && parseFloat(getComputedStyle(e).top) >= 0);
          if (!pins.length) out.push(`${name}: 留めた見出しが無い`);
          for (let y = 0; ; y += 90) {
            P.scrollTop = y; await new Promise(r => requestAnimationFrame(r));
            let low = box.top;
            for (const e of pins) {
              const c = e.getBoundingClientRect(), s = getComputedStyle(e), id = e.id || e.className;
              if (c.left > box.left + 0.5 || c.right < R - 0.5) out.push(`${name}: ${id} がシートの端まで無い（左 ${(c.left - box.left).toFixed(0)}・右 ${(R - c.right).toFixed(0)}）`);
              if (s.backgroundColor !== getComputedStyle(P).backgroundColor) out.push(`${name}: ${id} の地がシートと違う（${s.backgroundColor}）`);
              if (c.top > low + 0.5) out.push(`${name}: ${id} の上にすき間`);
              low = Math.max(low, c.bottom);
            }
            if (P.scrollTop < y || y > 4000) break;
          }
          for (const e of P.querySelectorAll('*')) { // 選んだ印の枠
            const s = getComputedStyle(e); if (s.outlineStyle === 'none' || /, 0\)$/.test(s.outlineColor) || !parseFloat(s.outlineWidth) || !e.getClientRects().length) continue;
            const g = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset), c = e.getBoundingClientRect(); k++;
            if (c.left - g < box.left || c.right + g > R) out.push(`${name}: 選んだ印の枠がシートの端で切れる`);
          }
        };
        for (const [mode, side] of [['look', 'off'], ['look', 'on'], ['fx', '']]) {
          M.openSheet('design', mode); await wait(60); if (side) { document.querySelector(`#cm-sheet [data-free="${side}"]`)?.click(); await wait(40); }
          for (const tab of [...document.querySelectorAll('#cm-sheet .design-subtab-btn')].map(x => x.dataset.tab)) { document.querySelector(`#cm-sheet .design-subtab-btn[data-tab="${tab}"]`).click(); await wait(30); await look(`${t} デザイン ${mode} ${side} ${tab}`); }
          M.closeSheet();
        }
        for (const s of ['rules', 'bulk', 'menu']) { M.openSheet(s); await wait(60); await look(`${t} ${s}`); M.closeSheet(); }
        return { out, n, k };
      }, [JSON.parse(JSON.stringify(L.FIX[t] || L.FIX.choice)), t]);
      seen += r.n; rings += r.k; r.out.forEach(x => bad.add(`${W} ${x}`));
    }
    await p.context().close();
  }
  await b.close();
  if (!rings) bad.add('選んだ印の枠が1つも見つからない');
  [...bad].slice(0, 40).forEach(x => console.log('NG ' + x));
  console.log(bad.size ? `sheet edge: 合わない所 ${bad.size}` : `sheet edge ok（シート ${seen}・印 ${rings}）`); process.exit(bad.size ? 1 : 0);
})();
