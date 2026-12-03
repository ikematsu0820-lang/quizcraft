// 確認用: PCで「形式選択 → 遊び方 → まとめて入力 → 保存」の流れ（テストでの引っかかりの直し）
//   右のパネルが「この問題」から始まるか／上の札のルールの書き方／件数の表示が消えるか／
//   保存のボタンの名前／保存したあともセットが開いたままか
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
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="sort"]').click()); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/pcflow-0-rules.png` });
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(800);
  console.log('right tab:', await p.evaluate(() => window.App.Creator.activeInlinePanel), '| chip:', await p.evaluate(() => document.getElementById('creator-playstyle-chip').innerText.replace(/\s+/g, ' ')));
  console.log('buttons:', await p.evaluate(() => [document.getElementById('creator-inline-add-btn'), document.getElementById('creator-inline-save-btn')].map(b => b && b.textContent.trim()).join(' / ')));
  await p.click('#cp-bulk-btn'); await p.waitForTimeout(300);
  await p.fill('#creator-bulk-input', '小さい順\n1\n2\n3\n\n大きい順\n9\n5\n1');
  await p.evaluate(() => document.getElementById('creator-bulk-input').dispatchEvent(new Event('input')));
  console.log('preview before:', await p.textContent('#creator-bulk-preview'));
  await p.evaluate(() => document.getElementById('creator-bulk-add-btn').click()); await p.waitForTimeout(400);
  console.log('preview after:', JSON.stringify(await p.textContent('#creator-bulk-preview')), '| count:', await p.evaluate(() => window.App.Data.createdQuestions.length));
  await p.screenshot({ path: `${OUT}/pcflow-1-bulk.png` });
  // 左上でセット名を入れる
  await p.evaluate(() => document.getElementById('creator-set-title').click()); await p.waitForTimeout(200);
  await (await p.$('input:focus')).fill('並べ替えテスト');
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === '決定').click()); await p.waitForTimeout(200);
  console.log('title:', await p.evaluate(() => document.getElementById('creator-set-title').textContent.trim()));
  await p.evaluate(() => document.getElementById('creator-inline-save-btn').click()); await p.waitForTimeout(1200);
  console.log('after save:', await p.evaluate(() => JSON.stringify({ q: window.App.Data.createdQuestions.length, setId: window.App.State.editingSetId, title: document.getElementById('creator-set-title').textContent.trim(), saved: Object.values(window.__fakeDb._get('saved_sets/S') || {}).map(s => s.title + ':' + (s.questions || []).length), toast: [...document.querySelectorAll('.toast, #toast, .qc-toast')].map(t => t.textContent).join('|') })));
  await p.screenshot({ path: `${OUT}/pcflow-2-saved.png` });
  // 「保存して完了」のあとは、保存したセットの一覧に移る
  console.log('after save view:', await p.evaluate(() => { const v = document.getElementById('saved-items-view'); return v && !v.classList.contains('hidden') ? 'saved list' : 'creator'; }));
  // 開き直して1問足して保存 → 同じセットに上書き
  await p.evaluate(() => window.App.Dashboard.transitionToCreator(Object.keys(window.__fakeDb._get('saved_sets/S'))[0])); await p.waitForTimeout(1000);
  await p.evaluate(() => document.getElementById('cp-bulk-btn').click()); await p.waitForTimeout(200);
  await p.fill('#creator-bulk-input', '五十音順\nあ\nい\nう');
  await p.evaluate(() => document.getElementById('creator-bulk-add-btn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('creator-inline-save-btn').click()); await p.waitForTimeout(1200);
  console.log('second save:', await p.evaluate(() => JSON.stringify(Object.values(window.__fakeDb._get('saved_sets/S') || {}).map(s => s.title + ':' + (s.questions || []).length))));
  await b.close();
})();
