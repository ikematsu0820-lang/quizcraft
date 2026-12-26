// 確認用: 連想の長いヒント（漢字を並べたヒント）— 解答者のスマホで字が札の外へはみ出さないか・モニターでヒントが切れないか
//   （2026-12-26 遊んだ感想「ヒントがすごい潰れ方してる」— 行が 54px に縮み、3行のヒントが札からはみ出していた）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const sp = s => s.split('').join(' ');
const QS = {
  // 4つ・1つ目が長い（遊んだセットの1問目と同じ形）
  q4: { type: 'assoc_oral', q: '漢字から推測される単語は？', c: [sp('意各危記義況近決月見険語式識次者十称状正性制前相象地庁的伝踏同廃分名有用録'), sp('最上定猛'), sp('以温気高暑年'), '日'], correct: ['酷暑日'] },
  // 2つ・1つ目がとても長い（70字）
  q2: { type: 'assoc_oral', q: '漢字から推測される単語は？', c: [sp('悪安為英益化価回関欺金圏呼広光告国詐使示自実収常織人水世正設組増大端置賃通動働日熱年費備表評不報本末目与利流力量労論'), sp('拠行語作数操多低的点用')], correct: ['スマホ農場'] },
};
const SIZES = (process.env.SIZES || '390x844,390x664,1280x720').split(',');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  for (const [tag, q] of Object.entries(QS)) {
    for (const sz of SIZES) {
      const [w, hh] = sz.split('x').map(Number);
      const ctx = await b.newContext({ viewport: { width: w, height: hh } });
      await ctx.addInitScript({ path: FAKEFB });
      const h = await ctx.newPage();
      h.on('pageerror', e => console.log('ERR', e.message));
      await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      await h.goto(APP); await h.waitForTimeout(800);
      await h.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [q] }); }, q);
      await h.waitForTimeout(1200);
      const room = await h.evaluate(() => window.App.State.currentRoomId);
      await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'はなこ'; document.getElementById('join-room-btn').click(); }, room);
      await h.waitForTimeout(1200);
      for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
      const all = {}; q.c.forEach((_, i) => { all[i] = true; });
      await h.evaluate(([room, all]) => window.__fakeDb.ref(`rooms/${room}/status`).update({ revealedMulti: all }), [room, all]);
      await h.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
      await h.waitForTimeout(700);
      const pl = await h.evaluate((process_env_DIAG) => {
        const items = [...document.querySelectorAll('#player-game-view .player-multi-item')];
        const out = items.filter(it => { const t = it.querySelector('.multi-text-revealed'); if (!t) return false; const a = it.getBoundingClientRect(), r = t.getBoundingClientRect(); return r.top < a.top - 2 || r.bottom > a.bottom + 2; }).length;
        const btn = document.getElementById('player-buzz-btn'); const br = btn && btn.offsetParent ? btn.getBoundingClientRect() : null;
        const grid = document.querySelector('#player-game-view .player-multi-grid'); const gr = grid.getBoundingClientRect();
        const lap = br && gr.bottom > br.top + 2 && gr.top < br.bottom ? 'あり' : 'なし';
        const rev = items.filter(it => it.querySelector('.multi-text-revealed')).length;
        const dims = process_env_DIAG ? ` 開いた=${rev} 一覧h=${Math.round(gr.height)}/${grid.scrollHeight} 札h=${items.map(it => Math.round(it.getBoundingClientRect().height) + ':' + Math.round((it.querySelector('.multi-text-revealed, .multi-text-hidden') || it).getBoundingClientRect().height)).join(',')} ボタン上=${br ? Math.round(br.top) : '-'}` : '';
        return `はみ出し=${out}/${items.length} ボタンと重なり=${lap}${dims}`;
      }, !!process.env.DIAG);
      await h.screenshot({ path: `${OUT}/assoc-long-${tag}-player-${sz}.png` });
      // モニター（16:9 の舞台）
      const mon = await h.evaluate(([q, all]) => {
        const d = {}; window.App.Themes.apply(d, 'classic'); const qq = Object.assign({}, q, { design: d });
        const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
        V.config = { mode: 'buzz' }; V.questions = [qq];
        V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'answering', qIndex: 0, revealedMulti: all });
        window.App.Themes.applyToElement(document.getElementById('viewer-main-view'), d);
        return true;
      }, [q, all]);
      await h.waitForTimeout(900);
      const mv = await h.evaluate(() => {
        const items = [...document.querySelectorAll('#viewer-main-text .choice-item')];
        const cut = items.filter(it => it.scrollHeight > it.clientHeight + 2).length;
        const st = document.getElementById('viewer-content') || document.getElementById('viewer-main-view'); const sr = st.getBoundingClientRect();
        const below = items.filter(it => it.getBoundingClientRect().bottom > sr.bottom + 2).length;
        return `切れ=${cut}/${items.length} 下にはみ出し=${below}`;
      });
      if (mon && sz === '1280x720') await h.screenshot({ path: `${OUT}/assoc-long-${tag}-monitor.png` });
      res.push(`${tag} ${sz}: 解答者 ${pl}${sz === '1280x720' ? ` | モニター ${mv}` : ''}`);
      await ctx.close();
    }
  }
  console.log(res.join('\n'));
  await b.close();
})();
