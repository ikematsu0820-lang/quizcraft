// 作業用（dev・main には入れない）: AIっぽさと使いやすさの点検（2026-12-28 持ち主「デザイン観点で、AIっぽさと使いやすさ。PC版/スマホ版を意識して」）
//   お試し（Trial）で形式ごとに進め、場面が変わるたびに 解答者・司会者・モニターを決まった大きさで撮り、見た目の数を数える。
//   大きさ: 解答者 390×844・375×667・1280×800 / 司会者 390×844・1280×800 / モニター 1280×800・1920×1080
//   iframe の大きさを変えて撮る（App.Device は幅だけで決まるので、スマホ・PCの形になる）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'audit'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ANS = ['京都府', '大阪・関西万博', '長嶋茂雄', '葛飾区立図書館', '人型ロボット', '大手広告会社', 'ノロウイルス'];
const LONG = ['京都てるほー', '5万人の規模が想定されていた', '6月9日に86歳で亡くなった', '東京都葛飾区で運営されている、', '8月、北京で人型ロボット「ライトニング」が100mを9秒台で走った', '100人を超える社員や元社員が、', '食中毒'];
const CASES = {
  free: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: '「吾輩は猫である」「坊っちゃん」などで知られる、明治から大正にかけて活躍した作家は誰？', correct: ['夏目漱石'] }] },
  written: { conf: { mode: 'normal' }, qs: [{ type: 'free_written', q: '日本でいちばん長い川は何でしょう？', correct: ['信濃川'] }] },
  choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '2025年に開かれた大阪・関西万博で、最も多くの人が並んだと言われるパビリオンはどれ？', c: ['アメリカ館', 'イタリア館', 'フランス館', '住友館'], correct: [1], correctIndex: 1, shuffle: false }] },
  ox: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '富士山は日本でいちばん高い山である', c: ['〇', '✕'], correct: [0], correctIndex: 0, shuffle: false, ox: true }] },
  multi: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', q: '2024年に新しくなった日本の紙幣の肖像の人物をすべて', c: ['渋沢栄一', '津田梅子', '北里柴三郎'], correct: ['渋沢栄一', '津田梅子', '北里柴三郎'] }] },
  sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '次の出来事を古い順に', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }] },
  assoc: { conf: { mode: 'buzz' }, qs: [{ type: 'assoc', q: 'これは何？', c: ['黄色くて細長い形をしている', '南の国でたくさん作られている', 'サルの好物として知られている', '皮をむいて食べる'], correct: ['バナナ'] }] },
  panel: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, q: 'パネルクイズ', panels: [0, 1, 2, 3, 4, 5, 6, 0, 1].map(i => ({ label: LONG[i], pts: 10, answer: ANS[i] })), c: ANS, correct: ANS }] },
  board: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panelStyle: 'board', panel: true, q: 'ジャンルと点数のパネル', panels: [{ label: '文学', pts: 10, pq: '「吾輩は猫である」の作者は？', answer: '夏目漱石' }, { label: '文学', pts: 20, pq: '「雪国」の作者は？', answer: '川端康成' }, { label: 'ニュース', pts: 10, pq: '2025年に大阪で開かれた催しは？', answer: '大阪・関西万博' }, { label: 'ニュース', pts: 20, pq: '人型ロボットが走った都市は？', answer: '北京' }], c: ['夏目漱石', '川端康成', '大阪・関西万博', '北京'], correct: ['夏目漱石', '川端康成', '大阪・関西万博', '北京'] }] },
  card: { conf: { mode: 'dobon' }, qs: [{ type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '東京タワー'], correct: [2, 5] }] },
  near: { conf: { mode: 'normal', nearPin: true }, qs: [{ type: 'free_written', q: '富士山の高さは何メートル？', correct: ['3776'] }] },
  keiba: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'bet', bets: ['tri'], bet: 'tri', q: '2025年の売上ランキング、上位3つは？', c: ['いちご大福', 'りんごジュース', 'みかんゼリー', 'もものタルト', 'ぶどうのグミ'], correct: 'BAD' }] },
  hb: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'hb', q: '興行収入ランキング', c: ['ゴジラ', 'マリオ', 'トイ', 'ドラ', '名探偵'], correct: 'BAC' }] },
  slide: { conf: { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 3, scoreType: 'uniform', uniformPts: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 6 }, qs: [{ type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川', '石狩川', '北上川'], correct: [0], shuffle: false }] },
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
      let lastSig = ''; let scene = 0;
      for (let i = 0; i < 12 && scene < 6; i++) {
        const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ') + ' | ' + ((document.querySelector('#trial-ov .tr-hint') || {}).textContent || ''));
        if (bar !== lastSig) {
          lastSig = bar;
          const id = `${kind}-${String(scene).padStart(2, '0')}`; scene++;
          report[id] = { bar, shots: {} };
          for (const [who, w, h] of SHOTS) {
            await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
            if (PROTO) for (const f of p.frames()) { if (f === p.mainFrame()) continue; await f.evaluate((css) => { if (!document.getElementById('au-proto')) { const st = document.createElement('style'); st.id = 'au-proto'; st.textContent = css; document.head.appendChild(st); } }, PROTO).catch(() => {}); }
            await p.waitForTimeout(700);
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
            const cand = [...document.querySelectorAll('.rp-cand')].filter(x => x.offsetParent && !x.disabled); if (cand.length >= 3 && !window.__ans) { cand.slice(0, 3).forEach(x => x.click()); const d = [...document.querySelectorAll('#player-game-view button')].find(x => /決定|送信/.test(x.textContent) && !x.disabled); if (d) d.click(); window.__ans = true; return 'ans'; }
            const a = [...document.querySelectorAll('#player-input-container button, #player-game-view .answer-btn')].find(x => !x.disabled && x.offsetParent && !/変更|やり直す/.test(x.textContent)); if (a && !window.__ans) { window.__ans = true; a.click(); return 'ans'; }
            return '';
          }).catch(() => '');
          if (r === 'panel') await p.evaluate(() => { window.__picked = true; });
          if (r) { await p.waitForTimeout(1500); continue; }
        }
        if (!did) await p.evaluate(() => { const bs = [...document.querySelectorAll('#trial-ov .tr-b')]; (bs.find(x => /〇/.test(x.textContent)) || bs[0])?.click(); });
        if (pf) await pf.evaluate(() => { window.__ans = false; }).catch(() => {});
        await p.waitForTimeout(2600);
      }
    } catch (e) { console.log('STOP', kind, e.message.slice(0, 120)); }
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
