// 確認用: スライドショー（2026-12-14）— ゲームのカードから択一・一斉・タイムレース・1問ごとの時計で作り、出題は司会者なしの自動進行
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const FP = require('./form_pick_lib');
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
  await p.click('#select-type-view .type-select-card[data-type="slideshow"]'); await p.waitForTimeout(900);
  const made = await p.evaluate(() => { const c = App.Data.currentConfig; return [App.CreatorMobile.formatLabel().name, c.mode, c.gameType, c.timerKind, c.timeLimitSeconds, App.Creator.currentType].join('/'); });
  await p.evaluate(() => { App.CreatorMobile.openSheet('rules'); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }); await p.waitForTimeout(500);
  const main = await p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-head, #creator-inline-rules .rp-row-label, #creator-inline-rules .rp-fixed')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(' / '));
  // 遊び方のタブ（一問一答／流れる4択）: ノンストップ（最初・全員）→ ノンストップの順番 → リレー（順番・1人ずつの時間・過ぎたら次の人へ）→ 流れる4択。ルールは点と秒数だけ
  const tabs = await p.evaluate(() => document.querySelector('.fp-now').textContent);
  const rulesOf = () => p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-head, #creator-inline-rules .rp-row-label, #creator-inline-rules .rp-nav')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(','));
  // 2026-12-20: タブは 一問一答／流れる4択。ノンストップ⇔リレーはルールのゲームスタイル
  const sw = async (k) => {
    if (k === 'relay') {
      await p.evaluate(() => { App.CreatorMobile.openSheet('rules'); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }); await p.waitForTimeout(400);
      await p.evaluate(() => document.querySelector('#creator-inline-rules [data-rp="slidestyle"][data-val="relay"]').click());
    } else await FP.swap(p, k === 'pick' ? 'choice' : 'free');
    await p.waitForTimeout(500); await p.evaluate(() => { App.CreatorMobile.openSheet('rules'); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }); await p.waitForTimeout(400);
  };
  const st = () => p.evaluate(() => { const c = App.Data.currentConfig; return `${App.Creator.currentType}/${c.mode}/${c.timeLimitEnabled}/${c.answerSec || 0}/${c.answerSecOnExpire || '-'}/${App.PlayStyle.shortLabel()}`; });
  const kinds = [];
  // ノンストップの答える人: 順番（口頭で1人1問）
  await p.evaluate(() => { App.CreatorMobile.openSheet('rules'); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#creator-inline-rules [data-rp="slidewho"][data-val="turn"]').click()); await p.waitForTimeout(600);
  kinds.push(`nonstop順番 ${await st()}/${await p.evaluate(() => App.Data.currentConfig.turnWrongAction)}: ${await rulesOf()}`);
  for (const k of ['relay', 'pick']) { await sw(k); kinds.push(`${k} ${await st()}: ${await rulesOf()}`); }
  // 画像だけの問題（問題文は空）も入れられる
  await sw('nonstop');
  const imgOnly = await p.evaluate(() => { App.QuestionImage.current = 'data:image/png;base64,iVBORw0KGgo='; document.getElementById('creator-text-answer') && (document.getElementById('creator-text-answer').value = 'ロゴ'); App.Creator.add(); const q = App.Data.createdQuestions[0]; return q ? `${q.type}/${q.q === '' ? '空' : q.q}/${q.image ? '画像' : '-'}/${App.QuizCheck.missing(q).join('')}` : 'なし'; });
  console.log(`タブ: ${tabs} | ${kinds.join(' | ')} | 画像だけ ${imgOnly}`);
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
  console.log(`作る: ${made} | ルール: ${main} | 出題: ${play}`);
  await b.close();
})();
