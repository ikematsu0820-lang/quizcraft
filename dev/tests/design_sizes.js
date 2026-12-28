// 見張り: AIっぽさと使いやすさの点検（2026-12-28 持ち主「全部いいと思った。直して」）で直した所が、決まった画面の大きさで戻っていないか
//   お試し（Trial）の iframe を決まった大きさにして測る（App.Device は幅だけで決まるので、スマホ・PCの形になる）。
//   ・司会者 390×844: 本番中に押す所は高さ44px以上（小さい=0）
//   ・解答者 375×667: 並べ替え5つの「送信」が画面の中
//   ・解答者 1280×800: 択一のキーは横に伸ばさない（幅760px以下）・キーボードの 2 で2つ目を選べる・スペースで早押し
//   ・解答者 390×844: カードの名前は15px以上・パネル（形を決めていない9枚）は3列・並べる枠の入った行に左の線が無い
//   ・モニター 1280×800（16:10）: 16:9 の舞台が上下の真ん中（上と下の帯が同じ）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ANS = ['京都府', '大阪・関西万博', '長嶋茂雄', '葛飾区立図書館', '人型ロボット', '大手広告会社', 'ノロウイルス', '富士山', '琵琶湖'];
const CASES = {
  free: { conf: { mode: 'buzz' }, qs: [{ type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: ['富士山'] }] },
  choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川', '石狩川', '北上川'], correct: [0], correctIndex: 0, shuffle: false }] },
  sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '古い順に', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }] },
  card: { conf: { mode: 'dobon' }, qs: [{ type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '東京タワー'], correct: [2, 5] }] },
  panel: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, q: 'パネル', panels: ANS.map((a, i) => ({ label: 'ヒント' + (i + 1), pts: 10, answer: a })), c: ANS, correct: ANS }] },
};
const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
const RX = { pl: /autoName/, mon: /vcode=/, host: /testHost=/ };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  const open = async (kind) => {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, CASES[kind]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    // 第1問 開始 → 問題を表示する
    for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()); await p.waitForTimeout(2200); }
    return { ctx, p };
  };
  const size = async (p, who, w, h) => {
    await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
    await p.waitForTimeout(900);
    return p.frames().find(f => RX[who].test(f.url()));
  };
  const shot = (p, name, w, h) => p.screenshot({ path: `${OUT}/design-${name}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
  const small = (fr) => fr.evaluate(() => {
    const v = document.getElementById('host-control-view');
    return [...v.querySelectorAll('button')].filter(x => { const r = x.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) return false; const c = getComputedStyle(x); return c.visibility !== 'hidden' && parseFloat(c.opacity) > 0.05; })
      .filter(x => x.getBoundingClientRect().height < 43.5).map(x => `${(x.textContent || x.className).trim().slice(0, 8)}(${Math.round(x.getBoundingClientRect().height)})`);
  });

  { // 早押し: 司会者 390 の押す所・PCの解答者のスペース・16:10 のモニター
    const { ctx, p } = await open('free');
    const hf = await size(p, 'host', 390, 844); await shot(p, 'host-390', 390, 844);
    const sm = await small(hf); out.push(`司会390 小さい=${sm.length}${sm.length ? ' ' + sm.join(',') : ''}`);
    const mf = await size(p, 'mon', 1280, 800); await shot(p, 'mon-1280', 1280, 800);
    out.push('モニター16:10 ' + await mf.evaluate(() => { const r = document.getElementById('viewer-content').getBoundingClientRect(); const top = Math.round(r.top), bot = Math.round(innerHeight - r.bottom); return Math.abs(top - bot) <= 2 ? `上下=同じ(${top})` : `上下=${top}/${bot}`; }));
    const pf = await size(p, 'pl', 1280, 800);
    out.push('スペース=' + await pf.evaluate(async () => { const bt = document.getElementById('player-buzz-btn'); if (!bt || bt.disabled) return 'ボタンなし'; document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true })); await new Promise(r => setTimeout(r, 300)); return bt.disabled ? '押した' : '押せない'; }));
    await ctx.close();
  }
  { // 択一: PCの解答者のキーの幅・キーボードの 2
    const { ctx, p } = await open('choice');
    const pf = await size(p, 'pl', 1280, 800); await shot(p, 'pl-choice-1280', 1280, 800);
    out.push('PC択一 ' + await pf.evaluate(() => { const ws = [...document.querySelectorAll('#player-game-view .player-choice-list .answer-btn')].map(x => Math.round(x.getBoundingClientRect().width)); return ws.length ? (Math.max(...ws) <= 760 ? '幅=760以下' : `幅=${Math.max(...ws)}`) : 'キーなし'; }));
    out.push('キー2=' + await pf.evaluate(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', bubbles: true })); await new Promise(r => setTimeout(r, 400)); const s = document.querySelector('#player-game-view .answer-btn.btn-selected'); return s ? s.textContent.replace(/\s+/g, '').slice(0, 4) : 'なし'; }));
    await ctx.close();
  }
  { // 並べ替え: 小さいスマホの送信・入った行の左の線
    const { ctx, p } = await open('sort');
    const pf = await size(p, 'pl', 375, 667);
    await pf.evaluate(() => document.querySelector('#player-game-view .sort-pick-btn')?.click()); await p.waitForTimeout(300); await shot(p, 'pl-sort-375', 375, 667);
    out.push('375送信=' + await pf.evaluate(() => { const s = [...document.querySelectorAll('#player-input-container button')].find(x => x.textContent.trim() === '送信'); if (!s) return 'なし'; const r = s.getBoundingClientRect(); return r.bottom <= innerHeight ? '画面の中' : `画面の外(${Math.round(r.bottom)})`; }));
    out.push('入った行の線=' + await pf.evaluate(() => { const s = document.querySelector('#player-game-view .sort-seq-slot.on'); if (!s) return '行なし'; const c = getComputedStyle(s); return (c.boxShadow === 'none' || !/inset/.test(c.boxShadow)) && parseFloat(c.borderLeftWidth) === 0 ? 'なし' : 'あり ' + c.boxShadow; }));
    await ctx.close();
  }
  { // カード: 名前の大きさ
    const { ctx, p } = await open('card');
    const pf = await size(p, 'pl', 390, 844); await shot(p, 'pl-card-390', 390, 844);
    out.push('カード名=' + await pf.evaluate(() => { const t = document.querySelector('#player-game-view .pcl-cards .choice-text'); return t ? (parseFloat(getComputedStyle(t).fontSize) >= 15 ? '15px以上' : getComputedStyle(t).fontSize) : 'なし'; }));
    await ctx.close();
  }
  { // パネル: 形を決めていない9枚はスマホで3列・司会者 390 の指名
    const { ctx, p } = await open('panel');
    const hf = await size(p, 'host', 390, 844); await shot(p, 'host-panel-390', 390, 844);
    const sm = await small(hf); out.push(`司会パネル390 小さい=${sm.length}${sm.length ? ' ' + sm.join(',') : ''}`);
    await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].find(x => /あなた を指名/.test(x.textContent))?.click()); await p.waitForTimeout(2000);
    const pf = await size(p, 'pl', 390, 844); await shot(p, 'pl-panel-390', 390, 844);
    out.push('パネル列=' + await pf.evaluate(() => { const g = document.querySelector('#player-panelboard .pbp-grid'); return g ? String(getComputedStyle(g).gridTemplateColumns.split(' ').length) : 'なし'; }));
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
