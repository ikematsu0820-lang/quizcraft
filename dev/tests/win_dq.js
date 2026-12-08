// 確認用: 勝ち抜けの「◯回ミスで失格」— ルールの欄・説明・数え方・司会者の札・モニターの下の帯
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'buzz', gameType: 'winthrough', winTarget: 3, winBy: 'correct', winDqMisses: 2, buzzWrongPenalty: 'rest', buzzRestCount: 1 };
  const desc = await h.evaluate((c) => window.App.RuleEngine.describe(c, [{ type: 'free_oral', q: 'Q', correct: 'A' }]).match(/[^。]*勝ち抜け[^。]*/)[0], conf);
  // 数え方: 2問続けて✕で失格、勝ち抜けた人は数えない
  await h.evaluate((c) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_oral', q: 'Q1', correct: 'A' }, { type: 'free_oral', q: 'Q2', correct: 'A' }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => window.__fakeDb.ref(`rooms/${room}/config`).update(c), [room, conf]);
  const res = await h.evaluate(async (room) => {
    const S = window.App.Studio, db = window.__fakeDb;
    db.ref(`rooms/${room}/players`).set({ a: { name: '赤井', isAlive: true, periodScore: 0, periodCorrect: 0 }, b: { name: '青木', isAlive: true, periodScore: 2, periodCorrect: 2 }, c: { name: '黄田', isAlive: true, periodScore: 3, periodCorrect: 3, cleared: true, clearedRank: 1 } });
    const wait = () => new Promise(r => setTimeout(r, 200));
    const miss = async (qi) => { window.App.State.currentQIndex = qi; db.ref(`rooms/${room}/players/a`).update({ lastResult: 'lose' }); await wait(); await wait(); db.ref(`rooms/${room}/players/a`).update({ lastResult: null }); await wait(); };
    await miss(0); const after1 = JSON.parse(JSON.stringify(db._get(`rooms/${room}/players/a`)));
    await miss(1); const after2 = db._get(`rooms/${room}/players/a`);
    return `miss1=${after1.survivalMisses}/${after1.isAlive} miss2=${after2.survivalMisses}/${after2.isAlive}`;
  }, room);
  const status = await h.evaluate((c) => {
    const RE = window.App.RuleEngine;
    const f = (p) => { const s = RE.statusOf(p, c); return s.tags.map(t => t.t).join('+') + (s.missMax ? `(${s.miss}/${s.missMax})` : ''); };
    return [f({ isAlive: false, survivalMisses: 2 }), f({ periodCorrect: 2, survivalMisses: 1 }), f({ cleared: true, clearedRank: 1 }), f({ buzzRest: 1 })].join(' ');
  }, conf);
  const order = await h.evaluate((c) => window.App.RuleEngine.sortPlayers([{ name: 'out', isAlive: false, periodScore: 9 }, { name: 'in', periodScore: 0 }, { name: 'win', cleared: true, clearedRank: 1, periodScore: 3 }], c, 'periodScore').map(p => p.name).join('>'), conf);
  console.log(`desc ${desc} | ${res} | ${status} | order ${order}`);
  // モニターの下の帯
  await h.evaluate((c) => {
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
    V.config = c; V.questions = [{ type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: '富士山' }];
    V._lobbyPlayers = { a: { name: '赤井', isAlive: false, survivalMisses: 2, periodScore: 0 }, b: { name: '青木', periodScore: 2, periodCorrect: 2, survivalMisses: 1 }, c: { name: '黄田', cleared: true, clearedRank: 1, periodScore: 3, periodCorrect: 3 }, d: { name: '白石', periodScore: 1, periodCorrect: 1, buzzRest: 1, survivalMisses: 1 }, e: { name: '緑川', periodScore: 0 } };
    V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'answering', qIndex: 0, isBuzzActive: true });
  }, conf);
  await h.waitForTimeout(700);
  await h.screenshot({ path: `${OUT}/win_dq-monitor.png` });
  await h.evaluate(() => { const V = window.App.Viewer; V.questions = [{ type: 'choice', q: '次のうち、日本で一番長い川はどれでしょう？ 長い問題文の時にも下の帯と重ならないかを確かめます', c: ['信濃川', '利根川', '石狩川', '天塩川'], correct: [0] }]; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'answering', qIndex: 0 }); });
  await h.waitForTimeout(700);
  await h.screenshot({ path: `${OUT}/win_dq-monitor-choice.png` });
  console.log('roster', await h.evaluate(() => [...document.querySelectorAll('#viewer-roster .vr-p')].map(e => e.innerText.replace(/\s+/g, '')).join(',')));
  await b.close();
})();
