// 作業用（dev・main には入れない）: 12/30 朝の直しの見た目の点検
//   その場の点の札・PCのお知らせ・押した後の早押しボタン・多答の解答者・「パネル」の言葉・パネルの選んだマス
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'm1230'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PROTO = process.env.PROTO_CSS ? fs.readFileSync(path.resolve(__dirname, process.env.PROTO_CSS), 'utf8') : '';
const TAG = PROTO ? 'after-' : '';
const IP_A = ['京都てるほー', '5万人の規模', '6月9日に86歳', '葛飾区で運営', '100mを9秒32', '社員100人', '食中毒', '今年の漢字', '新しい紙幣'];
const IP_C = ['RYO', '万博', '長嶋茂雄', '図書館', 'ロボット', '広告会社', 'ノロウイルス', '米', '渋沢栄一'];
const MULTI = ['トヨタ', 'ソニー', 'ホンダ', '日立', 'ユニクロ', '任天堂', 'キヤノン', '花王', 'スズキ'];
const CASES = {
  buzzpts: { conf: { mode: 'buzz', hostPts: [10, 15, -10] }, qs: [{ type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] }] },
  buzzgold: { conf: { mode: 'buzz', hostPts: [10, 15, -10] }, qs: [{ type: 'free_oral', q: '日本一長い川は？', correct: ['信濃川'], design: { accentColor: '#e8b93e' } }] },
  many: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', panel: true, panelSay: true, q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })), c: MULTI, correct: MULTI, design: { gridRows: 3, gridCols: 3 } }] },
  many3: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', panel: true, panelSay: true, q: '2024年の新しい紙幣の人物', panels: ['渋沢栄一', '津田梅子', '北里柴三郎'].map(a => ({ label: '', answer: a, pts: '' })), c: ['渋沢栄一', '津田梅子', '北里柴三郎'], correct: ['渋沢栄一', '津田梅子', '北里柴三郎'], design: { gridRows: 1, gridCols: 3 } }] },
  head: { conf: { mode: 'nominate', hostPts: [10, -10] }, qs: [{ type: 'multi_oral', panel: true, panelQ: true, panelFront: 'a', q: 'ニュースのパネル', panels: IP_A.map((a, i) => ({ label: a, pq: `「${a}」で話題になったのは？`, answer: IP_C[i], pts: 10 })), c: IP_C, correct: IP_C, design: { gridRows: 3, gridCols: 3 } }] },
};
const SHOTS = [['pl', 390, 844], ['pl', 375, 667], ['pl', 1280, 800], ['host', 390, 844], ['host', 1280, 800], ['mon', 1280, 800], ['mon', 1920, 1080]];
const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
const FR = { pl: /autoName/, mon: /vcode=/, host: /testHost=/ };
const measure = () => {
  const R = (e) => { if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.width ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null; };
  const cs = (e, ...k) => e ? k.map(x => getComputedStyle(e)[x]).join(' | ') : null;
  const buzz = document.getElementById('player-buzz-btn');
  const on = document.querySelector('#host-control-view .hc-pts-who button.on');
  const toast = document.querySelector('#toast-container .toast, #toast-container > *');
  const monHead = [...document.querySelectorAll('#host-control-view *')].find(e => e.children.length === 0 && e.textContent.trim() === 'モニター' && e.offsetParent);
  return {
    buzz: buzz && { cls: buzz.className, before: buzz && cs(buzz, 'color'), bg: getComputedStyle(buzz, '::before').backgroundImage.slice(0, 160), sh: getComputedStyle(buzz, '::before').boxShadow, tf: getComputedStyle(buzz, '::before').transform },
    ptsOn: on && { txt: on.textContent, s: cs(on, 'backgroundColor', 'color', 'fontWeight') },
    ptsAll: [...document.querySelectorAll('#host-control-view .hc-pts button')].filter(b => b.offsetParent).map(b => `${b.textContent}:${getComputedStyle(b).backgroundColor}/${getComputedStyle(b).color}`).slice(0, 8),
    toast: toast && { r: R(document.getElementById('toast-container')), t: toast.textContent.trim().slice(0, 30) }, monHead: R(monHead),
    pbsWrap: R(document.querySelector('#player-panelboard .pbs-wrap')), pbsMap: R(document.querySelector('#player-panelboard .pbs-map')), pbsCount: R(document.querySelector('#player-panelboard .pbs-count')), pbsList: R(document.querySelector('#player-panelboard .pbs-list')), pbsTip: R(document.querySelector('#player-panelboard .pbs-tip')),
    pbSel: [...document.querySelectorAll('.pbp-panel.sel, .pbv-panel.sel, .pbs-dot.is-aim')].map(e => cs(e, 'outlineColor', 'borderColor', 'boxShadow').slice(0, 120)).slice(0, 2),
    words: (document.body.innerText.match(/[^\n]*(盤|ボード)[^\n]*/g) || []).slice(0, 6),
    hcHead: (document.querySelector('#host-control-view .hc-progress, #hc-progress') || {}).innerText,
  };
};
(async () => {
  const b = await chromium.launch();
  const report = {};
  for (const kind of (process.env.KINDS || Object.keys(CASES).join(',')).split(',')) {
    const cs = CASES[kind];
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const frame = (who) => p.frames().find(f => f.url() && FR[who].test(f.url()));
    try {
      await p.goto(APP); await p.waitForTimeout(800);
      await p.evaluate((cs) => { Math.random = (() => { let s = 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })(); window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, cs);
      await p.waitForTimeout(3500);
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important}' });
      const shootAll = async (id, extra) => {
        report[id] = { bar: await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ') + ' | ' + ((document.querySelector('#trial-ov .tr-hint') || {}).textContent || '')), shots: {} };
        for (const [who, w, h] of SHOTS) {
          await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
          if (PROTO) for (const f of p.frames()) { if (f === p.mainFrame()) continue; await f.evaluate((css) => { let st = document.getElementById('m-proto'); if (!st) { st = document.createElement('style'); st.id = 'm-proto'; document.head.appendChild(st); } st.textContent = css; }, PROTO).catch(() => {}); }
          if (process.env.FORCE_LIT && who === 'pl') { const f = frame('pl'); if (f) await f.evaluate(() => { const b = document.getElementById('player-buzz-btn'); if (b && typeof setPad === 'function') setPad(b, 'lit', '1'); }).catch(() => {}); }
          await p.waitForTimeout(700);
          if (extra && who === 'host' && w === 1280) { const f = frame('host'); if (f) await f.evaluate((t) => window.App.Ui.showToast(t), extra).catch(() => {}); await p.waitForTimeout(500); }
          await p.screenshot({ path: `${OUT}/${TAG}${id}-${who}-${w}x${h}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
          const fr = frame(who);
          report[id].shots[`${who}-${w}x${h}`] = fr ? await fr.evaluate(measure).catch(e => ({ err: e.message.slice(0, 80) })) : { err: 'no frame' };
          await p.evaluate((sel) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); }, SEL[who]);
        }
      };
      let lastSig = ''; let scene = 0;
      for (let i = 0; i < 16 && scene < (+process.env.MAXSCENE || 7); i++) {
        // 解答者が先に動く: 早押しが押せれば押す・パネルのマスを押す
        const pf = frame('pl');
        let acted = '';
        if (pf) acted = await pf.evaluate(() => {
          const bz = document.getElementById('player-buzz-btn');
          if (bz && bz.offsetParent && !bz.disabled && !bz.classList.contains('pl-lit') && !bz.classList.contains('pad-off') && !bz.classList.contains('pad-queue') && !window.__bz) { bz.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 })); if (bz.classList.contains('pl-lit')) { window.__bz = true; return 'buzz'; } return 'try'; }
          const pc = [...document.querySelectorAll('#player-panelboard .pbp-panel')].find(x => x.offsetParent && !x.disabled && !x.classList.contains('sel'));
          if (pc && !window.__pk) { window.__pk = true; pc.click(); return 'panel'; }
          return '';
        }).catch(() => '');
        if (acted === 'try') { await p.waitForTimeout(500); acted = await pf.evaluate(() => { const bz = document.getElementById('player-buzz-btn'); if (bz && bz.classList.contains('pl-lit')) { window.__bz = true; return 'buzz'; } return ''; }).catch(() => ''); }
        if (acted) await p.waitForTimeout(600);
        const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ') + ' | ' + ((document.querySelector('#trial-ov .tr-hint') || {}).textContent || ''));
        if (bar !== lastSig || acted) {
          lastSig = bar;
          const id = `${kind}-${String(scene).padStart(2, '0')}${acted ? '-' + acted : ''}`; scene++;
          await shootAll(id, scene <= 3 ? (kind === 'head' ? '✕ あなた：京都てるほー 10点' : '〇 あなた +10点') : null);
        }
        if (/もう一度/.test(bar)) break;
        const did = await p.evaluate(() => {
          const bs = [...document.querySelectorAll('#trial-ov .tr-b')];
          const nom = bs.find(x => /あなた を指名/.test(x.textContent)); if (nom) { nom.click(); return 'nom'; }
          const okb = bs.find(x => /〇/.test(x.textContent)); if (okb) { okb.click(); return 'ok'; }
          bs[0]?.click(); return 'first';
        });
        if (pf) await pf.evaluate(() => { window.__pk = false; }).catch(() => {});
        await p.waitForTimeout(2400);
      }
    } catch (e) { console.log('STOP', kind, e.message.slice(0, 160)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report, null, 1));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
