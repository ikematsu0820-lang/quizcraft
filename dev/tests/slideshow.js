// 確認用: スライドショー（2026-12-14）— ゲームのカードから選択式・一斉・タイムレース・1問ごとの時計で作り、出題は司会者なしの自動進行
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(700);
    return p;
  };
  const p = await page();
  await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
  const groups = await p.evaluate(() => ['.ts-formats', '.ts-games'].map(s => [...document.querySelectorAll(`#select-type-view ${s} .ts-name`)].map(e => e.textContent).join(',')).join(' | '));
  await p.click('#select-type-view .type-select-card[data-type="slideshow"]'); await p.waitForTimeout(900);
  const made = await p.evaluate(() => { const c = App.Data.currentConfig; return [App.CreatorMobile.formatLabel().name, c.mode, c.gameType, c.timerKind, c.timeLimitSeconds, App.Creator.currentType].join('/'); });
  await p.evaluate(() => App.CreatorMobile.openSheet('rules', 'format')); await p.waitForTimeout(500);
  const main = await p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-head, #creator-inline-rules .rp-row-label, #creator-inline-rules .rp-fixed')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(' / '));
  // 出し方のタブ: 書く（最初）→ 口頭（早押し・順番）→ 順番（1人ずつの時間・過ぎたら次の人へ）→ 選択式
  const tabs = await p.evaluate(() => [...document.querySelectorAll('#slide-kind-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join('/'));
  const rulesOf = () => p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-tile-label, #creator-inline-rules .rp-fixed, #creator-inline-rules .rp-row-label')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(','));
  const sw = async (k) => { await p.evaluate((k) => document.querySelector(`#slide-kind-tabs [data-kind="${k}"]`).click(), k); await p.waitForTimeout(500); await p.evaluate(() => App.CreatorMobile.openSheet('rules', 'format')); await p.waitForTimeout(400); };
  await sw('oral');
  const oral = `${await p.evaluate(() => App.Creator.currentType)}/${await p.evaluate(() => App.Data.currentConfig.mode)}: ${await rulesOf()}`;
  await p.evaluate(() => document.querySelector('#creator-inline-rules [data-rp="mode"][data-val="turn"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => App.CreatorMobile.openSheet('rules', 'time')); await p.waitForTimeout(400);
  const turn = await p.evaluate(() => { const c = App.Data.currentConfig; return `${c.mode}/${c.timeLimitEnabled}/${c.answerSec}/${c.answerSecOnExpire}/${App.PlayStyle.shortLabel()}`; }) + ': ' + await rulesOf();
  await sw('');
  const choice = `${await p.evaluate(() => App.Creator.currentType)}/${await p.evaluate(() => App.Data.currentConfig.mode)}`;
  // 画像だけの問題（問題文は空）も入れられる
  await sw('write');
  const imgOnly = await p.evaluate(() => { App.QuestionImage.current = 'data:image/png;base64,iVBORw0KGgo='; document.getElementById('creator-text-answer') && (document.getElementById('creator-text-answer').value = 'ロゴ'); App.Creator.add(); const q = App.Data.createdQuestions[0]; return q ? `${q.type}/${q.q === '' ? '空' : q.q}/${q.image ? '画像' : '-'}/${App.QuizCheck.missing(q).join('')}` : 'なし'; });
  console.log(`タブ: ${tabs} | 口頭 ${oral} | 順番 ${turn} | 選択式 ${choice} | 画像だけ ${imgOnly}`);
  const q = await page();
  await q.evaluate(() => {
    window.open = () => null; App.State.currentShowId = 'S'; App.isUnifiedMode = true;
    window.__fakeDb.ref('saved_sets/S/k1').set({ title: '流れるクイズ', config: { mode: 'normal', slideshow: true, gameType: 'timerace', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10 }, questions: [{ type: 'choice', q: '1+1', c: ['1', '2'], correct: [1] }] });
    App.Studio.startRoom(false);
  });
  await q.waitForTimeout(1500);
  await q.evaluate(() => { const s = document.getElementById('studio-program-select'); s.value = 'set:k1'; s.onchange(); document.getElementById('studio-load-program-btn').click(); });
  await q.waitForTimeout(2500);
  const play = await q.evaluate(() => { const v = document.getElementById('auto-host-view'); return v && !v.classList.contains('hidden') ? '司会者なし ' + v.querySelector('.ah-title').textContent : 'ちがう'; });
  console.log(`形式: ${groups} | 作る: ${made} | ルール: ${main} | 出題: ${play}`);
  await b.close();
})();
