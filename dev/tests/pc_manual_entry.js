// 確認用: PCで一問一答を手で打つ流れ（Enter・Tab で正解の欄へ／別解／ボタンのあとのカーソル／
//   直している問題の未完成の印が打つたびに消えるか／場面の切り替えはデザインの時だけ／まとめて入力の見本）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-opt:not(.on)')?.click()); await p.waitForTimeout(150);
  await p.screenshot({ path: `${OUT}/manual-0-rules.png` });
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(800);
  const focusId = () => p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.className));
  console.log('scene tabs visible:', await p.evaluate(() => !!document.getElementById('creator-preview-slide-tabs')?.offsetParent), '| new btn hidden:', await p.evaluate(() => document.getElementById('cp-new-btn').classList.contains('hidden')));
  // Q1: 問題 → Enter → 正解の欄へ
  await p.click('#question-text'); await p.keyboard.type('日本で一番長い川は？');
  await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  console.log('after Enter in q:', await focusId(), '| count:', await p.evaluate(() => window.App.Data.createdQuestions.length));
  await p.keyboard.type('信濃川、しなのがわ'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  console.log('after Enter in answer:', await focusId(), '| q:', await p.evaluate(() => JSON.stringify(window.App.Data.createdQuestions.map(q => [q.q, q.correct]))));
  // Q2: 問題 → Tab → 正解 → ボタン
  await p.keyboard.type('水の化学式は？'); await p.keyboard.press('Tab'); await p.waitForTimeout(100);
  console.log('after Tab:', await focusId());
  await p.keyboard.type('H2O');
  await p.click('#creator-inline-add-btn'); await p.waitForTimeout(400);
  console.log('after click add:', await focusId(), '| count:', await p.evaluate(() => window.App.Data.createdQuestions.length));
  // Q1 を直す: 正解を消すと赤、入れ直すと赤が消える（直して完了を押す前に）
  await p.evaluate(() => document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]').click()); await p.waitForTimeout(300);
  console.log('new btn shown while editing:', await p.evaluate(() => !document.getElementById('cp-new-btn').classList.contains('hidden')), '| answer field:', await p.inputValue('#creator-text-answer'));
  await p.fill('#creator-text-answer', ''); await p.waitForTimeout(400);
  console.log('row bad (empty):', await p.evaluate(() => document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]').classList.contains('cm-bad')));
  await p.fill('#creator-text-answer', '信濃川'); await p.waitForTimeout(400);
  console.log('row bad (filled):', await p.evaluate(() => document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]').classList.contains('cm-bad')));
  await p.screenshot({ path: `${OUT}/manual-1-edit.png` });
  // デザインを開くと場面の切り替えが出る
  await p.evaluate(() => window.App.Creator.toggleInlinePanel('design')); await p.waitForTimeout(300);
  console.log('scene tabs with design:', await p.evaluate(() => !!document.getElementById('creator-preview-slide-tabs')?.offsetParent));
  await p.screenshot({ path: `${OUT}/manual-2-design.png` });
  // まとめて入力の見本と1問目の読み取り
  await p.click('#cp-bulk-btn'); await p.waitForTimeout(300);
  await p.fill('#creator-bulk-input', '富士山の高さは？\n3776\n3776m');
  await p.evaluate(() => document.getElementById('creator-bulk-input').dispatchEvent(new Event('input')));
  console.log('bulk preview:', await p.evaluate(() => document.getElementById('creator-bulk-preview').innerText.replace(/\s+/g, ' ')));
  await p.screenshot({ path: `${OUT}/manual-3-bulk.png` });
  await b.close();
})();
