// 作業用（dev・main には入れない）: 司会者画面のボタンの点検（2026-12-28 持ち主「出題者画面のボタンがごちゃついてきた。スマホ版とPC版の使い方を踏まえて、迷わないボタン設計に」）
//   A. お試しで形式ごとに進め、場面が変わるたびに司会者を 390×844（見える所・下まで全部）と 1280×800 で撮り、見えているボタンを書き出す
//   B. 本当の部屋（quickStart）で、待合室・出題・判定・「…」・参加者・途中経過・終わりを 390×844 と 1280×800 で撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'haudit'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ANS = ['京都府', '大阪・関西万博', '長嶋茂雄', '葛飾区立図書館', '人型ロボット', '大手広告会社', 'ノロウイルス'];
const LONG = ['京都てるほー', '5万人の規模', '86歳で亡くなった', '葛飾区で運営', '人型ロボット', '社員や元社員', '食中毒'];
const CASES = {
  free: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: '「吾輩は猫である」などで知られる作家は誰？', correct: ['夏目漱石'] }] },
  written: { conf: { mode: 'normal' }, qs: [{ type: 'free_written', q: '日本でいちばん長い川は何でしょう？', correct: ['信濃川'] }] },
  choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '大阪・関西万博で最も多くの人が並んだパビリオンはどれ？', c: ['アメリカ館', 'イタリア館', 'フランス館', '住友館'], correct: [1], correctIndex: 1, shuffle: false }] },
  multi: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', q: '2024年の新しい紙幣の肖像の人物をすべて', c: ['渋沢栄一', '津田梅子', '北里柴三郎'], correct: ['渋沢栄一', '津田梅子', '北里柴三郎'] }] },
  sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '次の出来事を古い順に', c: ['東京オリンピック', '大阪万博', '新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }] },
  assoc: { conf: { mode: 'buzz' }, qs: [{ type: 'assoc', q: 'これは何？', c: ['黄色くて細長い', '南の国で作られる', 'サルの好物', '皮をむいて食べる'], correct: ['バナナ'] }] },
  panel: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, q: 'パネルクイズ', panels: [0, 1, 2, 3, 4, 5, 6, 0, 1].map(i => ({ label: LONG[i], pts: 10, answer: ANS[i] })), c: ANS, correct: ANS }] },
  card: { conf: { mode: 'dobon' }, qs: [{ type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '東京タワー'], correct: [2, 5] }] },
  near: { conf: { mode: 'normal', nearPin: true }, qs: [{ type: 'free_written', q: '富士山の高さは何メートル？', correct: ['3776'] }] },
  keiba: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'bet', bets: ['tri'], bet: 'tri', q: '売上ランキング、上位3つは？', c: ['いちご大福', 'りんごジュース', 'みかんゼリー', 'もものタルト', 'ぶどうのグミ'], correct: 'BAD' }] },
  hb: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'hb', q: '興行収入ランキング', c: ['ゴジラ', 'マリオ', 'トイ', 'ドラ', '名探偵'], correct: 'BAC' }] },
  slide: { conf: { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 3, scoreType: 'uniform', uniformPts: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 6 }, qs: [{ type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川', '石狩川', '北上川'], correct: [0], shuffle: false }] },
  timer: { conf: { mode: 'normal', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 60 }, qs: [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: [0], shuffle: false }] },
};
// 見えているボタンを書き出す（どの帯にあるか・大きさ・塗り・画面の外か）
const inventory = () => {
  const W = innerWidth, H = innerHeight;
  const zone = (el) => {
    const z = [['#test-nav,#test-mainbar', 'お試しの切り替え'], ['.studio-bottom-bar', '下の帯'], ['.hc-row', '小さな並び'], ['.hc-clock', '時計'], ['.hs-bar,.simple-studio-header,.hs-top', '上の帯'], ['#host-lobby', '待合室'], ['#hc-monitor', 'モニターの縮小'], ['.app-dialog,.qd-ov,[role=dialog]', 'ダイアログ'], ['#console-participants-page', '参加者のページ'], ['.simple-studio-main', '中身']];
    for (const [s, n] of z) if (el.closest(s)) return n; return 'その他';
  };
  const out = [];
  for (const el of document.querySelectorAll('button, [role=button], input[type=checkbox], select, a[href]')) {
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    let hid = false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05) { hid = true; break; } }
    if (hid) continue;
    const cs = getComputedStyle(el);
    const txt = (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 24) || el.getAttribute('aria-label') || el.title || '';
    out.push({ t: txt, id: el.id || '', cls: String(el.className || '').slice(0, 40), z: zone(el), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, fg: cs.color, dis: !!el.disabled, where: r.top >= H ? '下に隠れる' : r.bottom <= 0 ? '上に隠れる' : '' });
  }
  return { W, H, scrollH: Math.round(document.scrollingElement.scrollHeight), btns: out };
};
const report = {};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const kinds = (process.env.KINDS || Object.keys(CASES).join(',')).split(',').filter(Boolean);
  // ---------- A. お試し ----------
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
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important}' });
      let lastSig = ''; let scene = 0;
      for (let i = 0; i < 14 && scene < 9; i++) {
        const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ') + ' | ' + ((document.querySelector('#trial-ov .tr-hint') || {}).textContent || ''));
        const hf = p.frames().find(f => /testHost=/.test(f.url()));
        const hsig = hf ? await hf.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); const j = document.getElementById('hc-judge'); return (m ? m.textContent + (m.classList.contains('hidden') ? 'H' : '') : '') + (j && !j.classList.contains('hidden') ? 'J' : '') + ((document.getElementById('studio-q-number-large') || {}).textContent || ''); }).catch(() => '') : '';
        const sig = bar + hsig;
        if (sig !== lastSig) {
          lastSig = sig;
          const id = `${kind}-${String(scene).padStart(2, '0')}`; scene++;
          report[id] = { bar, shots: {} };
          for (const [w, h, full] of [[390, 844, 0], [390, 844, 1], [1280, 800, 0]]) {
            await p.evaluate(([w, h]) => { const f = document.querySelector('#trial-ov .tr-f-host'); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [w, h]);
            await p.waitForTimeout(1500);
            const fr = p.frames().find(f => /testHost=/.test(f.url()));
            let hh = h;
            if (full && fr) { const sh = await fr.evaluate(() => document.scrollingElement.scrollHeight).catch(() => h); if (sh <= h + 4) continue; hh = Math.min(sh, 3000); await p.evaluate(([w, h]) => { const f = document.querySelector('#trial-ov .tr-f-host'); f.style.setProperty('height', h + 'px', 'important'); }, [w, hh]); await p.setViewportSize({ width: 1920, height: Math.max(1080, hh) }); await p.waitForTimeout(500); }
            const name = `${id}-host-${w}x${h}${full ? '-full' : ''}`;
            await p.screenshot({ path: `${OUT}/${name}.png`, clip: { x: 0, y: 0, width: w, height: hh } }).catch(() => {});
            if (!full) report[id].shots[`${w}x${h}`] = fr ? await fr.evaluate(inventory).catch(e => ({ err: e.message.slice(0, 60) })) : { err: 'no frame' };
            if (full) await p.setViewportSize({ width: 1920, height: 1080 });
            await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-host'); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); });
          }
          await p.waitForTimeout(400);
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
  // ---------- B. 本当の部屋（早押し 3問・4人） ----------
  if (!process.env.NOREAL) for (const [w, h] of [[390, 844], [1280, 800]]) {
    const ctx = await b.newContext(w < 768 ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', 'real', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    let n = 0;
    const snap = async (label) => {
      await p.waitForTimeout(700);
      const id = `real-${String(n++).padStart(2, '0')}-${label}`;
      await p.screenshot({ path: `${OUT}/${id}-host-${w}x${h}.png` });
      const sh = await p.evaluate(() => document.scrollingElement.scrollHeight);
      if (w < 768 && sh > h + 4) await p.screenshot({ path: `${OUT}/${id}-host-${w}x${h}-full.png`, fullPage: true });
      report[id] = report[id] || { bar: label, shots: {} };
      report[id].shots[`${w}x${h}`] = await p.evaluate(inventory);
    };
    try {
      await p.goto(APP); await p.waitForTimeout(800);
      await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '年末クイズ 早押し', config: { mode: 'buzz', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 30 }, questions: [{ type: 'free_oral', q: '「吾輩は猫である」などで知られる作家は誰？', correct: ['夏目漱石'] }, { type: 'free_oral', q: '日本でいちばん長い川は？', correct: ['信濃川'] }, { type: 'free_oral', q: '日本でいちばん高い山は？', correct: ['富士山'] }] }); });
      await p.waitForTimeout(1200);
      const room = await p.evaluate(() => window.App.State.currentRoomId);
      await p.evaluate((room) => { ['たろう', 'はなこ', 'けんじ', 'さくら'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true, joinedAt: i })); }, room);
      await p.waitForTimeout(800);
      await snap('lobby');
      const main = () => p.evaluate(() => document.getElementById('console-btn-phase-main').click());
      const step = () => p.evaluate(() => window.App.Studio.currentStepId);
      const toStep = async (want, max = 6) => { for (let i = 0; i < max; i++) { if (await step() === want) return; await main(); await p.waitForTimeout(700); } };
      await main(); await p.waitForTimeout(900); await snap('q1-number');
      await toStep(2); await snap('q1-open');
      const now = Date.now();
      await p.evaluate(([room, now]) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: now, buzzPressAt: now }); window.__fakeDb.ref(`rooms/${room}/players/p1`).update({ buzzTime: now + 60, buzzPressAt: now + 60 }); }, [room, now]);
      await p.waitForTimeout(900); await snap('q1-judge');
      await p.evaluate(() => window.App.Studio.judgeBuzz(true)); await p.waitForTimeout(1200); await snap('q1-after');
      for (let i = 0; i < 3; i++) { const s = await step(); if (s === 1 || s === 0) break; await main(); await p.waitForTimeout(800); await snap(`q1-next${i}`); }
      await snap('q2-number');
      // 「…」
      const more = await p.evaluate(() => { const m = document.getElementById('hc-more'); if (m && !m.classList.contains('hidden')) { m.click(); return true; } return false; });
      if (more) { await snap('more-menu');
        const mon = await p.evaluate(() => { const b = [...document.querySelectorAll('.qd-ov button')].find(x => x.textContent.trim() === 'この端末でモニターを見る'); if (b) { b.click(); return true; } return false; });
        if (mon) { await snap('monitor-here'); await p.evaluate(() => document.querySelector('#unified-toggle-container [data-role="host"]')?.click()); await p.waitForTimeout(600); await snap('back-to-host'); } await p.keyboard.press('Escape'); await p.evaluate(() => { const c = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '閉じる' && b.offsetParent); if (c) c.click(); }); await p.waitForTimeout(500); }
      // 参加者のページ
      await p.evaluate(() => document.getElementById('console-participants-toggle')?.click()); await snap('participants');
      await p.evaluate(() => document.getElementById('console-participants-toggle')?.click()); await p.waitForTimeout(400);
      // 途中経過
      await p.evaluate(() => { const m = document.getElementById('hc-mid'); if (m && !m.classList.contains('hidden')) m.click(); }); await snap('mid');
      await p.evaluate(() => { const m = document.getElementById('hc-mid'); if (m && m.classList.contains('on')) m.click(); }); await p.waitForTimeout(400);
      // 最後まで
      for (let i = 0; i < 16; i++) { await main(); await p.waitForTimeout(600); if (await step() === 2) { await p.evaluate(() => window.App.Studio.judgeBuzz && 0); } const t = await p.evaluate(() => document.getElementById('console-btn-phase-main')?.textContent || ''); if (/終了|結果|終える|最終/.test(t) && i > 6) { await snap('end-' + i); } }
      await snap('last');
    } catch (e) { console.log('STOP real', w, e.message.slice(0, 160)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
  console.log('scenes', Object.keys(report).length);
  await b.close();
})();
