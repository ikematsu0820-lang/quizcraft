// モニターの字と札の並びがそろっているか — 全部の番組のテーマと、テーマなしで（2027-01-02 持ち主「ほかも全部はい」）
//   サドンデス … 名前の横に付くので、点の右端はどの順位も同じ
//   カードのドボン … 解答者の画面と同じ4列。番号はどの札も同じ形・同じ大きさで、字は番号の下。引いた後も番号と字は動かず、札の印が重ならない
//     横に持った解答者 … 20枚でも3段に収めて、指で押せる高さにする。全部が1画面に入り、字が切れない
//   番号の札 … どのテーマの、どの配色でも、札の色と字の色が近すぎない
//   フリー … 選択肢の字は、どれも同じ大きさ（まだ出ていない選択肢も数える）。大きさを自分で決めた選択肢だけは、その大きさ
//   短冊の正解 … 選んだ人の名前が、答えの字・隣の短冊に触れず、6文字までは切れない
const { launch, open } = require('./open_lib.js');
(async () => {
  const b = await launch(), ids = await (async () => { const p = await open(b, 400, 300, { desktop: true }); const r = await p.evaluate(() => ['', ...App.Themes.list.filter(t => t.tv).map(t => t.id)]); await p.context().close(); return r; })();
  const bad = []; let n = 0;
  const work = async (themes, rest) => {
    const p = await open(b, 1280, 720);
    const r = await p.evaluate(async ([themes, rest]) => {
      const V = App.Viewer, T = App.Themes, out = []; let n = 0; App.Ui.showView(App.Ui.views.viewerMain);
      const M = document.getElementById('viewer-main-text'), wait = (ms) => new Promise(r => setTimeout(r, ms));
      const fonts = () => Promise.race([document.fonts.ready, wait(2500)]);
      const still = document.createElement('style'); still.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}'; document.head.append(still);
      const des = (t, o = {}) => (t ? { ...T.apply({ ...App.Design.defaults }, t), cSkin: 'tv', qSkin: 'tv', ...o } : { ...o });
      const begin = (q, d, conf, pl) => {
        Object.assign(V, { roomId: 'R' + Math.random().toString(36).slice(2), _rankPrev: {}, _rankPrevScore: {}, _dtSeen: null, _dtSeenKey: null, config: conf, _players: pl || {}, questions: [{ ...q, design: d }] });
        window.__fakeDb.ref(`rooms/${V.roomId}/players`).set(pl || {}); M.innerHTML = ''; V.render({ qIndex: 0, step: 'standby' });
      };
      const go = async (st, sel, ms = 320) => { V.render({ qIndex: 0, programTitle: '年末クイズ大会', ...st }); for (let i = 0; i < 100 && !document.querySelector(sel); i++) await wait(20); await wait(ms); };
      const box = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }, cut = (a, c) => a.right > c.left + 1 && a.left < c.right - 1 && a.bottom > c.top + 1 && a.top < c.bottom - 1;
      const say = (x) => out.push(x);
      const N = ['はなこ', 'たろう', 'じろう', 'さくらこ', 'けんいちろう', 'みさき', 'ゆきだるまチーム赤組'];
      const W = ['長野', '群馬', '千葉', '岐阜', '山梨', '滋賀', '奈良', '栃木', '埼玉', '神奈川', '鹿児島', '北海道', '和歌山', '東京', '大阪', '京都', '福島', '広島', '徳島', '福岡'];
      const IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#468"/></svg>');
      for (const t of themes) {
        const at = t || 'テーマなし'; if (t) { T.ensureFont(T.get(t).font); await wait(300); await fonts(); }
        // ---- サドンデス ----
        for (const c of [4, 7]) for (const win of [0, c === 7 ? 6 : 1]) {
          const k = `${at} サドンデス ${c}人 ${N[win]}`; n++;
          const pl = Object.fromEntries(N.slice(0, c).map((name, i) => ['p' + i, { name, isAlive: true, totalScore: i === win ? 300 : [30, 30, 10, 5, 0, 0, 0][i], periodScore: i === win ? 300 : [30, 30, 10, 5, 0, 0, 0][i], ...(i === win ? { sdWin: true } : {}) }]));
          begin({ type: 'free_oral', q: 'Q', correct: ['A'] }, des(t), { mode: 'buzz', gameType: 'score', tieBreak: 'sudden' }, pl);
          await go({ step: 'final_ranking', finalFrom: 1 }, '.th-rank-row');
          const rows = [...M.querySelectorAll('.th-rank-row')], sd = M.querySelectorAll('.th-rank-sd');
          if (rows.length !== c || sd.length !== 1) { say(`${k}: 行 ${rows.length}・サドンデス ${sd.length}`); continue; }
          if (rows.some(r => /サドンデス/.test(r.querySelector('.th-rank-score').textContent))) say(`${k}: 点の列に「サドンデス」がある`);
          const row = sd[0].closest('.th-rank-row'), nm = box(row.querySelector('.th-rank-nm')), s = sd[0].getBoundingClientRect(), R = row.getBoundingClientRect(), pt = box(row.querySelector('.th-rank-score'));
          if (cut(s, nm) || cut(s, pt) || s.right > R.right || s.bottom > R.bottom + 1) say(`${k}: 「サドンデス」が名前か点に重なる・行から出る`);
          if (!sd[0].closest('.th-rank-name')) say(`${k}: 名前の横にない`);
          if (nm.right > pt.left + 1 && nm.bottom > pt.top + 1 && nm.top < pt.bottom) say(`${k}: 名前が点に重なる`);
          // 縦の短冊は1人ずつ縦に並ぶので、点は短冊の真ん中。ほかは、同じ列の点の右端が同じ
          const col = {}; rows.forEach(r => { const q = r.getBoundingClientRect(), e = box(r.querySelector('.th-rank-score')); (col[Math.round(q.left)] = col[Math.round(q.left)] || []).push(e.right - q.right); });
          Object.values(col).forEach(l => { if (Math.max(...l) - Math.min(...l) > 1.5) say(`${k}: 点の右端がそろわない（${l.map(x => x.toFixed(0))}）`); });
        }
        // ---- カードのドボン ----
        for (const [name, c, more] of [['20枚・1枚だけ字', W.map((_, i) => (i === 1 ? 'りんご' : '')), {}], ['20枚・全部字', W, {}], ['8枚・長い字', ['レオナルド・ダ・ヴィンチ', 'ヴィンセント・ヴァン・ゴッホ', 'ピカソ', 'クロード・モネ', '葛飾北斎', '東洲斎写楽の役者絵の連作', 'ムンク', 'フェルメール'], {}], ['4枚', W.slice(0, 4), {}], ['20枚・縦4×横5', W, { gridRows: 4, gridCols: 5 }], ['36枚', Array.from({ length: 36 }, (_, i) => W[i % 20]), {}], ['20枚・写真', W, { img: 1 }], ['20枚・問題文は左', W, { layout: 'left' }]]) {
          const k = `${at} ドボン ${name}`; n++;
          begin({ type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて選べ', c, correct: [2], shuffle: false, ...(more.img ? { image: IMG } : {}), ...(more.layout ? { layout: more.layout } : {}) }, des(t, more), { mode: 'turn', cdEnd: 'dobon' });
          const read = () => [...M.querySelectorAll('.c-area > .choice-item')].map(e => {
            const no = e.querySelector('.choice-prefix'), tx = e.querySelector('.c-card-t'), tag = e.querySelector('.dt-side, .dt-tag'), R = e.getBoundingClientRect(), r = (x) => x && (({ left, right, top, bottom }) => ({ left: left - R.left, right: right - R.left, top: top - R.top, bottom: bottom - R.top }))(x);
            return { w: R.width, h: R.height, x: Math.round(R.left), y: R.top, no: r(no && no.getBoundingClientRect()), nt: r(no && box(no)), fs: no && getComputedStyle(no).fontSize, tx: r(tx && box(tx)), tag: r(tag && tag.getBoundingClientRect()), b: R.bottom };
          });
          await go({ step: 'answering', takenChoices: [] }, '.c-cards .choice-prefix'); await fonts(); await wait(120); // 書体が届くと、字の大きさを測り直す
          const a = read(), cols = new Set(a.map(x => x.x)).size, want = Math.min(more.gridCols || Math.max(4, Math.ceil(c.length / 5)), c.length), low = !!M.querySelector('.c-low');
          if (!a.length || a.some(x => !x.no)) { say(`${k}: 番号の無い札がある`); continue; }
          if (cols !== want) say(`${k}: ${cols}列（ほしい ${want}列）`);
          const same = (f, e = 1) => { const l = a.map(f); return Math.max(...l) - Math.min(...l) <= e; };
          if (new Set(a.map(x => x.fs)).size > 1 || !same(x => x.no.bottom - x.no.top)) say(`${k}: 番号の大きさがそろわない（${[...new Set(a.map(x => x.fs))]}）`);
          if (!same(x => x.w) || !same(x => x.h)) say(`${k}: 札の大きさがそろわない`);
          if (!low && a.some(x => Math.abs((x.no.left + x.no.right) / 2 - x.w / 2) > 2)) say(`${k}: 番号が真ん中にない`);
          if (Math.max(...a.map(x => x.b)) > document.getElementById('viewer-content').getBoundingClientRect().bottom) say(`${k}: 札が画面から出る`);
          a.forEach((x, i) => { if (!low && x.tx && x.tx.top < x.no.bottom - 2) say(`${k}: ${i + 1}番の字が番号の下にない`); const e = x.tx || x.nt; if (e.bottom > x.h + 1 || e.left < -1 || e.right > x.w + 1 || x.no.top < -1) say(`${k}: ${i + 1}番の字が札から出る`); });
          await go({ step: 'answering', takenChoices: [0, 1], takenBy: { 0: '赤井', 1: 'けんいちろう' } }, '.c-cards .dt-tag', 700);
          const tags = [...M.querySelectorAll('.c-cards > .choice-item > .dt-tag, .c-cards .dt-side')], txt = [...M.querySelectorAll('.c-cards .choice-prefix, .c-cards .c-card-t')];
          if (tags.length !== 2 || tags.some(e => !/セーフ/.test(e.textContent))) say(`${k}: 引いた札の印が ${tags.length}つ`);
          tags.forEach(e => txt.forEach(x => { if (cut(e.getBoundingClientRect(), box(x))) say(`${k}: 「${e.textContent}」が ${x.textContent} に重なる`); }));
          read().forEach((x, i) => {
            const d = ['left', 'top', 'right', 'bottom'].some(s => Math.abs(x.no[s] - a[i].no[s]) > 1 || (x.tx && Math.abs(x.tx[s] - a[i].tx[s]) > 1)); if (d) say(`${k}: ${i + 1}番を引いた後に、番号か字が動く`);
            if (x.tag && (x.tag.left < -1 || x.tag.right > x.w + 1)) say(`${k}: ${i + 1}番の印が札の横に出る`);
          });
        }
      }
      if (rest.includes('free')) {
        // ---- 番号の札の色: 配色とアクセント色を替えても ----
        for (const t of T.list.filter(t => t.tv)) for (const o of [{}, ...(t.palettes || []).map((_, i) => ({ paletteIdx: i })), { accentColor: '#ffffff' }, { accentColor: '#111111' }, { accentColor: '#ffe24a' }]) {
          n++; const d = { ...T.apply({}, t.id, o.paletteIdx || 0), ...(o.accentColor ? o : {}) }, v = T.tvOf(d), r = T.ratio(v.num === 'var(--th-accent)' ? d.accentColor || t.accent : v.num, v.numText);
          if (r !== null && r < 3) say(`${t.id} ${JSON.stringify(o)}: 番号の札の字が読みにくい（${r.toFixed(1)}）`);
        }
        // ---- フリーの選択肢の字 ----
        const c = ['エベレスト', 'K2', 'キリマンジャロ', '富士山'], item = (i, o = {}) => ({ id: 'c' + i, k: 'choice', i, x: 80 + (i % 2) * 740, y: 280 + (i > 1 ? 280 : 0), w: 700, h: 240, ...o });
        const size = (o) => { const el = document.createElement('div'); el.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:450px;container-type:size'; document.body.append(el); App.Deck.draw(el, { type: 'choice', c, correct: [0], correctIndex: 0, dk: { v: 1, items: c.map((_, i) => item(i, (o.item || {})[i])) } }, { design: des('golden'), ...o.draw }); const l = [...el.querySelectorAll('.dk-choice .dk-tx')].map(e => parseFloat(getComputedStyle(e).fontSize)); el.remove(); return l; };
        for (const [name, draw] of [['モニター', {}], ['作る画面', { edit: true }]]) { n++; const l = size({ draw }); if (l.length !== 4 || new Set(l.map(x => x.toFixed(1))).size !== 1) say(`フリー ${name}: 選択肢の字の大きさがそろわない（${l}）`); }
        const base = size({})[0], late = size({ item: { 2: { on: 2 } }, draw: { step: 0 } }); n++;
        if (late.some(x => Math.abs(x - base) > 0.5)) say(`フリー: あとから出る選択肢があると、大きさが変わる（${late}）`);
        const own = size({ item: { 1: { fs: 60 } } }); n++; if (Math.abs(own[1] - own[0]) < 1) say(`フリー: 自分で決めた大きさが効かない（${own}）`);
      }
      if (rest.includes('slip')) {
        // ---- 短冊の正解: 名前が、答えの字・隣の短冊・ほかの名前・下の正解者に触れず、6文字までは切れない ----
        const WHO = { ふつう: ['さくら', 'みさき', 'けんいちろう', 'ゆうた', 'たろう', 'チーム赤組ゆきだるま', 'はなこ', 'じろう'], 全員6文字: ['けんいちろう', 'さくらんぼう', 'しんのすけお', 'まりあんぬこ', 'りゅうのすけ', 'あやのこうじ', 'たけのこまる', 'ゆきだるまん'] };
        for (const [name, c] of [['3文字', ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖']], ['長い', ['猪苗代湖', 'サロマ湖です', 'インディアナ', '中禅寺湖']], ['1文字', ['春', '夏', '秋', '冬']]]) for (const m of [4, 6, 8]) for (const [kind, who] of Object.entries(WHO)) for (const ok of [1, 3]) {
          n++; const k = `短冊 ${name} ${m}人 ${kind} 正解${ok + 1}番`, other = [0, 2, 3, 1].filter(i => i !== ok);
          begin({ type: 'choice', q: '日本一大きい湖は？', c, correct: [ok], correctIndex: ok, shuffle: false }, des('izakaya'), { mode: 'normal' }, Object.fromEntries(who.slice(0, m).map((name, i) => ['p' + i, { name, isAlive: true, lastAnswer: m === 4 ? [ok, ok, other[0], other[1]][i] : m === 6 ? ok : kind === '全員6文字' || i < 7 ? ok : other[1] }])));
          await go({ step: 'answering' }, '.tv-hang'); await go({ step: 'reveal_correct' }, '.rv-stamp', 1500);
          const l = [...M.querySelectorAll('.tv-hang > .choice-item')], st = [...M.querySelectorAll('.rv-stamp')], B = document.getElementById('viewer-content').getBoundingClientRect(), R = (e) => e.getBoundingClientRect();
          if (st.length !== m) say(`${k}: 名前が ${st.length}人`);
          const near = [...l.map((e, i) => [e, box(e.querySelector('.tv-name')), `${c[i]} の字`]), ...[...M.querySelectorAll('.rv-strip')].map(e => [null, R(e), '下の正解者'])];
          st.forEach((s, i) => {
            const r = R(s), t = s.textContent, mine = s.closest('.choice-item');
            near.forEach(([, q, what]) => { if (cut(r, q)) say(`${k}: 「${t}」が${what}に重なる`); });
            l.forEach((e, j) => { if (e !== mine && cut(r, R(e))) say(`${k}: 「${t}」が隣の短冊（${c[j]}）に重なる`); });
            st.slice(i + 1).forEach(o => { const q = R(o); if (r.right > q.left + 5 && r.left < q.right - 5 && r.bottom > q.top + 5 && r.top < q.bottom - 5) say(`${k}: 「${t}」と「${o.textContent}」が重なる`); });
            if (r.right > B.right || r.bottom > B.bottom || r.top < B.top) say(`${k}: 「${t}」が画面から出る`);
            if ([...t].length <= 6 && (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1)) say(`${k}: 「${t}」が切れる（${s.scrollHeight}/${s.clientHeight}・${s.scrollWidth}/${s.clientWidth}）`);
          });
        }
      }
      return { out, n };
    }, [themes, rest]);
    bad.push(...r.out); n += r.n; await p.context().close();
  };
  // ---- 横に持った解答者: 本物の部屋で ----
  const phone = async () => {
    const p = await open(b, 1280, 900), W = ['長野', '群馬', '千葉', '岐阜', '山梨', '滋賀', '奈良', '栃木', '埼玉', '神奈川', '鹿児島', '北海道', '和歌山', '東京', '大阪', '京都', '福島', '広島', '徳島', '福岡'];
    for (const [name, c, min] of [['20枚・番号だけ', W.map((_, i) => (i === 1 ? 'りんご' : '')), 60], ['20枚・全部字', W, 60], ['8枚・長い字', ['レオナルド・ダ・ヴィンチ', 'ゴッホ', 'ピカソ', 'クロード・モネ', '葛飾北斎', '東洲斎写楽', 'ムンク', 'フェルメール'], 100], ['36枚', Array(36).fill(''), 24]]) {
      await p.evaluate((q) => { window.open = () => null; App.State.currentShowId = 'S'; document.getElementById('pp')?.remove(); App.Studio.quickStart({ title: 'T', config: { mode: 'turn', cdEnd: 'dobon' }, questions: [q] }); }, { type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて選べ', c, correct: [2], shuffle: false });
      await p.waitForTimeout(1200);
      await p.evaluate(() => { const f = document.createElement('iframe'); f.id = 'pp'; f.style.cssText = 'position:fixed;left:0;top:0;width:844px;height:390px;border:0;z-index:2147483647'; f.src = `${location.pathname}?room=${App.State.currentRoomId}&autoName=${encodeURIComponent('さくら')}`; document.body.append(f); });
      for (let i = 0; i < 40 && !(await p.evaluate(() => Object.keys(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`) || {}).length)); i++) await p.waitForTimeout(150);
      await p.waitForTimeout(500);
      for (let i = 0; i < 8 && !(await p.evaluate(() => !!document.getElementById('pp').contentDocument.querySelector('.pcl-cards .answer-btn'))); i++) { await p.evaluate(() => { const o = [...document.querySelectorAll('#turn-order-setup button')].find(x => x.textContent.includes('順番を確定')); if (o) o.click(); document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(700); }
      for (const [w, h] of [[844, 390], [667, 375]]) {
        n++; const r = await p.evaluate(async ([w, h]) => {
          const f = document.getElementById('pp'); f.style.width = w + 'px'; f.style.height = h + 'px'; await new Promise(r => setTimeout(r, 300));
          const B = [...f.contentDocument.querySelectorAll('.pcl-cards .answer-btn')].map(e => [e, e.getBoundingClientRect()]);
          const out = (e, r) => [...e.children].some(c => { const k = c.getBoundingClientRect(); return k.width && (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 3 || k.top < r.top - 1 || k.bottom > r.bottom + 1 || k.left < r.left - 1 || k.right > r.right + 1); });
          return { n: B.length, h: Math.round(Math.min(...B.map(x => x[1].height))), out: B.filter(([e, r]) => r.bottom > h || r.right > w || out(e, r)).map(x => x[0].textContent.trim()) };
        }, [w, h]);
        if (r.n !== c.length) bad.push(`解答者 ${w} ${name}: 札が ${r.n}枚`); else if (r.h < min) bad.push(`解答者 ${w} ${name}: 札の高さ ${r.h}px（${min}px は欲しい）`);
        if (r.out.length) bad.push(`解答者 ${w} ${name}: 切れる・はみ出す（${r.out.slice(0, 3).join('／')}）`);
      }
    }
    await p.context().close();
  };
  // SHARD=1/4 … テーマを分けて流す。テーマによらない物は1つ目（解答者・番号の色・フリー）と2つ目（短冊）で
  const [at, of] = (process.env.SHARD || '1/1').split('/').map(Number), mine = ids.filter((_, j) => j % of === at - 1), k = Math.min(3, mine.length);
  await Promise.all([at === 1 && phone(), ...Array.from({ length: k }, (_, i) => work(mine.filter((_, j) => j % k === i), i ? [] : [at === 1 && 'free', at === Math.min(2, of) && 'slip']))]);
  await b.close();
  bad.slice(0, 60).forEach(x => console.log('NG ' + x)); console.log(bad.length ? `mon align: 合わない所 ${bad.length}` : `mon align ok（${n}通り）`); process.exit(bad.length ? 1 : 0);
})();
