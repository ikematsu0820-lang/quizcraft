// 作業用（dev・main に入れない）: 別のセットへ・＋ の見た目を4サイズで撮って測る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'send'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://localhost:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require('playwright');
const seed = (n) => {
  window.App.State.currentShowId = 'S';
  try { sessionStorage.setItem('qs_show_id', 'S'); } catch (e) { }
  const F = (q, a) => ({ type: 'free_oral', q, correct: [a], layout: 'standard', align: 'center', cAlign: 'left', design: { themeKey: 'studio' } });
  const now = 1798000000000;
  const qs = []; for (let i = 1; i <= n; i++) qs.push(F(`スポーツの問題${i}。ここは少し長めの問題文にして2行に折り返すかを見る？`, `答え${i}`));
  const sets = {
    kc: { title: '早押し スポーツ', createdAt: now, config: { mode: 'buzz' }, questions: qs },
    k1: { title: '早押し 芸能', createdAt: now - 1, config: { mode: 'buzz' }, questions: [F('芸能1？', 'B1')] },
    k2: { title: 'ロゴの当てっこ', createdAt: now - 2, config: { mode: 'normal', slideshow: true }, questions: [F('ロゴ', 'ロゴ1')] },
    k5: { title: '数字で振り返る', createdAt: now - 5, config: { mode: 'normal', nearPin: true }, questions: [F('税率は？', '10')] },
  };
  window.__fakeDb.ref('saved_sets/S').set(JSON.parse(JSON.stringify(sets)));
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = window.App.Dashboard.buildSetMeta(s); });
  window.__fakeDb.ref('saved_sets_meta/S').set(meta);
  return sets;
};
const R = (p, sels) => p.evaluate((sels) => {
  const o = {};
  sels.forEach(s => { const el = document.querySelector(s); if (!el) { o[s] = 'none'; return; } const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); o[s] = (el.offsetParent || cs.position === 'fixed') && cs.display !== 'none' && r.height ? `y${Math.round(r.top)} h${Math.round(r.height)} w${Math.round(r.width)}${cs.visibility === 'hidden' ? ' 隠' : ''}` : '出ていない'; });
  return o;
}, sels);
const style = (p, sel, props) => p.evaluate(([sel, props]) => { const el = document.querySelector(sel); if (!el) return 'none'; const cs = getComputedStyle(el); return props.map(k => `${k}:${cs[k]}`).join(' '); }, [sel, props]);
const log = [];
const L = (k, v) => { log.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [375, 667]]) {
    const tag = `m${w}`;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => L('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const sets = await p.evaluate(seed, 8);
    await p.evaluate((c) => window.App.Creator.loadSet('kc', c), sets.kc); await p.waitForTimeout(900);
    await p.evaluate(() => window.App.CreatorMobile.showList && window.App.CreatorMobile.showList()); await p.waitForTimeout(600);
    const S = ['#cs-screen .cs-head', '#cs-screen .cs-pickbtn', '#cs-screen .cs-newbar', '#cs-screen .cs-new', '#cs-screen .cs-barpaste:not(.cs-barmerge)', '#cs-screen .cs-barmerge', '#cs-screen .cs-send', '#cs-screen .cs-card', '#cs-screen .cs-card:nth-child(2)'];
    L(`${tag} 一覧`, await R(p, S));
    L(`${tag} 下の帯の字`, await p.evaluate(() => [...document.querySelectorAll('#cs-screen .cs-newbar > button')].filter(x => x.offsetParent).map(x => `${x.textContent.trim()}(${x.scrollWidth > x.clientWidth ? 'はみ出し' : 'ok'})`).join('|')));
    await p.screenshot({ path: `${OUT}/${tag}-1-list.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(400);
    L(`${tag} 選ぶ0`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-2-pick0.png` });
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[1].click()); await p.waitForTimeout(300);
    L(`${tag} 選ぶ1`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-3-pick1.png` });
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[1].click()); await p.waitForTimeout(300);
    L(`${tag} 選ぶ→外す`, await R(p, S));
    await p.evaluate(() => { const c = document.querySelectorAll('#cs-screen .cs-card .cs-card-in'); c[1].click(); c[2].click(); }); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(800);
    await p.screenshot({ path: `${OUT}/${tag}-4-dest.png` });
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k1"]').click()); await p.waitForTimeout(300);
    L(`${tag} 送り先`, await R(p, ['#sm-overlay .sm-set', '#sm-overlay .ss-seg', '#sm-overlay .ss-seg button', '#sm-overlay .ss-go']));
    L(`${tag} 写す(選んだ)`, await style(p, '#sm-overlay .ss-seg button.on', ['color', 'backgroundColor']));
    L(`${tag} 選んだセット`, await style(p, '#sm-overlay .sm-set.ss-on', ['backgroundColor', 'borderTopWidth', 'borderLeftWidth', 'boxShadow']));
    await p.screenshot({ path: `${OUT}/${tag}-5-dest-on.png` });
    // ルールのシートの切り替えの「選んだ」と比べる
    await p.evaluate(() => App.SetMerge.close()); await p.waitForTimeout(300);
    await p.evaluate(() => App.SetSend.stop()); await p.waitForTimeout(300);
    await p.evaluate(() => App.CreatorScript.startEdit(1)); await p.waitForTimeout(700);
    const E = ['#cs-screen .cs-ehead', '#cs-screen .cs-ehead .cs-ins', '#cs-screen .cs-ehead .cs-mv', '#cs-screen .cs-ehead .cs-elook', '#cs-screen .cs-ebody', '#cs-screen .cs-q'];
    L(`${tag} 開いた問題`, await R(p, E));
    await p.screenshot({ path: `${OUT}/${tag}-6-edit.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-ins').click()); await p.waitForTimeout(500);
    L(`${tag} ＋の後`, await R(p, E));
    await p.screenshot({ path: `${OUT}/${tag}-7-plus.png` });
    await p.evaluate(() => App.CreatorScript.closePage()); await p.waitForTimeout(600);
    await ctx.close();
  }
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    const tag = `p${w}`;
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => L('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const sets = await p.evaluate(seed, 20);
    await p.evaluate((c) => window.App.Creator.loadSet('kc', c), sets.kc); await p.waitForTimeout(1200);
    const S = ['#cp-left .cp-col-head', '#cp-pick', '#cp-qlist', '#cp-new-btn', '#cp-bulk-btn', '#sm-pc-btn', '#cp-send', '#cp-center-head', '#cp-ins', '#cp-mode-slot', '#question-text'];
    L(`${tag} 新しい問題`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-1-new.png` });
    await p.evaluate(() => App.CreatorDesktop.openQuestion(1)); await p.waitForTimeout(600);
    L(`${tag} 開いた問題`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-2-open.png` });
    await p.evaluate(() => document.getElementById('cp-ins').click()); await p.waitForTimeout(500);
    L(`${tag} ＋の後`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-3-plus.png` });
    await p.evaluate(() => document.getElementById('cp-pick').click()); await p.waitForTimeout(400);
    L(`${tag} 選ぶ0`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-4-pick0.png` });
    await p.evaluate(() => document.querySelectorAll('#cp-qlist .cp-qrow')[1].click()); await p.waitForTimeout(300);
    L(`${tag} 選ぶ1`, await R(p, S));
    L(`${tag} 選んだ行`, await style(p, '#cp-qlist .cp-qrow.cs-picked', ['backgroundColor', 'borderLeftWidth', 'boxShadow']));
    await p.screenshot({ path: `${OUT}/${tag}-5-pick1.png` });
    await p.evaluate(() => document.getElementById('cp-send').click()); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k5"]').click()); await p.waitForTimeout(300);
    L(`${tag} 送り先`, await R(p, ['#sm-overlay .sm-set', '#sm-overlay .ss-seg button', '#sm-overlay .ss-go']));
    await p.screenshot({ path: `${OUT}/${tag}-6-dest.png` });
    await p.evaluate(() => App.SetMerge.close()); await p.waitForTimeout(300);
    await p.evaluate(() => App.SetSend.stop()); await p.waitForTimeout(300);
    // 空のセット（選ぶが出ない）→ 1問足した後の見出しの高さ
    await p.evaluate(() => App.Creator.resetForm && App.Creator.resetForm());
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'log.txt'), log.join('\n'));
  console.log(log.join('\n'));
  await b.close();
})();
