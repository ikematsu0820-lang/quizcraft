// 確認用: スライドショーの流れる問題を、本番と同じ画面で通しで遊ぶ（2026-12-31 スルー・流れる2択・問題を読む時間）
//   司会者・モニター・解答者3組を、端末の中だけのデータベース（local_db.js）でつなぎ、
//   どの画面も同じ答え・同じ点を見せているかを比べる。「食い違い」は、どれか1つの画面だけ直した時に出る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'flow_corners'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = [];
// 組ごとの [答え, 点]（未解答は null）
const WANT = {
  '4択1': [[3, 10], [0, 0], [null, 0]], // スルーだけの赤は4つ目が答え。見ているだけの緑には点が入らない
  '4択2': [[1, 10], [3, 0], [3, 0]],
  '2択1': [['01010', 50], ['01011', 20], ['01_1_', 15]], // 5点×5＋25、4つ合い、3つ合い
};
const PAIRS = ['赤組', '青組', '緑組'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const [PW, PH] = (process.env.PHONE || '390x844').split('x').map(Number);

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  // plan … 組ごとに { 言葉: 押す物の名前（配列なら順に） }
  const play = async (name, conf, questions, plan) => {
    const ctx = await b.newContext({ viewport: { width: 1280 + PW * 3, height: 1520 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto(APP); await sleep(800);
    // 文字だけの問題は、まとめ作成に貼った文字として読む
    questions = await p.evaluate(qs => qs.map(q => typeof q === 'string' ? { type: 'choice', ...App.Flow.twoRead(q.split('\n')) } : q), questions);
    const id = 'TEST-T1234';
    await p.evaluate(([id, conf, questions]) => {
      window.__trialStore = window.LocalDb.createStore();
      window.LocalDb.client(window.__trialStore).ref(`test_sets/${id}`).set({ title: 'T', config: conf, questions });
      document.body.innerHTML = '<div id="st" style="position:fixed;inset:0;background:#000;z-index:99999"></div>';
      window.__fr = (nm, src, x, y, w, h) => { const f = document.createElement('iframe'); f.name = nm; f.style.cssText = `position:absolute;border:0;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#fff`; document.getElementById('st').appendChild(f); f.src = src; };
      window.__fr('host', `/index.html?local=1&testHost=${id}&tp=0&sid=S`, 0, 720, 1280, 800);
    }, [id, conf, questions]);
    await sleep(2500);
    await p.evaluate(([id, P, w, h]) => {
      window.__fr('mon', `/index.html?local=1&vcode=${id}`, 0, 0, 1280, 720);
      P.forEach((n, i) => window.__fr('pl' + i, `/index.html?local=1&room=${id}&autoName=${encodeURIComponent(n)}`, 1280 + i * w, 0, w, h));
    }, [id, PAIRS, PW, PH]);
    await sleep(3000);
    const F = (n) => p.frames().find(f => f.name() === n);
    const room = () => p.evaluate((id) => JSON.parse(JSON.stringify(window.__trialStore.root.rooms[id])), id);
    const press = () => F('host').evaluate(() => { const x = document.getElementById('console-btn-phase-main'); if (x && !x.disabled) x.click(); return x ? x.textContent.trim() : ''; });
    const shot = (n) => p.screenshot({ path: `${OUT}/${name}-${n}.png` });
    for (let qi = 0; qi < questions.length; qi++) {
      const pushed = PAIRS.map(() => ({})), seen = [], dead = new Set();
      let ask = 0, first = 0, wait = '', shown = new Set();
      const t0 = Date.now();
      while (Date.now() - t0 < 30000) {
        const st = (await room()).status || {};
        const on = st.step === 'reveal_q' && st.qIndex === qi && st.timer;
        if (!on) { if (st.step === 'closed' && ask) break; if (!ask) { await press(); await sleep(400); } continue; }
        if (!ask) ask = Date.now();
        const mon = await F('mon').evaluate(() => (document.querySelector('.fl-monitor .fl-now') || {}).textContent || '');
        if (mon === 'まもなく' && !wait) { wait = mon; await shot(`q${qi + 1}-read`); }
        if (questions[qi].c.includes(mon) && !seen.includes(mon)) { if (!first) first = Date.now(); seen.push(mon); }
        for (let i = 0; i < 3; i++) {
          const r = await F('pl' + i).evaluate(([plan, done]) => {
            const now = (document.querySelector('.fl-player .fl-text') || {}).textContent || '';
            const list = [].concat(plan[now] || []), n = done[now] || 0;
            const btn = n < list.length && [...document.querySelectorAll('.fl-player .fl-key')].find(x => !x.disabled && x.textContent.trim() === list[n]);
            if (btn) btn.click();
            return { now, hit: !!btn, change: [...document.querySelectorAll('#player-game-view button')].filter(x => x.offsetParent).map(x => x.textContent.trim()).filter(t => /変更|選び直/.test(t)) };
          }, [plan[qi][i] || {}, pushed[i]]);
          if (r.hit) pushed[i][r.now] = (pushed[i][r.now] || 0) + 1;
          r.change.forEach(t => dead.add(t));
        }
        if (seen.length === 2 && !shown.has(2)) { shown.add(2); await sleep(120); await shot(`q${qi + 1}-flow`); }
        await sleep(60);
      }
      await sleep(500);
      const before = Object.values((await room()).players).map(x => `${x.name}${x.lastAnswer === undefined || x.lastAnswer === null ? '-' : x.lastAnswer}`).sort().join(' ');
      // 正解の画面まで進める
      const steps = [];
      const stepNow = async () => ((await room()).status || {}).step;
      for (let k = 0; k < 6; k++) { // 押した後は、場面が替わるまで待つ（混んでいる時に、正解が出る前に「次の問題へ」まで押していた）
        const was = await stepNow(); if (was === 'reveal_correct') break;
        // もう「次の問題へ」になっている時は押さずに、記録が追いつくのを待つ（混むと、ボタンの言葉の方が先に替わる）
        const label = await F('host').evaluate(() => (document.getElementById('console-btn-phase-main') || {}).textContent || '');
        if (/^\s*(次の問題へ|最終結果へ)/.test(label)) { await sleep(900); continue; }
        steps.push(await press()); await sleep(900);
        for (let w = 0; w < 30 && await stepNow() === was; w++) await sleep(100);
      }
      await sleep(2200);
      await shot(`q${qi + 1}-answer`);
      const R = await room();
      const P = PAIRS.map(n => Object.values(R.players).find(x => x.name === n));
      const db = P.map(x => ({ name: x.name, ans: x.lastAnswer ?? null, res: x.lastResult, gain: Number(x.lastGain) || 0, part: Number(x.partialHits) || 0, total: x.periodScore || 0 }));
      const mon = await F('mon').evaluate(() => [...document.querySelectorAll('#viewer-main-text .rv-name')].map(x => x.textContent.trim()));
      const monAns = await F('mon').evaluate(() => { const t = document.querySelector('.fl-cols'); return t ? [...t.children].map(c => [...c.children].map(x => x.textContent).join(' ')).join(' | ') : [...document.querySelectorAll('.choice-item')].filter(x => x.style.opacity === '1' && x.style.fontWeight === '900').map(x => x.textContent.trim()).join(); });
      const stamps = await F('mon').evaluate(() => [...document.querySelectorAll('.choice-item')].map(x => [...x.querySelectorAll('.rv-stamp')].map(s => s.textContent)));
      const host = await F('host').evaluate(() => [...document.querySelectorAll('#hc-list .desk-row, .desk-row')].filter((x, i, a) => a.indexOf(x) === i).map(x => ({ name: (x.querySelector('.dr-name') || {}).textContent, tag: (x.querySelector('.dr-tag') || {}).textContent || '', mark: ((x.querySelector('.dr-mark') || {}).textContent || '').trim() })));
      const pl = [];
      for (let i = 0; i < 3; i++) pl.push(await F('pl' + i).evaluate(() => ({ badge: (document.querySelector('.result-badge') || {}).textContent || '', gain: ((document.querySelector('.pl-gain b') || {}).textContent || ''), rows: [...document.querySelectorAll('.pl-ans-list .sort-res-item')].map(x => x.classList.contains('is-hit') ? '○' : x.classList.contains('is-miss') ? '×' : '・').join(''), text: (document.querySelector('.result-answers') || {}).textContent || '' })));
      // 食い違い: 記録・司会者・モニター・解答者が、同じ答えと点か
      const diff = [], q = questions[qi];
      db.forEach((d, i) => {
        const h = host.find(x => x.name === d.name), hits = q.sides ? [...String(d.ans || '')].filter((x, k) => x === q.correct[k]).length : 0;
        const word = d.res === 'win' ? '正解' : d.part ? '部分点' : d.ans === null ? '未解答' : '不正解';
        if (pl[i].badge !== word) diff.push(`${d.name} 解答者「${pl[i].badge}」記録「${word}」`);
        if (d.gain && !pl[i].gain.includes(String(d.gain))) diff.push(`${d.name} 解答者 ${pl[i].gain} 記録 ${d.gain}`);
        if (d.ans === null ? h : !h || h.mark !== (d.res === 'win' ? '〇' : d.part ? '△' : '✕')) diff.push(`${d.name} 司会者 ${h ? h.mark : 'なし'} 記録 ${word}`);
        if (d.gain > 0 ? !mon.includes(`${d.name}+${d.gain}`) : mon.some(x => x.startsWith(d.name))) diff.push(`${d.name} モニター ${mon.join('・')} 記録 ${d.gain}`);
        if (q.sides) {
          if (h && h.tag !== `${hits}/${q.c.length}`) diff.push(`${d.name} 司会者 ${h.tag} 記録 ${hits}`);
          if (d.ans !== null && pl[i].rows.split('○').length - 1 !== hits) diff.push(`${d.name} 解答者 ${pl[i].rows} 記録 ${hits}`);
        } else if (d.ans !== null) {
          if (!stamps[d.ans] || !stamps[d.ans].includes(d.name)) diff.push(`${d.name} モニターの印が ${q.c[d.ans]} に無い`);
          if (!pl[i].text.includes(q.c[d.ans])) diff.push(`${d.name} 解答者の画面に ${q.c[d.ans]} が無い`);
        } else if (stamps.some(s => s.includes(d.name))) diff.push(`${d.name} 見ていただけなのにモニターに印`);
      });
      if (wait !== 'まもなく' || first - ask < 1500) bad.push(`${name} Q${qi + 1}: 問題を読む間が無い`);
      if (seen.join() !== q.c.join()) bad.push(`${name} Q${qi + 1}: 流れた ${seen.join()}`);
      if (dead.size) bad.push(`${name} Q${qi + 1}: 「${[...dead].join()}」が出た`);
      db.forEach((d, i) => { const [a, g] = WANT[`${name}${qi + 1}`][i]; if (d.ans !== a || d.gain !== g) bad.push(`${name} Q${qi + 1} ${d.name}: ${d.ans} ${d.gain}点（${a} ${g}点のはず）`); });
      diff.forEach(x => bad.push(`${name} Q${qi + 1} 食い違い: ${x}`));
      console.log(`${name} Q${qi + 1}: 読む ${wait ? `${((first - ask) / 1000).toFixed(0)}秒` : 'なし'} | 流れた ${seen.join(',')} | 締め切り ${before} | 進行 ${steps.join('→')} | 正解 ${monAns} | ${db.map(d => `${d.name} ${d.ans === null ? '-' : d.ans} ${d.gain}点 計${d.total}`).join(' / ')} | 変更 ${[...dead].join() || 'なし'} | 食い違い ${diff.join('、') || 'なし'}`);
      await press(); await sleep(500);
    }
    await ctx.close();
  };

  // 1枚の秒は、混んでいる台でも3組ぶん押し終わる長さにする（1.5秒だと、試験が押しそびれて落ちた）
  const base = { mode: 'normal', slideshow: true, scoreType: 'uniform', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10 };
  const T = '湖か国か', all = { 琵琶湖: '湖', カナダ: '国', サロマ湖: '湖', 中国: '国', 霞ヶ浦: '湖' };
  await Promise.all([
    play('4択', { ...base, slideKind: 'pick', flowSec: 2.5, flowLead: 3, uniformPts: 10 }, [
      { type: 'choice', q: '世界でいちばん面積の大きい国は？', c: ['カナダ', '中国', 'アメリカ', 'ロシア'], correct: [3], correctIndex: 3, shuffle: false },
      { type: 'choice', q: '日本でいちばん面積の大きい湖は？', c: ['霞ヶ浦', '琵琶湖', 'サロマ湖', '猪苗代湖'], correct: [1], correctIndex: 1, shuffle: false },
    ], [
      // 赤: 3つともスルー（4つ目が答えになる）、青: 1つ目で決める、緑: 見ているだけ
      [{ カナダ: 'スルー', 中国: 'スルー', アメリカ: 'スルー' }, { カナダ: 'これ', 中国: 'これ' }, {}],
      // 赤: 1つスルーして2つ目で決める、青: 1つだけスルーして、あとは押さない、緑: スルーした物はもう選べない
      [{ 霞ヶ浦: 'スルー', 琵琶湖: 'これ' }, { 霞ヶ浦: 'スルー' }, { 琵琶湖: ['スルー', 'これ'] }],
    ]),
    play('2択', { ...base, slideKind: 'two', flowSec: 2.5, flowLead: 3, uniformPts: 5, flowAllBonus: 25 }, [
      [T, '湖／国', ...Object.entries(all).map(([w, g]) => `${w}：${g}`)].join('\n'),
    ], [
      // 赤: 全部合う、青: 1つ変えて合い・1つ間違い、緑: 2つ押さない
      [all, { ...all, カナダ: ['湖', '国'], 霞ヶ浦: '国' }, { 琵琶湖: '湖', カナダ: '国', 中国: '国' }],
    ]),
  ]);
  await b.close();
  bad.forEach(x => console.log('NG ' + x));
  console.log(bad.length ? 'flow corners NG' : 'flow corners ok');
  process.exit(bad.length ? 1 : 0);
})();
