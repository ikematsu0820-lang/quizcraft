// 見張り: テスト版の札（firebase.js の qc-dev-badge。右上の角、2026-12-31 持ち主「紫の枠を右上とかにテスト版みたいなのでいい」）
//   ・テスト版（…/quizcraft/dev/）は札が1つだけで、枠はない。本番（…/quizcraft/）と、画面の中に入った画面（リハーサルの中など）には出ない
//   ・どの画面でも、札の下に文字・印・絵・ボタン・欄がない。札は押せない
//   ・index.html の画面（.view）が増えて、ここで見ていない時も落ちる — 画面を足したら SCREENS か下の流れに足す
//   モニターは画面が一番手前なので札は見えない（前の枠も同じ）。それでも下に物が来ないことは見る
//   使い方: node dev/tests/dev_badge.js（SHOT=フォルダ で写真も残す。ONLY=司会 で名前の合う物だけ、HALF=0/1 で分けて）
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const { FIX, IMG } = require('./scene_real_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const OUT = process.env.SHOT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const HOST = 'http://127.0.0.1:8765', DEV = HOST + '/quizcraft/dev/index.html', PROD = HOST + '/quizcraft/index.html';
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };
const SP = [390, 844], SMALL = [375, 667], WIDE = [844, 390], TAB = [768, 1024], PC = [1280, 800], BIG = [1920, 1080];
const ALL = [SP, SMALL, WIDE, TAB, PC];
// 今のままでよい重なり（px）: 横長の早押しの間だけ、解答者の「退出」の地のふちが右のふちに寄る（印にはかからない）
const ALLOW = { '#player-leave-btn': 4 };
const MORE = new RegExp(`^(作る|司会|解答者) (?!(free|choice|panel_quiz|保存した物)$)`); // HALF=1 は形式違いだけ、HALF=0 はそれ以外（画面は HALF=0 で全部通る）
const SCREENS = [
  ['host-login-view', '入口', () => App.Ui.showView('host-login-view')],
  ['host-main-menu-view', 'メニュー', () => App.Dashboard.enter()],
  ['select-type-view', '新しいセット', () => App.Ui.showView('select-type-view')],
  ['saved-items-view', '保存したセット', () => App.Dashboard.openSavedItems()],
  ['public-sets-view', 'みんなのセット', () => App.PublicSets.open()],
  ['sound-library-view', 'サウンド編集', () => document.getElementById('menu-btn-sound-library').click()],
  ['respondent-view', '入室', () => App.Ui.showView('respondent-view')],
  ['viewer-login-view', 'モニターの入口', () => App.Ui.showView('viewer-login-view')],
  ['prog-config-view', '番組の構成', () => App.Ui.showView('prog-config-view')],
  ['ranking-view', 'ランキング', () => App.Ui.showView('ranking-view')],
];
// 札の下にある物（見えている物だけ）
const under = (allow) => {
  const tag = document.getElementById('qc-dev-badge'); if (!tag) return { none: true };
  const b = tag.getBoundingClientRect();
  const css = document.createElement('style'); css.textContent = '*{pointer-events:auto!important}#qc-dev-badge{visibility:hidden!important}'; document.head.appendChild(css);
  const hits = [];
  // 見えている分だけ: はみ出した所を隠す入れ物（動く中身・幅0の「削除」など）で切る
  const seenPart = (r, from) => {
    const o = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let e = from; e && e !== document.body && e.nodeType === 1; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (c.overflowX !== 'visible' || c.overflowY !== 'visible') { const k = e.getBoundingClientRect(); o.left = Math.max(o.left, k.left); o.top = Math.max(o.top, k.top); o.right = Math.min(o.right, k.right); o.bottom = Math.min(o.bottom, k.bottom); }
      if (c.position === 'fixed') break;
    }
    return o;
  };
  const add = (r0, el, ink, text) => {
    const r = Object.assign(seenPart(r0, text ? el : el.parentElement), { width: r0.width, height: r0.height });
    const l = Math.max(r.left, b.left), t = Math.max(r.top, b.top), rr = Math.min(r.right, b.right), bb = Math.min(r.bottom, b.bottom);
    if (rr - l < 0.5 || bb - t < 0.5) return;
    let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none') return; o *= parseFloat(c.opacity); }
    if (o < 0.05) return;
    const top = document.elementFromPoint((l + rr) / 2, (t + bb) / 2); if (!top || !(top === el || el.contains(top) || top.contains(el))) return; // 上に別の画面が重なっている
    if (/ov$|backdrop/.test(el.id + ' ' + el.className) || (r.width >= innerWidth - 1 && r.height >= innerHeight - 1)) return; // 画面いっぱいの地
    const sel = el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className.baseVal ?? el.className).split(' ')[0];
    if (!ink) { const c = getComputedStyle(el); if (/rgba\(.*, 0\)|transparent/.test(c.backgroundColor) && c.backgroundImage === 'none' && !parseFloat(c.borderRightWidth)) return; } // 地のないボタンは字と印だけを見る（札は押す邪魔をしない）
    if (!ink && rr - l <= (allow[sel] || 0) + 0.1) return;
    hits.push(`${sel}「${(el.innerText || '').trim().slice(0, 10)}」${Math.round(rr - l)}×${Math.round(bb - t)}px`);
  };
  document.querySelectorAll('body *').forEach(el => {
    if (el === tag || /^(SCRIPT|STYLE)$/.test(el.tagName)) return;
    if (/^(IMG|CANVAS|INPUT|SELECT|TEXTAREA|IFRAME)$/.test(el.tagName) || el.tagName === 'svg') add(el.getBoundingClientRect(), el, true);
    else if (el.tagName === 'BUTTON' || el.onclick || el.getAttribute('role') === 'button') add(el.getBoundingClientRect(), el, false);
    el.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(n); [...g.getClientRects()].forEach(r => add(r, el, true, true)); } });
  });
  css.remove();
  return { hits: [...new Set(hits)], n: document.querySelectorAll('#qc-dev-badge').length, old: !!document.querySelector('#qc-dev-frame,#qc-dev-tab'), text: tag.textContent, pe: getComputedStyle(tag).pointerEvents, at: [Math.round(b.top), Math.round(innerWidth - b.right), Math.round(b.width), Math.round(b.height)] };
};
const bad = []; const seen = new Set(); let looks = 0;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async ([w, h], url, name) => {
    const mob = w < 768 || h < 500;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: OUT && mob ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript({ path: path.join(ROOT, 'dev/fakefb.js') });
    // 本物と同じ住所（…/quizcraft/dev/ と …/quizcraft/）で、手元のファイルを開く
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url()); if (u.origin !== HOST) return r.abort();
      const f = path.join(ROOT, decodeURIComponent(u.pathname).replace(/^\/quizcraft(\/dev(?=\/(?!tests|fakefb)))?/, ''));
      return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ body: fs.readFileSync(f), contentType: MIME[f.split('.').pop()] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
    });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, w, e.message));
    await p.goto(url); await p.waitForFunction(() => window.App && App.Ui && App.Ui.views, null, { timeout: 20000 }); await p.waitForTimeout(500);
    await p.evaluate(() => {
      window.open = () => null; App.State.currentShowId = 'S'; const now = Date.now(), qs = [{ type: 'free_oral', q: '日本でいちばん高い山は？', correct: ['富士山'] }];
      const sets = {}; for (let i = 0; i < 14; i++) sets['k' + i] = { title: '年末クイズ ' + (i + 1), createdAt: now - i, questions: qs, config: { mode: 'buzz' }, ...(i % 5 ? {} : { folder: '年末' }) };
      window.__fakeDb.ref('saved_sets/S').set(sets); window.__set = sets.k0;
    });
    return { ctx, p, size: `${w}x${h}` };
  };
  const look = async ({ p, size }, name, hidden) => {
    await p.waitForTimeout(350);
    (await p.evaluate(() => [...document.querySelectorAll('.view')].filter(v => v.getClientRects().length && !v.classList.contains('hidden')).map(v => v.id))).forEach(v => seen.add(v));
    const r = await p.evaluate(under, ALLOW); looks++; const at = `${size} ${name}`;
    if (OUT) await p.screenshot({ path: `${OUT}/${name.replace(/[\s/]/g, '_')}-${size.split('x')[0]}.png` });
    if (r.none) return bad.push(`${at}: 札がない`);
    if (r.n !== 1 || r.old) bad.push(`${at}: 札 ${r.n}つ 前の枠=${r.old}`);
    if (r.text !== 'テスト版' || r.pe !== 'none') bad.push(`${at}: 「${r.text}」押せる=${r.pe}`);
    // 右は、縦の送りの帯がある画面ではその内側
    if (r.at[0] !== 0 || r.at[1] > 17 || r.at[2] > 12 || r.at[3] > 60) bad.push(`${at}: 場所と大きさ 上${r.at[0]} 右${r.at[1]} ${r.at[2]}×${r.at[3]}`);
    if (r.hits.length) bad.push(`${at}: 札の下に ${r.hits.join('・')}`);
  };
  const jobs = []; const job = (sizes, name, fn, url = DEV) => sizes.forEach(s => jobs.push({ s, name, fn, url, more: MORE.test(name) }));
  // 一覧の画面・入口（中身を少し動かした所も）
  job(ALL, '一覧', async (o) => {
    for (const [, name, go] of SCREENS) {
      await o.p.evaluate(go); await o.p.waitForTimeout(500); await look(o, name);
      if (await o.p.evaluate(() => { let y = 0; document.querySelectorAll('.view:not(.hidden), .view:not(.hidden) .view-body').forEach(e => { e.scrollTop = 90; y += e.scrollTop; }); return y > 0; })) await look(o, name + '・動かした');
    }
    await o.p.evaluate(() => App.Dashboard.openSavedItems()); await o.p.waitForTimeout(500);
    await o.p.evaluate(() => document.querySelector('.dash-folder')?.click()); await look(o, 'フォルダの中');
    await o.p.evaluate(() => document.querySelector('#dash-set-list .dash-list-item.item-type-set')?.click()); await look(o, 'セットのメニュー');
  });
  // 作る画面: 形式選びに並ぶ形式を全部
  for (const t of Object.keys(FIX)) job(['choice', 'panel_quiz'].includes(t) ? ALL : [SP, PC], '作る ' + t, async (o) => {
    const { p } = o; const sp = await p.evaluate(() => innerWidth < 768);
    await p.evaluate((t) => { App.Ui.showView('select-type-view'); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(500);
    if (await p.evaluate(() => !!document.querySelector('#ps-overlay .ps-go'))) { if (t === 'free') await look(o, '作る ' + t + ' 始め'); await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(500); }
    await look(o, '作る ' + t);
    if (['choice', 'panel_quiz'].includes(t)) for (const k of ['rules', 'design']) { await p.evaluate(([k, sp]) => { if (sp) App.CreatorMobile.openSheet(k); else App.Creator.toggleInlinePanel(k); }, [k, sp]); await p.waitForTimeout(400); await look(o, `作る ${t} ${k}`); }
  });
  job(ALL, '作る 保存した物', async (o) => { await o.p.evaluate(() => App.Creator.loadSet('k0', JSON.parse(JSON.stringify(window.__set)))); await o.p.waitForTimeout(500); await look(o, '作る 保存した物');
    const gap = await o.p.evaluate(() => { const x = document.querySelector('#cs-screen .cs-pickbtn'); return x && x.offsetParent ? document.getElementById('qc-dev-badge').getBoundingClientRect().left - x.getBoundingClientRect().right : 0; }); if (gap < -0.1) bad.push(`${o.size} 「選択」の押せる所に札が ${-gap}px かかる`); });
  // 司会者と解答者
  for (const [t, mode] of [['free', 'buzz'], ['choice', 'normal'], ['panel_quiz', 'nominate'], ['panel_many', 'turn'], ['rank_pick', 'normal'], ['assoc_group', 'buzz']]) {
    const start = async (p) => {
      await p.evaluate(([q, mode]) => App.Studio.quickStart({ title: '年末クイズ大会 予選', config: { mode, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 30 }, questions: [q, JSON.parse(JSON.stringify(q))] }), [FIX[t], mode]); await p.waitForTimeout(700);
      return p.evaluate(() => { const id = App.State.currentRoomId, r = window.__fakeDb.ref(`rooms/${id}/players`); ['たろう', 'はなこ'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 1200, totalScore: 1200, isAlive: true, joinedAt: i })); return id; });
    };
    const sizes = ['free', 'choice'].includes(t) ? ALL : [SP, WIDE, PC];
    job(sizes, '司会 ' + t, async (o) => {
      const { p } = o; const room = await start(p); await look(o, `司会 ${t} 待合室`);
      for (let i = 0; i < 7 && await p.evaluate(() => App.Studio.currentStepId) !== 2; i++) { await p.evaluate(() => (document.querySelector('.qd-ov:not(.sh-out) .qd-ok') || [...document.querySelectorAll('.tos-ok:enabled')].find(x => x.offsetParent) || document.getElementById('console-btn-phase-main')).click()); await p.waitForTimeout(400); }
      if (await p.evaluate(() => App.Studio.currentStepId) !== 2) bad.push(`${o.size} 司会 ${t}: 出題まで進めない`);
      await look(o, `司会 ${t} 出題`);
      await p.evaluate((room) => { const now = Date.now(); window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: now, buzzPressAt: now, lastAnswer: 'A' }); }, room); await p.waitForTimeout(300); await look(o, `司会 ${t} 判定`);
      await p.evaluate(() => document.getElementById('hc-more')?.click()); await look(o, `司会 ${t} …`);
    });
    job(sizes, '解答者 ' + t, async (o) => {
      const { p } = o; const room = await start(p);
      await p.evaluate((room) => { App.Ui.showView('respondent-view'); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなたの長い名前です'; document.getElementById('join-room-btn').click(); }, room);
      await p.waitForFunction(() => !document.getElementById('player-game-view').classList.contains('hidden'), null, { timeout: 8000 }); await p.waitForTimeout(600); await look(o, `解答者 ${t} 待つ`);
      await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ step: 'answering', qIndex: 0, t: Date.now(), isBuzzActive: true }), room); await p.waitForTimeout(600); await look(o, `解答者 ${t} 出題`);
    });
  }
  // モニター（右上にロゴ）・番号を出して待つ画面
  job([BIG, PC, WIDE, SP], 'モニター', async (o) => {
    for (const step of ['standby', 'answering', 'reveal_correct', 'final_ranking']) {
      await o.p.evaluate(([step, q, logo]) => { const d = {}; App.Themes.apply(d, 'classic'); Object.assign(d, { logoImage: logo, logoPos: 'tr', logoSize: 'm' }); const V = App.Viewer, ps = { a: { name: '赤井', periodScore: 30 }, b: { name: '青木', periodScore: 20 } }; App.Ui.showView('viewer-main-view'); V.roomId = 'R'; V.config = { mode: 'normal' }; V._players = ps; window.__fakeDb.ref('rooms/R/players').set(ps); V.questions = [{ ...q, design: d }]; V.render({ qIndex: 0, step, correct: '琵琶湖' }); }, [step, FIX.choice, IMG]);
      await o.p.waitForTimeout(400); await look(o, 'モニター ' + step);
    }
  });
  job([PC, SP], 'モニター 番号', async (o) => { await look(o, 'モニター 番号'); }, DEV + '?monitor=1');
  // リハーサル: 外の画面に1つだけ
  job([PC, SP], 'リハーサル', async (o) => {
    await o.p.evaluate((q) => App.Trial.begin({ mode: 'normal' }, [q]), FIX.choice); await o.p.waitForTimeout(2500); await look(o, 'リハーサル');
    const inn = []; for (const f of o.p.frames().slice(1)) inn.push(await f.evaluate(() => !!window.App && !!document.getElementById('qc-dev-badge')).catch(() => false));
    if (!inn.length || inn.some(Boolean)) bad.push(`${o.size} リハーサル: 中の画面 ${inn.length}つ、札あり ${inn.filter(Boolean).length}`);
  });
  // 本番の住所: 何も出ない
  job([SP], '本番', async (o) => { const r = await o.p.evaluate(() => [window.QC_IS_DEV, document.querySelectorAll('[id^="qc-dev"]').length, document.title]); if (r[0] || r[1] || /テスト版/.test(r[2])) bad.push('本番: ' + r.join(' / ')); }, PROD);

  const only = process.env.ONLY; const half = process.env.HALF; const q = jobs.filter(j => (!only || j.name.includes(only)) && (!half || j.more === (half === '1')));
  await Promise.all(Array.from({ length: +process.env.WORKERS || 4 }, async () => { while (q.length) { const j = q.shift(); let o; try { o = await open(j.s, j.url, j.name); await j.fn(o); } catch (e) { bad.push(`${j.s.join('x')} ${j.name}: 止まった ${e.message.split('\n')[0]}`); } await o?.ctx.close(); } }));
  if (!only && half !== '1') (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/<div id="[\w-]+" class="view[ "]/g) || []).map(x => x.match(/id="([\w-]+)"/)[1]).filter(v => !seen.has(v)).forEach(v => bad.push(`#${v}: 見ていない画面`));
  console.log(bad.length ? 'dev badge NG\n' + bad.join('\n') : `dev badge ok（${looks}か所）`);
  await b.close(); process.exit(bad.length ? 1 : 0);
})();
