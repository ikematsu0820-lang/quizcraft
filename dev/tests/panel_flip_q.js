// 確認用: 陣取りの3段階（表→問題→答え）— 選ぶ前は表、選ぶとモニターに問題、正解で答えに裏返る（2026-12-19 持ち主の指示）
//   盤は問題を出している間は隠す（2026-12-29）ので、マスの字は textContent で読む
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await h.addInitScript({ path: FAKEFB });
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const F = ['鮪', '鰯', '鯖', '鮭', '鯛', '鰻', '鱈', '鯵', '鰹'], A = ['まぐろ', 'いわし', 'さば', 'さけ', 'たい', 'うなぎ', 'たら', 'あじ', 'かつお'];
  const Q = { type: 'multi_oral', q: '魚へんの漢字', c: A, correct: A, panel: true, panelQ: true, panels: F.map((f, i) => ({ label: f, pq: `「${f}」の読み方は？`, answer: A[i] })), design: { gridRows: 3, gridCols: 3 } };
  const CONF = { mode: 'buzz', panelScore: 'count', panelFlip: true, panelOpen: 'done' };
  await h.evaluate(([Q, CONF]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: CONF, questions: [Q] }); }, [Q, CONF]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const mon = async (shot) => {
    const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
    await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
    await m.waitForTimeout(500);
    if (shot) await m.screenshot({ path: `${OUT}/panel-flip-q-${shot}.png` });
    return m.evaluate(() => { const q = document.querySelector('.pbv-qtext'); const cells = [...document.querySelectorAll('.pbv-panel')].slice(0, 3).map(e => e.textContent.replace(/\s+/g, '')).join(','); return `問題 ${q ? q.textContent : 'なし'} 盤 ${cells}`; });
  };
  const before = await mon('before');
  const t = Date.now();
  await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]);
  await h.waitForTimeout(700);
  await h.evaluate(() => window.App.Studio.pbSelect(0)); await h.waitForTimeout(300);
  const picked = await mon('picked');
  await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
  const after = await mon('after');
  console.log(`選ぶ前: ${before} | 選んだ: ${picked} | 正解: ${after}`);
  await b.close();
})();
