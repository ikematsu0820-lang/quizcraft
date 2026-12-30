// 作業用（dev・main には入れない）: 問題文に入れた改行が、作る画面で入るか・3画面でどう出るかを撮る
//   PROTO_CSS / PROTO_JS（dev/tests/ のファイル名）を置くと、どの画面にも足して after- で撮る
const path = require('path'); const fs = require('fs');
const TAG = process.env.PROTO_CSS || process.env.PROTO_JS ? 'after' : 'now';
const OUT = path.join(__dirname, 'out', 'lb'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PCSS = process.env.PROTO_CSS ? fs.readFileSync(path.join(__dirname, process.env.PROTO_CSS), 'utf8') : '';
const PJS = process.env.PROTO_JS ? fs.readFileSync(path.join(__dirname, process.env.PROTO_JS), 'utf8') : '';
const INIT = `(function(){var css=${JSON.stringify(PCSS)};var js=${JSON.stringify(PJS)};
  function addCss(){ if(css){var s=document.createElement('style');s.id='lb-proto';s.textContent=css;document.head.appendChild(s);} }
  function addJs(){ if(js){try{(0,eval)(js);}catch(e){console.log('PROTO ERR '+e.message);}} }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addCss);else addCss();
  if(document.readyState==='complete')addJs();else window.addEventListener('load',addJs);})();`;
const MILK = 'M!LKのシングル曲\n好きすぎて滅/爆裂愛してる';
const ANS = ['好きすぎて滅！', 'ちゅうちゅう', 'エビバディ', 'テレパシー', 'コーヒーが冷めないうちに', 'Ribbon'];
const CASES = {
  free: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: MILK, correct: ['好きすぎて滅！'] }] },
  space: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: 'M!LKのシングル曲　好きすぎて滅/爆裂愛してる', correct: ['好きすぎて滅！'] }] },
  three: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: '次の文章は、ある小説の書き出しです。\n「吾輩は猫である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。」\nこの小説の作者は？', correct: ['夏目漱石'] }] },
  choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: 'M!LKのシングル曲\n「好きすぎて滅/爆裂愛してる」\nの発売年は？', c: ['2023年', '2024年', '2025年', '2026年'], correct: [1], correctIndex: 1, shuffle: false }] },
  panel: { conf: { mode: 'buzz', panelOpen: 'done', panelWrong: 'close' }, qs: [{ type: 'multi_oral', panel: true, panelQ: true, panelFront: 'a', q: '冒頭文インディアンポーカー',
    panels: ANS.map((a, i) => ({ label: ['M!LKのシングル曲', '日本で一番', '「吾輩は猫である」', '東京都葛飾区', '京都テルサ', '6月9日に'][i], pts: 10, answer: a, pq: i === 0 ? MILK : ['日本で一番高い山は\n何でしょう？', '「吾輩は猫である」の作者は？', '東京都葛飾区で運営されている、銭湯を改装した宿の名前は？', '京都テルサホールで行われた\nボードゲームの祭典は？', '6月9日に亡くなった漫画家は？'][i - 1] })),
    c: ANS, correct: ANS, design: { gridRows: 3, gridCols: 2 } }] },
};
const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
const RX = { pl: /autoName/, mon: /vcode=/, host: /testHost=/ };
const log = [];
(async () => {
  const b = await chromium.launch();
  const ctxOf = async (vp, mobile) => {
    const ctx = await b.newContext({ viewport: vp, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    if (PCSS || PJS) await ctx.addInitScript({ content: INIT });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  // ── 作る画面: 改行が入るか ──
  for (const [dev, vp, mobile] of [['pc', { width: 1280, height: 800 }, false], ['sp', { width: 390, height: 844 }, true]]) {
    for (const type of ['free', 'panel_quiz']) {
      const ctx = await ctxOf(vp, mobile); const p = await ctx.newPage();
      p.on('pageerror', e => log.push(`ERR create ${dev} ${e.message}`));
      p.on('console', m => { if (/PROTO/.test(m.text())) log.push(m.text()); });
      try {
        await p.goto(APP); await p.waitForTimeout(800);
        await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
        await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(400);
        await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
        if (type === 'panel_quiz') {
          // 問題付きにする（あれば）
          const pq = await p.evaluate(() => { const t = [...document.querySelectorAll('button, [role=switch], label')].find(x => x.offsetParent && /問題付き|問題を付ける/.test(x.textContent)); if (t) { t.click(); return t.textContent.trim().slice(0, 12); } return 'なし'; });
          await p.waitForTimeout(500);
          log.push(`create ${dev} panel 問題付き=${pq} 問題の欄=${await p.evaluate(() => [...document.querySelectorAll('.pb-pq, .pbq-q')].filter(x => x.offsetParent).length)}`);
        }
        const target = type === 'free' ? '#question-text' : '.pb-pq, .pbq-q';
        const el = await p.$(`${target}`);
        if (!el) { log.push(`create ${dev} ${type} 欄なし`); await p.screenshot({ path: `${OUT}/${TAG}-create-${dev}-${type}.png` }); await ctx.close(); continue; }
        if (mobile && type === 'free') {
          await p.evaluate(() => document.querySelector('#cs-screen .cs-new')?.click()); await p.waitForTimeout(500);
          await p.focus('#cs-screen .cs-q'); await p.keyboard.type('M!LKのシングル曲'); await p.waitForTimeout(200);
          const br = await p.$('#cs-screen .cs-qbr');
          if (br) { await br.click(); await p.waitForTimeout(200); await p.keyboard.type('好きすぎて滅/爆裂愛してる'); await p.waitForTimeout(300); }
          else { await p.keyboard.press('Enter'); await p.waitForTimeout(300); }
          await p.screenshot({ path: `${OUT}/${TAG}-create-sp-free-q.png` });
          log.push(`create sp free 改行ボタン=${br ? 'あり' : 'なし'} 問題文=${JSON.stringify(await p.inputValue('#cs-screen .cs-q'))} 次=${await p.evaluate(() => document.activeElement.className)}`);
          if (br) { await p.keyboard.press('Enter'); await p.keyboard.type('好きすぎて滅！'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
            log.push(`create sp free 保存=${await p.evaluate(() => JSON.stringify((window.App.Data.createdQuestions || []).map(q => q.q)))}`);
            await p.screenshot({ path: `${OUT}/${TAG}-create-sp-free-list.png` }); }
        } else if (mobile) {
          await p.evaluate((s) => document.querySelector(s).click(), target); await p.waitForTimeout(600);
          const pop = await p.$('#cs-pop textarea.csp-q, #cs-pop textarea[data-k]');
          log.push(`create ${dev} ${type} 浮いた欄=${pop ? 'あり' : 'なし'}`);
          const box = pop || el;
          await box.focus(); await p.keyboard.type('M!LKのシングル曲'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
          const after1 = await p.evaluate(() => ({ pop: !!document.getElementById('cs-pop'), act: document.activeElement ? (document.activeElement.className || document.activeElement.id) : '' }));
          await p.screenshot({ path: `${OUT}/${TAG}-create-${dev}-${type}-enter.png` });
          if (after1.pop) { await p.keyboard.type('好きすぎて滅/爆裂愛してる'); await p.waitForTimeout(200); await p.screenshot({ path: `${OUT}/${TAG}-create-${dev}-${type}-typed.png` }); await p.evaluate(() => document.querySelector('#cs-pop .csp-done')?.click()); await p.waitForTimeout(500); }
          const v = await p.evaluate((s) => (document.querySelector(s) || {}).value, target);
          log.push(`create ${dev} ${type} Enterのあと 浮いた欄=${after1.pop ? '残る' : '閉じた'} 次=${after1.act} 値=${JSON.stringify(v)}`);
        } else {
          await el.click(); await p.keyboard.type('M!LKのシングル曲'); await p.keyboard.press('Shift+Enter'); await p.keyboard.type('好きすぎて滅/爆裂愛してる'); await p.waitForTimeout(400);
          const v = await p.evaluate((s) => (document.querySelector(s) || {}).value, target);
          log.push(`create ${dev} ${type} Shift+Enter 値=${JSON.stringify(v)}`);
          await p.screenshot({ path: `${OUT}/${TAG}-create-${dev}-${type}.png` });
          await p.keyboard.press('Enter'); await p.waitForTimeout(300);
          log.push(`create ${dev} ${type} Enter→ ${await p.evaluate(() => document.activeElement ? (document.activeElement.className || document.activeElement.id) : '')}`);
        }
        // 見本（作る画面のモニターの小さな絵・中央）
        if (type === 'free') { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${TAG}-create-${dev}-${type}-after.png` }); }
      } catch (e) { log.push(`create ${dev} ${type} 失敗 ${e.message.slice(0, 120)}`); }
      await ctx.close();
    }
  }
  // ── 本番の3画面 ──
  const open = async (kind) => {
    const ctx = await ctxOf({ width: 1920, height: 1080 });
    const p = await ctx.newPage();
    p.on('pageerror', e => log.push(`ERR ${kind} ${e.message}`));
    p.on('console', m => { if (/PROTO/.test(m.text())) log.push(m.text()); });
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, CASES[kind]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()); await p.waitForTimeout(2200); }
    return { ctx, p };
  };
  const size = async (p, who, w, h) => {
    await p.evaluate(([sel, w, h]) => { document.querySelectorAll('#trial-ov iframe.au').forEach(f => f.classList.remove('au')); const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
    await p.waitForTimeout(1000);
    return p.frames().find(f => RX[who].test(f.url()));
  };
  // 問題文の入った要素を探して、改行が画面で守られているか（innerText に改行が残るか）・行数・字の大きさ
  const probe = (fr, key) => fr.evaluate((key) => {
    const all = [...document.querySelectorAll('body *')].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
    const hit = all.filter(e => (e.textContent || '').includes(key) && ![...e.children].some(c => (c.textContent || '').includes(key)));
    if (!hit.length) return 'なし';
    const e = hit.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    const cs = getComputedStyle(e); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
    const r = e.getBoundingClientRect();
    return `${e.className || e.id || e.tagName} ws=${cs.whiteSpace} 改行=${/曲\s*\n\s*好き|す。\s*\n|\n\s*の発売|は\s*\n\s*何/.test(e.innerText) ? '守る' : '消える'} 行≈${Math.round(r.height / lh)} 字=${Math.round(parseFloat(cs.fontSize))}px`;
  }, key).catch(err => 'エラー ' + err.message.slice(0, 60));
  const shot = (p, name, w, h) => p.screenshot({ path: `${OUT}/${TAG}-${name}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
  for (const kind of Object.keys(CASES)) {
    let ctx, p;
    try {
      ({ ctx, p } = await open(kind));
      if (kind === 'panel') {
        const hf0 = p.frames().find(f => RX.host.test(f.url()));
        const r = await hf0.evaluate(async () => { const S = window.App.Studio; if (!S || !S.pbSelect) return 'pbSelectなし'; S.pbSelect(0); await new Promise(r => setTimeout(r, 800)); return 'sel=' + (S._pb ? S._pb.sel : '?'); }).catch(e => 'エラー ' + e.message.slice(0, 80));
        log.push(`panel 選ぶ ${r} | ボタン ${await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join('/'))}`);
        await p.waitForTimeout(1500);
      }
      const key = kind === 'three' ? '吾輩は猫' : kind === 'panel' ? '好きすぎて' : '好きすぎて';
      const set = [['host', 390, 844], ['host', 1280, 800], ['pl', 390, 844], ['pl', 375, 667], ['pl', 1280, 800], ['mon', 1280, 800], ['mon', 1920, 1080]];
      for (const [who, w, h] of set) {
        if (kind === 'space' && who !== 'mon') continue;
        const fr = await size(p, who, w, h);
        await shot(p, `${kind}-${who}-${w}x${h}`, w, h);
        log.push(`${kind} ${who} ${w}x${h}: ${fr ? await probe(fr, key) : 'フレームなし'}`);
      }
    } catch (e) { log.push(`${kind} 失敗 ${e.message.slice(0, 160)}`); }
    if (ctx) await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}-report.txt`, log.join('\n'));
  console.log(log.join('\n'));
  await b.close();
})();
