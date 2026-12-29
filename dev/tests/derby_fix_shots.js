// 作業用（dev・main には入れない）: AIっぽさと使いやすさの点検（2026-12-28 持ち主「デザイン観点で、AIっぽさと使いやすさ。PC版/スマホ版を意識して」）
//   お試し（Trial）で形式ごとに進め、場面が変わるたびに 解答者・司会者・モニターを決まった大きさで撮り、見た目の数を数える。
//   大きさ: 解答者 390×844・375×667・1280×800 / 司会者 390×844・1280×800 / モニター 1280×800・1920×1080
//   iframe の大きさを変えて撮る（App.Device は幅だけで決まるので、スマホ・PCの形になる）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'audit'); fs.mkdirSync(OUT, { recursive: true }); // 作業用: ダービーの直しを撮る（2026-12-29）
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ANS = ['京都府', '大阪・関西万博', '長嶋茂雄', '葛飾区立図書館', '人型ロボット', '大手広告会社', 'ノロウイルス'];
const LONG = ['京都てるほー', '5万人の規模が想定されていた', '6月9日に86歳で亡くなった', '東京都葛飾区で運営されている、', '8月、北京で人型ロボット「ライトニング」が100mを9秒台で走った', '100人を超える社員や元社員が、', '食中毒'];
const KANJI = ['雨', '旺', '金', '高', '災', '震', '変', '滅', '漏'];
const DQ = (correct) => ({ type: 'sort', rp: 'bet', bets: ['tan', 'umaren', 'wide', 'umatan', 'trio', 'tri'], q: '今年の漢字（2位以下）', c: KANJI, correct, oddsMax: 10 });
const CASES = {
  // テスト版の「J/2026年ダービー」と同じ中身（持ち点を賭ける・少ない人は3点まで・倍率の上限10倍・発表は一度に）
  derby_all: { conf: { mode: 'normal', rpStake: 'stake', betZeroMax: 3, rpReveal: 'all' }, qs: [DQ('DAI')] },
  // 同じ問題で「下の順位から1つずつ」、当たりを9位まで入れた時（4位以下がどう出るか）
  derby_one: { conf: { mode: 'normal', rpStake: 'stake', betZeroMax: 3, rpReveal: 'one' }, qs: [DQ('DAIFEGCHB')] },
};
const PROTO = process.env.PROTO ? fs.readFileSync(path.join(__dirname, 'audit_proto.css'), 'utf8') : '';
const TAG = process.env.TAG || '';
const SHOTS = [['pl', 390, 844], ['pl', 375, 667], ['pl', 1280, 800], ['host', 390, 844], ['host', 1280, 800], ['mon', 1280, 800], ['mon', 1920, 1080]];
const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
// 枠の中で数える: 左だけの線・グラデーション・小さすぎる押す所・絵文字・小さい文字・見切れ・PCで伸びたボタン
const audit = () => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) return null; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05 || c.display === 'none') return null; } return r; };
  const nm = (el) => (el.id ? '#' + el.id : '') + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || el.tagName).trim().split(/\s+/).slice(0, 2).join('.');
  const own = (el) => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const o = { left: [], grad: [], small: [], emoji: [], tiny: [], cut: [], wide: [], long: [], shadow: 0, radius: {}, fonts: {} };
  const clips = (cs) => cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
  const scrolls = (cs) => /auto|scroll/.test(cs.overflowX + cs.overflowY);
  for (const el of document.querySelectorAll('body *')) {
    const r = vis(el); if (!r) continue;
    const cs = getComputedStyle(el);
    const bl = parseFloat(cs.borderLeftWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
    if (bl >= 2 && br < 1 && bt < 1 && bb < 1 && cs.borderLeftStyle !== 'none' && r.height >= 14) o.left.push(nm(el) + ' 線' + bl);
    const bs = cs.boxShadow;
    if (bs && bs !== 'none') {
      o.shadow++;
      const m = bs.match(/(-?[\d.]+)px (-?[\d.]+)px 0px 0px inset/) || bs.match(/inset (-?[\d.]+)px (-?[\d.]+)px 0px 0px/);
      if (m && Math.abs(+m[1]) >= 2 && Math.abs(+m[2]) < 0.5) o.left.push(nm(el) + ' 内側の影' + m[1]);
    }
    for (const ps of ['::before', '::after']) {
      const p = getComputedStyle(el, ps);
      if (p.content === 'none' || p.content === 'normal') continue;
      const w = parseFloat(p.width), h = parseFloat(p.height);
      if (p.position === 'absolute' && w >= 2 && w <= 6 && h >= 12 && p.backgroundColor !== 'rgba(0, 0, 0, 0)') o.left.push(nm(el) + ps + ' 細い棒' + w);
    }
    if (/gradient/.test(cs.backgroundImage)) o.grad.push(nm(el));
    const tag = el.tagName;
    const click = tag === 'BUTTON' || (tag === 'INPUT' && !/hidden|range/.test(el.type)) || tag === 'SELECT' || el.getAttribute('role') === 'button';
    if (click && (r.height < 44 || r.width < 44)) o.small.push(nm(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + '「' + (el.textContent || el.value || '').trim().slice(0, 10) + '」');
    if (click && W >= 768 && r.width > W * 0.55 && r.width > 600) o.wide.push(nm(el) + ' 幅' + Math.round(r.width) + '「' + el.textContent.trim().slice(0, 10) + '」');
    const t = own(el);
    if (t) {
      if (/\p{Extended_Pictographic}/u.test(t)) o.emoji.push(t.slice(0, 14));
      const f = parseFloat(cs.fontSize);
      o.fonts[Math.round(f)] = (o.fonts[Math.round(f)] || 0) + 1;
      if (f < 12) o.tiny.push(Math.round(f) + 'px「' + t.slice(0, 10) + '」');
      if (t.length >= 30 && !/[？?]$/.test(t)) o.long.push(t.slice(0, 30));
      let why = '';
      if (!scrolls(cs) && (clips(cs) || cs.webkitLineClamp !== 'none' || cs.textOverflow === 'ellipsis') && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) why = '自分の箱';
      if (!why) for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const as = getComputedStyle(a); if (!clips(as)) continue; if (scrolls(as)) break; const ar = a.getBoundingClientRect(); if (r.bottom > ar.bottom + 2 || r.top < ar.top - 2 || r.right > ar.right + 2 || r.left < ar.left - 2) { why = '親'; break; } }
      if (!why && (r.right > W + 1)) why = '画面の外';
      if (why) o.cut.push(why + ' ' + nm(el) + '「' + t.slice(0, 14) + '」');
    }
    const rad = cs.borderTopLeftRadius; if (rad !== '0px' && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || bt > 0)) o.radius[rad] = (o.radius[rad] || 0) + 1;
  }
  // 下の方で隠れる押す所（画面の下にはみ出している主なボタン）
  o.below = [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); if (r.width < 1) return false; const c = getComputedStyle(b); if (c.display === 'none' || c.visibility === 'hidden') return false; return r.top >= H - 2 && r.top < H + 400; }).map(b => b.textContent.trim().slice(0, 10)).filter(Boolean).slice(0, 6);
  o.scrollH = Math.round(document.scrollingElement.scrollHeight);
  for (const k of ['left', 'grad', 'small', 'emoji', 'tiny', 'cut', 'wide', 'long']) o[k] = [...new Set(o[k])];
  return o;
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const report = {};
  const kinds = (process.env.KINDS || Object.keys(CASES).join(',')).split(',');
  for (const kind of kinds) {
    const cs = CASES[kind];
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    try {
      await p.goto(APP); await p.waitForTimeout(800);
      await p.evaluate((cs) => { Math.random = (() => { let s = 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })(); window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, cs);
      await p.waitForTimeout(3500);
      // iframe を画面の左上に固定できるように、親の位置合わせを外す
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important}' });
      const plShots = async (id) => {
        for (const [who, w, h] of SHOTS.filter(x => x[0] === 'pl')) {
          await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
          await p.waitForTimeout(700);
          await p.screenshot({ path: `${OUT}/${TAG}${id}-${who}-${w}x${h}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
          const fr = p.frames().find(f => /autoName/.test(f.url()));
          report[id] = report[id] || { bar: 'extra', shots: {} };
          report[id].shots[`${who}-${w}x${h}`] = fr ? await fr.evaluate(audit).catch(e => ({ err: e.message.slice(0, 60) })) : { err: 'no frame' };
          await p.evaluate((sel) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); }, SEL[who]);
        }
      };
      let lastSig = ''; let scene = 0;
      for (let i = 0; i < 28 && scene < 14; i++) {
        const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ') + ' | ' + ((document.querySelector('#trial-ov .tr-hint') || {}).textContent || ''));
        if (bar !== lastSig) {
          lastSig = bar;
          const id = `${kind}-${String(scene).padStart(2, '0')}`; scene++;
          report[id] = { bar, shots: {} };
          for (const [who, w, h] of SHOTS) {
            await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
            if (PROTO) for (const f of p.frames()) { if (f === p.mainFrame()) continue; await f.evaluate((css) => { if (!document.getElementById('au-proto')) { const st = document.createElement('style'); st.id = 'au-proto'; st.textContent = css; document.head.appendChild(st); } }, PROTO).catch(() => {}); }
            await p.waitForTimeout(who === 'mon' ? 3200 : 700);
            const name = `${TAG}${id}-${who}-${w}x${h}`;
            await p.screenshot({ path: `${OUT}/${name}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
            const fr = p.frames().find(f => f.url() && (who === 'pl' ? /autoName/ : who === 'mon' ? /vcode=/ : /testHost=/).test(f.url()));
            report[id].shots[`${who}-${w}x${h}`] = fr ? await fr.evaluate(audit).catch(e => ({ err: e.message.slice(0, 60) })) : { err: 'no frame' };
            await p.evaluate((sel) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); }, SEL[who]);
          }
          await p.waitForTimeout(500);
        }
        if (/もう一度/.test(bar)) break;
        const did = await p.evaluate(() => {
          const bs = [...document.querySelectorAll('#trial-ov .tr-b')];
          const nom = bs.find(x => /あなた を指名/.test(x.textContent)); if (nom) { nom.click(); return 'nom'; }
          const okb = bs.find(x => /〇/.test(x.textContent)); if (okb && window.__picked) { window.__picked = false; okb.click(); return 'ok'; }
          return '';
        });
        const pf = p.frames().find(f => /autoName/.test(f.url()));
        if (!did && pf) {
          const r = await pf.evaluate(() => {
            const pc = [...document.querySelectorAll('#player-panelboard .pbp-panel')].find(x => x.offsetParent && !x.disabled && !x.classList.contains('sel')); if (pc) { pc.click(); return 'panel'; }
            const bt = document.querySelector('.rp-bet[data-bet="tri"]'); if (bt && bt.offsetParent && !window.__bet) { if (!window.__seen0) { window.__seen0 = true; return 'seen'; } bt.click(); window.__bet = true; return 'bet'; }
            const cand = [...document.querySelectorAll('.rp-cand')].filter(x => x.offsetParent && !x.disabled); if (cand.length >= 3 && !window.__picked3) { cand.slice(0, 3).forEach(x => x.click()); document.querySelectorAll('.rp-stake-b[data-d="1"]').forEach(x => x.click()); window.__picked3 = true; return 'pick'; }
            if (window.__picked3 && !window.__ans) { const d = [...document.querySelectorAll('#player-game-view button')].find(x => /決定|送信/.test(x.textContent) && !x.disabled); if (d) { d.click(); window.__ans = true; return 'ans'; } }
            const a = [...document.querySelectorAll('#player-input-container button, #player-game-view .answer-btn')].find(x => !x.disabled && x.offsetParent && !/変更|やり直す/.test(x.textContent)); if (a && !window.__ans) { window.__ans = true; a.click(); return 'ans'; }
            return '';
          }).catch(() => '');
          if (r === 'panel') await p.evaluate(() => { window.__picked = true; });
          if (r === 'seen') await plShots(`${kind}-xnone`);
          if (r === 'bet') { await p.waitForTimeout(600); await plShots(`${kind}-xbet`); }
          if (r === 'pick') { await p.waitForTimeout(600); await plShots(`${kind}-xpick`); }
          if (r) { await p.waitForTimeout(1500); continue; }
        }
        if (!did) await p.evaluate(() => { const bs = [...document.querySelectorAll('#trial-ov .tr-b')]; (bs.find(x => /〇/.test(x.textContent)) || bs[0])?.click(); });
        if (pf) await pf.evaluate(() => { window.__ans = false; }).catch(() => {});
        await p.waitForTimeout(2600);
      }
    } catch (e) { console.log('STOP', kind, e.message.slice(0, 120)); }
    await ctx.close();
  }
  // リハーサルの人数の窓（−・＋）と、窓の間に進行ボタンの写しを隠すか
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    try {
      await p.goto(APP); await p.waitForTimeout(1000);
      await p.evaluate(() => { const m = document.createElement('div'); m.id = 'test-mainbar'; m.innerHTML = '<button class="tn-main">正解を表示</button>'; document.body.appendChild(m); document.body.classList.add('tn-main'); window.App.Dialog.number('解答者の人数（1〜8人）', '2', { title: 'リハーサル', ok: '始める', min: 1, max: 8 }).then(v => { window.__n = v; }); });
      await p.waitForTimeout(500);
      await p.evaluate(() => { const b = document.querySelector('.qd-sb[data-d="1"]'); if (b) { b.click(); b.click(); } });
      await p.waitForTimeout(200);
      await p.screenshot({ path: `${OUT}/${TAG}dialog-number-390x844.png` });
      const info = await p.evaluate(() => `値=${(document.querySelector('.qd-input') || {}).value} 写し=${getComputedStyle(document.getElementById('test-mainbar')).display}`);
      await p.evaluate(() => document.querySelector('.qd-ok').click());
      await p.waitForTimeout(200);
      console.log('DIALOG', info, '返り値=', await p.evaluate(() => window.__n));
    } catch (e) { console.log('STOP dialog', e.message.slice(0, 120)); }
    await ctx.close();
  }
  // 作る画面（スマホ・PC）
  if (!process.env.NOMAKE) for (const [w, h] of [[390, 844], [1280, 800], [1920, 1080]]) {
    const ctx = await b.newContext(w < 768 ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', 'creator', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    try {
      await p.goto(APP); await p.waitForTimeout(1200);
      const snap = async (n) => { const name = `make-${n}-${w}x${h}`; await p.screenshot({ path: `${OUT}/${name}.png` }); report[name] = { shots: { [`${w}x${h}`]: await p.evaluate(audit) } }; };
      await snap('0home');
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(600);
      await snap('1type');
      for (const [i, t] of [['2free', 'free'], ['3choice', 'choice']]) {
        await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.waitForTimeout(300);
        await p.evaluate((t) => { const c = document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`); if (c) c.click(); }, t); await p.waitForTimeout(400);
        await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(900);
        await snap(i);
      }
    } catch (e) { console.log('STOP creator', w, e.message.slice(0, 120)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/report${TAG}.json`, JSON.stringify(report, null, 1));
  console.log('scenes', Object.keys(report).length);
  await b.close();
})();
