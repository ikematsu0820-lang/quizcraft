// 確認用: カード（ダウト・数字を足す）も1回タップで答えが送られる（2026-12-19 持ち主: 確定のしかたを択一とそろえる）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const one = async (q, mode) => p.evaluate(async ([q, mode]) => {
    window.__fakeDb.ref('rooms/R/players/me').set({ name: 'あなた', periodScore: 0 });
    App.Ui.showView(document.getElementById('player-game-view').closest('.view') || document.getElementById('player-game-view'));
    roomConfig = { mode }; myRoomId = 'R'; myPlayerId = 'me'; localStatus = { step: 'answering', qIndex: 0 }; currentQuestion = q;
    renderPlayerQuestion(q, 'R', 'me');
    await new Promise(r => setTimeout(r, 200));
    const all = [...document.querySelectorAll('#player-input-container button')]; const btn = all.filter(x => x.textContent.includes('札2'))[0];
    if (!btn) return 'ボタンなし ' + all.length + ' ' + (document.getElementById('player-input-container') || {}).innerHTML?.slice(0, 200);
    btn.click();
    await new Promise(r => setTimeout(r, 400));
    const a = (window.__fakeDb._get('rooms/R/players/me') || {}).lastAnswer;
    return a === undefined || a === null ? '送られていない' : '送った ' + a;
  }, [q, mode]);
  const dobon = await one({ type: 'choice', mode: 'dobon', q: 'ダウト', c: ['札1', '札2', '札3'], correct: [0] }, 'turn');
  const multi = await one({ type: 'choice', q: '択一', c: ['札1', '札2', '札3'], correct: [1] }, 'normal');
  console.log(`ダウト1回タップ: ${dobon} | 択一1回タップ: ${multi}`);
  await b.close();
})();
