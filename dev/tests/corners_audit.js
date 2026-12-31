// 作業用（dev・main には入れない）: 「1つずつ通り過ぎる4択」と「5秒で左右に分ける」を今の形で通しで遊ぶ（2026-12-31 の検証）
//   司会者・モニター・解答者3組を本番と同じ画面で並べ、端末の中だけのデータベース（local_db.js）でつなぐ
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'corners'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT);
const PAIRS = ['赤組', '青組', '緑組'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const only = (process.env.ONLY || '').split(',').filter(Boolean);

(async () => {
  const b = await chromium.launch();
  const newCtx = async (o) => { const c = await b.newContext(o); await c.addInitScript({ path: FAKEFB }); await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); return c; };

  // plan(info) … { pair, q, step, item, el } を見て、押す物の名前（文字）か null を返す
  const play = async (name, conf, questions, plan, opt = {}) => {
    if (only.length && !only.includes(name)) return;
    console.log(`\n===== ${name} ${opt.auto ? '司会者なし' : '司会者あり'} ${JSON.stringify(conf)}`);
    const ctx = await newCtx({ viewport: { width: 2450, height: 1520 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', name, e.message));
    try {
      await p.goto(APP); await p.waitForTimeout(800);
      let id = 'TEST-T1234';
      await p.evaluate(([id, conf, questions, auto]) => {
        window.__trialStore = window.LocalDb.createStore();
        window.__sdb = window.LocalDb.client(window.__trialStore);
        window.__sdb.ref(`test_sets/${id}`).set({ title: 'T', config: conf, questions });
        document.body.innerHTML = '<div id="st" style="position:fixed;inset:0;background:#000;z-index:99999"></div>';
        window.__fr = (nm, src, x, y, w, h) => { const f = document.createElement('iframe'); f.name = nm; f.style.cssText = `position:absolute;border:0;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#fff`; document.getElementById('st').appendChild(f); f.src = src; };
        window.__fr('host', auto ? `/index.html?local=1` : `/index.html?local=1&testHost=${id}&tp=0&sid=S`, 0, 720, 1280, 800);
      }, [id, conf, questions, !!opt.auto]);
      await p.waitForTimeout(2500);
      const F = (n) => p.frames().find(f => f.name() === n);
      if (opt.auto) {
        await F('host').evaluate(([c, qs]) => { window.App.State.currentShowId = 'S'; window.App.AutoHost.start({ title: 'T', config: c, questions: qs }); }, [conf, questions]);
        await p.waitForTimeout(2000);
        id = await F('host').evaluate(() => window.App.State.currentRoomId);
      }
      await p.evaluate(([id, P, auto]) => {
        window.__fr('mon', `/index.html?local=1&vcode=${id}`, 0, 0, 1280, 720);
        P.forEach((n, i) => { if (auto && i === 0) return; window.__fr('pl' + i, `/index.html?local=1&room=${id}&autoName=${encodeURIComponent(n)}`, 1280 + i * 390, 0, 390, 720); });
      }, [id, PAIRS, !!opt.auto]);
      await p.waitForTimeout(3500);
      const joined = await p.evaluate((id) => Object.values((window.__trialStore.root.rooms[id] || {}).players || {}).map(x => x.name).join(','), id);
      console.log('参加', joined);
      let hostPress = 0;
      if (opt.auto) { await F('host').fill('#ah-name', PAIRS[0]); await F('host').evaluate(() => document.querySelector('.ah-go').click()); }
      const t0 = Date.now(); let last = {}; const tried = {}; let shots = 0; let endAt = 0;
      const log = (k, v) => { if (last[k] !== v) { last[k] = v; console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${k}: ${v}`); return true; } return false; };
      const shot = async (n) => { shots++; await p.screenshot({ path: `${OUT}/${name}-${String(shots).padStart(2, '0')}-${n}.png` }); };
      const pressHost = () => F('host').evaluate(() => { const x = document.getElementById('console-btn-phase-main'); if (x && !x.disabled) { x.click(); return x.textContent.trim(); } return ''; });
      const pf = (i) => opt.auto && i === 0 ? F('host') : F('pl' + i);
      while (Date.now() - t0 < (opt.max || 90000)) {
        const st = await p.evaluate((id) => { const r = window.__trialStore.root.rooms[id] || {}; const s = r.status || {}; return { q: s.qIndex, step: s.step, flow: !!(s.timer && s.timer.flow), remain: s.timer && s.timer.remainMs, players: Object.values(r.players || {}).map(x => `${x.name} 答${JSON.stringify(x.lastAnswer ?? null)} ${x.lastResult || '-'} ${x.periodScore || 0}点`).sort().join(' / ') }; }, id);
        const mon = await F('mon').evaluate(() => { const n = document.querySelector('.fl-monitor .fl-now'); return n && n.offsetParent ? n.textContent.trim() : ''; }).catch(() => '');
        const lab = await F('host').evaluate(() => { const x = document.getElementById('console-btn-phase-main'); return x ? x.textContent.trim() : ''; });
        if (log('場面', `Q${(st.q ?? -1) + 1} ${st.step}`)) { await sleep(500); await shot(`q${(st.q ?? -1) + 1}-${st.step}`); }
        if (log('流れ', mon)) { if (mon) await shot('item'); }
        log('点', st.players); log('進行', lab);
        for (let i = 0; i < 3; i++) {
          const el = await pf(i).evaluate(() => { const vis = x => x.offsetParent && !x.disabled; return { now: ((document.querySelector('.fl-player .fl-now') || {}).textContent || '').trim(), btns: [...document.querySelectorAll('#player-game-view button')].filter(vis).map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean) }; }).catch(() => ({ now: '', btns: [] }));
          log(PAIRS[i] + 'の押せる物', el.btns.join('|'));
          const key = `${i}:${st.q}`; tried[key] = tried[key] || [];
          const want = ['answering', 'question', 'reveal_q'].includes(st.step) ? plan({ pair: i, q: st.q, item: el.now, done: tried[key], btns: el.btns }) : null;
          if (want) {
            const ok = await pf(i).evaluate((w) => { const x = [...document.querySelectorAll('#player-game-view button')].find(x => x.offsetParent && !x.disabled && x.textContent.replace(/\s+/g, ' ').trim().endsWith(w)); if (x) { x.click(); return true; } return false; }, want);
            if (ok) { tried[key].push(want); console.log(`   ${((Date.now() - t0) / 1000).toFixed(1)}s ${PAIRS[i]} 「${el.now}」で「${want}」を押した`); }
          }
        }
        if (!opt.auto) {
          const started = st.step && !['standby', 'waiting', 'lobby'].includes(st.step);
          const manual = opt.manual;
          if (manual ? (st.step !== 'answering' && Date.now() - (last._p || 0) > 2500) : (!last._started || (/最終結果/.test(lab) && Date.now() - (last._p || 0) > 2500))) {
            const x = await pressHost(); if (x) { hostPress++; last._p = Date.now(); console.log(`   司会者「${x}」`); if (/開始/.test(x) || st.step === 'reveal_q') last._started = true; await sleep(300); }
          }
        }
        if (/final|ranking|result/.test(st.step || '') && !endAt) endAt = Date.now();
        if (endAt && Date.now() - endAt > 9000) break;
        await sleep(120);
      }
      await shot('end');
      console.log('司会者が押した回数', hostPress);
      const chips = await F('host').evaluate(() => [...document.querySelectorAll('#hc-pts button')].filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|')).catch(() => '');
      console.log('終わりの点の札', chips);
    } catch (e) { console.log('STOP', name, e.message.slice(0, 300)); }
    await ctx.close();
  };

  // ---- 1つずつ通り過ぎる4択 ----
  const slide = { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 4, scoreType: 'uniform', uniformPts: 10 };
  const SQ = [
    { type: 'choice', q: '日本でいちばん面積の大きい湖は？', c: ['霞ヶ浦', '琵琶湖', 'サロマ湖', '猪苗代湖'], correct: [1], correctIndex: 1, mode: 'single', shuffle: false },
    { type: 'choice', q: '世界でいちばん面積の大きい国は？', c: ['カナダ', '中国', 'アメリカ', 'ロシア'], correct: [3], correctIndex: 3, mode: 'single', shuffle: false },
  ];
  const sp = [{ 0: '琵琶湖', 1: 'ロシア' }, { 0: '霞ヶ浦' }, { 1: 'アメリカ' }]; // 赤: 2問とも当たり／青: 1問目は外れ、2問目は最後までスルー／緑: 1問目はスルー、2問目は外れ
  const slidePlan = ({ pair, q, item, done }) => (sp[pair][q] && item === sp[pair][q] ? 'これ' : null) || (pair === 1 && q === 0 && item === '琵琶湖' ? 'これ' : null);
  await play('through', slide, SQ, slidePlan, { max: 80000 });
  // 1組だけが答える（1組1問ずつ順番に回す時）
  await play('through-one', slide, [SQ[0]], ({ pair, item }) => pair === 0 && item === '琵琶湖' ? 'これ' : null, { max: 40000 });

  // ---- 5秒で左右に分ける ----
  const two = { mode: 'normal', scoreType: 'uniform', uniformPts: 5, allCorrectBonus: 25, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 5 };
  const W = [['大阪府', 1], ['神奈川県', 0], ['沖縄県', 0], ['香川県', 1], ['鳥取県', 0]];
  const L = ['東京都より広い', '東京都より狭い'];
  const HQ = W.map(([q, k]) => ({ type: 'choice', q, c: L, correct: [k], correctIndex: k, mode: 'single', shuffle: false }));
  const holePlan = ({ pair, q, done }) => { if (done.length || q === undefined || !W[q]) return null; const k = W[q][1]; if (pair === 0) return L[k]; if (pair === 1) return L[q === 2 ? 1 - k : k]; return q === 3 ? null : L[k]; };
  await play('hole-auto', two, HQ, holePlan, { auto: true, max: 110000 });
  await play('hole-host', two, HQ, holePlan, { manual: true, max: 110000 });
  // 決めてから送る（送信の前は左右を変えられる）
  let step2 = {};
  await play('hole-send', Object.assign({}, two, { oneTapSubmit: false }), HQ.slice(0, 2), ({ pair, q, done, btns }) => {
    if (W[q] === undefined) return null; const k = W[q][1];
    if (pair === 0) return done.length === 0 ? L[1 - k] : done.length === 1 ? L[k] : done.length === 2 ? '送信' : null; // 反対 → 正しい方 → 送信
    if (pair === 1) return done.length === 0 ? L[k] : null; // 選んだだけで送信しない
    return null;
  }, { auto: true, max: 50000 });

  // ---- 作る画面で同じ物を作れるか ----
  if (!only.length || only.includes('make')) for (const [w, h] of [[1280, 800], [390, 844]]) {
    const ctx = await newCtx(w < 768 ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR make', e.message));
    try {
      for (const t of ['slideshow', 'choice']) {
        await p.goto(APP); await p.waitForTimeout(1000);
        await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
        await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(500);
        const lst = await p.evaluate(() => [...document.querySelectorAll('.fp-box [data-f], #ps-overlay button')].map(x => x.textContent.trim()).join('/'));
        await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
        if (t === 'slideshow') await FP.swap(p, 'choice', 600).catch(e => console.log('swap', e.message.slice(0, 80)));
        console.log(`\n作る ${t} ${w}: 選び ${lst} 形 ${await p.evaluate(() => window.App.Creator.currentType)}`);
        await p.evaluate(() => { const C = window.App.CreatorMobile; if (window.innerWidth < 768) C.openSheet('rules', 'format'); else window.App.Creator.toggleInlinePanel('rules'); }); await p.waitForTimeout(700);
        const rows = await p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-head, #creator-inline-rules .rp-row-label')].map(e => e.textContent.trim()).filter(Boolean).join(' / '));
        console.log('ルールの項目:', rows);
        await p.screenshot({ path: `${OUT}/make-${t}-${w}-rules.png` });
        const set = await p.evaluate((t) => {
          const put = (id, v) => { const e = document.getElementById(id); if (!e) return id + 'なし'; e.value = v; e.dispatchEvent(new Event('change')); return id + '=' + v; };
          const o = [];
          if (t === 'slideshow') { o.push(put('rp-uniform', 10), put('rp-flow-sec', 4)); }
          else { document.querySelector('[data-rp="tclock"][data-val="per_q"]')?.click(); o.push(put('rp-t-secs', 5), put('rp-uniform', 5), put('rp-allcor', 25)); }
          return o.join(' ');
        }, t); await p.waitForTimeout(500);
        console.log('入れた値:', set, '| 設定', await p.evaluate(() => { const c = window.App.Data.currentConfig; return JSON.stringify({ mode: c.mode, slideshow: c.slideshow, slideKind: c.slideKind, flowSec: c.flowSec, uniformPts: c.uniformPts, allCorrectBonus: c.allCorrectBonus, t: [c.timeLimitEnabled, c.timerKind, c.timeLimitSeconds], oneTapSubmit: c.oneTapSubmit }); }));
        // 1問入れる（PC）
        if (w >= 768) {
          const r = await p.evaluate(async (t) => {
            const wait = (ms) => new Promise(r => setTimeout(r, ms));
            const cs = t === 'slideshow' ? ['霞ヶ浦', '琵琶湖', 'サロマ湖', '猪苗代湖'] : ['東京都より広い', '東京都より狭い'];
            const q = document.getElementById('question-text'); q.value = t === 'slideshow' ? '日本でいちばん面積の大きい湖は？' : '大阪府'; q.dispatchEvent(new Event('input', { bubbles: true }));
            const rowsEl = [...document.querySelectorAll('.choice-row')];
            cs.forEach((v, i) => { const inp = rowsEl[i] && rowsEl[i].querySelector('.choice-text-input'); if (inp) { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); } });
            const ck = rowsEl[1].querySelector('.choice-correct-chk'); ck.checked = true; ck.dispatchEvent(new Event('change', { bubbles: true }));
            const sh = document.getElementById('choice-shuffle-chk'); const shuffle = sh ? sh.checked : 'なし'; if (sh) sh.checked = false;
            window.App.Creator.add(); await wait(700);
            const dlg = [...document.querySelectorAll('.qd-box, .qd, [role="dialog"]')].filter(x => x.offsetParent).map(x => x.innerText.replace(/\s+/g, ' ').trim()).join(' || ').slice(0, 200);
            return { shuffleDefault: shuffle, dlg, qs: window.App.Data.createdQuestions.map(q => ({ q: q.q, c: q.c, correct: q.correct, shuffle: q.shuffle })), next: [...document.querySelectorAll('.choice-text-input')].map(x => x.value) };
          }, t);
          console.log('1問入れた:', JSON.stringify(r));
          await p.screenshot({ path: `${OUT}/make-${t}-${w}-q1.png` });
        }
      }
    } catch (e) { console.log('STOP make', e.message.slice(0, 300)); }
    await ctx.close();
  }
  await b.close();
})();
