// 試験の部品: パネル・カード・予想・スライドショーの形（「新しいセット」のカードで選ぶ。書く画面では替えられない 2026-12-31 持ち主）
//   swap … その形のカードで始め直す（one・board・many／dobon・sum／bet・rl・hb／free・choice）。スマホで書く画面にいた時は書く画面まで開く
//   pick … 形式選びの「1対1」「ドボン」を押した後、その形に合わせる（同じ形なら待つだけ）
const CARD = { one: 'panel_quiz', board: 'panel_genre', many: 'panel_many', dobon: 'card_game', sum: 'card_sum', bet: 'rank_pick', rl: 'rank_rl', hb: 'rank_hb', free: 'slideshow', choice: 'slide_flow' };
exports.swap = async (p, f, ms = 600) => {
  const edit = await p.evaluate((t) => {
    const M = App.CreatorMobile, on = !!(M && M.isMobile() && M.screen === 'edit');
    App.Ui.showView(App.Ui.views.selectType);
    document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click();
    return on;
  }, CARD[f]);
  await p.waitForTimeout(500);
  if (edit) await p.evaluate(() => { if (App.CreatorMobile.screen !== 'edit') App.CreatorMobile.showEdit(null); });
  await p.waitForTimeout(ms);
};
exports.pick = async (p, f, ms = 600) => {
  const now = await p.evaluate(() => (App.PlayStyle.cardKind(App.Creator) || App.PanelBoard.formKey()));
  if (now !== f) await exports.swap(p, f, ms); else await p.waitForTimeout(ms);
};
