// 確認用: ルールの「出題」の「問題の出し方」（画面に出す／読み上げ。2027-01-01 持ち主「画面に表示って、ルールではなくてデザインにある方がいいのでは？」→「名前を変える」）
//   「どうやったら不整合が起きないか」（持ち主）のための見張り:
//   1. 名前と選択肢の言葉を書く所は rule_engine.js の ASK 1か所だけ。前の名前（画面に表示）が画面にも説明にも残っていない
//   2. スマホ2つ（390・375）とPCで、同じ名前・同じ選択肢。「文字送り」の行と並びがそろい、字が切れない
//   3. 選ぶと conf.readAloud だけが変わる。読み上げの間は「文字送り」が出ない
//   4. 前のセット（読み上げあり・なし・決めていない）を開いて・見て・直して・保存しても、値が変わらない
//   5. 司会者の問題の札も同じ言葉。読み上げの時だけ、問題文をルームへ送らない
//   SHOT=フォルダ で写真を残す
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), APP = 'file://' + path.join(ROOT, 'index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const bads = []; const bad = (x) => bads.push(x);
const same = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad(`${name}: ${JSON.stringify(got)}（${JSON.stringify(want)} のはず）`); };

// 1
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1'); // 説明の行は見ない
const src = fs.readdirSync(ROOT).filter(f => /\.(js|html)$/.test(f)).map(f => [f, bare(fs.readFileSync(path.join(ROOT, f), 'utf8'))]);
['問題の出し方', '画面に出す', '読み上げ'].forEach(w => same(`「${w}」を書く所`, src.filter(([, s]) => s.includes(w)).map(([f]) => f), ['rule_engine.js']));
same('前の名前「画面に表示」が残る画面', src.filter(([, s]) => s.includes('画面に表示')).map(([f]) => f), []);
const fmt = fs.readFileSync(path.join(ROOT, 'docs/FORMATS.md'), 'utf8');
if (!/\*\*問題の出し方\*\*（`readAloud`.*「画面に出す」か「読み上げ」/.test(fmt)) bad('docs/FORMATS.md の名前がちがう');

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h) => {
    const sp = w < 768, c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...(sp ? { isMobile: true, hasTouch: true } : {}) });
    await c.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; });
    return p;
  };
  const screen = async ([name, w, h]) => {
    const sp = w < 768, p = await open(w, h);
    const ASK = await p.evaluate(() => window.App.RuleEngine.ASK), words = [ASK.show, ASK.read];
    const load = (v) => p.evaluate(([sp, v]) => {
      const A = window.App, C = A.Creator;
      A.Ui.showView(A.Ui.views.creator);
      const config = { ...JSON.parse(JSON.stringify(A.Config.DEFAULT_CONFIG)), mode: 'buzz', typeCps: 8 };
      if (v !== 'なし') config.readAloud = v;
      window.__no = (window.__no || 0) + 1;
      C.loadSet(`K${window.__no}`, { title: 'T', config, questions: [{ type: 'free_oral', q: '日本で一番高い山は？', correct: ['富士山'] }] });
      if (sp) A.CreatorMobile.showEdit(0); else C.edit(0);
    }, [sp, v]);
    const rules = async () => {
      await p.evaluate(([sp]) => {
        window.App.Fold.keys('rules').add('q');
        if (sp) return window.App.CreatorMobile.openSheet('rules');
        const tab = document.querySelector('.cp-tab[data-cp-panel="rules"]');
        if (tab.classList.contains('cp-tab-on')) window.App.Creator.renderActivePanelContent('rules'); else tab.click();
      }, [sp]);
      await p.waitForTimeout(sp ? 600 : 250);
    };
    // 「出題」の中の行: 名前・見えている選択肢・選んでいる物・字が切れていないか・「文字送り」と左右がそろうか
    const see = () => p.evaluate(() => {
      const box = document.getElementById('rp-sec-q'), row = document.getElementById('rp-ask')?.closest('.rp-row'), vis = (e) => e.getClientRects().length > 0;
      if (!row || !box.contains(row)) return { why: '「出題」に行がない' };
      const btns = [...row.querySelectorAll('button')].filter(vis), label = row.querySelector('.rp-row-label'), edge = document.getElementById('creator-inline-rules').getBoundingClientRect();
      const cut = [label, ...btns].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > 52 || e.getBoundingClientRect().right > edge.right + 1 || (() => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].filter(x => x.width).map(x => Math.round(x.top / 8))).size > 1 && e === label; })()).map(e => e.textContent.trim());
      const type = document.getElementById('rp-type-cps')?.closest('.rp-row'), x = (r) => Math.round(r.querySelector('.rp-row-label').getBoundingClientRect().left);
      return { label: label.textContent.trim(), words: btns.map(e => e.textContent.trim()), on: btns.filter(e => e.classList.contains('on')).map(e => e.textContent.trim()), cut, type: !!(type && vis(type)), line: type ? x(type) === x(row) : true, old: !!box.querySelector('input[type="checkbox"]') };
    });
    const want = (read) => ({ label: ASK.label, words, on: [read ? ASK.read : ASK.show], cut: [], type: !read, line: true, old: false });
    const pick = async (w) => { await p.locator('#rp-sec-q .rp-row', { has: p.locator('#rp-ask') }).locator('button:visible', { hasText: w }).click(); await p.waitForTimeout(150); };
    const conf = () => p.evaluate(() => JSON.parse(JSON.stringify(window.App.Data.currentConfig)));
    const shot = async (n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}-${name}.png` }); };
    // 2・3
    await load('なし'); await rules();
    same(`${name} 最初`, await see(), want(false)); await shot('画面に出す');
    const was = await conf();
    await pick(ASK.read); same(`${name} 読み上げを選ぶ`, await see(), want(true)); await shot('読み上げ');
    const now = await conf();
    same(`${name} 変わった設定`, Object.keys({ ...was, ...now }).filter(k => JSON.stringify(was[k]) !== JSON.stringify(now[k])), ['readAloud']);
    same(`${name} 読み上げの値`, now.readAloud, true);
    await pick(ASK.show); same(`${name} 画面に出すへ戻す`, await see(), want(false));
    same(`${name} 戻した値`, (await conf()).readAloud || null, null);
    same(`${name} 文字送りの値は残る`, (await conf()).typeCps, 8);
    // 4
    for (const v of [true, false, null, 'なし']) {
      await load(v); await rules(); same(`${name} 前のセット ${v}`, await see(), want(v === true));
      const got = await p.evaluate(async (sp) => {
        const A = window.App, C = A.Creator;
        if (sp) { A.CreatorMobile.closeSheet(); A.CreatorMobile.showEdit(0); } else C.edit(0);
        C.update(); await C.save();
        const s = (await window.__fakeDb.ref(`saved_sets/S/K${window.__no}`).once('value')).val() || {};
        return s.config ? { v: s.config.readAloud, cps: s.config.typeCps } : '保存されていない';
      }, sp);
      same(`${name} 前のセット ${v} を保存`, [got.v === undefined ? null : got.v, got.cps], [v === 'なし' ? null : v, 8]);
    }
    await p.context().close();
  };
  // 5
  const host = async (read) => {
    const p = await open(1280, 800);
    const r = await p.evaluate(async (read) => {
      const A = window.App, wait = (ms) => new Promise(r => setTimeout(r, ms)); window.open = () => null; window.__qcSkipZeroCheck = true;
      A.Studio.quickStart({ title: 'T', config: { mode: 'buzz', readAloud: read || null }, questions: [{ type: 'free_oral', q: '日本で一番高い山は？', correct: ['富士山'] }] });
      await wait(1000);
      for (let i = 0; i < 6 && A.Studio.currentStepId !== 2; i++) { document.getElementById('console-btn-phase-main').click(); await wait(500); }
      const qs = window.__fakeDb._get(`rooms/${A.State.currentRoomId}/questions`);
      return { step: A.Studio.currentStepId, tag: document.getElementById('console-card-question').previousElementSibling.querySelector('.hc-shown').textContent, sent: JSON.stringify(qs || '').includes('日本で一番高い山'), ASK: A.RuleEngine.ASK.read };
    }, read);
    same(`司会者（${read ? '読み上げ' : '画面に出す'}）`, [r.step, r.tag, r.sent], [2, read ? r.ASK : '公開中', !read]);
    await p.context().close();
  };
  await Promise.all([screen(['390', 390, 844]), screen(['375', 375, 667]), screen(['PC', 1280, 800]), host(true).then(() => host(false))]);
  await b.close();
  bads.forEach(x => console.log('NG ' + x));
  if (bads.length) process.exit(1);
  console.log('ask style ok');
})();
