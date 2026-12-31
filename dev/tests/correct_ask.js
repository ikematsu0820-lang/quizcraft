// 確認用: 出題中の「正解を表示」は、押すと「正解を表示しますか？」が出て、「表示する」で出る（2026-12-31 持ち主「2回あるけど、逆にややこしい」「表示しますか？的なポップアップが出れば」）
//   どこから押しても（進行ボタン・先に正解を表示・パネルのマス・PCのキー・リハーサルの写し）同じ窓で、続けて押しただけ・押し続けただけでは正解が出ない。
//   聞いている間に だれかが押した・問題や場面が変わった → 窓は自分で閉じる。締め切りになっただけなら、そのまま「表示する」で出る
//   締め切ったあと・全員が答えたあとは聞かない。形式×解答権の全部は no_correct.js。HALF=0/1、SHOT=フォルダ で写真
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const APP = 'file://' + path.join(ROOT, 'index.html');
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = []; const is = (n, got, want) => { if (got !== want) bad.push(`${n}: ${got}（${want} のはず）`); };
// 出題中に正解を出す動きは、どれも asCorrect の印を付ける（印がないと確かめが出ない）。前の2回押しは残さない
fs.readdirSync(ROOT).filter(f => /\.js$/.test(f)).forEach(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((l, i) => {
  if (/onclick\s*=\s*(\(\w*\)|\w+)\s*=>\s*this\.(setStep\(5\)|pbOpen\(\))/.test(l)) bad.push(`${f}:${i + 1} 正解を出すボタンに asCorrect がない`);
  if (/armCorrect|もう一度押すと正解/.test(l)) bad.push(`${f}:${i + 1} 前の2回押しが残っている`);
}));
const M = '#console-btn-phase-main', E = '#console-btn-open-answers';
const FREE = { type: 'free_oral', q: '日本でいちばん高い山は富士山ですが、2番目に高い山は何でしょう？', correct: ['北岳'] };
const PICK = { type: 'choice', q: 'どっち', c: ['A', 'B'], correct: [1] };
const PANEL = { type: 'multi_oral', panel: true, panelQ: true, q: '盤', panels: ['赤', '青', '黄', '緑'].map((a, i) => ({ label: '', answer: a, pq: '問題' + (i + 1) })), c: ['赤', '青', '黄', '緑'], correct: ['赤', '青', '黄', '緑'] };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const start = async ([w, h], conf, q, room) => {
    const phone = Math.min(w, h) < 600;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(700);
    await p.evaluate(([c, q, room]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; if (room) { App.State.reuseRoomId = room; App.State.reuseQuiet = true; } App.Studio.quickStart({ title: 'T', config: c, questions: [q, JSON.parse(JSON.stringify(q))] }); if (room) App._showTestNavBar(room, 1); }, [conf, q, room]);
    await p.waitForTimeout(1200);
    await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['たろう', 'はなこ'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })); });
    await p.waitForTimeout(500);
    for (let i = 0; i < 8 && await step(p) !== 2; i++) { await p.evaluate(() => { const o = document.querySelector('.tos-ok'); if (o && o.offsetParent && !o.disabled) o.click(); else document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(500); }
    await p.waitForTimeout(900);
    return p;
  };
  const step = (p) => p.evaluate(() => App.Studio.currentStepId);
  const ask = (p) => p.evaluate(() => { const o = document.querySelector('.qd-ov:not(.sh-out)'); return o ? [...o.querySelectorAll('.qd-msg, .qd-btn')].map(x => x.textContent.trim()).join(' ') : ''; });
  // 正解が出ているか（パネルは開いたマスの数）
  const shown = (p) => p.evaluate(() => { const s = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`) || {}; return s.pb ? s.pb.panels.filter(x => x.answer).length : s.step === 'reveal_correct' ? 1 : 0; });
  const at = async (p, s) => { const r = await p.locator(s).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, box: r }; };
  const key = (r) => [r.x, r.y, r.width, r.height].map(Math.round).join();
  const pic = (p, n) => SHOT && p.screenshot({ path: `${SHOT}/${n}.png` });
  // 同じ所を続けて押す → 窓のまま。間をあけて同じ所を押し続けても、正解は出ない。「表示する」は押した所に重ならない
  const tapSame = async (p, n, sel, name) => {
    const a = await at(p, sel), text = await p.locator(sel).textContent();
    await p.mouse.click(a.x, a.y); await p.waitForTimeout(60);
    is(`${n} 窓`, await ask(p), '正解を表示しますか？ やめる 表示する');
    for (const ms of [80, 120, 160, 200, 250, 300]) { await p.waitForTimeout(ms); await p.mouse.click(a.x, a.y); }
    is(`${n} 続けて押す`, `${await shown(p)}/${!!(await ask(p))}`, '0/true');
    await p.waitForTimeout(500);
    if (name) await pic(p, name);
    const o = (await at(p, '.qd-ov:not(.sh-out) .qd-ok')).box, vp = p.viewportSize();
    is(`${n} 「表示する」が重ならない`, o.x < a.box.x + a.box.width && o.x + o.width > a.box.x && o.y < a.box.y + a.box.height && o.y + o.height > a.box.y, false);
    is(`${n} 「表示する」が画面の中`, o.y >= 0 && o.y + o.height <= vp.height, true);
    for (let i = 0; i < 5; i++) { await p.mouse.click(a.x, a.y); await p.waitForTimeout(520); }
    is(`${n} 間をあけて同じ所`, await shown(p), 0);
    if (await ask(p)) { await p.keyboard.press('Escape'); await p.waitForTimeout(450); }
    is(`${n} やめた`, `${await shown(p)}/${await ask(p)}`, '0/');
    const z = await at(p, sel);
    is(`${n} ボタンの場所と文字`, `${key(z.box)} ${await p.locator(sel).textContent()}`, `${key(a.box)} ${text}`);
  };
  const yes = async (p, sel) => { await p.waitForTimeout(450); await p.click(sel); await p.waitForTimeout(600); await p.click('.qd-ov:not(.sh-out) .qd-ok'); await p.waitForTimeout(700); };
  const buzz = (p) => p.evaluate(() => { const n = Date.now(); window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p0`).update({ buzzTime: n, buzzPressAt: n }); });
  const close = (p) => p.context().close();
  const A = [], B = [];
  for (const [w, h] of [[390, 844], [375, 667], [844, 390], [1280, 800], [1366, 650]]) A.push(async () => {
    const n = `${w}×${h}`; let p = await start([w, h], { mode: 'buzz' }, FREE);
    await pic(p, `${w}-1-出題中`);
    await tapSame(p, `早押し ${n}`, M, `${w}-2-確かめ`);
    await yes(p, M); is(`早押し ${n} 表示する`, `${await shown(p)}/${await step(p)}`, '1/5'); await pic(p, `${w}-3-正解`);
    await p.click('#hc-back'); await p.waitForTimeout(700);
    is(`早押し ${n} 1つ戻る`, `${await shown(p)}/${await step(p)}/${await p.locator(M).textContent()}`, '0/2/正解を表示');
    await close(p);
    p = await start([w, h], { mode: 'normal' }, PICK);
    await tapSame(p, `先に正解 ${n}`, E); await yes(p, E); is(`先に正解 ${n} 表示する`, await shown(p), 1);
    await close(p);
    p = await start([w, h], { mode: 'turn' }, PANEL);
    await p.click('#panel-console [data-pb-idx="1"]'); await p.waitForTimeout(500);
    await tapSame(p, `パネル ${n}`, M); await yes(p, M); is(`パネル ${n} 表示する`, await shown(p), 1);
    await p.click('#hc-back'); await p.waitForTimeout(700); is(`パネル ${n} 1つ戻る`, await shown(p), 0);
    await close(p);
  });
  // PCのキー: 1回目で窓、押し続けても出ない、間をおいてもう1回で出る。「やめる」にいる時の Enter はやめる
  for (const k of ['Enter', 'Space']) B.push(async () => {
    const p = await start([1280, 800], { mode: 'buzz' }, FREE);
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.down(k); for (let i = 0; i < 25; i++) { await p.waitForTimeout(40); await p.keyboard.down(k); } await p.keyboard.up(k); await p.waitForTimeout(100);
    is(`キー ${k} 押し続ける`, `${await shown(p)}/${!!(await ask(p))}`, '0/true');
    for (let i = 0; i < 4; i++) { await p.keyboard.press(k); await p.waitForTimeout(200); }
    is(`キー ${k} 続けて押す`, `${await shown(p)}/${!!(await ask(p))}`, '0/true');
    await p.waitForTimeout(450); await p.focus('.qd-ov .qd-cancel'); await p.keyboard.press(k); await p.waitForTimeout(500);
    is(`キー ${k} やめる`, `${await shown(p)}/${await ask(p)}`, '0/');
    await p.keyboard.press(k); await p.waitForTimeout(600); await p.keyboard.press(k); await p.waitForTimeout(500);
    is(`キー ${k} 2つ目で決まる`, await shown(p), 1);
    await close(p);
  });
  // 聞いている間に変わった時
  const open = async (p, sel = M) => { await p.click(sel); await p.waitForTimeout(600); if (!(await ask(p))) bad.push('窓が出ない（途中で変わる試し）'); };
  B.push(async () => {
    let p = await start([390, 844], { mode: 'buzz' }, FREE);
    await open(p); await buzz(p); await p.waitForTimeout(900);
    is('聞いている間に早押し', `${await shown(p)}/${await ask(p)}/${await p.evaluate(() => App.Studio.buzzWinner)}`, '0//p0');
    await close(p);
    // 閉じる前に押しても（見張りは0.2秒ごと）、解答中なら出さない
    p = await start([390, 844], { mode: 'buzz' }, FREE);
    await open(p); await p.evaluate(() => { App.Studio.buzzWinner = 'p0'; document.querySelector('.qd-ov .qd-ok').click(); }); await p.waitForTimeout(500);
    is('早押しと同時に「表示する」', await shown(p), 0);
    await close(p);
    p = await start([390, 844], { mode: 'buzz' }, FREE);
    await open(p); await p.evaluate(() => App.Studio.goNext()); await p.waitForTimeout(600);
    is('聞いている間に次の問題', `${await shown(p)}/${await ask(p)}/${await p.evaluate(() => App.State.currentQIndex)}`, '0//1');
    await close(p);
    p = await start([390, 844], { mode: 'buzz', timeLimit: 30, timeLimitMode: 'per_q', timerOn: true }, FREE);
    await open(p); await p.evaluate(() => App.Studio._onTimerExpire()); await p.waitForTimeout(600);
    is('聞いている間に時間切れ', `${await shown(p)}/${!!(await ask(p))}`, '0/true');
    await p.click('.qd-ov .qd-ok'); await p.waitForTimeout(600); is('時間切れのあと「表示する」', await shown(p), 1);
    await close(p);
    p = await start([390, 844], { mode: 'buzz' }, FREE);
    await p.evaluate(() => App.Studio._onTimerExpire()); await p.waitForTimeout(500); await p.click(M); await p.waitForTimeout(500);
    is('締め切ったあとは聞かない', `${await shown(p)}/${await ask(p)}`, '1/');
    await close(p);
    p = await start([390, 844], { mode: 'normal' }, PICK);
    await p.evaluate(() => ['p0', 'p1'].forEach(i => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${i}`).update({ lastAnswer: 1, answerTime: Date.now() }))); await p.waitForTimeout(400);
    await p.click(E); await p.waitForTimeout(500); is('全員が答えたあとは聞かない', `${await shown(p)}/${await ask(p)}`, '1/');
    await close(p);
    // パネル: 別のマスになったら、聞いていたマスは開けない
    p = await start([390, 844], { mode: 'turn' }, PANEL);
    await p.click('#panel-console [data-pb-idx="0"]'); await p.waitForTimeout(500);
    await open(p); await p.evaluate(() => App.Studio.pbSelect(2)); await p.waitForTimeout(600);
    is('聞いている間に別のマス', `${await shown(p)}/${await ask(p)}`, '0/');
    await close(p);
  });
  // リハーサル: モニターを見ている間の写しのボタンも同じ
  for (const size of [[390, 844], [1280, 800]]) B.push(async () => {
    const n = `リハーサル ${size.join('×')}`, p = await start(size, { mode: 'buzz' }, FREE, 'TEST-6659');
    await tapSame(p, `${n} 司会`, M);
    await p.click('#test-nav [data-tab=viewer]'); await p.waitForTimeout(900);
    await tapSame(p, n, '#test-mainbar .tn-main', `リハーサル-${size[0]}`); await yes(p, '#test-mainbar .tn-main'); is(`${n} 表示する`, await shown(p), 1);
    await close(p);
  });
  const jobs = process.env.HALF === '0' ? A : process.env.HALF === '1' ? B : [...A, ...B];
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { bad.push('止まった: ' + e.message.split('\n')[0]); } } }));
  console.log(bad.length ? 'correct ask NG\n' + bad.join('\n') : 'correct ask ok');
  await b.close();
})();
