// 確認用: 小さく見えるモニター（スマホのモニタータブ・お試しの上の小窓）と解答者の画面で、文字の見切れ・押しのけを形式ごとに探す（2026-12-26 持ち主「他のこういう見え方のクイズ、見切れ確認して欲しい」）
//   お試し（Trial）で各形式を進め、場面ごとに モニター／解答者 の枠の中を調べて撮る。
//   見切れ = 文字の入った要素が、自分の箱（行の制限・…を含む）か、はみ出しを隠す親の箱からはみ出している。スクロールする箱の中は数えない。
//   http で開く（リポジトリの一番上で python3 -m http.server 8765）。KINDS=panel,choice で形式をしぼる。W=390 H=844（スマホ）が既定
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'clip'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const LONG = ['京都てるほー', '5万人の規模が想定されていた', '6月9日に86歳で亡くなった', '東京都葛飾区で運営されている、', '8月、北京で人型ロボット「ライトニング」が100mを9秒台で走った', '100人を超える社員や元社員が、', '食中毒'];
const ANS = ['京都府', '大阪・関西万博', '長嶋茂雄', '葛飾区立図書館', '人型ロボット', '大手広告会社', 'ノロウイルス'];
const CASES = {
  choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '2025年に開かれた大阪・関西万博で、最も多くの人が並んだと言われるパビリオンはどれ？', c: ['アメリカ館', 'イタリア館（ファルネーゼのアトラス）', 'フランス館', '住友館'], correct: [1], correctIndex: 1, shuffle: false }] },
  ox: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '富士山は日本でいちばん高い山である', c: ['〇', '✕'], correct: [0], correctIndex: 0, shuffle: false, ox: true }] },
  multi: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', q: '2024年に新しくなった日本の紙幣の肖像の人物をすべて', c: ['渋沢栄一', '津田梅子', '北里柴三郎'], correct: ['渋沢栄一', '津田梅子', '北里柴三郎'] }] },
  sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '次の出来事を古い順に並べ替えてください', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }] },
  free: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: '「吾輩は猫である」「坊っちゃん」「こころ」などの作品で知られる、明治から大正にかけて活躍した作家は誰？', correct: ['夏目漱石（なつめそうせき）'] }] },
  assoc: { conf: { mode: 'buzz' }, qs: [{ type: 'assoc', q: 'これは何？', c: ['黄色くて細長い形をしている', '南の国でたくさん作られている', 'サルの好物として知られている', '皮をむいて食べる'], correct: ['バナナ'] }] },
  panel: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, q: 'パネルクイズ', design: { gridRows: 5, gridCols: 2 },
    panels: [0, 1, 2, 3, 4, -1, 5, 6, -1, -1].map(i => i < 0 ? { label: '', answer: '', pts: '', blank: true } : { label: LONG[i], pts: 10, answer: ANS[i] }),
    c: ANS, correct: ANS }] },
  panel3: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, q: 'パネルクイズ（3列）',
    panels: [0, 1, 2, 3, 4, 5, 6, 0, 1].map(i => ({ label: LONG[i], pts: 10, answer: ANS[i] })), c: ANS, correct: ANS }] },
  panelnum: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, q: '番号だけのパネル', panels: ANS.map(a => ({ label: '', pts: 10, answer: a })), c: ANS, correct: ANS }] },
  panelsay: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', panel: true, panelSay: true, q: '答えで開くパネル', panels: ANS.map(a => ({ label: '', pts: 10, answer: a })), c: ANS, correct: ANS }] },
  board: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panelStyle: 'board', panel: true, q: 'ジャンルと点数のパネル', panels: [{ label: '文学', pts: 10, pq: '「吾輩は猫である」の作者は？', answer: '夏目漱石' }, { label: '文学', pts: 20, pq: '「雪国」の作者は？', answer: '川端康成' }, { label: 'ニュース', pts: 10, pq: '2025年に大阪で開かれた催しは？', answer: '大阪・関西万博' }, { label: 'ニュース', pts: 20, pq: '人型ロボットが走った都市は？', answer: '北京' }], c: ['夏目漱石', '川端康成', '大阪・関西万博', '北京'], correct: ['夏目漱石', '川端康成', '大阪・関西万博', '北京'] }] },
  card: { conf: { mode: 'dobon' }, qs: [{ type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '東京タワー'], correct: [2, 5] }] },
  numgame: { conf: { mode: 'turn' }, qs: [{ type: 'numgame', q: '山の高さ', ngRule: 'blackjack', target: 6000, unit: 'm', items: [{ name: '富士山', value: 3776 }, { name: '槍ヶ岳', value: 3180 }, { name: '御嶽山', value: 3067 }, { name: '高尾山', value: 599 }, { name: '筑波山', value: 877 }, { name: '大山', value: 1729 }] }] },
  near: { conf: { mode: 'normal', nearPin: true }, qs: [{ type: 'free_written', q: '富士山の高さは何メートル？', correct: ['3776'] }] },
  rank: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'bet', bets: ['tri'], bet: 'tri', q: '2025年の売上ランキング、上位3つは？', c: ['いちご大福', 'りんごジュース', 'みかんゼリー', 'もものタルト', 'ぶどうのグミ'], correct: 'BAD' }] },
  slide: { conf: { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 3, scoreType: 'uniform', uniformPts: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 6 }, qs: [{ type: 'choice', q: '行ったことがある国', c: ['フランス', 'ブラジル', 'エジプト', 'カナダ'], correct: [2], shuffle: false }, { type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川', '石狩川', '北上川'], correct: [0], shuffle: false }] },
};
// 枠の中で、見切れている文字を探す
const scan = () => {
  const out = [];
  const shown = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false; } return true; };
  const own = (el) => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const clips = (cs) => cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
  const scrolls = (cs) => /auto|scroll/.test(cs.overflowX + cs.overflowY);
  let minFs = 99, minTxt = '';
  for (const el of document.querySelectorAll('body *')) {
    const t = own(el); if (!t) continue;
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    if (!shown(el)) continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize); if (fs < minFs) { minFs = fs; minTxt = t.slice(0, 12); }
    let why = '';
    if (!scrolls(cs) && (clips(cs) || cs.webkitLineClamp !== 'none' || cs.textOverflow === 'ellipsis') && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) why = '自分の箱';
    if (!why) {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const as = getComputedStyle(a);
        if (!clips(as)) continue;
        if (scrolls(as)) break;
        const ar = a.getBoundingClientRect();
        if (r.bottom > ar.bottom + 2 || r.top < ar.top - 2 || r.right > ar.right + 2 || r.left < ar.left - 2) { why = '親 .' + String(a.className || a.tagName).split(' ')[0]; break; }
      }
    }
    if (!why && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1)) why = '画面の外';
    if (why) out.push(`${why}: .${String(el.className || el.tagName).split(' ')[0]}「${t.slice(0, 18)}」${Math.round(fs)}px`);
  }
  return { cut: [...new Set(out)], minFs: Math.round(minFs * 10) / 10, minTxt };
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const W = Number(process.env.W || 390), H = Number(process.env.H || 844);
  const tag = process.env.TAG || `${W}`;
  const lines = [];
  for (const kind of (process.env.KINDS || Object.keys(CASES).join(',')).split(',')) {
    const cs = CASES[kind];
    const ctx = await b.newContext(W < 768 ? { viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: W, height: H } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = (() => { let s = 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })(); window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, cs);
    await p.waitForTimeout(3500);
    let lastSig = '';
    for (let i = 0; i < 12; i++) {
      const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / '));
      const mf = p.frames().find(f => /vcode=/.test(f.url()));
      const pf = p.frames().find(f => /autoName/.test(f.url()));
      const mon = mf ? await mf.evaluate(scan).catch(e => ({ cut: ['(読めない) ' + e.message.slice(0, 40)], minFs: 0 })) : { cut: [], minFs: 0 };
      const pl = pf ? await pf.evaluate(scan).catch(e => ({ cut: ['(読めない) ' + e.message.slice(0, 40)], minFs: 0 })) : { cut: [], minFs: 0 };
      const sig = JSON.stringify([mon.cut, pl.cut, bar]);
      if (sig !== lastSig) {
        lastSig = sig;
        const name = `${tag}-${kind}-${String(i).padStart(2, '0')}`;
        const me = await p.$('#trial-ov .tr-mon'); if (me) await me.screenshot({ path: `${OUT}/${name}-mon.png` }).catch(() => {});
        const pe = await p.$('#trial-ov .tr-f-pl'); if (pe) await pe.screenshot({ path: `${OUT}/${name}-pl.png` }).catch(() => {});
        lines.push(`${name} [${bar}]`);
        lines.push(`  モニター 最小${mon.minFs}px「${mon.minTxt || ''}」 ${mon.cut.length ? '見切れ ' + mon.cut.length : 'OK'}`);
        mon.cut.slice(0, 8).forEach(c => lines.push('    ' + c));
        lines.push(`  解答者 最小${pl.minFs}px ${pl.cut.length ? '見切れ ' + pl.cut.length : 'OK'}`);
        pl.cut.slice(0, 8).forEach(c => lines.push('    ' + c));
      }
      if (/もう一度/.test(bar)) break;
      // 進める: 指名は「あなた」、パネルは解答者の画面で選ぶ、判定は〇、ほかは解答者が答えてから最初のボタン
      const did = await p.evaluate(() => {
        const bs = [...document.querySelectorAll('#trial-ov .tr-b')];
        const nom = bs.find(x => /あなた を指名/.test(x.textContent)); if (nom) { nom.click(); return 'nom'; }
        const okb = bs.find(x => /〇/.test(x.textContent)); if (okb && window.__picked) { window.__picked = false; okb.click(); return 'ok'; }
        return '';
      });
      if (!did && pf) {
        const r = await pf.evaluate(() => {
          const pc = [...document.querySelectorAll('#player-panelboard button.pbp-panel')].find(x => x.offsetParent && !x.disabled && !x.classList.contains('sel')); if (pc) { pc.click(); return 'panel'; }
          const ng = [...document.querySelectorAll('#player-numgame button')].find(x => !x.disabled && x.offsetParent); if (ng) { ng.click(); return 'ng'; }
          const a = [...document.querySelectorAll('#player-input-container button, #player-game-view .answer-btn')].find(x => !x.disabled && x.offsetParent && !/変更/.test(x.textContent)); if (a && !window.__ans) { window.__ans = true; a.click(); return 'ans'; }
          return '';
        }).catch(() => '');
        if (r === 'panel') await p.evaluate(() => { window.__picked = true; });
        if (r === 'ans' || r === 'ng' || r === 'panel') { await p.waitForTimeout(1500); continue; }
      }
      if (!did) await p.evaluate(() => { const bs = [...document.querySelectorAll('#trial-ov .tr-b')]; (bs.find(x => /〇/.test(x.textContent)) || bs[0])?.click(); });
      if (pf) await pf.evaluate(() => { window.__ans = false; }).catch(() => {});
      await p.waitForTimeout(2600);
    }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/report-${tag}.txt`, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  await b.close();
})();
