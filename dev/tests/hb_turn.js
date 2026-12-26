// 確認用: 順位予想のヒット＆ブロー「順番」— 解答者が参加した順に1人ずつ予想し、毎回のヒット・ブローを全員に見せる。
//   最初に全部当てた人の勝ち（2026-12-25 持ち主）。お試しの仮の参加者も自分の番で予想する。司会者の「飛ばす」で番を飛ばせる
//   送った予想は発表待ちで、司会者の「結果を出す」で結果が出て次の人の番（2026-12-27 持ち主）。予想は記号で（B A F C）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const SHOT = process.env.SHOT || '';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(APP); await p.waitForTimeout(800);
  // 仮の参加者の予想を決まった並びに（でたらめだと当たることがある）
  await p.evaluate(() => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin({ mode: 'normal', rpHbTurn: 'turn' }, [{ type: 'sort', rp: 'hb', q: '興行収入ランキング', c: ['ゴジラ', 'マリオ', 'トイ', 'ドラ', '名探偵'], correct: 'BAC' }]); });
  await p.waitForTimeout(3000);
  const W = 'document.querySelector("#trial-ov .tr-f-host").contentWindow';
  for (let i = 0; i < 4; i++) {
    if (await p.evaluate(`${W}.App.Studio.currentStepId`) >= 2) break;
    await p.evaluate(`${W}.document.getElementById("console-btn-phase-main").click()`); await p.waitForTimeout(1500);
  }
  const pl = p.frames().find(f => /autoName/.test(f.url()));
  const help = () => pl.evaluate(() => (document.querySelector('.player-sort-help') || {}).textContent || '');
  const host = () => p.evaluate(`(() => { const e = ${W}.document.getElementById("hs-hb-turn"); return e ? e.querySelector(".hs-label").firstChild.textContent + "・" + e.querySelectorAll(".hb-rows > div").length + "行" : "なし"; })()`);
  const out = [];
  const main = () => p.evaluate(`${W}.document.getElementById("btn-phase-main").textContent`);
  // 司会者の「結果を出す」（発表待ちの間だけ進行ボタンがこれになる 2026-12-27）
  const reveal = async () => { const t = await main(); if (t === '結果を出す') await p.evaluate(`${W}.document.getElementById("console-btn-phase-main").click()`); await p.waitForTimeout(900); return t; };
  out.push('始め:' + await help() + '／司会:' + await host());
  const send = (ans) => pl.evaluate((ans) => { ans.forEach(t => [...document.querySelectorAll('.rp-cand')].find(b => b.querySelector('span').textContent === t).click()); const x = [...document.querySelectorAll('.player-control-row button')].find(x => x.textContent === '決定'); const on = !x.disabled; x.click(); return on; }, ans);
  out.push('押せる:' + await send(['ゴジラ', 'マリオ', 'トイ']));
  await pl.evaluate(() => [...document.querySelectorAll('.player-control-row button')].find(x => x.textContent === 'やり直す').click());
  await p.waitForTimeout(2600); // A（仮）が予想 → 発表待ち（司会者が出すまで B に回らない）
  out.push('A送った:' + await help() + '／司会:' + await host() + '・' + await main());
  await p.waitForTimeout(2000);
  out.push('待っても:' + await help());
  out.push('出す:' + await reveal());
  out.push('出した後:' + await help());
  await p.waitForTimeout(2600); // B（仮）が予想
  await reveal();
  out.push('自分の番:' + await help());
  out.push('送る:' + await send(['ゴジラ', 'マリオ', 'トイ']));
  await p.waitForTimeout(800);
  out.push('送った後:' + await help() + '・' + await pl.evaluate(() => { const r = [...document.querySelectorAll('.rp-log-row')].pop(); return r.querySelector('span').textContent + '・' + r.querySelector('b').textContent; }));
  await reveal();
  out.push('結果:' + await help() + '・' + await pl.evaluate(() => [...document.querySelectorAll('.rp-log-row')].pop().querySelector('b').textContent));
  // 司会者が A（仮）を飛ばす → B（仮）が予想 → 出す → また自分の番
  await p.evaluate(`${W}.document.querySelector("#hs-hb-turn .hb-skip").click()`);
  await p.waitForTimeout(2600);
  await reveal();
  out.push('飛ばした後:' + await help());
  // 仮の参加者の予想は毎回変わる（選択肢を混ぜるため）ので、名前だけ。自分の行は結果も
  out.push('記録:' + await pl.evaluate(() => [...document.querySelectorAll('.rp-log-row')].map(r => { const n = r.querySelector('i').textContent.replace('（仮）', ''); const t = r.querySelector('b').textContent; return n + (!t ? 'パス' : n === 'あなた' ? t : ''); }).join('／')));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-mid.png') });
  out.push('送る:' + await send(['マリオ', 'ゴジラ', 'トイ']));
  await p.waitForTimeout(800);
  out.push('当てる前:' + await help());
  await reveal();
  await p.waitForTimeout(600);
  out.push('当てた:' + await help() + '／司会:' + await host() + '・' + await main());
  const mon = p.frames().find(f => /vcode=/.test(f.url()));
  out.push('モニター:' + await mon.evaluate(() => { const e = document.getElementById('viewer-hb-board'); return e ? e.children[0].textContent + '・' + (e.children.length - 1) + '行・' + e.children[e.children.length - 1].querySelector('i').textContent : 'なし'; }));
  if (SHOT) await p.screenshot({ path: SHOT });
  console.log(out.join(' | '));
  await b.close();
})();
