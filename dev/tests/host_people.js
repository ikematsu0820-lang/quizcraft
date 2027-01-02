// 確認用: 司会者の画面の上の帯（2027-01-01 持ち主「はい」）
//   1. PC（2列）で参加者を開いても、問題・上の帯のボタン・進行ボタンが動かない。右の列だけが入れ替わる。1列の画面は参加者だけのページ
//   2. 見出しの番号は、どの形式もモニター・開始ボタンと同じ「第◯問」
const { OUT, launch, host, goStep } = require('./open_lib.js');
const A = ['札幌', '仙台', '名古屋', '東京'], pn = (o) => ({ type: 'multi_oral', panel: true, q: '盤', c: A, correct: A, panels: A.map((a, i) => ({ label: '問' + i, answer: a, pts: 10 })), ...o });
const QS = [{ type: 'free_oral', q: '一番高い山は？', correct: ['富士山'] }, pn({}), pn({ panelSay: true }), { type: 'choice', mode: 'dobon', multi: true, q: 'ドボン', c: A, correct: [1] }];
(async () => {
  const b = await launch(), out = [];
  const seen = (p) => p.evaluate(() => {
    const at = (s) => { const e = document.querySelector(s); if (!e || !e.offsetParent || getComputedStyle(e).visibility === 'hidden') return 'なし'; const r = e.getBoundingClientRect(); return `${Math.round(r.right)},${Math.round(r.top)}`; };
    return { '参加者のボタン': at('#console-participants-toggle'), '…': at('#hc-more'), '問題': at('#console-card-question'), '進行ボタン': at('#console-btn-phase-main'), list: at('#console-participants-page'), desk: at('.simple-player-section'), over: document.documentElement.scrollWidth > innerWidth };
  });
  // 出題の動きが落ち着いてから測る（混んでいる機械では0.5秒で終わらない）
  const still = async (p) => { let a = JSON.stringify(await seen(p)); for (let i = 0, n = 0; i < 25 && n < 4; i++) { await p.waitForTimeout(200); const z = JSON.stringify(await seen(p)); n = z === a ? n + 1 : 0; a = z; } return JSON.parse(a); };
  await Promise.all([[1280, 800], [1100, 800], [1024, 768], [390, 844]].map(async ([W, H]) => {
    const p = await host(b, W, H, { mode: 'normal' }, [{ type: 'choice', q: 'どっち', c: ['A', 'B'], correct: [0] }, { type: 'choice', q: 'どっち', c: ['A', 'B'], correct: [0] }]);
    await goStep(p, 2); await p.waitForTimeout(500);
    const a = await still(p); await p.screenshot({ path: `${OUT}/host-people-${W}-0.png` });
    // PCの小さなモニターは、この部屋の問題を映している（参加者を開いても見えたまま）
    const mon = async () => { const f = p.frames().find(x => /vcode=/.test(x.url())); return f ? f.evaluate(() => `${document.querySelector('.qd-ov') ? '窓「' + document.querySelector('.qd-ov').innerText.trim().slice(0, 14) + '」' : ''}${!document.getElementById('viewer-main-view').classList.contains('hidden') && /どっち/.test(document.getElementById('viewer-main-view').innerText) ? '' : '問題なし'}`) : 'なし'; };
    if (W >= 1100) { let m = 'なし'; for (let i = 0; i < 20 && (m = await mon()); i++) await p.waitForTimeout(300); if (m) out.push(`NG ${W} 小さなモニター ${m}`); }
    await p.click('#console-participants-toggle'); await p.waitForTimeout(300);
    const c = await still(p); await p.screenshot({ path: `${OUT}/host-people-${W}-1.png` });
    const keys = ['参加者のボタン', '…'].concat(W >= 1100 ? ['問題', '進行ボタン'] : []);
    keys.forEach(k => { if (a[k] !== c[k] || a[k] === 'なし') out.push(`NG ${W} ${k}が動いた ${a[k]} → ${c[k]}`); });
    if (c.list === 'なし' || c.desk !== 'なし' || c.over) out.push(`NG ${W} 参加者の一覧 ${JSON.stringify(c)}`);
    if (W < 1100 && (c['問題'] !== 'なし' || c['進行ボタン'] !== 'なし')) out.push(`NG ${W} 1列の画面は参加者だけ ${JSON.stringify(c)}`);
    await p.click('#console-participants-toggle'); await p.waitForTimeout(300);
    { const z = await still(p); if (JSON.stringify(a) !== JSON.stringify(z)) out.push(`NG ${W} 閉じても戻らない ${JSON.stringify([a, z])}`); }
    // 最終結果の間も同じ: 順位の所に参加者の一覧が出て（2027-01-02 前は「閉じる」に変わるだけ）、閉じると順位に戻る
    await p.evaluate(() => App.Studio._revealFinalRanking()); await p.waitForTimeout(300);
    const fin = () => p.evaluate(() => ['#host-final-board', '#console-participants-page'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.height ? `${Math.round(r.left)},${Math.round(r.top)}` : 'なし'; }).concat(document.querySelectorAll('#console-participants-grid .pp-row').length).join(' '));
    const f0 = await fin(); await p.click('#console-participants-toggle'); await p.waitForTimeout(300); const f1 = await fin(); await p.screenshot({ path: `${OUT}/host-people-${W}-final.png` });
    await p.click('#console-participants-toggle'); await p.waitForTimeout(300); const f2 = await fin(), [board, , n] = f0.split(' ');
    if (board === 'なし' || f0 !== `${board} なし ${n}` || f2 !== f0 || !/^なし \d+,\d+ 3$/.test(f1) || (W >= 1100 && f1 !== `なし ${board} 3`)) out.push(`NG ${W} 最終結果の参加者 ${f0} → ${f1} → ${f2}`);
  }));
  // 指名の遊び方: 「押して指名」は問題を出している間だけ。最終結果では、開いても点だけ（2027-01-02 持ち主「ほかも全部はい」。最後の問題の場面が残っていて出ていた）
  await Promise.all([[1280, 800], [390, 844]].map(async ([W, H]) => {
    const p = await host(b, W, H, { mode: 'nominate' }, [{ type: 'free_oral', q: 'Q', correct: ['a'] }]); await goStep(p, 2); await p.waitForTimeout(500);
    const list = async () => { await p.evaluate(() => App.Studio.toggleParticipantsPage(true)); await p.waitForTimeout(200); const t = await p.evaluate(() => [[...document.querySelectorAll('#console-participants-grid .pp-meta')].map(e => e.textContent.trim()).join('/'), document.querySelectorAll('#console-participants-grid [data-nominate]').length].join(' ')); await p.evaluate(() => App.Studio.toggleParticipantsPage(false)); return t; };
    const q = await list(); await p.evaluate(() => App.Studio._revealFinalRanking()); await p.waitForTimeout(300); const f = await list();
    if (!/^(押して指名・\d+点\/?)+ [1-9]/.test(q)) out.push(`NG ${W} 問題の間の指名 ${q}`); if (!/^(\d+点\/?)+ 0$/.test(f)) out.push(`NG ${W} 最終結果の一覧 ${f}`);
  }));
  // 見出しの番号（1枚だけのセットは「全1問」を付けない。続きの番号は第7問から）
  await Promise.all([[QS, 0], [QS, 6], [[pn({})], 0], [[pn({ panelSay: true })], 6]].map(async ([qs, base]) => {
    const p = await host(b, 1280, 800, { mode: 'turn', qNumBase: base }, qs);
    for (let i = 0; i < qs.length; i++) {
      const r = await p.evaluate(([i, base]) => {
        App.Data.currentConfig.qNumBase = base; App.State.currentQIndex = i; App.HostConsole.updateProgress(1);
        return [document.querySelector('#studio-q-number-large b').textContent, (document.querySelector('#studio-q-number-large .hc-of') || {}).textContent || '', App.Studio.qNumLabel(App.Data.studioQuestions[i])];
      }, [i, base]);
      const n = qs.length, of = n < 2 ? '' : base ? `／第${base + 1}〜${base + n}問` : `／全${n}問`;
      if (r[0] !== `第${base + i + 1}問` || r[0] !== r[2] || r[1] !== of) out.push(`NG 番号 ${JSON.stringify(r)}`);
    }
  }));
  console.log(out.join('\n') || 'host people ok');
  await b.close();
})();
