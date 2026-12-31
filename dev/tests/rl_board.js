// 確認用: 予想のルーレットの盤（2026-12-31 持ち主「マスを押して書く」「○倍」「白紙だけ」「正解何個あってもいい」「倍率は1以下も」）
//   1. ずれない: 作る画面（スマホ・PC・マスの上に書く画面）・解答者・司会者・モニター（問題・正解）・「？」の配点・点の計算が、どれも同じ盤（言葉・色・倍率・当たり）
//      盤の読み方（roulette.js grid）を通さずに描く・数える所ができると落ちる
//   2. 作る: 白紙の盤が最初から見える、押して書く、書く欄の横で「正解」を何個でも、段の設定（横・縦・倍率の境目）・段の数で言葉が消えない、貼り付け、2問目、保存して開き直す
//      盤の形が崩れないことは rl_shape.js
//   3. 1倍より下でも「当たり」、差し引きで減る
//   4. ルーレットで使わない設定・欄が出ていない（縦×横「自動」・候補の一覧・候補の色・開け方・入れる時・倍率の上限・まとめ作成）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const W = (s) => s.split(' ');
const B = (x, r, c, w, s) => Object.assign({ x, r, c, w: W(w) }, s ? { s: 1 } : {});
// 行の数・列の数が段で違い、1行が3つの倍率に分かれ、空きのマスと長い言葉がある盤
const Q = { type: 'sort', rp: 'rl', q: '夏の言葉といえば？', c: [], rlBoard: { b: [B(0.5, 1, 1, '夏'), B(3, 2, 4, '海 ビーチ サマー 太陽 砂浜 波 島 素肌'),
  B(4, 2, 8, 'セミ 渚 花畑 プール 岬 江ノ島 汗 陽射し 花火 サーファー 南風 水着 スイカ 灯台 日焼け 小麦色'), { x: 5, r: 2, c: 3, w: ['浴衣', '', 'ひまわり', '', '', ''] }, { x: 7, r: 1, c: 4, w: ['', '', '', ''] },
  B(20, 1, 4, '線香花火 ウォータースライダー 蚊取り線香 墓参り'), B(30, 1, 3, '宿題 ラジオ体操 麦わら帽子', 1), B(100, 1, 1, 'クリスマス', 1)] }, correct: '0:0,2:9,6:2' };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  const ng = (ok, t) => { if (!ok) bad.push(t); };
  const open = async (w, h, phone) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: !!phone, hasTouch: !!phone });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP, { timeout: 30000 }); await p.waitForTimeout(800);
    return p;
  };
  const create = async (p) => {
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="rank_rl"]').click(); }); await p.waitForTimeout(900);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(600);
  };
  // 画面に見えている盤を読む: 段ごとの倍率と、マスの言葉・色（空きは —）
  const seen = (p, sel) => p.evaluate((sel) => {
    const root = [...document.querySelectorAll(sel)].filter(e => e.offsetParent).pop();
    if (!root) return '盤なし';
    return [...root.querySelectorAll('.rlb-cells')].map(c => { const x = c.parentNode.querySelector(':scope > .rlb-x'), i = x.querySelector('input'); return `×${i ? i.value : x.textContent.replace('×', '')}|${[...c.children].map(e => `${e.classList.contains('is-r') ? '赤' : '黒'}${(e.querySelector('span') || e).textContent.trim() || '—'}`).join(',')}`; }).join('\n');
  }, sel);
  const hits = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(`${sel} .rlb-c.is-hit`)].filter(e => e.offsetParent).map(e => e.querySelector('span').textContent).join('・'), sel);
  // 字がマスからはみ出していない・小さすぎない
  const tight = (p, sel, min) => p.evaluate(([sel, min]) => [...document.querySelectorAll(`${sel} .rlb-c > span`)].filter(s => s.offsetParent && s.textContent).map(s => { const a = s.getBoundingClientRect(), c = s.parentNode.getBoundingClientRect(), f = parseFloat(getComputedStyle(s).fontSize); return a.left < c.left - 1 || a.right > c.right + 1 || a.top < c.top - 1 || a.bottom > c.bottom + 1 ? `${s.textContent}がはみ出す` : f < min ? `${s.textContent}が${f}px` : ''; }).filter(Boolean).join('・'), [sel, min]);
  const want = (g) => g.lines.flat().map(x => `×${x.x}|${x.cells.map(c => `${c.red ? '赤' : '黒'}${c.t || '—'}`).join(',')}`).join('\n');

  const parts = {
    // ---------- 1. どの画面も同じ盤 ----------
    same: async () => {
      let p = await open(390, 844, true);
      const g = await p.evaluate((q) => { const R = App.Roulette, k = (g) => JSON.parse(JSON.stringify(g)); return { play: k(R.grid(q)), all: k(R.grid(q, true)) }; }, Q);
      const play = want(g.play), all = want(g.all);
      ng(g.play.blocks.length === 7 && g.play.blocks[3].cells.length === 4 && g.play.lines.length === 5 && g.play.hits.length === 3, `遊ぶ盤の形 ${JSON.stringify(g.play.blocks.map(x => [x.x, x.rows, x.cols]))}`);
      const same = (name, got, exp) => ng(got === exp, `${name}の盤が違う\n--- 出た\n${got}\n--- 元\n${exp}`);
      // 作る画面（スマホ）と、マスの上に書く画面
      await create(p);
      await p.evaluate((q) => App.Creator.renderForm('sort', q), Q); await p.waitForTimeout(700);
      same('作る画面（スマホ）', await seen(p, '#rl-board'), all);
      ng(await hits(p, '#rl-board') === '夏・サーファー・麦わら帽子', `作る画面の当たり ${await hits(p, '#rl-board')}`);
      const back = await p.evaluate(() => { const d = App.Creator._readFormDataForPreview(); return JSON.stringify([d.rlBoard, d.correct, d.c]); });
      const keep = JSON.parse(JSON.stringify(Q.rlBoard)); Object.assign(keep.b[3], { c: 4, w: ['浴衣', '', 'ひまわり', '', '', '', '', ''] }); // 横3で保存した段は、横4で開く（言葉の場所は同じ）
      ng(back === JSON.stringify([keep, Q.correct, []]), `開いて保存すると変わる ${back}`);
      await p.locator('#rl-board .rle-c').nth(1).tap(); await p.waitForTimeout(500);
      same('マスの上に書く画面', await seen(p, '#pc-ov .pc-cells'), all);
      ng(!(await tight(p, '#pc-ov', 9)), `マスの上に書く画面の字 ${await tight(p, '#pc-ov', 9)}`);
      await p.context().close();
      // 作る画面（PC）
      p = await open(1280, 800);
      await create(p);
      await p.evaluate((q) => App.Creator.renderForm('sort', q), Q); await p.waitForTimeout(700);
      same('作る画面（PC）', await seen(p, '#rl-board'), all);
      ng(!(await tight(p, '#rl-board', 9)), `作る画面（PC）の字 ${await tight(p, '#rl-board', 9)}`);
      await p.context().close();
      // モニター
      p = await open(1920, 1080);
      await p.evaluate((q) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'normal', rpStake: 'stake' }; V.questions = [q]; V.roomId = 'R'; window.__fakeDb.ref('rooms/R/players').set({ a: { name: 'さくら', lastAnswer: '0:0', lastResult: 'win', lastLoss: 1, rpStake: 2 }, b: { name: 'けんた', lastAnswer: '6:2', lastResult: 'win', lastGain: 29, rpStake: 1 }, c: { name: 'みさき', lastAnswer: '1:1', lastResult: 'lose', lastLoss: 3, rpStake: 3 } }); V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_q', qIndex: 0 }); }, Q);
      await p.waitForTimeout(900);
      same('モニター（問題）', await seen(p, '.rlb-stage'), play);
      ng(!(await hits(p, '.rlb-stage')), '問題の画面で当たりが見える');
      ng(!(await tight(p, '.rlb-stage', 1080 * 0.02)), `モニターの字 ${await tight(p, '.rlb-stage', 1080 * 0.02)}`);
      await p.screenshot({ path: `${OUT}/rl-board-mon-q.png` });
      await p.evaluate(() => App.Viewer.render({ step: 'reveal_correct', qIndex: 0, commentary: '解説' })); await p.waitForTimeout(3600);
      same('モニター（正解）', await seen(p, '.rlb-rev'), play);
      ng(await hits(p, '.rlb-rev') === '夏・サーファー・麦わら帽子', `モニターの当たり ${await hits(p, '.rlb-rev')}`);
      const rows = await p.evaluate(() => [...document.querySelectorAll('.rlb-row')].map(r => `${r.classList.contains('is-hit') ? '当' : '外'}${r.innerText.replace(/\s+/g, '')}`).join(' '));
      ng(rows === '当けんた麦わら帽子×30+29 当さくら夏×0.5−1 外みさきビーチ×3−3', `モニターの一覧 ${rows}`);
      await p.screenshot({ path: `${OUT}/rl-board-mon-a.png` });
      await p.context().close();
      // 司会者 → 解答者（スマホ）
      for (const [w, h, phone] of [[390, 844, true], [1280, 800, false]]) {
        p = await open(w, h, phone);
        await p.evaluate((q) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', rpStake: 'stake' }, questions: [q] }); }, Q);
        await p.waitForTimeout(1100);
        const room = await p.evaluate(() => App.State.currentRoomId);
        await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/x`).set({ name: 'けんた', isAlive: true, periodScore: 4, joinedAt: 1 }), room);
        for (let i = 0; i < 4; i++) { if (await p.evaluate(() => App.Studio.currentStepId) >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(400); }
        await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/x`).update({ lastAnswer: '0:0', rpBet: 'rl', rpStake: 4, answerTime: 1 }), room); await p.waitForTimeout(500);
        same(`司会者 ${w}`, await seen(p, '.rlb-host'), play);
        ng(await hits(p, '.rlb-host') === '夏・サーファー・麦わら帽子', `司会者の当たり ${await hits(p, '.rlb-host')}`);
        ng(await p.evaluate(() => document.querySelector('.rlb-host .rlb-c > i').textContent) === '1', '司会者の賭けた人の数');
        await p.screenshot({ path: `${OUT}/rl-board-host-${w}.png` });
        await p.evaluate((q) => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); document.getElementById('player-quiz-area').classList.remove('hidden'); roomConfig = { rpStake: 'stake' }; App.Roulette.renderPlayer(document.getElementById('player-input-container'), q, 'R', 'P'); }, Q); await p.waitForTimeout(400);
        same(`解答者 ${w}`, await seen(p, '.rlb-play'), play);
        ng(!(await hits(p, '.rlb-play')), '解答者に当たりが見える');
        ng(!(await tight(p, '.rlb-play', 12)), `解答者 ${w} の字 ${await tight(p, '.rlb-play', 12)}`);
        const pl = await p.evaluate(() => { const c = [...document.querySelectorAll('.rlb-play .rlb-c:not(:disabled)')], f = document.querySelector('.rlb-foot').getBoundingClientRect(); return { w: Math.min(...c.map(e => e.offsetWidth)), h: Math.min(...c.map(e => e.offsetHeight)), foot: f.bottom <= innerHeight + 1 && f.height > 60, side: document.documentElement.scrollWidth <= innerWidth }; });
        ng(pl.w >= 60 && pl.h >= 44 && pl.foot && pl.side, `解答者 ${w} の押す所・送信 ${JSON.stringify(pl)}`);
        await p.evaluate(() => [...document.querySelectorAll('.rlb-play .rlb-c')].find(e => e.dataset.a === '0:0').click());
        ng(await p.evaluate(() => document.querySelector('.rp-stake-x').textContent) === '×0.5 → ±0点', `賭けた時の見込み ${await p.evaluate(() => document.querySelector('.rp-stake-x').textContent)}`);
        await p.screenshot({ path: `${OUT}/rl-board-player-${w}.png` });
        // 判定: 全部のマスで、点が 賭けた点×盤の倍率−賭けた点（当たり）・−賭けた点（外れ）
        if (phone) {
          const low = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = PL.gain({ lastResult: 'win', lastGain: -5 }); return d.textContent; });
          ng(low === '−5点', `1倍より下で当たった人の点 ${low}`);
          const wrong = await p.evaluate(async ([q, cells, room]) => {
            const RP = App.RankPick, RL = App.Roulette, out = [];
            const ref = window.__fakeDb.ref(`rooms/${room}/players`);
            const ps = {};
            cells.forEach((c, i) => { ps['p' + i] = { name: 'p' + i, isAlive: true, periodScore: 100, totalScore: 0, lastAnswer: c.id, rpBet: 'rl', rpStake: 7 }; });
            await ref.set(ps); await new Promise(r => setTimeout(r, 300));
            App.Data.currentConfig.rpStake = 'stake'; App.State.currentQIndex = 0; App.Studio.judgeSimultaneous(); await new Promise(r => setTimeout(r, 900));
            const got = window.__fakeDb._get(`rooms/${room}/players`);
            cells.forEach((c, i) => { const p = got['p' + i], d = p.periodScore - 100, exp = c.hit ? Math.round(7 * c.x) - 7 : -7; if (d !== exp || p.lastResult !== (c.hit ? 'win' : 'lose')) out.push(`${c.t || c.id}: ${d}/${p.lastResult}（${exp}のはず）`); });
            // 決まった点: 1倍の点×倍率。「？」の配点・賭ける時の倍率も同じ
            const fix = { rpRlPts: 10 };
            cells.filter(c => c.hit).forEach(c => { const s = RP.score(fix, q, c.id).pts; if (s !== Math.round(10 * c.x)) out.push(`決まった点 ${c.t} ${s}`); });
            const card = (conf) => App.RuleCard.build(conf, [q], q).gain.map(x => x[1]).join(' ');
            const xs = [...new Map(cells.map(c => [c.b, c.x])).values()];
            if (card({ rpStake: 'stake' }) !== xs.map(x => `×${x}`).join(' ')) out.push(`？の倍率 ${card({ rpStake: 'stake' })}`);
            if (card(fix) !== xs.map(x => `${Math.round(10 * x)}点`).join(' ')) out.push(`？の点 ${card(fix)}`);
            if (RP.correctText(q) !== '夏・サーファー・麦わら帽子' || App.Studio.getAnswerString(q) !== RP.correctText(q) || App.Viewer.getAnswerString(q) !== RP.correctText(q)) out.push(`正解の文字 ${RP.correctText(q)}`);
            [true, false].forEach(w => { for (let i = 0; i < 9; i++) if (RL.isCorrect({}, q, RL.sample({}, q, w, i)) !== w) out.push('見本の人の答え'); });
            return out.join(' / ');
          }, [Q, g.play.blocks.flatMap(x => x.cells.filter(c => c.t).map(c => ({ ...c, x: x.x }))), room]);
          ng(!wrong, `点 ${wrong}`);
        }
        await p.context().close();
      }
    },

    // ---------- 2. スマホで作る ----------
    make: async () => {
      const p = await open(390, 844, true);
      await create(p);
      const words = () => p.evaluate(() => App.Creator._readFormDataForPreview().rlBoard.b.map(x => `${x.s ? '+' : ''}${x.x}:${x.r}x${x.c}:${x.w.join('/')}`).join(' '));
      const first = await p.evaluate(() => ({ cells: document.querySelectorAll('#rl-board .rle-c').length, top: document.querySelector('#rl-board').getBoundingClientRect().top, seg: !!document.querySelector('.rle-face'),
        extra: [document.querySelector('#ig-wrap') && '縦×横（自動）', document.querySelector('.rp-cap-row') && '倍率の上限', document.querySelector('#rl-ans') && '正解の選択', document.querySelector('.rl-presets') && 'ひな形', [...document.querySelectorAll('#creator-choices-list, .cm-sec:not([hidden])')].some(e => e.offsetParent && e.textContent.trim()) && '見出し・候補の一覧'].filter(Boolean).join('・') }));
      ng(first.cells === 15 && first.top < 400 && !first.seg && !first.extra, `最初の画面 ${JSON.stringify(first)}`);
      const y0 = await p.evaluate(() => document.querySelector('#rl-board').getBoundingClientRect().top);
      // 続けて書く
      await p.locator('#rl-board .rle-c').nth(0).tap(); await p.waitForTimeout(400);
      for (const w of ['夏', '海', '太陽', '花火', 'すいか']) { await p.keyboard.type(w); await p.keyboard.press('Enter'); await p.waitForTimeout(60); }
      // キーボードが出た高さでも、書く欄が見える
      await p.setViewportSize({ width: 390, height: 450 }); await p.waitForTimeout(200);
      await p.locator('#pc-ov [data-k]').nth(13).tap(); await p.waitForTimeout(150); await p.keyboard.type('冬');
      const f = await p.evaluate(() => { const r = document.querySelector('#pc-ov textarea.on').getBoundingClientRect(); return r.top > 100 && r.bottom <= innerHeight; });
      ng(f, '書く欄がキーボードに隠れる');
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(150);
      // 倍率は左を押して数字の盤で（0.5倍）
      await p.locator('#pc-ov [data-h="x"]').nth(0).tap(); await p.waitForTimeout(700);
      for (const k of ['0', '.', '5']) await p.locator(`#np-ov .np-k[data-k="${k}"]`).tap();
      await p.locator('#np-ov .np-ok').tap(); await p.waitForTimeout(500);
      // 正解は、書く欄の横で何個でも。言葉の無いマスに付けた印は残らない（保存されない印を見せない）
      for (const i of [0, 3, 5]) { await p.locator('#pc-ov [data-k]').nth(i).tap(); await p.locator('#pc-ov .pc-ok').tap(); await p.waitForTimeout(80); }
      ng(await p.evaluate(() => document.querySelector('#pc-ov .pc-ok').getBoundingClientRect().height >= 36 && document.querySelectorAll('#pc-ov .pc-faces button').length === 1 && !document.querySelector('#pc-ov .pc-faces').offsetParent), '書く画面の「正解」・切り替え');
      await p.locator('#pc-ov [data-k]').nth(0).tap(); // 付けた正解は、そのマスに戻ると付いたまま
      ng(await p.evaluate(() => document.querySelector('#pc-ov .pc-ok').getAttribute('aria-pressed')) === 'true', '正解の印が戻る');
      await p.locator('#pc-ov .pc-done').tap(); await p.waitForTimeout(500);
      ng(await words() === '0.5:1x1:夏 3:1x2:海/太陽 5:2x4:花火/すいか////// 10:1x4://冬/', `書いた物 ${await words()}`);
      ng(await p.evaluate(() => App.Creator._readFormDataForPreview().correct) === '0:0,2:0' && await hits(p, '#rl-board') === '夏・花火', `正解2つ ${await hits(p, '#rl-board')}`);
      // 段の設定（左の × から）: 言葉は消えない（横を減らすと縦が増え、戻すと元の縦に）
      const step = async (id, d) => { await p.locator(`#${id}`).locator('xpath=..').locator(`[data-step="${d}"]`).tap(); await p.waitForTimeout(250); };
      const line = async (n) => { await p.locator('#rl-board .rlb-line').nth(n).locator('.rle-xb').first().tap(); await p.waitForTimeout(500); };
      const tap = async (sel) => { await p.locator(`.rle-sheet ${sel}`).tap(); await p.waitForTimeout(150); };
      const done = async () => { await tap('.rle-done'); await p.waitForTimeout(400); };
      await line(2);
      await tap('[data-c="1"]'); ng((await words()).includes('5:2x1:花火/すいか'), `横を1に ${await words()}`);
      await step('rle-r', -1); ng((await words()).includes('5:2x1:花火/すいか'), `縦を減らして言葉が消える ${await words()}`);
      await tap('[data-c="4"]'); ng((await words()).includes('5:2x4:花火/すいか//////'), `横を戻す ${await words()}`);
      await step('rle-r', -1); await tap('[data-c="2"]'); ng((await words()).includes('5:1x2:花火/すいか'), `縦1・横2 ${await words()}`);
      // 倍率の境目: 言葉の場所はそのまま、倍率が2つに。もう一度押すと1つに戻る
      await tap('[data-cut="1"]'); ng((await words()).includes('5:1x1:花火 +10:1x1:すいか'), `分ける ${await words()}`);
      await tap('[data-cut="1"]'); ng((await words()).includes('5:1x2:花火/すいか'), `つなぐ ${await words()}`);
      await tap('[data-cut="1"]'); await done();
      ng(await p.evaluate(() => document.querySelectorAll('#rl-board .is-split').length) === 1, '横に並ばない');
      // 元に戻す: 1つ前の形へ
      const cut = await words();
      await p.locator('.rle-undo').tap(); ng((await words()).includes('5:1x2:花火/すいか'), `元に戻す ${await words()}`);
      await line(2); await tap('[data-cut="1"]'); await done(); ng(await words() === cut, `もう一度分ける ${await words()}`);
      // 段を減らす時は、言葉があれば聞く
      await step('rle-n', -1); await p.waitForTimeout(300);
      ng(await p.evaluate(() => /言葉 1個/.test(document.querySelector('.qd-ov:not(.sh-out)')?.textContent || '')), '言葉のある段を黙って消す');
      await p.evaluate(() => document.querySelector('.qd-ov .qd-cancel').click()); await p.waitForTimeout(500);
      ng((await words()).includes('冬') && await p.evaluate(() => document.getElementById('rle-n').value) === '4', `やめても消える ${await words()}`);
      ng(Math.abs(await p.evaluate(() => document.querySelector('#rl-board').getBoundingClientRect().top) - y0) < 1, '盤の位置が動く');
      // 追加して次へ → 2問目は同じ形で白紙。1問目を開くと元のまま
      await p.evaluate(() => { document.getElementById('question-text').value = 'Q1の問題'; });
      const one = await words();
      await p.screenshot({ path: `${OUT}/rl-board-make.png` });
      await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '追加して次へ').click()); await p.waitForTimeout(900);
      const two = await words();
      ng(two === one.replace(/[^\s:/+]*(\/[^\s/]*)*(?=\s|$)/g, (m) => m.replace(/[^/]/g, '')) , `2問目 ${two}`);
      ng(await p.evaluate(() => App.QuizCheck.missing(App.Data.createdQuestions[0]).length) === 0, '1問目が未完成');
      ng(await p.evaluate(() => App.QuizCheck.missing({ ...App.Creator._readFormDataForPreview(), q: 'x' }).join('・')) === '盤の言葉・正解のマス', '白紙が完成に数えられる');
      ng(await p.evaluate(() => !JSON.stringify(App.Data.createdQuestions[0]).includes('undefined') && App.Data.currentConfig.rlText === undefined), '前の盤（rlText）を書いている');
      await p.evaluate(() => App.Creator.edit(0)); await p.waitForTimeout(700);
      ng(await words() === one, `開き直し ${await words()}`);
      // まとめて貼り付け（表計算の形・×の付いた行）
      const read = await p.evaluate(() => App.RouletteEdit.readText('×2\t夏\n×3\t海\tビーチ\n\t砂浜\t波\n5倍 花火 すいか\n×0.5、金').map(x => `${x.p[0].x}:${x.r}x${x.c}:${x.cells.map(c => c.t).join('/')}`).join(' '));
      ng(read === '2:1x1:夏 3:2x2:海/ビーチ/砂浜/波 5:1x2:花火/すいか 0.5:1x1:金', `貼り付け ${read}`);
      await p.context().close();
    },

    // ---------- 3. PCで作る・使わない設定 ----------
    pc: async () => {
      const p = await open(1280, 900);
      await create(p);
      const vis = await p.evaluate(() => [...document.querySelectorAll('#creator-choices-list, #sort-add-btn, #ig-wrap, #cp-bulk-btn, .rp-cap-row')].filter(e => e.offsetParent).map(e => e.id || e.className).join('・'));
      ng(!vis, `使わない欄が出ている ${vis}`);
      const rules = await p.evaluate(() => { document.querySelectorAll('#creator-inline-rules [aria-expanded="false"]').forEach(e => e.click()); return document.getElementById('creator-inline-rules').innerText.replace(/\s+/g, ' '); });
      ng(!/開け方|入れる時/.test(rules) && /持ち点を賭ける/.test(rules), `ルール ${rules}`);
      // 決まった点にすると「1倍の点」
      await p.evaluate(() => { App.Data.currentConfig.rpStake = 'fixed'; App.Creator.renderRulesSection(); }); await p.waitForTimeout(200);
      ng(await p.evaluate(() => !!document.getElementById('rp-rl-pts')), '1倍の点の欄');
      await p.evaluate(() => { App.Data.currentConfig.rpStake = 'stake'; App.Creator.renderRulesSection(); });
      // マスの中に書いて、Enter で次へ
      await p.locator('#rl-board .rle-c').nth(0).click();
      for (const w of ['金', '災', '震']) { await p.keyboard.type(w); await p.keyboard.press('Enter'); }
      await p.locator('#rl-board .rlb-line').nth(1).locator('.rle-xb').click(); await p.waitForTimeout(300);
      await p.locator('.rle-xn').fill('2.5'); await p.keyboard.press('Tab'); await p.locator('.rle-done').click(); await p.waitForTimeout(300);
      // 正解は、マスに乗せると右上に出る
      for (const i of [2, 0]) { await p.locator('#rl-board .rle-c').nth(i).hover(); await p.locator('#rl-board .rle-ok').nth(i).click(); }
      const d = await p.evaluate(() => { const d = App.Creator._readFormDataForPreview(); return `${d.rlBoard.b.slice(0, 2).map(x => `${x.x}:${x.w.join('/')}`).join(' ')} ${d.correct}`; });
      ng(d === '2:金 2.5:災/震 0:0,1:1', `PCで書いた物 ${d}`);
      await p.waitForTimeout(1200);
      // 右上の小さなモニターにも同じ盤
      const mini = await p.evaluate(() => { const f = document.querySelector('#cp-thumb iframe'); try { return [...f.contentDocument.querySelectorAll('.rlb-stage .rlb-c')].map(e => e.textContent.trim()).join('/'); } catch (e) { return 'なし'; } });
      ng(mini === '金/災/震', `小さなモニター ${mini}`);
      await p.screenshot({ path: `${OUT}/rl-board-pc.png` });
      // デザインに、盤で使わない「候補」の色や並べ方を出さない
      ng(await p.evaluate(() => !App.Design._hasChoicesObject()), 'デザインに候補の欄');
      // 競馬で始め直すと、盤は無く候補の一覧（形は「新しいセット」で選ぶだけ。書く画面では替えられない 2026-12-31 持ち主）
      await p.evaluate(() => App.RankPick.start('bet')); await p.waitForTimeout(300);
      ng(await p.evaluate(() => !!document.getElementById('creator-choices-list').offsetParent && !App.Creator._readFormDataForPreview().rlBoard), '競馬の候補の一覧');
      await p.context().close();
    },
  };
  const run = process.env.CASE ? [process.env.CASE] : Object.keys(parts);
  await Promise.all(run.map(k => parts[k]().catch(e => bad.push(`${k} 止まった ${String(e.message).slice(0, 400)}`))));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `rl board ng ${bad.length}` : 'rl board ok');
  process.exit(bad.length ? 1 : 0);
})();
