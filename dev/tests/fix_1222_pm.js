// 確認用: 2026-12-22 13時の確認で残った6件
//   1) カード（順番）で、前の周の答えが司会者の解答の欄・選んだ人数から消えない
//   2) 次の問題を出した時、司会者の正解の札が「公開中」にならない
//   3) 自分の答えの札は緑にしない  4) スマホだけの時も上の帯に「第◯問」
//   5) 解答者のパネルも取った人の色  6) 順位予想の台に数字が収まる
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const start = async (h, set, n) => {
    await h.evaluate((set) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: set.config, questions: set.questions }); }, set);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate(([room, n]) => { for (let i = 0; i < n; i++) window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: 'テスト' + (i + 1), periodScore: 0, isAlive: true, joinedAt: i }); }, [room, n]);
    await h.waitForTimeout(700);
    return room;
  };
  const main = (h) => h.evaluate(() => document.getElementById('console-btn-phase-main').click());

  // ---- 1) カード（順番）: 3回引いたあとも3行・選んだ人数が残る ----
  {
    const h = await page(1280, 900);
    const room = await start(h, { config: { mode: 'turn' }, questions: [{ type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '中野区'], correct: [2, 5] }] }, 2);
    await h.evaluate(() => { const c = [...document.querySelectorAll('button')].find(x => x.offsetParent && /順番を確定/.test(x.textContent)); if (c) c.click(); });
    await h.waitForTimeout(500);
    for (let i = 0; i < 4 && (await h.evaluate(() => window.App.Studio.currentStepId)) !== 2; i++) { await main(h); await h.waitForTimeout(700); }
    if (process.env.DEBUG) await h.evaluate((room) => { window.__log = []; window.__fakeDb.ref(`rooms/${room}/players`).on('value', s => { const v = s.val() || {}; window.__log.push(Object.keys(v).map(k => `${k}:${v[k].lastAnswer}/${v[k].lastResult || ''}/${v[k].pendingResult || ''}`).join(' ')); }); }, room);
    for (const pick of [0, 1, 3]) {
      await h.evaluate(([room, pick]) => { const S = window.App.Studio; const id = S.turnOrder[S.turnIndex]; window.__fakeDb.ref(`rooms/${room}/players/${id}`).update({ lastAnswer: pick, answerTime: Date.now() }); }, [room, pick]);
      await h.waitForTimeout(2300);
    }
    const r = await h.evaluate(() => ({
      rows: [...document.querySelectorAll('#console-player-horizontal-list .desk-row')].map(e => e.textContent.replace(/\s+/g, '')).join(' / '),
      cnt: [...document.querySelectorAll('#console-card-correct .hc-choice em')].map(e => e.textContent).join(','),
    }));
    console.log(`カード: 行=${r.rows} 人数=${r.cnt}`);
    if (process.env.DEBUG) console.log(await h.evaluate(() => JSON.stringify({ hist: window.App.Studio._hist && window.App.Studio._hist.rows, players: window.App.Data.players })));
    if (process.env.DEBUG) console.log((await h.evaluate(() => window.__log)).filter((x, i, a) => x !== a[i - 1]).join('\n'));
    await h.context().close();
  }

  // ---- 2) 次の問題を出した直後の正解の札 ----
  {
    const h = await page(1280, 900);
    await start(h, { config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: '1問目', correct: ['あ'] }, { type: 'free_oral', q: '2問目', correct: ['い'] }] }, 1);
    const seen = [];
    for (let i = 0; i < 10; i++) {
      await main(h); await h.waitForTimeout(250);
      const s = await h.evaluate(() => [window.App.State.currentQIndex, window.App.Studio.currentStepId, (document.querySelector('#console-card-correct')?.previousElementSibling?.querySelector('.hc-shown') || {}).textContent || '']);
      seen.push(s.join(':'));
      if (s[0] === 1 && s[1] === 2) break;
    }
    console.log(`正解の札: ${seen.join(' ')}`);
    await h.context().close();
  }

  // ---- 3〜6) 解答者の画面 ----
  {
    const p = await page(390, 844);
    const r = await p.evaluate(() => {
      const view = document.getElementById('player-game-view');
      view.classList.remove('hidden'); view.style.display = 'block';
      const box = document.createElement('div'); box.id = 'fx-box'; view.appendChild(box);
      box.innerHTML = `<div class="pl-ans pl-ans-mine"><span class="pl-ans-t">ABCD</span></div>
        <div id="player-panelboard"><button class="pbp-panel ok own" style="--own:#ef4444"><span class="pbp-no">1</span></button></div>
        <div class="sort-seq-container rp-podium" style="display:flex">${[1, 2, 3].map(i => `<div class="sort-seq-slot on"><i>${i}</i><b>${'ABC'[i - 1]}</b><span>とても長い名前の候補 ${i}</span></div>`).join('')}</div>`;
      const mine = getComputedStyle(box.querySelector('.pl-ans-mine')).backgroundColor;
      const panel = getComputedStyle(box.querySelector('.pbp-panel')).backgroundColor;
      const slots = [...box.querySelectorAll('.sort-seq-slot')].map(s => { const i = s.querySelector('i').getBoundingClientRect(); const r = s.getBoundingClientRect(); return i.bottom <= r.bottom + 1 && s.scrollHeight <= s.clientHeight + 1 ? 'OK' : 'はみ出し'; });
      // スマホだけの時の上の帯
      localStatus = { qIndex: 1, playMode: 'phone', playerMonitor: true, step: 'answering' };
      playerQText({ q: '問題' });
      const qno = (document.getElementById('player-qno') || {}).textContent || '';
      return { mine, panel, slots: slots.join(','), qno };
    });
    console.log(`自分の札=${r.mine} パネル=${r.panel} 台=${r.slots} スマホだけの番号=${r.qno}`);
    await p.context().close();
  }
  await b.close();
})();
