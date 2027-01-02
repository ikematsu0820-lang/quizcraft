// 確認用: 選択肢の色（A・B・C・D…）は、モニター（テーマなし・色分け・番組のテーマ・フリー）と解答者（ボタン・結果の札）で同じ（2027-01-02 持ち主「なおして」。前は4色のモニターだけ赤と青が逆）
//   色の元は style_common.css の --ch-0〜5 の1か所。ほかの所に直に書くと落ちる
const fs = require('fs'), path = require('path');
const { launch, host, goStep } = require('./open_lib.js'); const L = require('./scene_real_lib');
const Q = { type: 'choice', q: '一番広いのは？', c: ['北海道', '岩手', '長野', '兵庫'], correct: [0], correctIndex: 0, shuffle: false };
(async () => {
  const bad = [], root = path.resolve(__dirname, '../..');
  const hex = (fs.readFileSync(path.join(root, 'style_common.css'), 'utf8').match(/--ch-\d: #[0-9a-f]{6}/g) || []).map(x => x.slice(-7));
  if (hex.length !== 6) bad.push(`元の色が6つない ${hex}`);
  for (const f of ['choice_skin.js', 'viewer.js', 'variety_frame.js', 'deck.js', 'flow_quiz.js', 'style_player.css', 'choice_skin.css', 'deck.css']) { const s = fs.readFileSync(path.join(root, f), 'utf8'); hex.forEach(h => { if (new RegExp(h, 'i').test(s)) bad.push(`${f} に ${h} を直に書いている`); }); }
  const b = await launch(), p = await host(b, 1280, 800, { mode: 'normal' }, [Q]);
  const want = await p.evaluate(() => { const d = document.createElement('i'); document.body.append(d); return [0, 1, 2, 3].map(i => { d.style.color = `var(--ch-${i})`; return getComputedStyle(d).color; }); });
  const same = (name, got) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${name} ${JSON.stringify(got)}`); };
  // 解答者: 本物の画面（司会者と同じ部屋）
  await p.evaluate(() => { const f = document.createElement('iframe'); f.id = 'pp'; f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:760px;z-index:2147483647'; f.src = `${location.pathname}?room=${App.State.currentRoomId}&autoName=${encodeURIComponent('さくら')}`; document.body.append(f); });
  await p.waitForTimeout(2500); await goStep(p, 2); await p.waitForTimeout(900);
  const inP = (sel) => p.evaluate((sel) => { const W = document.getElementById('pp').contentWindow; return [...W.document.querySelectorAll(sel)].map(e => W.getComputedStyle(e).backgroundColor); }, sel);
  same('解答者のボタン', await inP('.player-choice-list .answer-btn'));
  same('解答者の札', await p.evaluate((q) => { const W = document.getElementById('pp').contentWindow, d = W.document.createElement('div'); W.document.body.append(d); d.innerHTML = [0, 1, 2, 3].map(i => W.plChoiceText(q, i)).join(''); return [...d.querySelectorAll('.pl-key-mini')].map(e => W.getComputedStyle(e).backgroundColor); }, Q));
  // モニター
  const mon = (q, sel, prop) => p.evaluate(async ([q, sel, prop]) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'normal', deck: !!q.dk || undefined }; V.questions = [q]; V.roomId = 'R'; V.render({ step: 'reveal_q', qIndex: 0 }); await new Promise(r => setTimeout(r, 400)); return [...document.querySelectorAll(sel)].map(e => getComputedStyle(e).getPropertyValue(prop)); }, [q, sel, prop]);
  same('モニター テーマなし', await mon({ ...Q, design: {} }, '#viewer-main-text .choice-prefix', 'background-color'));
  const look = await p.evaluate(() => { const d = {}; App.Themes.apply ? 0 : 0; const t = (App.Themes.LIST || App.Themes.list || []).find(x => x.tv && x.tv.four); return { id: t && t.id, d: t ? App.Themes.plainOf(t.id, 0) : d }; });
  if (!look.id) bad.push('4色のテーマが見つからない');
  same(`モニター ${look.id}`, await mon({ ...Q, design: { ...look.d, stage: look.id, cSkin: 'tv', cPalette: 'four' } }, '#viewer-main-text .tv-no', 'background-color'));
  same('フリー', await mon({ ...L.DECK.choice, design: { ...look.d, stage: look.id, cPalette: 'four' } }, '#viewer-deck .dk-choice > b', 'background-color'));
  const btn = await mon({ ...Q, design: { cSkin: 'card', cPalette: 'four' } }, '#viewer-main-text .cs-item', '--cs-btn');
  if (btn.map(x => x.trim()).join() !== hex.slice(0, 4).join()) bad.push(`色分けのボタン ${btn}`);
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'choice colors ok'); process.exit(bad.length ? 1 : 0);
})();
