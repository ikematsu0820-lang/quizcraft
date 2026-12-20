// 確認用: 解答権「順番」— ✕のあと、次の人（本物の解答者を含む）に番が回る（2026-12-19 持ち主の通し試し P1 — 前は A→B を✕にすると3番目の「あなた」を飛ばして正解表示へ）
//   CASE=sort|assoc|choice|multi で問題の形式を変える。http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const QS = {
  sort: { type: 'sort', q: '北から順に', c: ['北海道', '東京', '大阪', '沖縄'], correct: 'ABCD' },
  assocw: { type: 'assoc_written', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き'], correct: ['バナナ'] },
  assoc: { type: 'assoc', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き'], correct: ['バナナ'] },
  choice: { type: 'choice', q: '日本一大きい湖は？', c: ['琵琶湖', '霞ヶ浦', '浜名湖', '宍道湖'], correct: [0], correctIndex: 0 },
  freew: { type: 'free_written', q: '日本の首都は？', correct: ['東京'] },
  free: { type: 'free_oral', q: '日本の首都は？', correct: ['東京'] },
  multiw: { type: 'multi_written', q: '果物の名前', c: ['りんご', 'バナナ', 'ぶどう'], correct: ['りんご', 'バナナ', 'ぶどう'] },
  multi: { type: 'multi_oral', q: '果物の名前', c: ['りんご', 'バナナ', 'ぶどう'], correct: ['りんご', 'バナナ', 'ぶどう'] },
  rank: { type: 'sort', rp: 'bet', bets: ['tri'], bet: 'tri', q: '売上ランキング', c: ['いちご', 'りんご', 'みかん', 'もも', 'ぶどう'], correct: '' },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const kind = process.env.CASE || 'sort';
  const conf = Object.assign({ mode: 'turn' }, JSON.parse(process.env.CONF || '{}'));
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(([conf, q, br, qn, nob]) => { if (br) window.__botRight = br === '1'; window.App.State.currentShowId = 'S'; if (nob) window.App.Trial.bots = false; window.App.Trial.begin(conf, Array.from({ length: qn }, () => JSON.parse(JSON.stringify(q)))); }, [conf, QS[kind], process.env.BOTRIGHT || '', Number(process.env.QN) || 1, !!process.env.NOBOTS]);
  await p.waitForTimeout(3000);
  const bar = () => p.evaluate(() => (document.querySelector('#trial-ov .tr-hint')?.textContent || '') + ' | ' + [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent).join(' / '));
  const st = () => p.evaluate(() => { const s = window.__trialStore; const id = Object.keys(s.root.rooms)[0]; const r = s.root.rooms[id]; return `${r.status.step} 解答者=${r.status.currentAnswererName || '-'} ` + Object.values(r.players || {}).map(x => `${x.name}:${x.periodScore || 0}${x.isAlive === false ? '脱落' : ''}${x.lastResult ? '/' + x.lastResult : ''}${x.lastAnswer ? '[' + x.lastAnswer + ']' : ''}`).join(' '); });
  const seq = (process.env.SEQ || 'ng,ng,ok').split(','); let k = 0;
  const log = [];
  for (let i = 0; i < (Number(process.env.STEPS) || 16); i++) {
    const t = await bar(); const s = await st();
    const pl = await (async () => { const f = p.frames().find(f => /autoName/.test(f.url())); return f ? f.evaluate(() => { const v = document.getElementById('player-game-view'); return v ? (v.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70) : ''; }).catch(() => '') : ''; })();
    log.push(`${i} ${t} || ${s} || あなたの画面: ${pl}`);
    if (process.env.HOSTBTN && /reveal_player/.test(s)) log.push('  HOST ' + await p.evaluate(() => { const D = document.querySelector('#trial-ov .tr-f-host').contentDocument; return [...D.querySelectorAll('button[data-desk-judge]')].map(x => x.textContent + ' op=' + !!x.offsetParent + ' cur=' + x.style.cursor).join(' , '); }));
    if (process.env.SHOT && Number(process.env.SHOT) === i) await p.screenshot({ path: path.join(OUT, `turn-skip-${kind}.png`) });
    if (process.env.DBG) log.push('  DBG ' + await p.evaluate(() => { const W = document.querySelector('#trial-ov .tr-f-host').contentWindow; const q = W.App.Data.studioQuestions[W.App.State.currentQIndex]; return JSON.stringify({ rpBy: W.App.Data.currentConfig.rpBy, rpN: W.App.Data.currentConfig.rpN, corr: q && q.correct, need: W.App.RankPick.needsResult(q) }); }));
    if (/もう一度|結果発表|位を発表/.test(t)) break;
    const pf = p.frames().find(f => /autoName/.test(f.url()));
    // WRITE=1: 一斉の手書きで、受付中に「あなた」が書いて送る
    if (process.env.WRITE && pf && /^reveal_q /.test(s) && !globalThis.__wrote) {
      const cv = await pf.$('#player-game-view canvas');
      if (cv) { const bb = await cv.boundingBox(); const m = pf.page().mouse; await m.move(bb.x + 20, bb.y + 20); await m.down(); await m.move(bb.x + bb.width - 20, bb.y + bb.height - 20, { steps: 5 }); await m.up();
        await pf.evaluate(() => { const sub = [...document.querySelectorAll('#player-game-view button')].find(x => x.offsetParent && /送信/.test(x.textContent) && !x.disabled); if (sub) sub.click(); });
        globalThis.__wrote = true; await p.waitForTimeout(800); continue; }
    }
    // 本物の解答者（あなた）の番なら、端末で答えを送る
    if (pf && /あなた/.test(s.match(/解答者=(\S+)/)?.[1] || '')) {
      await pf.evaluate(() => {
        const sortItems = [...document.querySelectorAll('#player-game-view .sort-pick-list button, #player-game-view [data-sort-item]')].filter(x => x.offsetParent);
        sortItems.forEach(x => x.click());
        const sub = [...document.querySelectorAll('#player-game-view button')].find(x => x.offsetParent && /決定|送信/.test(x.textContent) && !x.disabled); if (sub) sub.click();
        const ch = [...document.querySelectorAll('#player-game-view .choice-btn, #player-game-view [data-choice]')].find(x => x.offsetParent); if (ch) ch.click();
      }).catch(() => {});
      await p.waitForTimeout(800);
    }
    const did = await p.evaluate(([want, hold]) => {
      const bs = [...document.querySelectorAll('#trial-ov .tr-b')];
      // a0・a1…: 多答の答えの札（〇 りんご など）を押す
      const j = /^a\d+$/.test(want) ? bs.filter(x => /^〇 /.test(x.textContent) && !/一覧外|正解/.test(x.textContent))[0]
        : want === 'dup' ? bs.find(x => /既出/.test(x.textContent))
        : want === 'show' ? bs.find(x => x.textContent === '正解を表示')
        : bs.find(x => want === 'ok' ? /〇 正解/.test(x.textContent) : /✕ 不正解/.test(x.textContent));
      if (j) { j.click(); return 'judge'; }
      const nom = bs.find(x => /あなた を指名/.test(x.textContent)) || bs.find(x => / を指名/.test(x.textContent));
      if (nom && !window.__nomDone) { window.__nomDone = true; nom.click(); return 'nom'; }
      // HOLD=n: 「正解を表示」を n 回まで押さずに待つ（早押しで仮の参加者が押すのを待つ）
      const main = bs.find(x => !/このボード|途中で|を指名|ヒント\d+を開く/.test(x.textContent) && !(/正解を表示/.test(x.textContent) && (window.__hold = (window.__hold ?? hold) - 1) >= 0));
      if (main) { main.click(); return 'main'; }
      return '';
    }, [seq[k] || 'ok', Number(process.env.HOLD || 0)]);
    if (did === 'judge') k++;
    await p.waitForTimeout(Number(process.env.WAIT || 1800));
  }
  console.log(log.join('\n'));
  await b.close();
})();
