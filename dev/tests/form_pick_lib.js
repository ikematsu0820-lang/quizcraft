// 試験の部品: 書く画面の上の形の名前（form_pick.js）
//   swap … 形の名前を押して、シートで替える（one・board・many／dobon・sum／bet・rl・hb／free・choice）
//   list … シートに並ぶ名前（今の形に *）を読んで閉じる
//   pick … 形式選びの「1対1」「ドボン」を押した後、その形に合わせる（同じ形なら待つだけ）
exports.swap = async (p, f, ms = 600) => {
  await p.evaluate(() => document.querySelector('.fp-now').click()); await p.waitForTimeout(350);
  await p.evaluate(f => document.querySelector(`.fp-box [data-f="${f}"]`).click(), f); await p.waitForTimeout(ms);
};
exports.pick = async (p, f, ms = 600) => {
  const now = await p.evaluate(() => (App.PlayStyle.cardKind(App.Creator) || App.PanelBoard.formKey()));
  if (now !== f) await exports.swap(p, f, ms); else await p.waitForTimeout(ms);
};
exports.list = async (p) => {
  await p.evaluate(() => document.querySelector('.fp-now').click()); await p.waitForTimeout(350);
  const t = await p.evaluate(() => [...document.querySelectorAll('.fp-box [data-f]')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  return t;
};
