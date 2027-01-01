// 確認用: スマホ・タブレットで、数字を入れる欄はどれも自前の数字の盤（numpad.js）で打つ
//   （2027-01-01 持ち主「数字は独自のパッドを使うのでは？」— 数字予想の「正解」だけ iPhone のキーボードが出ていた。
//    文字の欄に inputmode を付けて数字を打たせていたので、input[type=number] だけを見る盤から抜けていた）
//   1. ソース: 数字の並びを端末のキーボードで出す書き方（inputmode の decimal・numeric・tel）が、盤の出ない欄に無い。
//      文字の欄は全部 WORDS に入っている — 欄を足したら、数字なら type="number" か data-num、言葉なら WORDS に足す（どちらでもないと落ちる）
//   2. 画面: 「新しいセット」の全部の形式の 書く画面・ルール・デザインで、見えている数字の欄を押すと盤が出て、欄にフォーカスが残らない
//   3. 数字予想の正解: 大きい数・小数・マイナスを盤で打てる。前に作った正解は、開いて「決定」しても変わらない。PCはキーボードのまま
//   4. 数の並び（点の札・1人プレイの段）: 押した数だけ直す・足す・消す
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out', 'num_fields'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.join(ROOT, 'index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = [], ng = (t, x) => bad.push(`${t}: ${x}`), eq = (t, a, b) => { if (a !== b) ng(t, `「${a}」（「${b}」のはず）`); };

// ---- 1. ソース ----
// 言葉を入れる欄（id か、最初の class か、data- の名前。無ければ「ファイル:?」、作った物は「ファイル:変数」）
const WORDS = new Set(`
  cs-q cs-a cs-unit cs-n cs-in-title data-k csp-q csp-one creator_script.js:? cm-note-in lp-in pc-ta data-rvq
  question-title question-text two-side- cr-nunit sort-text-input multi-text-input assoc-text-input ng-name ng-paste-text bj-card-text letter-step-correct creator-bulk-input
  host_creator.js:inp host_creator.js:unit host_creator.js:dInp
  pbq-gname pbq-q pbq-a pb-paste-text pb-label pb-pq pb-answer rle-t rl-t-name rl-r-name rl-r-items data-tp-prompt
  data-key data-qnum-text data-decor-text color-popover-hex layout_editor.js:title
  inline-title-input qd-input modern-input host_prog_config.js:? public-set-search qc-import-id ah-name
  room-id-input room-code-input viewer-room-code player-name-input ws-input player.js:inp
  design-title-text-value prod-title-size design-qnum-text-value prod-qnum-size
`.split(/\s+/).filter(Boolean)); // room-… は英数字、player.js:inp は解答者の画面の中に自前のキー、prod-… は今は開かない窓
const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') || f === 'index.html');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
const seen = new Set();
for (const f of files) {
  const s = strip(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  for (const m of s.matchAll(/<(input|textarea)\b/g)) {
    // タグの終わりまで（${…} の中の > は飛ばす）
    let e = m.index, d = 0;
    for (; e < s.length; e++) { if (s[e] === '$' && s[e + 1] === '{') { d++; e++; } else if (d && s[e] === '{') d++; else if (d && s[e] === '}') d--; else if (!d && s[e] === '>') break; }
    m[0] = s.slice(m.index, e + 1).replace(/\s+/g, ' '); m[2] = m[0].slice(m[1].length + 1);
    const a = m[2], type = m[1] === 'textarea' ? 'text' : (a.match(/\btype=["'](\w+)/) || [])[1] || 'text';
    if (type === 'number' ? /data-native/.test(a) : /data-num=/.test(a)) { if (type === 'number') ng(f, `盤を切っている ${m[0].slice(0, 90)}`); continue; }
    if (type === 'number') continue;
    if (type === 'tel' || /inputmode=["'](decimal|numeric|tel)/.test(a)) { ng(f, `端末の数字のキーボードが出る欄 ${m[0].slice(0, 90)}`); continue; }
    if (!/^(text|search)$/.test(type)) continue;
    const id = (a.match(/\bid=["']([\w-]+)/) || [])[1] || (a.match(/\bclass=["']([\w-]+)/) || [])[1] || (a.match(/\b(data-[\w-]+)/) || [])[1] || `${f}:?`;
    seen.add(id);
    if (!WORDS.has(id)) ng(f, `数字の欄か言葉の欄か決まっていない「${id}」 ${m[0].replace(/\s+/g, ' ').slice(0, 90)}`);
  }
  for (const m of s.matchAll(/inputMode\s*=\s*['"](decimal|numeric|tel)|setAttribute\(\s*['"]inputmode['"]\s*,\s*['"](decimal|numeric|tel)/g)) ng(f, `端末の数字のキーボードを出している ${m[0]}`);
  for (const m of s.matchAll(/(\w+)\s*=\s*document\.createElement\(\s*['"](input|textarea)['"]\s*\)/g)) {
    const near = s.slice(m.index, m.index + 700), t = (near.match(new RegExp(`\\b${m[1].replace('_', '_?')}\\.type\\s*=\\s*(['"]?\\w+)`)) || [])[1] || '"text';
    if (!/^['"](text|search|tel)$/.test(t)) continue;
    const id = `${f}:${m[1]}`;
    seen.add(id);
    if (!WORDS.has(id)) ng(f, `数字の欄か言葉の欄か決まっていない「${id}」`);
  }
}
[...WORDS].filter(x => !seen.has(x)).forEach(x => ng('WORDS', `もう無い欄「${x}」`));

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, touch = true) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(600);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(document.getElementById('select-type-view')); });
    return p;
  };
  const start = async (p, t) => {
    await p.click(`#select-type-view .type-select-card[data-type="${t}"]`); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(300);
  };
  const write = async (p) => { await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(500); };
  const ov = (p) => p.evaluate(() => { const o = document.getElementById('np-ov'); return !!o && !o._closing; });
  // 見えている数字の欄を1つずつ本物の指で押す
  let taps = 0;
  const tapAll = async (p, at) => {
    const n = await p.evaluate(() => { window.__f = [...document.querySelectorAll(App.NumPad.FIELD)].filter(e => !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.matches('.gm-step input')); return window.__f.length; });
    for (let i = 0; i < n; i++) {
      const r = await p.evaluate(async (i) => {
        const e = window.__f[i]; if (!e.isConnected || !e.getClientRects().length) return null;
        e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 30));
        const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, hit = document.elementFromPoint(x, y);
        return hit === e ? { x, y, n: e.id || e.className } : null;
      }, i);
      if (!r) continue;
      await p.touchscreen.tap(r.x, r.y); await p.waitForTimeout(60); taps++;
      const s = await p.evaluate((i) => { const o = document.getElementById('np-ov'), a = document.activeElement, e = window.__f[i]; return { pad: !!o && !o._closing, mine: App.NumPad._input === e, kb: !!(a && a.matches('input,textarea')) && !a.readOnly, im: e.getAttribute('inputmode') }; }, i);
      if (!s.pad || !s.mine) ng(at, `「${r.n}」を押しても数字の盤が出ない`);
      if (s.kb || s.im !== 'none') ng(at, `「${r.n}」で端末のキーボードが出る`);
      await p.evaluate(() => { App.NumPad.close(false); document.getElementById('np-ov')?.remove(); });
    }
  };
  const p0 = await open(390, 844);
  const types = await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card:not(.disabled)')].map(e => e.dataset.type));
  await p0.context().close();
  const jobs = [], HALF = process.env.HALF; // 2つに分けて流す（0 … スマホの全部の形式、1 … タブレットの全部の形式と、打ち方）
  for (const [w, h] of [[390, 844], [820, 1180]].filter((x, i) => !HALF || Number(HALF) === i)) for (const t of types) jobs.push(async () => {
    const p = await open(w, h), at = `${w} ${t}`;
    await start(p, t);
    if (w < 768) {
      await write(p); await tapAll(p, `${at} 書く画面`);
      for (const s of ['rules', 'design']) { await p.evaluate((s) => { App.CreatorMobile.openSheet(s); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }, s); await p.waitForTimeout(400); await tapAll(p, `${at} ${s}`); }
    } else await tapAll(p, at);
    await p.context().close();
  });

  if (HALF !== '0') {
  const K = async (p, s) => { for (const k of s) await p.evaluate((k) => document.querySelector(`#np-ov .np-k[data-k="${k}"]`).click(), { '>': 'next', '<': 'del' }[k] || k); };
  const val = (p) => p.evaluate(() => [...(document.querySelectorAll('#np-ov .np-t').length ? document.querySelectorAll('#np-ov .np-t') : document.querySelectorAll('#np-ov .np-val'))].map(e => e.textContent + (e.classList.contains('on') ? '*' : '')).join(' '));
  const ok = async (p) => { await p.evaluate(() => document.querySelector('#np-ov .np-ok').click()); await p.waitForTimeout(300); };
  const tapEl = async (p, s) => { const q = await p.locator(s).boundingBox(); await p.touchscreen.tap(q.x + q.width * 0.7, q.y + q.height / 2); await p.waitForTimeout(480); };
  // 数字予想の正解（スマホは .cs-a、タブレットは .cr-nnum）
  for (const [w, h, A, U] of [[390, 844, '#cs-screen .cs-a', '#cs-screen .cs-unit'], [820, 1180, '.cr-nnum', '.cr-nunit']]) jobs.push(async () => {
    const p = await open(w, h); await start(p, 'num_group'); if (w < 768) await write(p);
    const v = () => p.evaluate((s) => document.querySelector(s).value, A);
    for (const [keys, want] of [['3776', '3776'], ['3.14', '3.14'], ['-5', '-5'], ['-.5', '-0.5'], ['-273.15', '-273.15'], ['123456789012', '123456789012'], ['7.', '7']]) {
      await p.evaluate((s) => { document.querySelector(s).value = ''; }, A);
      await tapEl(p, A); if (!(await ov(p))) { ng(`${w} 正解`, '盤が出ない'); break; }
      await K(p, keys); if (keys === '3776') await p.screenshot({ path: `${OUT}/${w}-open.png` });
      await ok(p); eq(`${w} 正解 ${keys}`, await v(), want);
    }
    // 枠の中の「正解」の字を押しても同じ
    const lab = await p.locator(w < 768 ? '#cs-screen .cs-aline .cs-albl >> nth=0' : 'label:has(> .cr-nnum) > span').boundingBox();
    await p.touchscreen.tap(lab.x + 5, lab.y + lab.height / 2); await p.waitForTimeout(150);
    if (!(await ov(p))) ng(`${w} 正解`, '「正解」の字を押しても盤が出ない');
    await p.evaluate(() => App.NumPad.close(false)); await p.waitForTimeout(300);
    // 「数字」へ切り替えた時・問題文の「次へ」から来た時も盤
    await p.evaluate(() => { for (const s of ['.cs-date-in', '.cr-ndate']) { const d = document.querySelector(s); if (d) { d.showPicker = () => {}; d.focus = () => {}; } } });
    const kind = w < 768 ? '.cs-nkind' : '.cr-nkind';
    await p.evaluate((k) => document.querySelector(`#creator-view ${k} button[data-k="date"], #cs-screen ${k} button[data-k="date"]`).click(), kind); await p.waitForTimeout(150);
    await p.evaluate((k) => document.querySelector(`#creator-view ${k} button[data-k="num"], #cs-screen ${k} button[data-k="num"]`).click(), kind); await p.waitForTimeout(150);
    if (!(await ov(p))) ng(`${w} 正解`, '「数字」を押しても盤が出ない');
    await p.evaluate(() => App.NumPad.close(false)); await p.waitForTimeout(300);
    if (w < 768) {
      await p.click('#cs-screen .cs-q'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      if (!(await ov(p))) ng(`${w} 正解`, '問題文の「次へ」で盤が出ない');
      await p.evaluate(() => App.NumPad.close(false)); await p.waitForTimeout(300);
      // 前に作った正解: 開いて、盤で「決定」だけして完了 → 中身は同じ。単位は盤にも出る
      const was = ['3776m', '3月15日', '2026年3月15日', '3,776m', '12.5%', '-5度', '約300', '3万人', '634'];
      const pass = async (pad) => {
        await p.evaluate((was) => { App.CreatorScript.stopEdit(); App.Data.createdQuestions = was.map((c, i) => ({ type: 'free_written', q: `問${i}`, correct: [c] })); App.Creator.renderList(); App.CreatorScript.renderCards(); }, was);
        for (let i = 0; i < was.length; i++) {
          await p.evaluate((i) => App.CreatorScript.startEdit(i), i); await p.waitForTimeout(250);
          if (pad && await p.evaluate((s) => !!document.querySelector(s).offsetParent, A)) {
            await p.evaluate((s) => document.querySelector(s).click(), A); await p.waitForTimeout(60);
            if (!i) { eq('390 盤の見出しと単位', await p.evaluate(() => ['.np-label', '.np-val', '.np-unit'].map(s => document.querySelector(`#np-ov ${s}`).textContent).join('/')), '正解/3776/m'); }
            await ok(p);
          }
          await p.evaluate(() => App.CreatorScript.stopEdit()); await p.waitForTimeout(150);
        }
        return p.evaluate(() => App.Data.createdQuestions.map(q => [].concat(q.correct).join()).join(' '));
      };
      const plain = await pass(false); eq('390 前に作った正解', await pass(true), plain);
      // 数字予想でない正解の欄は、言葉のキーボードのまま
      await p.evaluate(() => { App.CreatorScript.stopEdit(); delete App.Data.currentConfig.nearPin; App.CreatorScript.openNew(); App.CreatorScript.fill(null); }); await p.waitForTimeout(500);
      eq('390 一問一答の正解', await p.evaluate((s) => { const a = document.querySelector(s); return [a.readOnly, a.hasAttribute('inputmode'), a.matches(App.NumPad.FIELD)].join(); }, A), 'false,false,false');
    } else {
      await p.evaluate(([a, u]) => { const s = (q, v) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; s(u, 'm'); s(a, '3,776'); }, [A, U]);
      await tapEl(p, A); eq('820 単位', await p.evaluate(() => document.querySelector('#np-ov .np-unit').textContent), 'm'); await ok(p);
      eq('820 保存する正解', await p.evaluate(() => document.getElementById('creator-text-answer').value), '3,776m');
    }
    await p.context().close();
  });
  // 数の並び: 点の札
  jobs.push(async () => {
    const p = await open(390, 844); await start(p, 'free'); await p.evaluate(() => App.CreatorMobile.openSheet('rules', 'correct')); await p.waitForTimeout(500);
    const S = '#rp-host-pts', tap = async () => { await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), S); await p.waitForTimeout(150); await tapEl(p, S); };
    const now = () => p.evaluate((s) => `${document.querySelector(s).value}|${JSON.stringify(App.Data.currentConfig.hostPts || null)}`, S);
    await tap(); await K(p, '10>-5>20'); eq('点の札 打つ', await val(p), '10 −5 20*'); await p.screenshot({ path: `${OUT}/390-list.png` }); await ok(p); eq('点の札', await now(), '+10 −5 +20|[10,-5,20]');
    await tap(); await ok(p); eq('点の札 そのまま', await now(), '+10 −5 +20|[10,-5,20]');
    await tap(); await p.evaluate(() => document.querySelectorAll('#np-ov .np-t')[1].click()); await K(p, '-8'); eq('点の札 2つ目だけ', await val(p), '10 8* 20'); await ok(p); eq('点の札 直す', await now(), '+10 +8 +20|[10,8,20]');
    await tap(); await p.evaluate(() => document.querySelectorAll('#np-ov .np-t')[2].click()); await K(p, '<<<'); eq('点の札 消す', await val(p), '10 8*'); await ok(p); eq('点の札 減らす', await now(), '+10 +8|[10,8]');
    await p.context().close();
  });
  // 数の並び: 1人プレイの段（「−」は出さない。大きい賞金も切らない）
  jobs.push(async () => {
    const p = await open(390, 844); await start(p, 'free');
    await p.evaluate(() => { const c = { mode: 'solo', soloLadder: true }, d = document.createElement('div'); d.id = 'lad'; d.style.cssText = 'position:fixed; inset:0; z-index:99; background:#000;'; d.innerHTML = App.Config._ladderFields(c); document.body.appendChild(d); App.Config._wireLadder(d, c); window.__c = c; });
    await tapEl(p, '#conf-ladder-values'); if (await p.evaluate(() => !!document.querySelector('#np-ov [data-k="-"]'))) ng('段', '「−」が出る');
    await p.evaluate(() => [...document.querySelectorAll('#np-ov .np-t')].pop().click()); await K(p, '10000000'); await p.screenshot({ path: `${OUT}/390-ladder.png` }); await ok(p);
    eq('段ごとの価値', await p.evaluate(() => window.__c.ladderValues), '100,200,300,500,1000,2000,4000,8000,16000,10000000');
    await tapEl(p, '#conf-ladder-safe'); await p.evaluate(() => App.NumPad.key('next')); await K(p, '10'); await ok(p); eq('保証ライン', await p.evaluate(() => window.__c.ladderSafe), '5,10');
    await p.context().close();
  });
  // 解答者の数字予想のキー: 作る画面の盤と同じ打ち方（2027-01-01 持ち主「はい」— 正解はマイナスにできるのに、解答者のキーに「−」が無かった）
  for (const [w, h] of [[390, 844], [844, 390]]) jobs.push(async () => {
    const p = await open(w, h), conf = { mode: 'normal', nearPin: true, scoreType: 'near', rankPts: [3], rankOtherPts: 0 };
    await p.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: '東京の最低気温の記録は？', correct: ['-9.2度'] }] }); }, conf); await p.waitForTimeout(1000);
    const room = await p.evaluate(() => App.State.currentRoomId);
    await p.evaluate(([r, c]) => { window.__fakeDb.ref(`rooms/${r}/config`).update(c); Object.assign(App.Data.currentConfig, c); window.__fakeDb.ref(`rooms/${r}/players/x1`).set({ name: '赤井', periodScore: 0 }); }, [room, conf]); await p.waitForTimeout(300);
    for (let i = 0; i < 4 && await p.evaluate(() => App.Studio.currentStepId) !== 2; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(400); }
    await p.evaluate((r) => { const i = document.getElementById('room-code-input'); App.Ui.showView(i.closest('.view')); i.value = r; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room); await p.waitForTimeout(1300);
    await p.evaluate((r) => window.__fakeDb.ref(`rooms/${r}/status`).update({ t: Date.now() }), room); await p.waitForTimeout(500);
    const at = `解答者 ${w}`, look = () => p.evaluate(() => `${document.querySelector('.kb-answer-input').value}|${document.querySelector('.kb-near-val').textContent}|${document.querySelector('.kb-answer #written-submit-btn').disabled ? '送れない' : '送れる'}`);
    const press = async (s) => { for (const k of s) { const q = p.locator('.kb-near-key', k === '<' ? { has: p.locator('svg') } : { hasText: new RegExp(`^${k === '.' ? '\\.' : k}$`) }); await q.tap(); } };
    if (!(await p.locator('.kb-near-key').count())) { ng(at, '数字のキーが出ない'); return p.context().close(); }
    await press('−'); eq(`${at} 「−」だけ`, await look(), '-|−|送れない');
    await press('5'); eq(`${at} −5`, await look(), '-5|−5|送れる');
    await press('−'); eq(`${at} もう1回「−」`, await look(), '5|5|送れる');
    await press('<−.5'); eq(`${at} −.5`, await look(), '-0.5|−0.5|送れる');
    await press('<<<<−12345678901234'); if (await p.evaluate(() => { const v = document.querySelector('.kb-near-val'); return v.scrollWidth > v.clientWidth + 1; })) ng(at, '長い数の左（「−」）が切れる');
    for (let i = 0; i < 15; i++) await p.evaluate(() => document.querySelector('.kb-near-key.is-del').click());
    await press('−9.2'); eq(`${at} −9.2`, await look(), '-9.2|−9.2|送れる');
    const box = await p.evaluate(() => { const k = [...document.querySelectorAll('.kb-near-key')].map(e => e.getBoundingClientRect()), s = document.querySelector('.kb-answer #written-submit-btn').getBoundingClientRect(); return { w: Math.min(...k.map(r => r.width)), h: Math.min(...k.map(r => r.height)), in: [...k, s].every(r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) }; });
    if (box.w < 44 || box.h < (w < 768 ? 44 : 34)) ng(at, `キーが小さい ${JSON.stringify(box)}`); if (!box.in) ng(at, 'キーか送信が画面からはみ出す');
    await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/player-${w}.png` });
    await p.locator('.kb-answer #written-submit-btn').tap(); await p.waitForTimeout(400);
    eq(`${at} 送った答え`, await p.evaluate((r) => String(Object.values(window.__fakeDb._get(`rooms/${r}/players`)).find(x => x.name === 'あなた').lastAnswer), room), '-9.2度');
    // 変換で出る「−」「ー」も同じ数（PCのキーボード）
    eq(`${at} 読み方`, await p.evaluate(() => ['-9.2度', '−9.2度', '－９．２', 'ー9.2', '約3,776m', '3.5万', 0, '3000–4000'].map(t => App.RuleEngine.nearValue(t)).join() + '/' + App.RuleEngine.nearDiff({ correct: ['−5度'] }, '-5度')), '-9.2,-9.2,-9.2,-9.2,3776,35000,0,3000/0');
    await p.context().close();
  });
  // PC: 今までどおりキーボードで打つ
  jobs.push(async () => {
    const p = await open(1280, 800, false); await start(p, 'num_group');
    await p.click('.cr-nnum'); await p.keyboard.type('-1,234.5'); await p.fill('.cr-nunit', '円');
    eq('PC 正解', await p.evaluate(() => `${document.getElementById('creator-text-answer').value} 盤=${!!document.getElementById('np-ov')}`), '-1,234.5円 盤=false');
    await p.context().close();
  });
  }
  await Promise.all([0, 1, 2, 3].map(async () => { let j; while ((j = jobs.shift())) await j(); }));
  await b.close();
  if (taps < 40) ng('押した欄', `${taps}（少なすぎる）`);
  if (bad.length) { [...new Set(bad)].forEach(x => console.log('NG', x)); process.exitCode = 1; } else console.log(`num fields ok（${taps}か所）`);
})();
