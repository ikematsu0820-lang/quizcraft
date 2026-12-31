// 確認用: ダービーの出題中の倍率の帯が、どのテーマでも候補に重ならない（2027-01-01 持ち主「学校」のテーマ）
//   一覧に出ない前のテーマも見る。候補 6・9・18、写真あり・なし。枠のあるテーマは帯も枠の内側
//   出力: 全部よければ「kodds room ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const N = ['サンドウィッチマン', '明石家さんま', '川島明', '安住紳一郎', '浜田雅功', '櫻井翔', '内村光良', '水卜麻美', '上田晋也', '有吉弘行', '千鳥', 'かまいたち', 'バカリズム', '山里亮太', '麒麟', '博多華丸', '指原莉乃', 'マツコ'];
const PIC = (i) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${i % 2 ? 120 : 160}" height="${i % 2 ? 160 : 120}"><rect width="100%" height="100%" fill="hsl(${i * 40},35%,55%)"/></svg>`);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = []; let themes = null, n = 0;
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800); return p;
  };
  const pages = await Promise.all([open(), open(), open()]);
  themes = await pages[0].evaluate(() => App.Themes.list.map(t => t.id));
  let at = 0;
  await Promise.all(pages.map(async (p) => {
    while (at < themes.length) {
      const t = themes[at++];
      for (const c of [6, 9, 18]) for (const img of [false, true]) {
        const r = await p.evaluate(async ([t, c, img]) => {
          const d = {}; App.Themes.apply(d, t);
          const q = { type: 'sort', rp: 'bet', bets: ['tan', 'fuku', 'tri'], q: '今年いちばん多く司会をしたのは？', c, correct: 'ABCDEFGHIJKLMNOPQR'.slice(0, c.length), cImg: img, design: d };
          const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'normal', rpStake: 'stake' }; V.questions = [q]; V.roomId = 'R' + Math.random(); V._players = {};
          V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'question', qIndex: 0 }); V.render({ step: 'answering', qIndex: 0 });
          await new Promise(f => setTimeout(f, 450));
          const S = document.getElementById('viewer-content').getBoundingClientRect(), k = S.height / 100, el = document.getElementById('viewer-kodds'), out = [];
          if (!el) return ['帯が出ない'];
          const O = el.getBoundingClientRect(), it = [...document.querySelectorAll('#viewer-main-text .choice-item')].map(e => e.getBoundingClientRect());
          if (it.length !== c.length) out.push(`候補 ${it.length}`);
          const low = Math.max(...it.map(r => r.bottom)); if (low > O.top + 0.5) out.push(`重なる ${((low - O.top) / k).toFixed(1)}%`);
          const mt = document.getElementById('viewer-main-text');
          if (mt.classList.contains('cs-framed') && (O.bottom > S.bottom - 4 * k || O.left < S.left + 4 * k || O.right > S.right - 4 * k)) out.push('帯が枠にかかる');
          if ([...el.children].some(e => e.scrollHeight > e.clientHeight + 1)) out.push('帯の字が切れる');
          if (img && mt.classList.contains('cs-framed')) { const h = Math.min(...[...mt.querySelectorAll('.c-img')].map(e => e.getBoundingClientRect().height)) / k; if (h < 3) out.push(`写真が小さい ${h.toFixed(1)}%`); }
          return out;
        }, [t, N.slice(0, c), img ? N.slice(0, c).map((_, i) => PIC(i)) : null]);
        n++; if (r.length) bad.push(`${t} ${c}候補${img ? ' 写真' : ''}: ${r.join('・')}`);
        if (process.env.SHOTDIR) await p.screenshot({ path: `${OUT}/kodds-${t}-${c}${img ? '-pic' : ''}.png` });
      }
    }
  }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `kodds room NG ${bad.length}/${n}` : 'kodds room ok');
})();
