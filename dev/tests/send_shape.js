// 確認用: 解答者の「送信」は、どの形式も同じ形・同じ塗り。打って答える欄は送信と同じ高さと角（2027-01-01 持ち主「はい」）
//   選んだ印（パネルのマス・ルーレットのマス）は、端のマスでも切れない
const { OUT, launch, open } = require('./open_lib.js');
const W9 = ['京都府', '大阪', '長嶋茂雄', '図書館', 'ロボット', '広告', 'ウイルス', '富士山', '琵琶湖'];
const CASES = {
  '打つ（スライドショー）': { conf: { mode: 'normal', slideshow: true, slideKind: 'nonstop', writeBy: 'keyboard', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 60 }, q: { type: 'free_written', q: '一番高い山は？', correct: ['富士山'] }, box: '.kb-answer-input' },
  '打つ（一問一答）': { conf: { mode: 'normal', writeBy: 'keyboard' }, q: { type: 'free_written', q: '一番高い山は？', correct: ['富士山'] }, box: '.kb-answer-input' },
  '手書き': { conf: { mode: 'normal' }, q: { type: 'free_written', q: '一番高い山は？', correct: ['富士山'] }, draw: true },
  '数字予想': { conf: { mode: 'normal', nearPin: true }, q: { type: 'free_written', q: '高さは？', correct: ['3776m'] }, type: '3700' },
  '並べ替え': { conf: { mode: 'normal' }, q: { type: 'sort', q: '順に', c: ['い', 'ろ', 'は'], correct: 'ABC' }, tap: '.sort-pick-btn' },
  'ルーレット': { conf: { mode: 'normal' }, q: { type: 'sort', rp: 'rl', q: 'どこ', c: [], correct: '1:1', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['東日本', '西日本'] }, { x: 5, r: 1, c: 3, w: ['新潟', '秋田', '大阪'] }] } }, tap: '.rlb-c' },
  '択一': { conf: { mode: 'normal' }, q: { type: 'choice', q: 'どれ', c: ['い', 'ろ', 'は'], correct: [0, 1], multiCorrect: true }, tap: '.answer-btn' },
};
const MARKS = {
  'パネル': { conf: { mode: 'nominate' }, q: { type: 'multi_oral', panel: true, q: 'パネル', panels: W9.map((a, i) => ({ label: 'ヒント' + (i + 1), pts: 10, answer: a })), c: W9, correct: W9 }, sel: '.pbp-panel.sel', pick: [0, 2, 6, 8] },
  'ルーレット': { conf: { mode: 'normal' }, q: { type: 'sort', rp: 'rl', q: 'どこ', c: [], correct: '1:1', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['東日本', '西日本'] }, { x: 5, r: 1, c: 3, w: ['新潟', '秋田', '大阪'] }] } }, sel: '.rlb-c.is-sel', tap: '.rlb-c' },
};
(async () => {
  const b = await launch(), out = [], looks = {};
  const start = async (c) => {
    const p = await open(b, 1920, 1080, { http: true });
    await p.evaluate(([conf, q]) => { Math.random = () => 0.3; App.State.currentShowId = 'S'; App.Trial.bots = false; App.Trial.begin(conf, [q]); }, [c.conf, c.q]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    for (let i = 0; i < 3; i++) { if (await p.evaluate(() => document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Studio.currentStepId) >= 2) break; await p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()); await p.waitForTimeout(1800); }
    await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-pl'); f.classList.add('au'); f.style.setProperty('width', '390px', 'important'); f.style.setProperty('height', '844px', 'important'); });
    await p.waitForTimeout(700);
    return [p, p.frames().find(f => /autoName/.test(f.url()))];
  };
  const shot = (p, n) => p.screenshot({ path: `${OUT}/send-${n}.png`, clip: { x: 0, y: 0, width: 390, height: 844 } });
  const one = async ([name, c]) => {
    const [p, f] = await start(c);
    if (c.type) await f.fill('.kb-answer-input', c.type);
    if (c.box) { await shot(p, name + '-空'); await f.fill(c.box, '富士山'); }
    if (c.tap) for (let i = 0; i < ((c.q.type === 'sort' && c.q.c.length) || 1); i++) { await f.evaluate(([s, i]) => document.querySelectorAll(s)[i]?.click(), [c.tap, i]); await p.waitForTimeout(200); }
    if (c.draw) await f.evaluate(() => { const cv = document.querySelector('#player-input-container canvas'), r = cv.getBoundingClientRect(), ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 1, isPrimary: true })); ev('pointerdown', 30, 30); ev('pointermove', 90, 60); ev('pointermove', 140, 90); ev('pointerup', 140, 90); });
    await p.waitForTimeout(400); await shot(p, name);
    const r = await f.evaluate((box) => {
      const s = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '送信' && x.offsetParent);
      if (!s) return null;
      const c = getComputedStyle(s), h = Math.round(s.getBoundingClientRect().height), i = box && document.querySelector(box), ic = i && getComputedStyle(i);
      return { h, look: [c.backgroundImage, c.backgroundColor, c.color, c.borderRadius, c.boxShadow, c.fontWeight].join(' '), box: i ? `${Math.round(i.getBoundingClientRect().height)}/${ic.borderRadius}/${Math.round(i.getBoundingClientRect().top - s.getBoundingClientRect().top)}` : '', want: `${h}/${c.borderRadius}/0`, font: ic ? parseFloat(ic.fontSize) : 16 };
    }, c.box || '');
    if (!r) { out.push(`NG ${name}: 送信なし`); return; }
    looks[name] = r.look;
    if (r.h < 44) out.push(`NG ${name}: 低い ${r.h}`);
    if (c.box && (r.box !== r.want || r.font < 16)) out.push(`NG ${name}: 欄 ${r.box} 送信 ${r.want} 字 ${r.font}`);
    await p.context().close();
  };
  // 印の外へのはみ出しが、切り取る親（overflow）の中に収まっているか
  const mark = async ([name, c]) => {
    const [p, f] = await start(c);
    if (c.pick) { await p.evaluate(() => { const S = document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Studio; S.nominatePlayer(Object.keys(S && document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Data.players)[0]); }); await p.waitForTimeout(700); }
    for (const i of c.pick || [0]) {
      if (c.pick) await p.evaluate((i) => document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Studio.pbSelect(i), i); else await f.evaluate((s) => document.querySelector(s)?.click(), c.tap);
      await p.waitForTimeout(700); await shot(p, `${name}-${i}`);
      const r = await f.evaluate((s) => {
        const e = document.querySelector(s); if (!e) return '印なし';
        const c = getComputedStyle(e), px = (c.boxShadow === 'none' ? [] : c.boxShadow.split(/,(?![^(]*\))/)).filter(x => !/inset/.test(x)).map(x => { const n = (x.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []).map(parseFloat); return Math.max(Math.abs(n[0]), Math.abs(n[1])) + (n[3] || 0); });
        const o = Math.max(0, ...px, c.outlineStyle === 'none' ? 0 : parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset)), r = e.getBoundingClientRect();
        for (let a = e.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = a.getBoundingClientRect(); if (r.left - o < q.left - 0.5 || r.right + o > q.right + 0.5 || r.top - o < q.top - 0.5) return `${o}px 外に出て ${a.id || a.className} で切れる`; }
        return '';
      }, c.sel);
      if (r) out.push(`NG ${name} ${i}: ${r}`);
    }
    await p.context().close();
  };
  const jobs = [...Object.entries(CASES).map(x => () => one(x)), ...Object.entries(MARKS).map(x => () => mark(x))];
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
  const kinds = new Set(Object.values(looks));
  if (kinds.size !== 1) out.push(`NG 送信の見た目が形式で違う: ${JSON.stringify(looks, null, 1)}`);
  if ([...kinds].some(k => /gradient/.test(k))) out.push('NG 送信につや');
  console.log(out.join('\n') || 'send shape ok');
  await b.close();
})();
