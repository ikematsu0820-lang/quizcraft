// 確認用: 連想の問題文が正解と同じ（または空）の時、司会者の画面・ルームに決まりの文が出るか・作る画面も同じ文か
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [
    { type: 'assoc_oral', q: 'パンダ', c: ['笹', '上野動物園'], correct: ['パンダ'] },
    { type: 'assoc_oral', q: '', c: ['赤', '丸い'], correct: ['りんご'] },
    { type: 'assoc_oral', q: '動物は？', c: ['首が長い'], correct: ['キリン'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  const st = await h.evaluate(() => App.Data.studioQuestions.map(q => q.q).join(' / '));
  const rm = await h.evaluate((room) => new Promise(r => window.__fakeDb.ref(`rooms/${room}/questions`).once('value', s => r((s.val() || []).map(q => q.q).join(' / ')))), room);
  console.log('司会者:', st); console.log('ルーム:', rm);
  const ed = await h.evaluate(() => { const C = App.Creator; return [{ type: 'assoc_oral', q: 'パンダ', correct: ['パンダ'] }, { type: 'assoc_oral', q: '動物は？', correct: ['キリン'] }, { type: 'free_oral', q: 'パンダ', correct: ['パンダ'] }].map(App.assocQ).join(' / '); });
  console.log('作る画面:', ed);
  await b.close();
})();
