// 確認用: 流れる4択の「早い者勝ち」と、残り枚数の「？」（2027-01-01 持ち主のカード奪取クイズ）
//   司会者・モニター・解答者3組を本番と同じ画面でつなぎ（local_db.js）、だれがどのカードを取って何点になったかを
//   データベース・司会者・モニター・スマホの4つで比べる。1つでも違えば落ちる
//   ・同じカードを同時に押したら、押した時刻が早い人だけ ・誤答は減点して続き、同じ人がまた取れる ・正解が2枚でも1枚取られたら次へ
//   ・だれも取らなければ次へ ・遅れて届いた押しは1枚前まで ・「1つ戻る」で点が二重に付かない ・「全員」は前のまま
//   ほかに、作る画面（選ぶ・動かない・保存して開き直す・まとめ作成）、司会者なしの部屋、リハーサル
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'flow_grab'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (at, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); console.log(`${g === w ? 'ok' : 'NG'}  ${at}: ${g}`); if (g !== w) bad.push(`${at}: ${g}（${w} のはず）`); };
const PAIRS = ['赤組', '青組', '緑組'], PW = 390, PH = 844;
const Q = (q, c, correct) => ({ type: 'choice', q, c, correct, correctIndex: correct[0], multiCorrect: correct.length > 1, shuffle: false });
const BASE = { mode: 'normal', slideshow: true, slideKind: 'pick', scoreType: 'uniform', uniformPts: 10, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10, flowSec: 2, flowLead: 1 };
const GRAB = { ...BASE, flowBy: 'grab', flowLoss: 5 };

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (view, mob) => {
    const ctx = await b.newContext({ viewport: view, ...(mob ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await sleep(800);
    return p;
  };

  // ---------- 通しで遊ぶ ----------
  //   qs … [{ q, plan(g), want: { 組: [取った番号の並びか答え, 点] }, last: 最後に見えたカード, after(g) }]
  const play = async (name, conf, qs) => {
    const p = await page({ width: 1280 + PW * 3, height: 1520 });
    const id = 'TEST-T1234';
    await p.evaluate(([id, conf, questions]) => {
      window.__trialStore = window.LocalDb.createStore();
      window.LocalDb.client(window.__trialStore).ref(`test_sets/${id}`).set({ title: 'T', config: conf, questions });
      document.body.innerHTML = '<div id="st" style="position:fixed;inset:0;background:#000;z-index:99999"></div>';
      window.__fr = (nm, src, x, y, w, h) => { const f = document.createElement('iframe'); f.name = nm; f.style.cssText = `position:absolute;border:0;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#fff`; document.getElementById('st').appendChild(f); f.src = src; };
      window.__fr('host', `/index.html?local=1&testHost=${id}&tp=0&sid=S`, 0, 720, 1280, 800);
    }, [id, conf, qs.map(x => x.q)]);
    await sleep(2500);
    await p.evaluate(([id, P, w, h]) => {
      window.__fr('mon', `/index.html?local=1&vcode=${id}`, 0, 0, 1280, 720);
      P.forEach((n, i) => window.__fr('pl' + i, `/index.html?local=1&room=${id}&autoName=${encodeURIComponent(n)}`, 1280 + i * w, 0, w, h));
    }, [id, PAIRS, PW, PH]);
    await sleep(3000);
    const F = (n) => p.frames().find(f => f.name() === n);
    const g = {
      room: () => p.evaluate((id) => JSON.parse(JSON.stringify(window.__trialStore.root.rooms[id])), id),
      team: async (n) => Object.values((await g.room()).players).find(x => x.name === n),
      press: () => F('host').evaluate(() => { const x = document.getElementById('console-btn-phase-main'); if (x && !x.disabled) x.click(); return x ? x.textContent.trim() : ''; }),
      back: () => F('host').evaluate(() => window.App.HostConsole.back()),
      shot: (n) => p.screenshot({ path: `${OUT}/${name}-${n}.png` }),
      host: F('host'), mon: F('mon'), pl: (i) => F('pl' + i),
      now: () => F('mon').evaluate(() => (document.querySelector('.fl-monitor .fl-text') || {}).textContent || ''),
      // そのカードが流れるまで待つ
      until: async (word) => { const t = Date.now(); while (Date.now() - t < 20000) { if (await g.now() === word) return true; await sleep(40); } bad.push(`${name}: 「${word}」が流れない`); return false; },
      // 画面のボタンを押す（同時に押す時は並べて）
      //   モニターより少し遅れて描くので、スマホにも同じカードが出てから。並べた順に 40ミリ秒ずつ後に押す
      tap: async (is, key = '取る') => {
        const word = await g.now(), t = Date.now();
        while (Date.now() - t < 800 && (await Promise.all(is.map(i => F('pl' + i).evaluate(() => (document.querySelector('.fl-player .fl-text') || {}).textContent)))).some(x => x !== word)) await sleep(20);
        return p.evaluate(async ([is, key]) => { const out = []; for (const i of is) { const b = [...window.frames['pl' + i].document.querySelectorAll('.fl-player .fl-key')].find(x => x.textContent.trim() === key && !x.disabled); if (b) b.click(); out.push(!!b); await new Promise(r => setTimeout(r, 40)); } return out; }, [is, key]);
      },
      // 遅れて届く押し（本人の端末が書く物と同じ形で、直接書く）
      late: (n, i, ago) => p.evaluate(([id, n, i, ago]) => {
        const r = window.__trialStore.root.rooms[id], k = Object.keys(r.players).find(x => r.players[x].name === n), t = Date.now();
        window.LocalDb.client(window.__trialStore).ref(`rooms/${id}/players/${k}/ngPick`).set({ q: r.status.qIndex, i, t, at: t - ago });
      }, [id, n, i, ago]),
      // 取った直後に、どの画面も同じ人・同じ〇✕を見せているか
      took: async (word, n, ok) => {
        const t = Date.now(); let got = '';
        const want = [word + n + (ok ? '〇' : '✕'), ...PAIRS.map(() => n + (ok ? '〇' : '✕'))].join(' ');
        while (Date.now() - t < 1100) {
          const one = (f) => f.evaluate(() => { const t = document.querySelector('.fl-took'); return t ? t.textContent.trim() + (t.classList.contains('is-ok') ? '〇' : '✕') : 'なし'; });
          got = [await g.now() + await one(F('mon')), ...await Promise.all([0, 1, 2].map(i => one(F('pl' + i))))].join(' ');
          if (got === want) break;
          await sleep(40);
        }
        same(`${name} 「${word}」を取った人`, got, want);
      },
    };
    let was = [0, 0, 0]; // 前の問題までの合計
    for (let qi = 0; qi < qs.length; qi++) {
      const x = qs[qi], at = `${name} Q${qi + 1}`;
      for (let k = 0; k < 12; k++) { const st = (await g.room()).status || {}; if (st.step === 'reveal_q' && st.qIndex === qi && st.timer) break; await g.press(); await sleep(400); }
      const seen = new Set(), eye = setInterval(async () => { try { const w = await g.now(); if (w) seen.add(w); } catch (e) {} }, 120);
      await x.plan(g);
      const t0 = Date.now(); let st;
      while ((st = (await g.room()).status || {}).step !== 'closed' && st.step !== 'reveal_correct' && Date.now() - t0 < 25000) await sleep(80);
      if (st.step !== 'closed') bad.push(`${at}: 締め切りにならない（${st.step}）`);
      clearInterval(eye); await sleep(400);
      if (x.seen) same(`${at} 流れたカード`, [...seen].filter(w => x.q.c.includes(w)), x.seen);
      if (x.closed) await x.closed(g);
      for (let k = 0; k < 6; k++) { if (((await g.room()).status || {}).step === 'reveal_correct') break; await g.press(); await sleep(900); }
      await sleep(2000); await g.shot(`q${qi + 1}-answer`);
      const look = async () => {
        const R = await g.room(), grab = conf.flowBy === 'grab';
        const mon = await F('mon').evaluate(() => ({ names: [...document.querySelectorAll('#viewer-main-text .rv-name')].map(x => x.textContent.trim()), stamps: [...document.querySelectorAll('.choice-item')].map(x => [...x.querySelectorAll('.rv-stamp')].map(s => s.textContent)) }));
        const host = await F('host').evaluate(() => [...document.querySelectorAll('#hc-list .desk-row, .desk-row')].filter((x, i, a) => a.indexOf(x) === i).map(x => ({ name: (x.querySelector('.dr-name') || {}).textContent, text: x.textContent.replace(/\s+/g, ' '), mark: ((x.querySelector('.dr-mark') || {}).textContent || '').trim(), takes: [...x.querySelectorAll('.dr-takes .dr-tag')].map(t => t.textContent).join(' ') })));
        const head = await F('host').evaluate(() => (document.querySelector('#console-desk-head em') || {}).textContent || ''), cards = [0, 0];
        const diff = [], res = {};
        for (let i = 0; i < 3; i++) {
          const n = PAIRS[i], d = Object.values(R.players).find(x => x.name === n), a = d.lastAnswer ?? null, total = d.periodScore || 0, gain = total - was[i];
          res[n] = [a, gain, total];
          const list = (a === null ? [] : [].concat(a)).map(Number).filter(k => k >= 0), hit = list.some(k => x.q.correct.includes(k)), h = host.find(v => v.name === n);
          const word = hit ? '正解' : list.length ? '不正解' : '未解答';
          const pl = await F('pl' + i).evaluate(() => ({ total: Number((document.querySelector('#current-score-value') || {}).textContent), badge: (document.querySelector('.result-badge') || {}).textContent || '', gain: (document.querySelector('.pl-gain b') || {}).textContent || '', text: (document.querySelector('.result-answers') || {}).textContent || '' }));
          if (!(grab && !list.length) && pl.badge !== word) diff.push(`${n} スマホ「${pl.badge}」記録「${word}」`);
          if (pl.total !== total) diff.push(`${n} スマホの合計 ${pl.total} 記録 ${total}`);
          if (gain && !pl.gain.replace('−', '-').includes(String(gain))) diff.push(`${n} スマホ ${pl.gain} 記録 ${gain}`);
          // 早い者勝ち: 司会者には、取ったカードごとに〇✕（「A✕ B〇」。まとめて1つの〇✕にしない 2027-01-01 持ち主）
          if (grab) { list.forEach(k => { cards[x.q.correct.includes(k) ? 0 : 1]++; }); const want = list.map(k => `${'ABCDEFGH'[k]}${x.q.correct.includes(k) ? '〇' : '✕'}`).join(' '); if ((h ? h.takes : '') !== want || (h && h.mark)) diff.push(`${n} 司会者「${h ? h.takes || h.mark : 'なし'}」記録「${want}」`); }
          else if (list.length ? !h || h.mark !== (hit ? '〇' : '✕') : h && /〇|✕/.test(h.mark)) diff.push(`${n} 司会者 ${h ? h.mark : 'なし'} 記録 ${word}`);
          list.forEach(k => {
            if (!mon.stamps[k] || !mon.stamps[k].includes(n)) diff.push(`${n} モニターの印が ${x.q.c[k]} に無い`);
            if (!pl.text.includes(x.q.c[k])) diff.push(`${n} スマホの結果に ${x.q.c[k]} が無い`);
          });
          mon.stamps.forEach((s, k) => { if (s.includes(n) && !list.includes(k)) diff.push(`${n} 取っていない ${x.q.c[k]} にモニターの印`); });
          if (hit ? !mon.names.some(v => v.startsWith(n) && (gain <= 0 || v === `${n}+${gain}`)) : mon.names.some(v => v.startsWith(n))) diff.push(`${n} モニター ${mon.names.join('・')} 記録 ${gain}`);
        }
        if (grab && head !== `正解 ${cards[0]}・不正解 ${cards[1]}`) diff.push(`司会者の数「${head}」記録 ${cards.join('・')}`);
        diff.forEach(d => bad.push(`${at} 食い違い: ${d}`));
        console.log(`${at}: モニター ${JSON.stringify(mon)} / 司会者 ${host.map(h => h.text).join(' | ')} / 食い違い ${diff.join('、') || 'なし'}`);
        return res;
      };
      const r = await look();
      same(`${at} 記録`, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.slice(0, 2)])), x.want);
      if (x.total) same(`${at} 合計`, PAIRS.map(n => r[n][2]), x.total);
      if (x.after) await x.after(g, r, look);
      was = PAIRS.map(n => r[n][2]);
      await g.press(); await sleep(500);
    }
    await p.context().close();
  };

  const FLAG = Q('3色使われている国旗は？', ['日本', 'フランス', 'スイス', 'イタリア', 'カナダ'], [1, 3]);
  await Promise.all([
    play('早い者', { ...GRAB, flowHide: true }, [
      { q: FLAG, seen: ['日本', 'フランス'], want: { 赤組: [null, 0], 青組: [[0, 1], 5], 緑組: [null, 0] }, total: [0, 5, 0],
        plan: async (g) => {
          await g.until('日本'); await g.shot('q1-flow');
          same('早い者 残り枚数', [await g.mon.evaluate(() => document.querySelector('.fl-dots').textContent), await g.pl(0).evaluate(() => document.querySelector('.fl-count').textContent)], ['1 / ?', '1 / ?']);
          same('早い者 残り時間も出さない', [await g.mon.evaluate(() => !!document.querySelector('.tv-root')), await g.pl(0).evaluate(() => { const c = document.getElementById('pl-clock'); return !!(c && c.offsetParent); })], [false, false]);
          await g.tap([1]); await g.took('日本', '青組', false); await g.shot('q1-miss');
          // 正解のカードを青と赤が同時に押す。先に押した青が取る
          await g.until('フランス'); await sleep(200);
          await g.pl(2).evaluate(() => { window.__cardTop = Math.round(document.querySelector('.fl-player .fl-now').getBoundingClientRect().top); });
          same('早い者 誤答の人もまた押せる', await g.tap([1, 0]), [true, true]);
          const top = () => g.pl(2).evaluate(() => Math.round(document.querySelector('.fl-player .fl-now').getBoundingClientRect().top));
          const t0 = await g.pl(2).evaluate(() => window.__cardTop);
          await g.took('フランス', '青組', true); await sleep(300); await g.shot('q1-take');
          same('早い者 取った時にカードが動かない', await top(), t0);
          same('早い者 取った人は暗くしない', await g.pl(2).evaluate(() => getComputedStyle(document.getElementById('player-input-container')).opacity), '1');
        },
        closed: async (g) => { same('早い者 残りは出さない', await g.now(), 'フランス'); },
        after: async (g, r, look) => {
          await g.back(); await sleep(900);
          const b = await g.room();
          same('1つ戻る', [b.status.step, b.status.takenChoices, Object.values(b.players).map(x => x.periodScore || 0).sort()], ['closed', [0, 1], [0, 0, 0]]);
          for (let k = 0; k < 4; k++) { if (((await g.room()).status || {}).step === 'reveal_correct') break; await g.press(); await sleep(900); }
          await sleep(1800);
          same('1つ戻る → もう一度 正解', await look(), r);
        } },
      // だれも取らない
      { q: Q('首都が海に面している国は？', ['スイス', '日本', 'チェコ'], [1]), seen: ['スイス', '日本', 'チェコ'], want: { 赤組: [null, 0], 青組: [null, 0], 緑組: [null, 0] }, total: [0, 5, 0], plan: async () => {} },
      // 遅れて届いた押し: 1枚前は受ける、2枚前は受けない
      { q: Q('赤道が通る国は？', ['エジプト', 'インド', 'チリ', 'ケニア'], [3]), seen: ['エジプト', 'インド', 'チリ', 'ケニア'], want: { 赤組: [null, 0], 青組: [[0], -5], 緑組: [[3], 10] }, total: [0, 0, 10],
        plan: async (g) => {
          await g.until('インド'); await g.late('青組', 0, 200); await g.took('エジプト', '青組', false);
          await g.until('ケニア'); await g.late('赤組', 1, 200); await sleep(500);
          same('早い者 2枚前の押しは消える', [(await g.team('赤組')).ngPick ?? null, (await g.team('赤組')).lastAnswer ?? null], [null, null]);
          await g.tap([2]); await g.took('ケニア', '緑組', true);
        } },
      // 早く押した方が後から届いても、早く押した方が取る
      { q: Q('いちばん南の国は？', ['ペルー', 'チリ'], [1]), want: { 赤組: [[1], 10], 青組: [null, 0], 緑組: [null, 0] }, total: [10, 0, 10],
        plan: async (g) => { await g.until('チリ'); await sleep(300); await g.late('青組', 1, 0); await g.late('赤組', 1, 150); await g.took('チリ', '赤組', true); } },
    ]),
    // 全員（前のまま）: 正解が2枚ならどちらでも正解。残り枚数を隠す時は、最後の1枚もスルーできる
    play('全員', { ...BASE, flowHide: true }, [
      { q: FLAG, seen: FLAG.c, want: { 赤組: [1, 10], 青組: [3, 10], 緑組: [2, 0] },
        plan: async (g) => { await g.until('フランス'); await g.tap([0], 'これ'); await g.until('スイス'); await g.tap([2], 'これ'); await g.until('イタリア'); await g.tap([1], 'これ'); } },
      { q: Q('赤道が通る国は？', ['エジプト', 'ケニア'], [1]), want: { 赤組: [null, 0], 青組: [1, 10], 緑組: [null, 0] },
        plan: async (g) => { await g.until('エジプト'); await g.tap([0], 'スルー'); await g.until('ケニア'); await g.shot('q2-flow'); await g.tap([0], 'スルー'); await g.tap([1], 'これ'); } },
    ]),
  ]);

  // ---------- 作る画面 ----------
  for (const mob of [true, false]) {
    const at = mob ? 'スマホ' : 'PC', p = await page(mob ? { width: 390, height: 844 } : { width: 1280, height: 800 }, mob);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="slide_flow"]').click(); }); await sleep(900);
    // スマホはルールのシート、PCは右の欄の見出しを開く
    const rules = async () => { await p.evaluate((mob) => { if (mob) return App.CreatorMobile.openSheet('rules', 'format'); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }, mob); await sleep(600); };
    await rules();
    const val = (n, v) => p.evaluate(([n, v]) => { const x = document.querySelector(`#creator-inline-rules [data-rp="${n}"][data-val="${v}"]`); if (!x || !x.getClientRects().length) return false; x.click(); return true; }, [n, v]);
    const box = () => p.evaluate(() => ['flowby', 'flowhide'].flatMap(n => [...document.querySelectorAll(`#creator-inline-rules [data-rp="${n}"]`)].map(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); })));
    const conf = () => p.evaluate(() => { const c = App.Data.currentConfig; return [c.flowBy || '', c.flowLoss ?? '', !!c.flowHide]; });
    const b0 = await box(); await p.screenshot({ path: `${OUT}/作る-${at}-全員.png` });
    same(`${at} 初め`, await conf(), ['', '', false]);
    same(`${at} 選ぶ`, [await val('flowby', 'grab'), await val('flowhide', 'hide')], [true, true]); await sleep(300);
    same(`${at} 並びは動かない`, await box(), b0);
    same(`${at} 選んだ後`, await conf(), ['grab', 1, true]);
    same(`${at} 誤答の行`, await p.evaluate(() => { const r = document.getElementById('rp-flow-loss'); return !!(r && r.getClientRects().length); }), true);
    if (!mob) { await sleep(700); same('PC 右上の絵も「？」', await p.evaluate(() => [...document.querySelectorAll('#cp-thumb-stage iframe')].map(x => (x.contentDocument.querySelector('.fl-dots') || {}).textContent || '').join('')), '1 / ?'); }
    await p.screenshot({ path: `${OUT}/作る-${at}-早い者勝ち.png` });
    if (mob) { await p.evaluate(() => App.CreatorMobile.closeSheet && App.CreatorMobile.closeSheet()); await sleep(400); }
    // まとめ作成: * を2つ付けると正解が2枚 → 保存する形 → 開き直しても同じ
    await p.evaluate((mob) => document.getElementById(mob ? 'cm-bulk-btn' : 'cp-bulk-btn').click(), mob); await sleep(600);
    await p.evaluate(() => {
      const bulk = document.getElementById('creator-bulk-input');
      bulk.value = '3色の国旗は？\n日本\n*フランス\nスイス\n*イタリア';
      bulk.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('creator-bulk-add-btn').click();
    }); await sleep(700);
    const saved = await p.evaluate(() => JSON.parse(JSON.stringify({ title: 'T', config: App.Data.currentConfig, questions: App.Data.createdQuestions.map(q => App.CreatorMobile.dress(q)) })));
    same(`${at} まとめ作成で正解2枚`, saved.questions.map(q => [q.correct, !!q.multiCorrect]), [[[1, 3], true]]);
    await p.evaluate((s) => App.Creator.loadSet('k', s), saved); await sleep(700);
    same(`${at} 開き直し`, await conf(), ['grab', 1, true]);
    same(`${at} 開いただけで変わらない`, await p.evaluate(() => App.Creator.hasUnsavedWork()), false);
    // 全員に戻すと、早い者勝ちの印は残らない
    await rules();
    await val('flowby', 'all'); await val('flowhide', 'show'); await sleep(200);
    same(`${at} 全員に戻す`, (await conf()).filter((x, i) => i !== 1), ['', false]);
    await p.context().close();
  }

  // ---------- 司会者なしの部屋 ----------
  {
    const p = await page({ width: 390, height: 844 }, true);
    await p.evaluate(([conf, qs]) => {
      window.open = () => null; App.State.currentShowId = 'U2'; App.AutoHost.WAIT = { 1: 300, 2: 300, 4: 500, 5: 500, other: 500 };
      App.AutoHost.start({ title: 'T', config: conf, questions: qs });
    }, [{ ...GRAB, flowSec: 1.5 }, [FLAG, Q('首都が海に面している国は？', ['スイス', '日本'], [1])]]);
    await sleep(1500);
    const room = await p.evaluate(() => App.State.currentRoomId);
    await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/bot`).set({ name: 'はなこ', isAlive: true, periodScore: 0 }), room); await sleep(500);
    await p.fill('#ah-name', 'たろう'); await p.evaluate(() => document.querySelector('.ah-go').click());
    // 1問目: たろうが 日本（誤答）→ フランス（正解）。2問目: はなこが 日本（正解）
    const t0 = Date.now(), did = new Set();
    while (Date.now() - t0 < 60000 && !(await p.evaluate(() => App.AutoHost.finished))) {
      const s = await p.evaluate(() => ({ qi: App.State.currentQIndex, now: (document.querySelector('.fl-player .fl-text') || {}).textContent || '' })), k = `${s.qi}${s.now}`;
      if (!did.has(k) && ['0日本', '0フランス'].includes(k)) { if (await p.evaluate(() => { const x = document.querySelector('.fl-player .fl-go:not([disabled])'); if (x) x.click(); return !!x; })) did.add(k); }
      if (!did.has(k) && k === '1日本') { did.add(k); await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/bot/ngPick`).set({ q: 1, i: 1, t: Date.now(), at: Date.now() }), room); }
      await sleep(80);
    }
    same('司会者なし 合計', await p.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(x => `${x.name}${x.periodScore || 0}`).sort(), room), ['たろう5', 'はなこ10'].sort());
    await p.context().close();
  }

  // ---------- リハーサル（仮の参加者も取る） ----------
  {
    const p = await page({ width: 1280, height: 900 });
    await p.evaluate(([conf, q]) => { window.__botRight = true; App.State.currentShowId = 'S'; App.Trial.begin(conf, [q]); }, [GRAB, FLAG]);
    await sleep(2500);
    let r = {};
    for (let i = 0; i < 60; i++) {
      r = await p.evaluate(() => { const s = window.__trialStore.root.rooms, x = s[Object.keys(s)[0]]; return { step: x.status.step, took: x.status.takenChoices || [], by: Object.values(x.status.takenBy || {}), pts: Object.values(x.players || {}).filter(v => v.periodScore).map(v => [v.name, v.periodScore]) }; });
      if (r.step === 'reveal_correct') break;
      if (!['reveal_q'].includes(r.step)) await p.evaluate(() => document.querySelectorAll('#trial-ov .tr-b')[0]?.click());
      await sleep(500);
    }
    await p.screenshot({ path: `${OUT}/リハーサル.png` });
    same('リハーサル', [r.step, r.took, r.pts], ['reveal_correct', [1], [[r.by[0], 10]]]);
    await p.context().close();
  }

  await b.close();
  bad.forEach(x => console.log('NG ' + x));
  console.log(bad.length ? 'flow grab NG' : 'flow grab ok');
  process.exit(bad.length ? 1 : 0);
})();
