// 確認用: 7×7（49マス）のパネルのセットを、PCの作る画面で開いても固まらない（2026-12-31 持ち主「3つとも直して」— 四目並べの1問目を開くと画面が固まる）
//   原因: 伸びる欄（GrowText）が1つずつ「縮める→測る」を繰り返し、欄の数だけ画面全体を並べ直していた（手元で14秒）。今はまとめて測る（0.3秒）
//   画面が計算に使った時間（CPU の時間）の合計を見る。時計の時間で測ると、同時に流れているほかの試験に待たされた分まで入って落ちる（2027-01-01）。長い文のマスは今までどおり折り返して全部見える・測っても巻き位置は動かない
const fs = require('fs'); const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const W of [1280, 1920]) for (const say of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: W, height: W === 1280 ? 800 : 1080 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((say) => {
      window.App.State.currentShowId = 'S';
      const kana = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんABC'];
      const LONG = '長い正解の文も途中で切れずに、欄の中で折り返して最後まで全部見えるようにするための見本の文です。もう少しだけ続きがあります';
      const ans = kana.map((k, i) => i === 10 ? LONG : ['餃子の王将', 'ガスト', 'ドトールコーヒーショップ'][i % 3] + `（ファミレス ${i % 7 + 1}位）`);
      const d = {}; window.App.Themes.apply(d, 'classic'); Object.assign(d, { gridRows: 7, gridCols: 7 });
      const set = { title: '五十音四目並べ', createdAt: Date.now(), config: { mode: 'turn', panelLine: 4 }, questions: [{ type: 'multi_oral', q: '飲食店チェーン店舗数ランキング', c: ans, correct: ans, panel: true, panelSay: say, panels: ans.map((a, i) => ({ label: kana[i], answer: a })), design: d, points: 1 }] };
      window.__fakeDb.ref('saved_sets/S/k0').set(set);
      window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
      localStorage.setItem('qc_meta_bf1_S', '1');
    }, say);
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1000);
    await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
    await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click()); await p.waitForTimeout(1800);
    const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    const used = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value * 1000;
    const from = await used();
    await p.evaluate(() => document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]').click()); await p.waitForTimeout(3000);
    const ms = Math.round(await used() - from); // 固まっている間は返事が来ないので、終わるまで待ってから測った値になる
    const r = await p.evaluate(() => {
      const ts = [...document.querySelectorAll('#pb-list .pb-row textarea')].filter(t => t.offsetParent);
      const cut = ts.filter(t => t.scrollHeight > t.clientHeight + 2).length;
      const h = ts.map(t => t.offsetHeight);
      const c = [...document.querySelectorAll('#cp-center, html')].find(e => e.scrollHeight > e.clientHeight + 50);
      if (c) c.scrollTop = 200;
      const y = c ? c.scrollTop : 0;
      window.App.GrowText.fitAll(document.getElementById('creator-view'));
      return { rows: document.querySelectorAll('#pb-list .pb-row').length, cut, tall: Math.max(...h) > Math.min(...h) + 10, y: !c || c.scrollTop === y };
    });
    console.log(`  （${W} ${say ? '1対多' : '1対1'} 使った時間 ${ms}ms）`);
    out.push(`${W}${say ? '多' : '1'}: ${r.rows}マス ${ms < 2500 ? '固まらない' : `固まる ${ms}ms`} 切れ=${r.cut} 長い文=${r.tall ? '折り返す' : '1行'} 巻き位置=${r.y ? '同じ' : '動く'}`);
    await ctx.close();
  }
  console.log(`panel49 ${out.join(' | ')}`);
  await b.close();
})();
