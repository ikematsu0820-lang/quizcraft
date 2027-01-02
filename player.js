/* =========================================================
 * player.js (v140: Mobile-First UI with Visible Question)
 * =======================================================*/

let myRoomId = null;
let myPlayerId = null;
let _kbAutoSend = null; // キーボードの答えを時間切れの直前に送る（startTimeLimit の tick）
let myName = "NoName";
let roomConfig = { mode: 'normal', normalLimit: 'one' };
let currentQuestion = null;

// 指名を待つ間の一言 — 回し方「指名する人: 前の正解者」なら、その人の名前（本人には「あなたが指名する番」）
function nominateWait(st) {
    if (!st || !st.nominator) return '司会者の指名を待っています';
    if (st.nominator === myPlayerId) return 'あなたが指名する番';
    const n = String(st.nominatorName || 'ほかの人').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `${n} さんが指名中`;
}

// ===== 効果音 =====
// 効果音は rooms/{id}/images に1回だけ送られ、各問題の design には
// '@img:N' の参照だけが入っている（host_core.js の App.SetImages）。
// プレイヤーが鳴らすのはボタン/正解/不正解の3つだけなので、images を
// 丸ごと（シンキングBGMなど数MB）ではなく、必要な番号だけ取ってくる。
//
// 読み込み（デコード）と鳴らすのは App.Sound・App.Sfx（qc_sfx.js が音の出口。モニターと同じ）。
const PLAYER_SE_KEYS = ['seButton', 'seCorrect', 'seWrong', 'seBuzz', 'seDrumroll', 'seFanfare']; // スマホで鳴る場面（sound_scenes.js）
const _playerSoundCache = {};   // `${roomId}/${mediaVer}/${idx}` -> data:URI
function decodeSound(data) { if (window.App && window.App.Sound) window.App.Sound.decode(data); }

// 参照 '@img:N' を実データに解決して design に書き戻し、デコードも始める。
function resolvePlayerSounds(q, roomId) {
    const d = q && q.design;
    if (!d) return;
    PLAYER_SE_KEYS.forEach(k => {
        const v = d[k];
        if (typeof v === 'string' && v.startsWith('data:')) { decodeSound(v); return; }
        if (typeof v !== 'string' || !v.startsWith('@img:')) return;
        const idx = v.slice(5);
        const cacheKey = `${roomId}/${roomConfig.mediaVer || 0}/${idx}`;
        if (_playerSoundCache[cacheKey]) { d[k] = _playerSoundCache[cacheKey]; decodeSound(d[k]); return; }
        // 取得するまでは参照のまま（App.Sound.resolve は '@img:' を「鳴らさない」として扱う）
        window.db.ref(`rooms/${roomId}/images/${idx}`).once('value').then(snap => {
            const data = snap.val() || '';
            _playerSoundCache[cacheKey] = data;
            d[k] = data;
            decodeSound(data);
        });
    });
}

// セットが始まった時点（config.mediaVer が変わった時）に1問目の効果音を
// 先読みしておく — 問題が届いてから取りに行くと、1問目の最初の早押しで
// 音が間に合わない。デザインはセット共通なので1問目だけ見れば足りる。
// 場面の音を鳴らす（sound_scenes.js）。fileOnly … 上げた音だけ（会場では最初からある音をスマホで鳴らさない）
function playerScene(key, opts = {}) {
    const S = window.App && window.App.Sound;
    if (!S) return false;
    const v = S.resolve((currentQuestion && currentQuestion.design) || {}, key).v;
    const k = S.kind(v);
    if (k === 'none') return false;
    if (k !== 'file' && opts.fileOnly) return false;
    return S.playValue(v);
}
// アプリ全体の標準の音も先にデコードしておく
document.addEventListener('qc-sound-std', () => {
    const S = window.App && window.App.Sound;
    if (S) Object.values(S.std).forEach(x => { if (x && typeof x.v === 'string' && x.v.startsWith('data:')) decodeSound(x.v); });
});

function preloadPlayerSounds(roomId) {
    window.db.ref(`rooms/${roomId}/questions/0/design`).once('value').then(snap => {
        const design = snap.val();
        if (design) resolvePlayerSounds({ design }, roomId);
    });
}

// 手書き（一問一答）× 早押し: 先に書いてから PUSH する。押した瞬間の
// 絵をここに持っておき、解答権を取れたら自動で送信する。
// この端末の時計とサーバーの時計のズレ（ミリ秒）。Firebase が接続時に
// 計測して教えてくれる。早押しの押下時刻をサーバー時刻に直すのに使う。
let _serverTimeOffset = 0;
if (window.db) {
    window.db.ref('.info/serverTimeOffset').on('value', snap => {
        _serverTimeOffset = Number(snap.val()) || 0;
    });
}

// 早押しボタンを押した瞬間の手応え（通信を待たない）
// 押した手応え — スマホは本物のボタンのように「押した」感じが弱いので、
//   振動（Android は vibrate、iPhone は iOS 18 からの「スイッチ」の触覚）・短いクリック音・
//   押した所から広がる波紋・押し面の沈み込み、を重ねる
let _hapticSwitch = null;
function buzzHaptic() {
    try { if (navigator.vibrate) { navigator.vibrate([25, 30, 45]); return; } } catch (e) { /* noop */ }
    try {
        if (!_hapticSwitch) {
            _hapticSwitch = document.createElement('label');
            _hapticSwitch.setAttribute('aria-hidden', 'true');
            _hapticSwitch.style.cssText = 'position:fixed; left:-9999px; top:0; width:1px; height:1px; overflow:hidden;';
            _hapticSwitch.innerHTML = '<input type="checkbox" switch tabindex="-1">';
            document.body.appendChild(_hapticSwitch);
        }
        _hapticSwitch.click();
    } catch (e) { /* noop */ }
}
function buzzRipple(btn, x, y) {
    if (!btn || x === undefined) return;
    const r = btn.getBoundingClientRect();
    const s = document.createElement('span');
    s.className = 'buzz-ripple';
    s.style.left = `${x - r.left}px`;
    s.style.top = `${y - r.top}px`;
    btn.appendChild(s);
    setTimeout(() => s.remove(), 650);
}
function buzzPressedFeedback(btn) {
    buzzHaptic();
    if (btn) {
        btn.classList.remove('buzz-pressed');
        void btn.offsetWidth; // アニメーションを毎回やり直す
        btn.classList.add('buzz-pressed');
    }
    document.body.classList.add('buzz-flash');
    setTimeout(() => document.body.classList.remove('buzz-flash'), 350);
}

// ---------------------------------------------------------
// 画面の中に出すお知らせ（ブラウザの alert は進行を止めてしまうので使わない）
// ---------------------------------------------------------
function playerNotice(msg, kind) {
    let box = document.getElementById('player-notice');
    if (!box) {
        box = document.createElement('div');
        box.id = 'player-notice';
        document.body.appendChild(box);
    }
    box.className = kind === 'error' ? 'error' : '';
    box.textContent = msg;
    box.classList.add('show');
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove('show'), 2600);
}

// ---------------------------------------------------------
// 参加情報を端末に覚えておく — 画面の再読み込みやスリープのあとでも、
// 同じ参加者（同じ得点）として1タップで戻れるように
// ---------------------------------------------------------
const PLAYER_SESSION_KEY = 'qs_player_session';
const PlayerSession = {
    // テストの解答者（autoName 付き・部屋が TEST-…）は覚えない — 同じ端末の司会者の画面に「参加中」と出てしまうため
    isTest(room) {
        return /^TEST-/.test(String(room || '')) || new URLSearchParams(location.search).has('autoName');
    },
    save(room, id, name) {
        if (this.isTest(room)) return;
        try { localStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify({ room, id, name, at: Date.now() })); } catch (e) { /* noop */ }
        try { sessionStorage.setItem(PLAYER_SESSION_KEY, id); } catch (e) { /* noop */ } // このタブで入った人
        try { localStorage.setItem('qs_player_last_name', name); } catch (e) { /* noop */ }
    },
    read() {
        try {
            const s = JSON.parse(localStorage.getItem(PLAYER_SESSION_KEY) || 'null');
            if (!s || !s.room || !s.id) return null;
            if (Date.now() - (s.at || 0) > 12 * 3600 * 1000) return null; // 12時間で忘れる
            return s;
        } catch (e) { return null; }
    },
    // 覚えた参加者に戻ってよいか — 同じ名前か、このタブで入った人の時だけ
    //   （同じブラウザの別のタブで別の名前で入ると、前の人と入れ替わっていた 2026-12-19 試した人）
    sameTab(id) { try { return sessionStorage.getItem(PLAYER_SESSION_KEY) === id; } catch (e) { return false; } },
    markLeft() { try { const s = this.read(); if (s) localStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(Object.assign(s, { left: true }))); } catch (e) { /* noop */ } },
    clear() { try { localStorage.removeItem(PLAYER_SESSION_KEY); } catch (e) { /* noop */ } },
    lastName() { try { return localStorage.getItem('qs_player_last_name') || ''; } catch (e) { return ''; } },
};

function enterGame(code, playerId, name) {
    joinRoom._busy = false;
    myRoomId = code;
    myPlayerId = playerId;
    myName = name;
    PlayerSession.save(code, playerId, name);
    showPlayerView('player-game-view');
    document.body.classList.add('player-in-game');
    document.getElementById('player-name-disp').textContent = name;
    document.getElementById('player-resume-card')?.remove();
    addLeaveButton();
    startPlayerListener(code, playerId);
}

// 退出 — 司会者がタブを閉じてしまった時なども、自分で部屋から抜けられるように
function addLeaveButton() {
    const bar = document.getElementById('player-status-bar');
    if (!bar || document.getElementById('player-leave-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'player-leave-btn';
    btn.innerHTML = PL.ic('exit', 18);
    btn.setAttribute('aria-label', '退出');
    btn.onclick = async () => {
        const ok = window.App && window.App.Dialog
            ? await window.App.Dialog.confirm('この部屋から抜けますか？\n（同じ名前で入ると、得点はそのまま）', { ok: '抜ける', danger: true })
            : true;
        if (!ok) return;
        try { if (myRoomId && myPlayerId) await window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}`).remove(); } catch (e) { /* noop */ }
        PlayerSession.markLeft(); // 入口の「クイズに戻る」から、同じ人として戻れるように
        location.href = location.origin + location.pathname;
    };
    bar.appendChild(btn);
}

// 司会者がクイズを終えた時の画面（moved … 同じ人が別の端末で入り直した時、前の端末に出す）
function showRoomEnded(moved) {
    PlayerSession.clear();
    watchFinalOff();
    if (document.getElementById('player-ended')) return;
    const box = document.createElement('div');
    box.id = 'player-ended';
    box.innerHTML = `<div class="pe-card"><b>${moved ? '別の端末で参加中' : 'クイズは終了しました'}</b>${moved ? '' : '<span>参加してくれてありがとうございました</span>'}
        <button type="button">参加の画面に戻る</button></div>`;
    box.querySelector('button').onclick = () => { location.href = location.origin + location.pathname; };
    document.body.appendChild(box);
}

// 前回の参加が残っていれば「戻る」カードを出す
function offerResume() {
    // 司会者・モニター・テストの画面では出さない（解答者として参加する入口だけ）
    const qp = new URLSearchParams(location.search);
    if (['testHost', 'testProg', 'hostLoad', 'vcode', 'autoName', 'sid'].some(k => qp.has(k))) return;
    const sess = PlayerSession.read();
    if (!sess || !window.db) return;
    if (PlayerSession.isTest(sess.room)) { PlayerSession.clear(); return; }
    window.db.ref(`rooms/${sess.room}`).once('value', snap => {
        const room = snap.val() || {};
        // 抜けた人は、司会者の画面が取っておいた行（rejoin.js）から
        const p = (room.players || {})[sess.id] || (room.left || {})[sess.id] || (sess.left ? { name: sess.name } : null);
        // 部屋が終わっている（司会者が閉じた）なら忘れる
        if (!p || !room.status || room.status.step === 'host_ended') { PlayerSession.clear(); return; }
        // 解答者の入口が見えている時だけ（司会者のメニューなどの上には出さない）
        const vis = (id) => { const e = document.getElementById(id); return !!(e && !e.classList.contains('hidden')); };
        if (!vis('respondent-view') && !vis('host-login-view')) return;
        if (myPlayerId) return; // もう参加している
        let card = document.getElementById('player-resume-card');
        if (!card) {
            card = document.createElement('div');
            card.id = 'player-resume-card';
            document.body.appendChild(card);
        }
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
        card.innerHTML = `
            <div class="resume-text">参加中のクイズがあります<br><b>${esc(p.name || sess.name)}</b> さん（部屋 ${esc(sess.room)}${p.periodScore === undefined ? '' : `・${p.periodScore || 0}点`}）</div>
            <div class="resume-actions">
                <button type="button" class="resume-no">閉じる</button>
                <button type="button" class="resume-yes">クイズに戻る</button>
            </div>`;
        card.querySelector('.resume-yes').onclick = (e) => {
            window.App.Sfx.unlock();
            const b = e.currentTarget;
            b.disabled = true;
            comeBack(sess.room, sess.id, p.name || sess.name).then(ok => { if (!ok) b.disabled = false; });
        };
        card.querySelector('.resume-no').onclick = () => window.App.Sheet.bar(card, false, { remove: true });
    });
}

// 前の参加者として戻る — 自分の行がそのままあればすぐ、抜けた後・別のブラウザや端末からなら司会者の画面に戻してもらう（rejoin.js）
//   端末のログインが変わっていると、前は画面だけ戻って答えが送れなかった
async function comeBack(code, pid, name) {
    const R = window.App.Rejoin;
    const cur = (await window.db.ref(`rooms/${code}/players/${pid}`).once('value')).val();
    if (R.owns(cur)) { enterGame(code, pid, cur.name); return true; }
    if (await R.request(code, pid, name)) { enterGame(code, pid, name); return true; }
    playerNotice('戻れませんでした（出題者の画面が閉じているか、通信が不安定）', 'error');
    return false;
}

let _currentPad = null;
let _pendingBuzzAnswer = null;
let _wikiPick = null; // Wiki検索で選んだ記事 { id, title }
function isWrittenBuzz() {
    return roomConfig.mode === 'buzz' && currentQuestion && currentQuestion.type === 'free_written';
}
// 入った点と、連続正解ボーナスの内訳（「+6点（連続3問 +2）」— 前は「+6点」だけで分からなかった）
function gainText(p) {
    const gain = Number(p && p.lastGain) || 0;
    const RE = window.App && window.App.RuleEngine;
    const streak = Number(p && p.streak) || 0;
    const bonus = RE && RE.streakBonusOf ? RE.streakBonusOf(roomConfig, streak) : 0;
    return bonus > 0 && bonus < gain ? `+${gain}点（連続${streak}問 +${bonus}）` : `+${gain}点`;
}
// 得点・入った点を出すか（デザインの「解答者の画面」）
const plScoreOn = () => window.App.Reveal.scoreView(roomConfig) !== 'none';

// ---- 解答者画面の部品（2026-12-22 新しい型）----
//   白い札と説明文をやめ、大きな印・1語・入った点で見せる（docs/DESIGN.md「解答者のスマホの決まり」）
const PL = {
    ic: (n, s) => (window.App && App.Icons ? App.Icons.svg(n, s) : ''),
    // 結果の大きな印（〇✕△と爆弾。司会・モニターと同じ形）
    stamp: function (kind) {
        const art = {
            good: '<circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" stroke-width="15"/>',
            bad: '<path d="M26 26l68 68M94 26l-68 68" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round"/>',
            part: '<path d="M60 18L104 96H16z" fill="none" stroke="currentColor" stroke-width="14" stroke-linejoin="round"/>',
            bomb: '<circle cx="54" cy="70" r="34" fill="#2a2a31"/><circle cx="44" cy="60" r="8" fill="rgba(255,255,255,0.18)"/><path d="M78 44l10-10" stroke="#55555f" stroke-width="8" stroke-linecap="round"/><path d="M92 22l4-10M98 30l10-4M88 18l-2-10" stroke="#f2a516" stroke-width="5" stroke-linecap="round"/>',
        }[kind] || '';
        return `<svg class="pl-stamp pl-stamp-${kind}" viewBox="0 0 120 120" aria-hidden="true">${art}</svg>`;
    },
    verdict: (word, tone) => `<div class="pl-verdict pl-${tone}">${word}</div>`,
    // 入った点（+10点）。0点・点を出さないルールの時は出さない
    gain: function (p) {
        if (!plScoreOn()) return '';
        const g = Number(p && p.lastGain) || (p && p.lastResult === 'win' ? _lastWinDelta : 0);
        // 予想で持ち点を賭けた時は、的中でも ±0・マイナスがある（倍率が1倍以下 — rank_pick.js stakePts）
        //   早い者勝ちも、誤答のカードを取った分を引いた点（rule_engine.js grabMiss）
        const bet0 = !g && p && p.lastResult === 'win' && p.lastGain === 0 && currentQuestion && (currentQuestion.rp ? window.App.RankPick.stakeOn(roomConfig, currentQuestion) : window.App.RuleEngine.grabOn(roomConfig, currentQuestion));
        if (bet0) return '<div class="pl-gain is-zero"><b>±0</b><span>点</span></div>';
        if (!g) return '';
        const RE = window.App && window.App.RuleEngine;
        const streak = Number(p && p.streak) || 0;
        const bonus = RE && RE.streakBonusOf ? RE.streakBonusOf(roomConfig, streak) : 0;
        return `<div class="pl-gain${g < 0 ? ' is-minus' : ''}"><b>${g > 0 ? '+' : '−'}${Math.abs(g)}</b><span>点</span>${bonus > 0 && bonus < g ? `<small>連続${streak}問 +${bonus}</small>` : ''}</div>`;
    },
    zero: () => plScoreOn() ? '<div class="pl-gain is-zero"><b>+0</b><span>点</span></div>' : '',
    loss: () => (_lastLoseDelta < 0 && plScoreOn()) ? `<div class="pl-gain is-minus"><b>−${Math.abs(_lastLoseDelta)}</b><span>点</span></div>` : '',
    // 小さな札（印つき）: ok=正解の✓ / mine=自分 / minebad=自分（外れ）
    chip: function (html, mark) {
        const m = mark === 'ok' ? `<i class="pl-mk ok">${this.ic('check', 20)}</i>` : mark === 'okmine' ? `<i class="pl-mk ok">${this.ic('user', 16)}${this.ic('check', 20)}</i>` : mark === 'bomb' ? `<i class="pl-mk bomb">${this.stamp('bomb')}</i>` : mark === 'minebad' ? `<i class="pl-mk bad">${this.ic('user', 16)}${this.ic('wrong', 16)}</i>` : mark === 'mine' ? `<i class="pl-mk me">${this.ic('user', 16)}</i>` : '';
        return `<div class="pl-ans pl-ans-${mark || 'plain'}"><span class="pl-ans-t">${html}</span>${m}</div>`;
    },
    medal: (n) => `<div class="pl-medal"><b>${n}</b><span>位</span></div>`,
};
// 待ちの表示（#player-wait-msg）— 前は場面ごとに直に色・枠を書いていた。色は tone で CSS が決める
function plWait(el, tone, html) {
    if (!el) return;
    el.classList.remove('hidden');
    ['background', 'color', 'border', 'padding', 'marginTop'].forEach(k => { el.style[k] = ''; });
    el.dataset.tone = tone || '';
    el.innerHTML = html;
}
// 待合室のルールの絵札 — 解答権・配点・勝敗を3枚で（前は「今回の遊び方」の説明文 2026-12-22）
//   中身は司会者の端末が、司会の「？」と同じ所（rule_card.js tiles）から作って部屋の設定に入れる。ここでは書かない
function plRuleTiles() {
    const list = Object.values((roomConfig || {}).ruleTiles || {});
    return list.length ? `<div class="pl-tiles">${list.map(t => `<div class="pl-tile"><i>${PL.ic(t.i, 26)}</i><b>${String(t.t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</b></div>`).join('')}</div>` : '';
}
// 自分の答えを小さな札で（択一は選んだキーが光って残るので出さない）
function plMine(el, a) {
    if (!el) return;
    const keys = !!currentQuestion && currentQuestion.type === 'choice' && !!document.querySelector('#player-input-container .answer-btn.btn-selected');
    if (keys || a === null || a === undefined || a === '') { el.classList.add('hidden'); return; }
    // 並べ替え・順位予想の一覧は、人の印を付けない（3行目の横に出て、何の印か分からなかった 2026-12-25 朝）
    //   数字予想の送った数も、人の印は付けない（1つだけの答えの横に出て、何の印か分からなかった 2026-12-26 朝）
    const REm = window.App && window.App.RuleEngine;
    const plain = !!currentQuestion && (currentQuestion.type === 'sort' || !!(REm && REm.isNear && REm.isNear(roomConfig, currentQuestion)));
    plWait(el, 'mine', PL.chip(describeMyAnswer(a), plain ? '' : 'mine'));
}
// 正解した時の表示 — 〇・1語・入った点（早押し×手書きで「正解した人は抜けて続ける」時は、残りの人数も）
// 早押しボタンの見え方 — ready 押せる ／ lit 押した（金に光る・押した順の数字）／ off 押せない（鍵や砂時計の印）
function setPad(btn, state, label) {
    if (!btn) return;
    btn.style.background = '';
    btn.classList.toggle('pl-lit', state === 'lit');
    btn.classList.toggle('pad-off', state === 'off');
    btn.classList.toggle('pad-queue', state === 'queue'); // ほかの人が解答中でも押して並べる時は、控えめな色
    btn.setAttribute('aria-label', '早押しボタン');
    btn.innerHTML = label ? `<span class="pad-label${/^\d+$/.test(String(label)) ? ' is-num' : ''}">${label}</span>` : '';
}
// 択一の答え — 記号を選択肢と同じ色の小さな四角で（〇✕・記号を付けない設定は文字だけ）
function plChoiceText(q, i) {
    const idx = parseInt(i);
    const txt = (q.c || [])[idx];
    if (txt === undefined) return String(i);
    // 〇✕は記号を大きく（前は結果の行で小さな字の〇✕だった 2026-12-25 朝）
    if (q.ox) return `<span class="pl-ox-sym">${txt}</span>`;
    if (App.NoChoiceTag(q, roomConfig)) return `${txt}`;
    const isDob = q.mode === 'dobon' || q.mode === 'multi';
    return `<span class="pl-key-mini${isDob ? ' is-card' : ` k${idx % 6}`}">${App.ChoiceLabel(idx, App.PrefixOf(q))}</span>${txt}`;
}
function plIsDob() {
    const q = currentQuestion;
    return !!(q && (q.mode === 'dobon' || q.mode === 'multi' || roomConfig.mode === 'dobon'));
}
function winMessageHtml(p, st) {
    if (plIsDob()) return `<div class="pl-res">${PL.stamp('good')}${PL.verdict('セーフ', 'good')}${PL.gain(p)}</div>`;
    const word = p && p.winRank > 1 ? `${p.winRank}番目に正解` : (p && p.winRank === 1 && roomConfig.wbAfterCorrect === 'continue' && isWrittenBuzz() ? '1番目に正解' : '正解');
    let rest = '';
    if (isWrittenBuzz() && roomConfig.wbAfterCorrect === 'continue' && st && ['answering', 'question', 'reveal_q'].includes(st.step)) {
        const done = (st.wbWinners || []).length;
        const limit = parseInt(roomConfig.wbWinCount) || 0;
        rest = limit ? `あと${Math.max(0, limit - done)}人` : '';
    }
    return `<div class="pl-res">${PL.stamp('good')}${PL.verdict(word, 'good')}${PL.gain(p)}${rest ? `<span class="pl-chip">${PL.ic('users', 15)}${rest}</span>` : ''}</div>`;
}
// 複数正解「正解の数で競う」の問題か（決まりは rule_engine.js）
function plMost() { const RE = window.App && window.App.RuleEngine; return !!(RE && RE.mostOn(roomConfig, currentQuestion)); }
// 不正解の時（部分点は△と合った数）
function loseMessageHtml(p, again) {
    if (plIsDob()) return `<div class="pl-res">${PL.stamp('bomb')}${PL.verdict('ドボン', 'bad')}${PL.loss()}</div>`;
    const mode = roomConfig.mode;
    // 多答を順番・指名で答える時は、外れてもまた答えられる — それだけは札で伝える
    const multiTurn = !!(currentQuestion && /^(multi|ranking)/.test(currentQuestion.type || '') && ['turn', 'nominate'].includes(mode));
    const rest = mode === 'buzz' && roomConfig.buzzPenalty === 'rest' ? `次の${parseInt(roomConfig.buzzRestCount) || 1}問は休み`
        : multiTurn && mode === 'nominate' && !window.App.RuleEngine.keepOn(roomConfig, currentQuestion) ? '次の指名で再挑戦'
        // 判定の直後は解答権がまだ自分のままに見えるので、「もう一度あなたの番」は自分1人の時だけ（前は次の人の番なのに出ていた 2026-12-26 朝）
        : multiTurn ? ((localStatus && (localStatus.turnOrderNames || []).length === 1) ? 'もう一度あなたの番' : '次の番で再挑戦') : '';
    if (p && Number(p.partialHits) > 0) return `<div class="pl-res">${PL.stamp('part')}${PL.verdict(plMost() ? `${Number(p.partialHits)}個正解` : '部分点', 'part')}${PL.gain(p) || (plMost() ? PL.zero() : '')}</div>`;
    return `<div class="pl-res">${PL.stamp('bad')}${PL.verdict('不正解', 'bad')}${PL.loss()}${again ? `<span class="pl-chip">${PL.ic('refresh', 15)}もう一度</span>` : ''}${rest ? `<span class="pl-chip">${rest}</span>` : ''}</div>`;
}

// 早押し×手書きの進め方（ルール） — 押してから書く／押した順に並べて判定
function wbPushFirst() { return isWrittenBuzz() && roomConfig.wbTiming === 'push_first'; }
function wbQueue() { return isWrittenBuzz() && roomConfig.wbJudge === 'queue'; }

// 一斉（1回だけ答える）の時は、正解の発表の前に正誤を見せない
//   — 司会者が出題中に判定しても、解答者には「解答しました」とだけ出す
function resultHiddenUntilReveal(st) {
    if (!st || !['question', 'reveal_q', 'answering', 'closed'].includes(st.step)) return false;
    return roomConfig.mode === 'normal' && roomConfig.answerAttempts !== 'multiple';
}
// 競馬・順位予想の発表中 — モニターより先に手元に的中・ハズレと点を出さない
//   下から1つずつ: 全部開くまで。一度に: モニターの正解の動きが終わるまで（2026-12-29 持ち主 — 前は「一度に」だと手元が先に出た）
let _rpHold = { qi: null, until: 0 };
function rpRevealWait(st, q) {
    if (!st || st.step !== 'reveal_correct' || !q || q.type !== 'sort' || !q.rp || q.rp === 'rl' || (q.rp === 'hb' && !st.rpLen)) return false; // ヒット＆ブローも、1つずつ開けている間は手元に出さない
    if (st.rpLen) {
        if (Number(st.rpShown || 0) < st.rpLen) return true;
        // 競馬はモニターが1位を少し間をおいてめくるので、その分だけ手元も待つ（keiba_board.js — 2026-12-29 持ち主「1位の前に少し間」）
        const KB = window.App && window.App.KeibaBoard;
        if (!(KB && KB.applies(q))) return false;
        const key = `${st.qIndex}:last`;
        if (_rpHold.qi !== key) {
            _rpHold = { qi: key, until: Date.now() + KB.LAST_MS };
            clearTimeout(window._rpHoldTimer);
            window._rpHoldTimer = setTimeout(() => updateUI(), KB.LAST_MS + 30);
        }
        return Date.now() < _rpHold.until;
    }
    const RPK = window.App && window.App.RankPick, RV = window.App && window.App.Reveal;
    if (!RPK) return false;
    if (_rpHold.qi !== st.qIndex) {
        const n = RPK.revealLen(q, roomConfig), rest = RPK.restOrder(q, roomConfig).length;
        const gap = RV && RV.sortDelay ? RV.sortDelay(q, roomConfig) : 0.07;
        let end = gap > 0.5 ? 0.3 + (n - 1) * gap + 0.5 : 0.2 + (n - 1) * 0.07; // viewer.js の正解の行の動きと同じ秒
        if (rest) end = Math.max(end, 0.4 + n * 0.3 + 0.5);
        const tame = RV && RV.tameOn && RV.tameOn(q, roomConfig) ? (RV.TAME_MS || 0) : 0;
        _rpHold = { qi: st.qIndex, until: Date.now() + tame + Math.round(end * 1000) + 700 };
        clearTimeout(window._rpHoldTimer);
        window._rpHoldTimer = setTimeout(() => updateUI(), _rpHold.until - Date.now() + 30);
    }
    return Date.now() < _rpHold.until;
}
// 下から1つずつ開けている間に、もう当たらなくなった馬券（2026-12-29 持ち主「ハズレ確定」）
//   開いた順位と4位以下だけを見て、残りの順位にまだ出ていない候補をどう入れても当たらなければ確定
function rpDeadNow(st, q, p) {
    const RPK = window.App && window.App.RankPick;
    if (!RPK || !st || !st.rpLen || !q || !q.rp || q.rp === 'hb' || q.rp === 'rl' || !p) return false;
    const a = p.lastAnswer;
    if (a === null || a === undefined || a === '') return false;
    const c = RPK.correctStr(q), top = RPK.revealLen(q, roomConfig), shown = Number(st.rpShown || 0);
    const restStep = st.rpRest ? 1 : 0, topShown = Math.max(0, shown - restStep);
    const arr = c.slice(0, top).split(''), holes = [], out = new Set(restStep && shown >= 1 ? c.slice(top).split('') : []);
    arr.forEach((ch, i) => { if (i >= top - topShown) out.add(ch); else holes.push(i); });
    const free = (q.c || []).map((_, i) => String.fromCharCode(65 + i)).filter(ch => !out.has(ch));
    const used = new Set();
    const fill = (k) => {
        if (k === holes.length) return RPK.isCorrect(Object.assign({}, q, { correct: arr.join('') + c.slice(top) }), a, p.rpBet);
        for (const ch of free) {
            if (used.has(ch)) continue;
            used.add(ch); arr[holes[k]] = ch;
            const ok = fill(k + 1);
            used.delete(ch);
            if (ok) return true;
        }
        return false;
    };
    return !fill(0);
}
function playResultSeOnce(p) {
    if (!p || !p.lastResult || p.lastResult === _lastPlayedResult) { if (p && !p.lastResult) _lastPlayedResult = null; return; }
    // 会場ではモニターが鳴らすので、スマホは上げた音の時だけ。スマホだけの時は最初からある音も
    if (p.lastResult === 'win' || p.lastResult === 'lose') playerScene(p.lastResult === 'win' ? 'seCorrect' : 'seWrong', { fileOnly: !isPhoneOnly() });
    _lastPlayedResult = p.lastResult;
}

let isReanswering = false;
let localOptimisticResult = null;
// カードでセーフを引いた時刻 — 次の人の番に移っても、少しの間は本人に大きな「セーフ +点」を見せる（2026-12-25 朝: 上の小さな札だけで分からなかった）
let _dobSafeAt = 0;
function plDobSafeHold() { return !!_dobSafeAt && Date.now() - _dobSafeAt < 2500; }

let localStatus = { step: 'standby' };
let localPlayerData = { isAlive: true, lastResult: null };
let _lastLoseDelta = 0;
let _lastWinDelta = 0; // 正解で増えた点（lastGain を書かない判定でも「+1点」を出す 2026-12-22）
let _lastPlayedResult = null; // 正解/不正解 SE — only fire on an actual transition
// この問題の中での判定の記録（多答・ランキング・連想を順番・指名で答えると、番が回るたびに
//   lastResult が消える — 正解の発表で「正解 +1点」が2つ重なったり、外れた人に✕が出なかった 2026-12-22 夜）
let _qRec = { qi: null, start: 0, win: 0, lose: 0 };
function plQRecReset(qi) { _qRec = { qi, start: Number(localPlayerData && localPlayerData.periodScore) || 0, win: 0, lose: 0 }; }
function plNoteQResult(val, prevP) {
    const qi = localStatus && localStatus.qIndex;
    if (_qRec.qi !== qi) plQRecReset(qi);
    if (val.lastResult && val.lastResult !== prevP.lastResult) _qRec[val.lastResult === 'win' ? 'win' : 'lose']++;
}
// 次の問題に移った時、司会者が前の問題の判定を消すより先に問題が届くことがある（スライドショーの自動の進行など）。
//   その間は前の問題の〇✕・答えを出さない（前は次の問題の時間に前の正解「東京 ✓」が残った 2026-12-23 朝）
let _staleQi = null;
function plFresh(p, st) {
    if (_staleQi === null || !st || _staleQi !== st.qIndex || !p) return p;
    return Object.assign({}, p, { lastResult: null, lastAnswer: null, pendingResult: null, lastGain: null, partialHits: null });
}
function plIsMultiQ() { return !!(currentQuestion && /^(multi|ranking|assoc)/.test(currentQuestion.type || '')); }
// 多答などは、この問題の中の判定をまとめた結果（1回でも〇なら〇、点はこの問題で増えた分）
function plQOutcome(p) {
    if (!p || !plIsMultiQ() || _qRec.qi !== (localStatus && localStatus.qIndex)) return p;
    const res = p.lastResult || (_qRec.win ? 'win' : _qRec.lose ? 'lose' : null);
    if (!res) return p;
    const got = (Number(p.periodScore) || 0) - _qRec.start;
    const out = Object.assign({}, p, { lastResult: res });
    if (res === 'win' && got > (Number(p.lastGain) || 0)) out.lastGain = got;
    return out;
}

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('join-room-btn');
    if (btn) btn.onclick = joinRoom;

    document.getElementById('room-code-input')?.addEventListener('keyup', (e) => {
        if (e.key === 'Enter') joinRoom();
    });
    document.getElementById('player-name-input')?.addEventListener('keyup', (e) => {
        if (e.key === 'Enter') joinRoom();
    });

    // Auto-fill room code from URL ?room=CODE
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');
    const autoNameParam = urlParams.get('autoName');

    if (roomParam) {
        const input = document.getElementById('room-code-input');
        if (input) {
            input.value = roomParam.trim().toUpperCase();
        }

        if (autoNameParam) {
            const nameInput = document.getElementById('player-name-input');
            if (nameInput) {
                nameInput.value = autoNameParam.trim();
                // Auto-join with retry: wait up to 10s for the room to be created
                let retries = 0;
                const tryJoin = () => {
                    const code = document.getElementById('room-code-input').value.trim().toUpperCase();
                    if (!code) return;
                    window.db.ref(`rooms/${code}`).once('value', snap => {
                        if (snap.exists()) {
                            joinRoom();
                        } else if (retries < 10) {
                            retries++;
                            setTimeout(tryJoin, 1000);
                        } else {
                            joinRoom(); // Final attempt — will show error if still not found
                        }
                    });
                };
                setTimeout(tryJoin, 500);
            }
        }
    }

    const buzzBtn = document.getElementById('player-buzz-btn');
    if (buzzBtn) {
        // 指が触れた瞬間に押したことにする（離すのを待たない）— click は指以外（キーボードなど）用
        let lastDown = 0;
        buzzBtn.addEventListener('pointerdown', (e) => {
            if (buzzBtn.disabled) return;
            lastDown = Date.now();
            e.preventDefault();
            buzzRipple(buzzBtn, e.clientX, e.clientY);
            doBuzz();
        });
        buzzBtn.addEventListener('click', () => { if (Date.now() - lastDown < 800) return; doBuzz(); });
        function doBuzz() {
            if (!myRoomId || !myPlayerId) return;
            let sendNow = null;
            if (isWrittenBuzz() && !wbPushFirst()) {
                if (!_currentPad || !_currentPad.hasDrawn()) {
                    const RE0 = window.App && window.App.RuleEngine;
                    playerNotice(RE0 && RE0.wikiOn(roomConfig, currentQuestion) ? '先に答えを選んでから PUSH!' : '先に答えを書いてから PUSH!');
                    return;
                }
                // 押した順に並べる時は、押すと同時に答えも送る（解答権を待たない）
                if (wbQueue()) sendNow = _currentPad.getDataUrl();
                else _pendingBuzzAnswer = _currentPad.getDataUrl();
            }
            playerScene('seButton');
            // 押した瞬間の時刻を、サーバーの時計に合わせて記録する。
            // buzzTime（サーバー到着時刻）だけだと通信の速い人が有利になるので、
            // ホストは buzzPressAt を優先して判定する（host_studio.js checkBuzz）。
            const pressAt = Date.now() + _serverTimeOffset;
            // 判定を待たずに、押した本人の端末はすぐ反応させる
            buzzPressedFeedback(buzzBtn);
            buzzBtn.disabled = true;
            setPad(buzzBtn, 'lit', '');
            window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}`).update({
                buzzTime: firebase.database.ServerValue.TIMESTAMP,
                buzzPressAt: pressAt
            });
            if (sendNow) submitAnswer(myRoomId, myPlayerId, sendNow);
        }
    }

    // PC: キーで押せる — 早押しはスペース、択一・カードは 1〜9 か A〜I（2026-12-28 持ち主）。書く欄の中では何もしない
    document.addEventListener('keydown', (e) => {
        if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        const view = document.getElementById('player-game-view');
        if (!view || view.classList.contains('hidden')) return;
        const shown = (el) => el && !el.disabled && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
        if (e.code === 'Space') {
            const b = [document.getElementById('player-buzz-btn'), view.querySelector('.fl-grab .fl-go')].find(shown); // 流れる4択の早い者勝ちも
            if (b) { e.preventDefault(); b.click(); }
            return;
        }
        let n = -1;
        if (/^[1-9]$/.test(e.key)) n = Number(e.key) - 1;
        else if (/^[a-i]$/i.test(e.key)) n = e.key.toLowerCase().charCodeAt(0) - 97;
        if (n < 0) return;
        const list = [...view.querySelectorAll('.player-choice-list .answer-btn')].filter(shown);
        if (list[n]) { e.preventDefault(); list[n].click(); }
    });
});

// 横向き固定（Android の Chrome などは全画面中なら固定できる）。
// iPhone は固定できないので、縦向きの間は案内を出す（style_player.css
// の #player-rotate-overlay）。
function requestLandscape() {
    try {
        // お試し・テストプレイの枠（iframe）の中では全画面にしない（枠いっぱいに広がってしまう）
        if (window.self !== window.top) return;
        const el = document.documentElement;
        const fs = el.requestFullscreen ? el.requestFullscreen() : null;
        // 縦でも横でも使える画面にしたので、向きは固定しない（全画面だけ）
        if (fs && fs.catch) fs.catch(() => {});
    } catch (e) { /* noop */ }
}

document.addEventListener('DOMContentLoaded', () => {
    // 前回の名前を入れておく／参加中のクイズがあれば戻れるようにする
    const nameInput = document.getElementById('player-name-input');
    if (nameInput && !nameInput.value) nameInput.value = PlayerSession.lastName();
    // 前回の名前は、欄を押すと全部選んだ状態にする — そのまま打てば置き換わる
    //   （前は後ろに足されて「ボブA」のようになっていた）
    if (nameInput) {
        nameInput.setAttribute('autocomplete', 'off');
        nameInput.addEventListener('focus', () => { if (nameInput.value) setTimeout(() => nameInput.select(), 0); });
    }
    setTimeout(offerResume, 600);
});

function showPlayerView(viewId) {
    document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));
    const target = document.getElementById(viewId);
    if (target) target.classList.remove('hidden');
}

function joinRoom() {
    window.App.Sfx.unlock(); // 参加ボタンのタップ中に音を解禁しておく（iPhone 対策）
    const codeInput = document.getElementById('room-code-input');
    const nameInput = document.getElementById('player-name-input');

    const code = codeInput.value.trim().toUpperCase();
    const name = nameInput.value.trim();

    if (!code || !name) {
        playerNotice("部屋コードとニックネームを入力してください", 'error');
        return;
    }

    // ログイン後は横向きで遊ぶ — 全画面＋横向き固定はタップ操作の中で
    // しか要求できないので、参加ボタンを押したこの時点で要求しておく。
    requestLandscape();

    const btn = document.getElementById('join-room-btn');
    // 参加の途中・参加したあとは、もう一度は入らない（お試しで自動の参加と「参加する」が重なり、同じ名前が2人入っていた 2026-12-19）
    if (joinRoom._busy || myPlayerId) return;
    joinRoom._busy = true;
    btn.disabled = true;
    btn.textContent = "接続中...";

    window.db.ref(`rooms/${code}`).once('value', async snap => {
        const reset = () => { btn.disabled = false; joinRoom._busy = false; btn.textContent = "参加する"; };
        if (!snap.exists()) {
            playerNotice("その部屋コードは見つかりませんでした", 'error');
            btn.disabled = false; joinRoom._busy = false;
            btn.textContent = "参加する";
            return;
        }

        const val = snap.val();
        const currentPlayers = val.players || {};
        const count = Object.keys(currentPlayers).filter(k => !window.App.Rejoin.isReq(k)).length;

        // この端末で同じ部屋に参加したことがあれば、同じ参加者として戻る
        //   （ページを開き直して「参加する」を押すと、別の人が増えていた）
        const sess = PlayerSession.read();
        if (sess && sess.room === code && window.App.Rejoin.owns(currentPlayers[sess.id]) && (currentPlayers[sess.id].name === name || PlayerSession.sameTab(sess.id))) {
            const done = () => enterGame(code, sess.id, name);
            if (currentPlayers[sess.id].name !== name) {
                window.db.ref(`rooms/${code}/players/${sess.id}`).update({ name }).then(done, done);
            } else done();
            return;
        }

        // リハーサルの解答者（テスト1・テスト2…）は、同じ名前で同じ端末の人がもういれば、その人として戻る
        //   （司会者の画面を開き直すと同じ部屋のまま入り直し、テスト1・テスト2が2人ずつに増えていた 2026-12-28 持ち主）
        if (PlayerSession.isTest(code)) {
            const uid0 = window.App.Auth && window.App.Auth.uid ? window.App.Auth.uid() : null;
            const same = Object.entries(currentPlayers).find(([, p]) => p && p.name === name && (!p.uid || p.uid === uid0));
            if (same) { enterGame(code, same[0], name); return; }
        }

        // 同じ名前の人がもういる・抜けた後なら、その人として戻る（得点・順番はそのまま）
        //   同じ端末ならそのまま、別のブラウザや端末からなら本人かを1回だけ聞く
        else if (!window.__qcAutoHost) {
            const same = window.App.Rejoin.find(val, name);
            if (same) {
                const own = same.mine || !!(sess && sess.room === code && sess.id === same.pid);
                const pick = own ? 'back' : await window.App.Dialog.choose('', [
                    { label: '続きから入る', value: 'back', kind: 'plain' },
                    { label: '別の人として参加', value: 'new', kind: 'plain' },
                    { value: null, kind: 'cancel' },
                ], { title: `「${same.p.name}」さんは参加済み` });
                if (pick !== 'new') {
                    if (!pick || !await comeBack(code, same.pid, same.p.name)) reset();
                    return;
                }
            }
        }

        if (count >= 8) {
            playerNotice("この部屋は満員です（定員8名）", 'error');
            btn.disabled = false; joinRoom._busy = false;
            btn.textContent = "参加する";
            return;
        }

        const playersRef = window.db.ref(`rooms/${code}/players`);
        const newPlayerRef = playersRef.push();

        // 本人の番号 — データベースの決まりで、自分の欄（答え・早押し）だけ書ける
        const myUid = window.App.Auth && window.App.Auth.uid ? window.App.Auth.uid() : null;
        newPlayerRef.set({
            ...(myUid ? { uid: myUid } : {}),
            name: name,
            isAlive: true,
            periodScore: 0,
            periodTime: 0,
            lastResult: null,
            buzzTime: null
        }).then(() => {
            enterGame(code, newPlayerRef.key, name);
        }).catch(e => {
            playerNotice("参加できませんでした。通信状態を確かめて、もう一度お試しください", 'error');
            btn.disabled = false; joinRoom._busy = false;
            btn.textContent = "参加する";
        });
    });
}

// 待機画面（対戦相手が揃うまで）に、入室した人の名前を並べる。参加者の
// データ（手書きの解答画像など）を問題中まで受け続けると重いので、待機
// 画面を出している間だけ購読する（updateUI の standby 分岐から呼ぶ）。
let _lobbyRosterRef = null;
let _lobbyRosterCb = null;
let _lobbyRoster = [];
function watchLobbyRoster(on) {
    if (on && !_lobbyRosterRef && myRoomId) {
        _lobbyRosterRef = window.db.ref(`rooms/${myRoomId}/players`);
        // 外す時は自分の受け取り口だけを外す（off() だけだと、同じ端末で動く司会者の受け取り口まで外れる — 司会者なしで遊ぶ時）
        _lobbyRosterCb = _lobbyRosterRef.on('value', snap => {
            const val = snap.val() || {};
            _lobbyRoster = Object.keys(val).filter(id => !(val[id] && val[id].sit)).map(id => ({ id, name: (val[id] && val[id].name) || '---' })); // サドンデスの間は、出る人だけ（モニターの予告と同じ 2027-01-02 持ち主「なおして」）
            renderLobbyRoster();
        });
    } else if (!on && _lobbyRosterRef) {
        _lobbyRosterRef.off('value', _lobbyRosterCb);
        _lobbyRosterRef = null;
    }
}
function renderLobbyRoster() {
    const el = document.getElementById('player-lobby-roster');
    if (!el) return;
    const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // 入った人は丸い顔の印（頭の1文字）と名前。自分は金の輪（前は白い名前の札 2026-12-22）
    el.innerHTML = _lobbyRoster.length ? `<div class="pl-roster">${_lobbyRoster.map(p => `<div class="pl-face${p.id === myPlayerId ? ' is-me' : ''}"><i>${esc(String(p.name || '').slice(0, 1))}</i><span>${esc(p.name)}</span></div>`).join('')}</div>` : '';
}

// 司会者が点の札で入れた点（host_console.js givePts → players/…/ptsGift）— 金の「+15点」を少しの間だけ
//   入り直した時に前の分が残っていても出さない。得点を見せない設定（解答者の画面「なし」）では出さない
let _giftSeenAt = null;
function plShowGift(g) {
    if (!g || !g.at || !Number(g.d)) return;
    const at = Number(g.at);
    const first = _giftSeenAt === null;
    if (!first && at <= _giftSeenAt) return;
    _giftSeenAt = at;
    if (first && Date.now() - at > 5000) return;
    if (!plScoreOn()) return;
    const d = Number(g.d);
    let el = document.getElementById('pl-gift');
    if (!el) { el = document.createElement('div'); el.id = 'pl-gift'; document.body.appendChild(el); }
    el.className = 'pl-gain' + (d < 0 ? ' is-minus' : '');
    el.innerHTML = `<b>${d > 0 ? '+' : '−'}${Math.abs(d)}</b><span>点</span>`;
    clearTimeout(plShowGift._t);
    window.App.Sheet.bar(el, true);
    plShowGift._t = setTimeout(() => window.App.Sheet.bar(el, false, { remove: true }), 2400);
}

function startPlayerListener(roomId, playerId) {
    const statusRef = window.db.ref(`rooms/${roomId}/status`);
    const myRef = window.db.ref(`rooms/${roomId}/players/${playerId}`);
    const configRef = window.db.ref(`rooms/${roomId}/config`);

    myRef.on('value', snap => {
        const val = snap.val();
        if (!val) return;
        // 同じ人が別の端末で入り直した — この端末からはもう答えられない
        if (myPlayerId === playerId && !window.App.Rejoin.owns(val) && val.name) { showRoomEnded(true); return; }

        if (localOptimisticResult && !val.lastResult) {
            // Anti-flicker: Keep optimistic result if answer is preserved
            //   1枚目のカード（番号0）も答え — 前は 0 を「答えなし」と見て、引いた直後の数秒「解答済み」だけの空の画面になった（2026-12-25 朝）
            if (val.lastAnswer !== null && val.lastAnswer !== undefined && val.lastAnswer !== '') { val.lastResult = localOptimisticResult; val._optimistic = true; }
            else localOptimisticResult = null; // Reset occurred
        } else if (val.lastResult) {
            localOptimisticResult = null; // Server confirmed
        }

        // 正解/不正解の音 — only on the moment lastResult actually changes
        // into win/lose, not on every unrelated field update to this node.
        // 一斉の時は、司会者が出題中に判定しても、正解の発表までは鳴らさない（ネタばらしになる）
        if (resultHiddenUntilReveal(localStatus)) {
            if (!val.lastResult) _lastPlayedResult = null;
        } else {
            playResultSeOnce(val);
        }

        // 不正解で減った点（「不正解 −1点」と出す）— 判定と点は同じ更新で届くので、その時の差を覚えておく
        const prevP = localPlayerData || {};
        // カードは引いた瞬間に手元で先に〇✕を出す（_optimistic）— 減った点・増えた点は、司会者の判定が届いた時に数える
        //   （前は手元の判定が先に「ドボン」にしていて、届いた時には差を数えず「−1点」が出なかった 2026-12-25 朝）
        const prevFirm = prevP._optimistic ? Object.assign({}, prevP, { lastResult: null }) : prevP;
        if (val._optimistic) { /* 判定が届くまで点の差は数えない */ }
        else if (val.lastResult === 'lose' && prevFirm.lastResult !== 'lose') {
            const d = (Number(val.periodScore) || 0) - (Number(prevP.periodScore) || 0);
            _lastLoseDelta = d < 0 ? d : 0;
        } else if (!val.lastResult) _lastLoseDelta = 0;
        if (val._optimistic) { /* 同上 */ }
        else if (val.lastResult === 'win') {
            const d = (Number(val.periodScore) || 0) - (Number(prevP.periodScore) || 0);
            if (prevFirm.lastResult !== 'win') { _lastWinDelta = d > 0 ? d : 0; if (plIsDob()) _dobSafeAt = Date.now(); }
            else if (d > 0) _lastWinDelta += d;
        } else if (!val.lastResult) _lastWinDelta = 0;
        plShowGift(val.ptsGift); // 司会者が点の札で入れた点
        plNoteQResult(val, prevP);
        // 司会者が判定を消した・新しい判定や答えが届いた → 前の問題の名残ではない
        if (_staleQi !== null && (!val.lastResult && (val.lastAnswer === null || val.lastAnswer === undefined || val.lastAnswer === '')
            || val.lastResult !== prevP.lastResult || val.lastAnswer !== prevP.lastAnswer)) _staleQi = null;
        localPlayerData = val;
        updateUI();
    });

    configRef.on('value', snap => {
        const prevMediaVer = roomConfig.mediaVer;
        roomConfig = snap.val() || { mode: 'normal' };
        if (roomConfig.mediaVer && roomConfig.mediaVer !== prevMediaVer) preloadPlayerSounds(roomId);
    });

    statusRef.on('value', snap => {
        const st = snap.val();
        if (!st) return;
        // 司会者がクイズを終えた — ここに閉じ込められないよう、終わりの画面と入口へ戻るボタン
        if (st.step === 'host_ended') { showRoomEnded(); return; }

        // --- Production: Detect step change for animation ---
        if (localStatus.step !== st.step) {
            triggerStepAnimation(st.step);
        }

        // --- Production: Global Buzz Detection ---
        if (st.currentAnswerer && st.currentAnswerer !== localStatus.currentAnswerer) {
            showGlobalBuzzNotification(st.currentAnswerer);
        }
        // スマホだけの時は、モニターの代わりに各自のスマホから音（早押し・最終結果）
        if ((st.playMode === 'phone' || st.playerMonitor) && window.App && window.App.Sfx) {
            if (roomConfig.mode === 'buzz' && st.currentAnswerer && st.currentAnswerer !== localStatus.currentAnswerer) playerScene('seBuzz');
            playFinalSfx(st, localStatus);
        }

        if (st.step === 'standby') { _qRec.qi = null; _resWait.had = null; } // 判定の控えは問題の番号だけで持つので、次のセットの同じ番号に持ち越さない（前のセットの判定が残り、正解の発表で入力の欄やまっ暗な画面が出た 2026-12-29 朝）
        // セットを切り替えている間は、取り置いた問題を捨てる（番号が同じでも中身は前のセット。前は次のセットの1問目で前の「口頭で答える」が1〜2秒出た 2026-12-29 朝）
        if (st.switching) { Object.keys(_qCache).forEach(k => { if (k.indexOf(`${roomId}|`) === 0) delete _qCache[k]; }); _qGen++; _plDrawn = null; }
        if (st.qIndex !== _qRec.qi && ['reveal_q_num', 'reveal_q', 'question', 'answering'].includes(st.step)) {
            const lp = localPlayerData || {};
            _staleQi = (lp.lastResult || (lp.lastAnswer !== null && lp.lastAnswer !== undefined && lp.lastAnswer !== '')) ? st.qIndex : null;
            // 前の問題の結果（〇と正解の札）は、次の問題が届くのを待たずに片付ける（届くまでの1〜2秒、前の正解が残っていた）
            //   答えなかった人の前の問題の選択肢も同じ（第2問に変わった直後、前の4択が押せる形で残っていた 2026-12-26 朝）
            const box = document.getElementById('player-input-container');
            if (box) box.innerHTML = '';
            _plDrawn = null;
            localStatus = st; plQRecReset(st.qIndex);
        }
        localStatus = st;
        syncPlayerMonitor(roomId, !!st.playerMonitor);

        // 問題は先に取っておく（第◯問の表示の間や、前の問題のうちに次の問題を）— 出た瞬間にすぐ描く
        //   （前は問題が出てから取りに行き、届くまでの1〜2秒、解答者の画面がまっ暗だった 2026-12-28 持ち主）
        if (typeof st.qIndex === 'number' && !st.switching) { plQPrefetch(roomId, st.qIndex); plQPrefetch(roomId, st.qIndex + 1); }
        // パネルの盤でも、早押しボタンはセットの色に（前は盤の間だけ色が届かず、どのテーマでも赤だった 2026-12-31 持ち主）
        if (st.step === 'panelboard' && typeof st.qIndex === 'number' && !st.switching && _plColorOf !== `${roomId}|${st.qIndex}`) {
            const k = _plColorOf = `${roomId}|${st.qIndex}`;
            plQGet(roomId, st.qIndex, q => { if (q && _plColorOf === k) plSetColors(q); });
        }
        if (['answering', 'question', 'answer', 'reveal_q', 'reveal_correct'].includes(st.step)) {
            plQGet(roomId, st.qIndex, q => {
                if (q) {
                    currentQuestion = q;
                    _plColorOf = `${roomId}|${st.qIndex}`;
                    plSetColors(q);
                    resolvePlayerSounds(q, roomId);
                    if (window.App && window.App.Sfx) window.App.Sfx.setFromDesign(q.design);
                    // 正解の発表では、同じ問題を描き直さない（前は発表の瞬間に入力の欄を描き直し、判定が届くまでの約1秒、
                    //   空の数字のキーや選び直しの形・まっ暗な画面が見えた 2026-12-29 朝）
                    const dk = `${roomId}|${st.qIndex}`, dj = JSON.stringify(q);
                    const keep = localStatus && localStatus.step === 'reveal_correct' && localStatus.qIndex === st.qIndex && _plDrawn && _plDrawn.k === dk && _plDrawn.j === dj;
                    if (!keep) { renderPlayerQuestion(q, roomId, playerId); _plDrawn = { k: dk, j: dj }; }
                    updateUI();
                }
            });
        }
        updateUI();
    });
}
// セットの色を解答者の画面に（早押しボタン・札・送信・スポットライト）
function plSetColors(q) {
    // テーマの主の色だけを解答端末にも（書体と地は端末の見やすさを優先して変えない）
    if (window.App && window.App.Themes) {
        // 見た目 › 解答者のスマホにも色を使う（オフなら書体だけ）
        const qd = (window.App.Themes.forQuestion ? window.App.Themes.forQuestion(q) : q).design || {};
        const pv = document.getElementById('player-game-view');
        const useColor = qd.playerTheme !== 'off';
        // 書体は借りない（スマホは番組の金の舞台のまま。2026-12-22 テーマの見直し）
        window.App.Themes.applyToElement(pv, useColor
            ? { accentColor: qd.accentColor || (window.App.Themes.faintColor(qd.qBorderColor) ? '' : qd.qBorderColor), mainBgColor: qd.mainBgColor, qTextColor: qd.qTextColor }
            : {});
        if (pv) pv.classList.toggle('pth', useColor && !!(qd.themeId || qd.accentColor));
        // セットの色（アクセント、無ければ問題枠の色）を、解答者の札・決定・PUSH・最終結果の色に（2026-12-19 持ち主の決定）
        const T = window.App.Themes;
        const setColor = T.stageColor(useColor ? (qd.accentColor || (T.faintColor(qd.qBorderColor) ? '' : qd.qBorderColor) || '') : ''); // 暗い色は見える明るさに（2026-12-31 持ち主）
        const ok = /^#[0-9a-f]{6}$/i.test(setColor);
        if (ok) { document.body.style.setProperty('--pl-accent', setColor); document.body.style.setProperty('--pl-on-accent', T.textOn(setColor)); if (pv) pv.style.setProperty('--grad-primary', setColor); }
        else { document.body.style.removeProperty('--pl-accent'); document.body.style.removeProperty('--pl-on-accent'); if (pv) pv.style.removeProperty('--grad-primary'); }
    }
}
let _plColorOf = null; // 色を当てた問題（部屋と番号）
// いま画面に描いてある問題（部屋と番号・中身）— 正解の発表で同じ問題を描き直さないため
let _plDrawn = null;

// 問題の取り置き（部屋ごと・問題の番号ごと）— plQGet は取ってあればすぐ返し、裏で取り直して変わっていればもう一度返す
const _qCache = {};
const _qWait = {};
let _qGen = 0; // セットを切り替えるたびに1つ上げる — 切り替えの前に取りに行った問題は、届いても取り置かない
function plQPrefetch(roomId, qi) {
    const k = `${roomId}|${qi}`;
    if (!window.db || !roomId || _qCache[k] || _qWait[k]) return;
    _qWait[k] = true;
    const gen = _qGen;
    window.db.ref(`rooms/${roomId}/questions/${qi}`).once('value', snap => { delete _qWait[k]; const q = snap.val(); if (q && gen === _qGen) _qCache[k] = { j: JSON.stringify(q) }; }, () => { delete _qWait[k]; });
}
function plQGet(roomId, qi, cb) {
    const k = `${roomId}|${qi}`;
    const had = _qCache[k];
    // 毎回新しい物を渡す（描く側が中身を書き換えても取り置きは変わらない）。
    //   返すのは呼んだ処理が終わってから（前と同じ順番 — 状態の更新で送る処理が先、描き直しが後。早押しの答えが送られなかった）
    if (had) setTimeout(() => cb(JSON.parse(had.j)), 0);
    const gen = _qGen;
    window.db.ref(`rooms/${roomId}/questions/${qi}`).once('value', snap => {
        if (gen !== _qGen) return; // 切り替えの前のセットの問題
        const q = snap.val();
        if (!q) { if (!had) cb(null); return; }
        const j = JSON.stringify(q);
        if (had && had.j === j) return;
        _qCache[k] = { j };
        cb(q);
    });
}

function triggerStepAnimation(step) {
    const main = document.getElementById('player-game-view');
    if (!main) return;

    // Quick flash or pop depending on step
    if (step === 'ready') main.classList.add('anim-pop-in');
    else if (step === 'question' || step === 'reveal_q') main.classList.add('anim-slide-up');

    setTimeout(() => {
        main.classList.remove('anim-pop-in', 'anim-slide-up');
    }, 1000);
}

function showGlobalBuzzNotification(answererId) {
    // 誰かが押した — 上の状態の帯（「◯◯さんが解答中」など）が知らせるので、真ん中の「BUZZ!!」の吹き出しは出さない
    //   （ヒントや問題の上に重なっていた）。上の帯を少し弾ませるだけ
    const bar = document.getElementById('player-status-bar');
    if (bar) {
        bar.classList.add('update');
        setTimeout(() => bar.classList.remove('update'), 300);
    }
}

// 全員同時の正解表示後、自分の解答時間と正解者中の順位を端末に出す
function updateSpeedBadge(st, p) {
    const view = document.getElementById('player-game-view');
    if (!view) return;
    let badge = document.getElementById('player-speed-badge');
    const show = roomConfig && roomConfig.mode === 'normal' &&
        ['reveal_correct', 'answer', 'reveal_player'].includes(st.step) &&
        p && p.lastElapsedMs !== undefined && p.lastElapsedMs !== null &&
        !(currentQuestion && currentQuestion.rp) && // 順位予想は速さを競わないので、解答時間は出さない（F4）
        // 秒は正解した人にだけ（外れた人・部分点の人に秒を出すと、下の結果の「不正解」「部分点」と重なっていた 2026-12-21 朝）
        // 並べ替え・数字予想は速さを競わないので出さない
        p.lastResult === 'win' && !(currentQuestion && currentQuestion.type === 'sort') &&
        !(window.App.RuleEngine && window.App.RuleEngine.grabOn(roomConfig, currentQuestion)) && // 早い者勝ちで取るのは1人だけ
        !(window.App.RuleEngine && window.App.RuleEngine.isNear && window.App.RuleEngine.isNear(roomConfig, currentQuestion));
    if (!show) { if (badge) badge.remove(); return; }
    if (!badge) {
        badge = document.createElement('div');
        badge.id = 'player-speed-badge';
    }
    // 結果の大きな印の下に置く（印・1語・点の下に、時計と順位の小さな札 — 2026-12-22）。結果が無い時は上の帯の下
    const judge = document.querySelector('#player-input-container .result-judge');
    if (judge) { if (badge.parentNode !== judge) judge.appendChild(badge); }
    else {
        const anchor = document.getElementById('player-state-banner') || document.getElementById('player-status-bar');
        if (anchor && anchor.parentNode === view) { if (anchor.nextSibling !== badge) view.insertBefore(badge, anchor.nextSibling); }
        else if (badge.parentNode !== view) view.appendChild(badge);
    }
    const sec = (p.lastElapsedMs / 1000).toFixed(2);
    badge.className = 'win';
    badge.innerHTML = `<span class="pl-chip">${PL.ic('watch', 15)}<b>${sec}</b>秒</span>${p.lastCorrectRank ? `<span class="pl-chip is-gold">${PL.ic('trophy', 15)}${p.lastCorrectRank}位</span>` : ''}`;
}

// 自分が答える番の持ち時間（あと◯秒）。置く所は1つ: 問題の時計の帯があれば帯の中、パネルの「あなたの番」が出ていればその中、どちらも無ければ右上
//   （右上に重ねると、帯の秒数が透け、パネルでは盤に乗って読みにくかった）
function renderAnswerClock(st) {
    if (!(window.App && window.App.TimerView)) return;
    const on = ['question', 'answering', 'reveal_q'].includes(st.step) || (st.pb && !st.pb.finished); // パネルは段が進まないので、盤が動いている間（前は番の人のスマホに秒が出なかった）
    const pbox = document.querySelector('#player-panelboard:not(.hidden)'), turn = pbox && pbox.querySelector('.pbp-status.mine');
    const at = on && (!pbox || turn || pbox.querySelector('.pbp-buzz.pl-lit')) && st.answerTimer && st.answerTimer.pid === myPlayerId ? st.answerTimer : null; // パネルで番が終わったら、残りの秒も消す
    const tdisp = document.getElementById('answer-timer-disp');
    const band = at && tdisp && tdisp.classList.contains('pl-clock-wrap') && !tdisp.classList.contains('hidden') ? tdisp : null;
    const home = band || turn || document.getElementById('player-game-view');
    document.querySelectorAll('#player-game-view .tv-answer-chip').forEach(c => { if (c.parentElement !== home) { if (c._iv) clearInterval(c._iv); c.remove(); } });
    window.App.TimerView.answerChip(home, at, at && at.personal ? '持ち時間' : 'あと', () => Date.now() + _serverTimeOffset);
}

function updateUI() {
    const st = localStatus;
    // カードのセーフを大きく見せる間が終わったら、次の人の番の画面（カード・解答中の札）に描き直す
    clearTimeout(window._dobSafeTimer);
    if (plDobSafeHold()) window._dobSafeTimer = setTimeout(() => { _dobSafeAt = 0; updateUI(); }, Math.max(50, 2550 - (Date.now() - _dobSafeAt)));
    const p = plFresh(localPlayerData, st);
    document.getElementById('player-input-container')?.classList.remove('pl-hide', 'pl-hide-input');
    // カードでドボンを引いた時は、引いたカードの印を鍵ではなくドボンに（前は鍵の印で、何が起きたか分からなかった 2026-12-26 朝）
    document.querySelectorAll('#player-game-view .player-choice-list.pcl-cards').forEach(el => el.classList.toggle('pl-dob-hit', !!(p && p.lastResult === 'lose' && plIsDob())));
    document.getElementById('player-buzz-btn')?.classList.remove('pl-lit'); // 押した後の点いたまま（押した人だけ付け直す）
    clearInterval(window._wbCountdown); // 書く持ち時間の表示は、必要な時だけ下で付け直す
    // 外れた選択肢・引いた札を、出ているボタンにもすぐ反映（ボタンは問題ごとに1回だけ作るため 2026-12-20 F8）
    if (st && Array.isArray(st.takenChoices) && currentQuestion && currentQuestion.type === 'choice') {
        const tk = st.takenChoices.map(Number);
        const isDob = currentQuestion.mode === 'dobon' || currentQuestion.mode === 'multi';
        if (isDob || ['turn', 'buzz', 'nominate'].includes((roomConfig || {}).mode)) {
            document.querySelectorAll('#player-game-view .answer-btn[data-ans]').forEach(b => {
                if (tk.includes(Number(b.dataset.ans)) && !b.disabled) { b.classList.add('btn-disabled-choice'); b.disabled = true; }
            });
        }
    }
    updateSpeedBadge(st, p);
    // 入室者の名前の購読は待機画面の間だけ
    if (st.step !== 'standby' && st.step !== 'reveal_q_num') watchLobbyRoster(false);

    const badge = document.getElementById('alive-badge');
    // 勝ち抜けた問題の正解発表までは、本人にも知らせない（前は順番で正解した瞬間に「勝ち抜け1位」が出た 2026-12-20 F8）
    const clearHold = !!p.cleared && p.clearedQ !== undefined && Number(p.clearedQ) === Number(st.qIndex)
        && ['reveal_q', 'answering', 'closed', 'judging'].includes(st.step);
    if (p.cleared && !clearHold) {
        // 勝ち抜け — 以降の問題には答えない
        if (badge) { badge.textContent = `${p.clearedRank || ''}位 勝ち抜け`; badge.style.background = "#fbbf24"; badge.style.color = "#1f2937"; }
        const ov = document.getElementById('player-dead-overlay');
        ov.classList.remove('hidden');
        ov.classList.add('overlay-cleared');
        // 金のメダルに順位（前は全面オレンジに「2番目に勝ち抜けました。最後まで見守ってください」— 2026-12-22）
        ov.querySelector('.dead-title').innerHTML = `<span class="pl-kicker">勝ち抜け</span>${p.clearedRank ? PL.medal(p.clearedRank) : `<span class="pl-trophy">${PL.ic('trophy', 96)}</span>`}`;
        const body = ov.querySelector('p');
        if (body) body.textContent = '';
    } else if (p.isAlive || clearHold) {
        if (badge) { badge.textContent = "ENTRY"; badge.style.background = "#00bfff"; badge.style.color = "#000"; }
        document.getElementById('player-dead-overlay').classList.add('hidden');
    } else {
        const dqOut = roomConfig.gameType === 'winthrough';
        if (badge) { badge.textContent = dqOut ? "失格" : "脱落"; badge.style.background = "#555"; badge.style.color = "#aaa"; }
        const ov = document.getElementById('player-dead-overlay');
        ov.classList.remove('hidden');
        ov.querySelector('.dead-title').innerHTML = `${PL.stamp('bad')}<span class="pl-kicker">${dqOut ? '失格' : '脱落'}</span>`;
        const body = ov.querySelector('p');
        if (body) body.textContent = '';
    }

    // 脱落・勝ち抜けのあとは「見学中」— 大きな知らせを少し見せたら、下の細い帯にして問題・正解・順位を見られるように
    {
        const ov = document.getElementById('player-dead-overlay');
        const out = (!!p.cleared && !clearHold) || p.isAlive === false;
        document.getElementById('player-game-view')?.classList.toggle('pl-out', out); // 下の「観戦中」の帯の分だけ空ける
        if (out) {
            if (!window._plOutAt) window._plOutAt = Date.now();
            const watch = Date.now() - window._plOutAt > 2500;
            if (!watch && !window._plOutTimer) window._plOutTimer = setTimeout(() => { window._plOutTimer = null; updateUI(); }, 2600);
            if (ov) {
                ov.classList.toggle('pl-watch', watch);
                if (st.step === 'final_ranking') ov.classList.add('hidden'); // 最終結果では帯を出さない（順位の欄に「脱落」と出る）
                let w = ov.querySelector('.dead-watch');
                if (!w) { w = document.createElement('span'); w.className = 'dead-watch'; ov.appendChild(w); }
                w.textContent = '観戦中';
            }
        } else {
            window._plOutAt = null;
            if (ov) ov.classList.remove('pl-watch');
        }
    }

    if (!p.cleared) {
        const ov = document.getElementById('player-dead-overlay');
        if (ov && ov.classList.contains('overlay-cleared')) {
            ov.classList.remove('overlay-cleared');
            ov.querySelector('.dead-title').innerHTML = `${PL.stamp('bad')}<span class="pl-kicker">脱落</span>`;
            const body = ov.querySelector('p');
            if (body) body.textContent = '';
        }
    }
    renderAnswerClock(st);

    // 点の欄はいつも renderScoreHeader で書く（サバイバルは点の欄を「あと◯回ミスで脱落」に置き換えていて、
    // ここで点の欄に書こうとしてエラーで止まり、解答者のスマホが「始まるまで」から進まなかった）
    renderScoreHeader(p);

    const turnHeaderBadge = document.getElementById('current-turn-header-disp');
    if (turnHeaderBadge) {
        if (st.currentAnswerer && (st.step === 'reveal_q' || st.step === 'question' || st.step === 'answering')) {
            turnHeaderBadge.classList.remove('hidden');
            const isMe = (st.currentAnswerer === myPlayerId);
            const prefix = isMe ? 'あなた' : (st.currentAnswererName || 'ほかの人');
            const suffix = (roomConfig && roomConfig.mode === 'solo') ? "が挑戦中！" : "の番です";
            turnHeaderBadge.textContent = `${prefix} ${suffix}`;

            if (isMe) {
                turnHeaderBadge.style.background = "linear-gradient(135deg, #e74c3c, #c0392b)";
                turnHeaderBadge.style.boxShadow = "0 2px 10px rgba(231, 76, 60, 0.4)";
                turnHeaderBadge.style.borderBottom = "2px solid #ff7979";
            } else {
                turnHeaderBadge.style.background = "rgba(0, 0, 0, 0.7)";
                turnHeaderBadge.style.boxShadow = "none";
                turnHeaderBadge.style.borderBottom = "none";
            }
        } else {
            turnHeaderBadge.classList.add('hidden');
        }
    }

    const lobby = document.getElementById('player-lobby-msg');
    const quizArea = document.getElementById('player-quiz-area');
    const waitMsg = document.getElementById('player-wait-msg');
    if (waitMsg) waitMsg.dataset.tone = ''; // 不正解の時だけ下で 'lose' にする
    const resultOverlay = document.getElementById('player-result-overlay');
    const buzzArea = document.getElementById('player-buzz-area');
    const oralArea = document.getElementById('player-oral-done-area');
    const changeArea = document.getElementById('change-btn-area');
    const rankingOverlay = document.getElementById('player-ranking-overlay');

    // 「選び直す」は受付中だけ（締め切り・解答の表示・正解の発表に進んでも残っていた C15 — 2026-12-20 試した人）
    if (changeArea && !['question', 'answering', 'reveal_q'].includes(st.step)) { changeArea.innerHTML = ''; changeArea.classList.remove('is-reserved'); }
    // 基本リセット
    lobby.classList.add('hidden');
    waitMsg.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    rankingOverlay.classList.add('hidden');
    if (st.step !== 'final_ranking') watchFinalOff();
    buzzArea.classList.add('hidden'); // ★追加: 毎回隠して、必要な時だけ出す
    window.App.LetterPick.hidePlayer();

    // クイズエリア（問題文・選択肢）は、待機中以外は基本表示する方針に変更
    if (['question', 'answering', 'answer', 'reveal_q', 'reveal_correct'].includes(st.step)) {
        quizArea.classList.remove('hidden');
        if (currentQuestion && (currentQuestion.type.startsWith('multi') || currentQuestion.type.startsWith('ranking') || currentQuestion.type.startsWith('assoc'))) {
            updateMultiAnswers();
        }
    } else {
        quizArea.classList.add('hidden');
        buzzArea.classList.add('hidden');
        oralArea.classList.add('hidden');
    }

    // 数字予想の画面は、そのゲーム中だけ出す
    const ngBox = document.getElementById('player-numgame');
    if (ngBox) ngBox.classList.toggle('hidden', st.step !== 'numgame');
    const pbBox = document.getElementById('player-panelboard');
    if (pbBox) pbBox.classList.toggle('hidden', st.step !== 'panelboard');
    const pbWr = document.getElementById('pbp-write'); // 1対多の手書きの板も盤の間だけ
    if (pbWr && st.step !== 'panelboard') pbWr.hidden = true;

    // --- 状態ごとのUI制御 ---
    if (st.step === 'numgame') {
        renderPlayerNumGame(st, p);
    }
    else if (st.step === 'panelboard' && typeof renderPlayerPanelBoard === 'function') {
        renderPlayerPanelBoard(st, p);
    }
    else if (st.step === 'selecting_set') {
        // マルチコンテナ: 司会者がセットを選択中
        lobby.classList.remove('hidden');
        quizArea.classList.add('hidden');

        const cTitle = st.containerTitle || '選択コンテナ';
        const sets = st.containerSets || [];

        let setsListHtml = '';
        sets.forEach((name) => {
            setsListHtml += `
                <div style="background:rgba(255,255,255,0.05); border:1px solid rgba(0,229,255,0.2); border-radius:10px; padding:12px 16px; text-align:center; font-weight:bold; color:#fff; font-size:0.95em;">
                    ${name}
                </div>
            `;
        });

        setPlayerQNo(''); // 待機の画面では上の帯の「第◯問」は出さない
        lobby.innerHTML = `
            <div style="text-align:center; padding:20px 0;">
                <div style="font-size:1.2em; font-weight:900; color:#ffd700; margin-bottom:6px;">${cTitle}</div>
                <div style="font-size:0.85em; color:#aaa; margin-bottom:20px;">司会者がクイズセットを選択中...</div>
                <div style="display:flex; flex-direction:column; gap:8px; padding:0 10px;">
                    ${setsListHtml}
                </div>
            </div>
            <style>@keyframes pulse { 0%{opacity:0.5;} 50%{opacity:1;} 100%{opacity:0.5;} }</style>
        `;
        isReanswering = false;
        if (changeArea) changeArea.innerHTML = '';
    }
    else if (st.step === 'reveal_q_num' && st.bet) {
        // 配点「賭ける」: 見出し（無ければ第◯問）だけ見て、持ち点まで賭ける
        watchLobbyRoster(false);
        lobby.classList.remove('hidden');
        quizArea.classList.add('hidden');
        isReanswering = false;
        if (changeArea) changeArea.innerHTML = '';
        renderBetLobby(lobby, st, p);
    }
    else if (st.step === 'standby' || st.step === 'reveal_q_num') {
        lobby.classList.remove('hidden');
        const score = p.periodScore || 0;

        // セットの題名はモニターに出るので、手元には出さない（2026-12-22 持ち主の指示）
        //   「つぎは 第◯問」は番号の場面だけ（前はセットを替えている間、前のセットの最後の番号「つぎは 第10問」が残った 2027-01-01）
        const displayQNum = st.step === 'reveal_q_num' ? (st.qNumLabel || `第${window.App.RuleEngine.qNo(st.qIndex, st.qNumBase)}問`) : '';

        // 番組を始める前（第◯問が無い）は、ルールの絵札と入った人の顔、下のランプ「まもなく開始」（2026-12-22 新しい型）
        const before = !displayQNum;

        // 順番が確定している場合のリスト作成
        let turnOrderHtml = getTurnOrderHtml(st, myName);

        setPlayerQNo(''); // 待機の画面では上の帯の「第◯問」は出さない
        lobby.innerHTML = before ? `
            ${st.switching ? `<div class="pl-hold">${plRuleTiles()}</div>` : plRuleTiles()}
            ${turnOrderHtml}
            <div id="player-lobby-roster"></div>
            <div class="psb psb-ask pl-lobby-lamp"><i class="psb-dot"></i><b>まもなく開始</b></div>
        ` : `
            <div class="prep-display-box">
                <div class="prep-kicker">つぎは</div>
                <div class="prep-qnum" style="--n:${displayQNum.length}">${displayQNum}</div>
            </div>
            ${turnOrderHtml}
            <div id="player-lobby-roster"></div>
            <div class="psb psb-ask pl-lobby-lamp"><i class="psb-ic">${PL.ic('hourglass', 15)}</i><b>まもなく</b></div>
        `;
        renderLobbyRoster();
        watchLobbyRoster(true);
        isReanswering = false;
        if (changeArea) changeArea.innerHTML = '';
        quizArea.classList.add('hidden');
    }
    else if (['reveal_q', 'question'].includes(st.step) && currentQuestion && currentQuestion.type === 'slide') {
        // フリーの「画面だけ」: 答える物が無いので、入った人の顔だけ
        setPlayerQNo('');
        lobby.classList.remove('hidden');
        quizArea.classList.add('hidden');
        buzzArea.classList.add('hidden');
        waitMsg.classList.add('hidden');
        lobby.innerHTML = '<div id="player-lobby-roster"></div>';
        renderLobbyRoster();
        watchLobbyRoster(true);
        isReanswering = false;
        if (changeArea) changeArea.innerHTML = '';
    }
    else if (st.step === 'reveal_q' || st.step === 'question') {
        watchLobbyRoster(false);
        // 出題中 (Simplified Flow: Allow answering immediately)
        quizArea.classList.remove('hidden');

        const isMultipleAttempts = (roomConfig.mode === 'normal' && roomConfig.answerAttempts === 'multiple');

        // ★ Turn Mode: Only currentAnswerer can answer
        // 指名された人のみ解答: 指名されるまで（currentAnswerer が空の間）も誰も答えられない
        if (st.isNominateMode && st.currentAnswerer !== myPlayerId && p.lastResult !== 'win' && p.lastResult !== 'lose') {
            buzzArea.classList.add('hidden');
            toggleInputEnabled(false);
            const changeArea = document.getElementById('change-btn-area');
            if (changeArea) changeArea.innerHTML = '';
            waitMsg.classList.add('hidden'); // 上のランプ（renderStateBanner）が「◯◯さんが解答中／指名を待っています」を出す
        } else if (st.isTurnMode && st.currentAnswerer && st.currentAnswerer !== myPlayerId && !(p.lastResult === 'win' && plIsDob() && plDobSafeHold())) {
            buzzArea.classList.add('hidden');
            toggleInputEnabled(false);
            const changeArea = document.getElementById('change-btn-area');
            if (changeArea) changeArea.innerHTML = '';
            // The top header badge already says whose turn it is, so we hide the waitMsg entirely here.
            waitMsg.classList.add('hidden');
        } else if ((p.lastResult === 'win' || p.lastResult === 'lose') && resultHiddenUntilReveal(st)) {
            // 一斉: 正解の発表までは正誤を出さない
            toggleInputEnabled(false);
            const changeArea = document.getElementById('change-btn-area');
            if (changeArea) changeArea.innerHTML = '';
            plMine(waitMsg, p.lastAnswer); // 上のランプが「解答済み」。自分の答えだけ小さな札で
        } else if (p.lastResult === 'win') {
            toggleInputEnabled(false);
            const changeArea = document.getElementById('change-btn-area');
            if (changeArea) changeArea.innerHTML = '';

            plWait(waitMsg, 'win', winMessageHtml(p, st));
        } else if (p.lastResult === 'lose') {
            if (isMultipleAttempts) {
                // Multiple attempts: show "wrong" briefly, player will be allowed to retry
                toggleInputEnabled(false);
                const changeArea = document.getElementById('change-btn-area');
                if (changeArea) changeArea.innerHTML = '';

                plWait(waitMsg, 'lose', loseMessageHtml(p, true));
            } else {
                toggleInputEnabled(false);
                const changeArea = document.getElementById('change-btn-area');
                if (changeArea) changeArea.innerHTML = '';

                plWait(waitMsg, 'lose', loseMessageHtml(p));
            }
        } else if (st.bjCards && currentQuestion && currentQuestion.type === 'blackjack') {
            // Blackjack turn: show card selection buttons
            waitMsg.classList.add('hidden');
            toggleInputEnabled(false); // disable normal inputs
            quizArea.classList.remove('hidden');
            renderBlackjackCards(st, p);
        } else {
            handleNormalResponseUI(p, quizArea, waitMsg);
            toggleInputEnabled(true);
        }
    }
    else if (st.step === 'answering') {
        if (roomConfig.mode === 'buzz') {
            // 早押しモード: 早押し勝者「以外」は解答の権利自体がない —
            // 単に薄く表示するだけだと入力欄が見えたままで「権利はあるが
            // 待たされている」ように見えてしまうので、権利がない間は解答
            // エリアごと隠し、早押しボタンだけを見せる。
            if (p.lastResult === 'lose') {
                // 既に自分の番は終わっているので見学できるよう隠さない
                quizArea.classList.remove('hidden');
                showLoserMessage(lobby, buzzArea);
                plWait(waitMsg, 'lose', loseMessageHtml(p));
                toggleInputEnabled(false);
            }
            else if (p.lastResult === 'win') {
                // ★追加: 正解者への即時フィードバック
                quizArea.classList.remove('hidden');
                buzzArea.classList.add('hidden');
                toggleInputEnabled(false);
                const changeArea = document.getElementById('change-btn-area');
                if (changeArea) changeArea.innerHTML = '';

                // 1人が答えて終わる早押しは、正解した時から正解の画面の形で出す（前は〇が真ん中に出て、1秒後の正解の発表で左右2列に動いた 2026-12-26 朝）
                const qt = (currentQuestion && currentQuestion.type) || '';
                const finalNow = !!currentQuestion && !(isWrittenBuzz() && roomConfig.wbAfterCorrect === 'continue') && roomConfig.gameType !== 'panel' && !/^(multi|ranking)/.test(qt) && !plIsDob();
                if (finalNow) {
                    waitMsg.classList.add('hidden');
                    document.getElementById('player-input-container')?.classList.remove('pl-hide', 'pl-hide-input');
                    renderResultScreen(p);
                } else plWait(waitMsg, 'win', winMessageHtml(p, st));
            }
            else if (st.isBuzzActive) {
                // 早押しボタン受付中 — 解答権を得るまでは入力欄自体を隠す
                // （手書きの一問一答だけは、先に書いてから押すので見せておく）
                const writtenBuzz = isWrittenBuzz();
                const pushFirst = wbPushFirst();
                const hasMyAns = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
                // 書いてから押す → 押す前から手書き欄を出す
                // 押してから書く × 押した順 → 押した後に手書き欄と送信を出す
                const showPad = writtenBuzz && !hasMyAns && (!pushFirst || (wbQueue() && !!p.buzzTime));
                // 問題文は見せる（入力欄だけ、書く時まで隠す）— 読み上げの時は問題文が空なので帯だけ
                quizArea.classList.remove('hidden');
                // 連想・多答はヒント・答えの一覧（.player-multi-grid）だけは押す前から見せる（前は押すまでヒントが出なかった）
                {
                    const ic = document.getElementById('player-input-container');
                    const listQ = ic && ic.classList.contains('multi-mode-container');
                    ic?.classList.toggle('pl-hide', !showPad && !listQ);
                    ic?.classList.toggle('pl-hide-input', !showPad && !!listQ);
                }
                buzzArea.classList.remove('hidden');
                toggleInputEnabled(showPad);
                const writtenSubmit = document.getElementById('written-submit-btn');
                if (writtenSubmit) writtenSubmit.classList.toggle('hidden', writtenBuzz && !(pushFirst && showPad));
                const btn = document.getElementById('player-buzz-btn');

                if (p.buzzRest && p.buzzRest > 0) {
                    // おてつき: 休み中
                    btn.disabled = true;
                    setPad(btn, 'off', `${p.buzzRest}回休み`);
                } else if (p.otetskiQ !== undefined && p.otetskiQ !== null && p.otetskiQ === localStatus.qIndex) {
                    // おてつき: 次の問題まで解答権なし
                    btn.disabled = true;
                    setPad(btn, 'off', PL.ic('lock', 44));
                    // 次の問題まで押せないことは、鍵の印の灰色のボタンで伝える（前は「次の問題がはじまるまで、お待ちください」の文 2026-12-22）
                } else if (p.buzzBannedUntil && p.buzzBannedUntil > Date.now()) {
                    // おてつき: 一定時間解答無効
                    btn.disabled = true;
                    const remaining = Math.ceil((p.buzzBannedUntil - Date.now()) / 1000);
                    setPad(btn, 'off', `${remaining}秒`);
                    // Auto re-enable after ban expires
                    setTimeout(() => {
                        if (p.buzzBannedUntil && p.buzzBannedUntil <= Date.now()) {
                            btn.disabled = false;
                            setPad(btn, 'ready', '');
                        }
                    }, (p.buzzBannedUntil - Date.now()) + 100);
                } else if (p.buzzTime) {
                    // 押した後はランプが点いたまま（本物の早押し機のように）
                    btn.disabled = true;
                    setPad(btn, 'lit', wbQueue() ? (hasMyAns ? '判定待ち' : '書いて送信') : '');
                    // 押してから書く × 押した順 — 書く持ち時間（司会者が決めた締め切り）
                    clearInterval(window._wbCountdown);
                    if (wbQueue() && !hasMyAns && p.wbDeadline) {
                        const tick = () => {
                            const left = Math.max(0, Math.ceil((p.wbDeadline - (Date.now() + _serverTimeOffset)) / 1000));
                            setPad(btn, 'lit', `あと${left}秒`);
                            if (left <= 0) clearInterval(window._wbCountdown);
                        };
                        tick();
                        window._wbCountdown = setInterval(tick, 250);
                    }
                } else if (currentQuestion && /^assoc/.test(currentQuestion.type || '') && !Object.values(localStatus.revealedMulti || {}).some(Boolean)) {
                    // 連想: ヒントが1つも開く前は押せない（当てずっぽうを防ぐ W4 2026-12-20 持ち主）。灰色のボタンだけで印は無し（前は砂時計 2026-12-28 持ち主「中央の砂時計みたいなマーク無くして」）
                    btn.disabled = true;
                    setPad(btn, 'off', '');
                } else {
                    btn.disabled = false;
                    setPad(btn, 'ready', '');
                }
            }
            else if (st.currentAnswerer === myPlayerId) {
                // 自分が早押し勝者 -> 解答権獲得
                quizArea.classList.remove('hidden');
                buzzArea.classList.add('hidden');
                // 「文字」「4択」: 押しボタンの代わりに候補を出す（letter_pick.js）
                const ic0 = document.getElementById('player-input-container');
                if (!p.lastResult && window.App.LetterPick.player({ after: buzzArea, conf: roomConfig, q: currentQuestion, qi: st.qIndex, p, send: (v) => { playerScene('seButton', { fileOnly: true }); window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}`).update({ lastAnswer: v, answerTime: firebase.database.ServerValue.TIMESTAMP }); } })) {
                    if (ic0 && !ic0.classList.contains('multi-mode-container')) ic0.classList.add('pl-hide');
                } else {
                // 口頭で答える時は、押しボタンが金に光って押した順の「1」（前は白い箱「あなたの解答権！ 答えは口頭で」2026-12-22）
                if (!isWrittenBuzz() && currentQuestion && /_oral$|^assoc|^multi|^ranking/.test(currentQuestion.type || '')) {
                    buzzArea.classList.remove('hidden');
                    const b = document.getElementById('player-buzz-btn');
                    if (b) { b.disabled = true; setPad(b, 'lit', '1'); }
                    // 書く物が無いので、押した後もボタンは真ん中のまま（前は横向き・PCで解答権を取ると右へ飛んだ 2026-12-31 持ち主）
                    const ic = document.getElementById('player-input-container');
                    if (ic && !ic.classList.contains('multi-mode-container')) ic.classList.add('pl-hide');
                }
                // 手書きは押した時に書いてあった答えをそのまま送る
                if (isWrittenBuzz() && _pendingBuzzAnswer) {
                    const ans = _pendingBuzzAnswer;
                    _pendingBuzzAnswer = null;
                    submitAnswer(myRoomId, myPlayerId, ans);
                }
                const writtenSubmit = document.getElementById('written-submit-btn');
                if (writtenSubmit) writtenSubmit.classList.remove('hidden');
                toggleInputEnabled(true);
                handleNormalResponseUI(p, quizArea, waitMsg);
                // Auto-focus input for winner
                setTimeout(() => {
                    const inp = document.querySelector('#player-input-container input');
                    if (inp) inp.focus();
                }, 100);
                }
            }
            else if (st.currentAnswerer && isWrittenBuzz() && !wbPushFirst() && p.lastResult !== 'lose') {
                // 手書き×早押しで他の人が解答中 — 手書き欄はそのまま使えるように
                // しておき、書いておいて次に早押しが開いたら PUSH! で送れる
                quizArea.classList.remove('hidden');
                buzzArea.classList.remove('hidden');
                toggleInputEnabled(true);
                waitMsg.classList.add('hidden');
                const writtenSubmit = document.getElementById('written-submit-btn');
                if (writtenSubmit) writtenSubmit.classList.add('hidden');
                const btn = document.getElementById('player-buzz-btn');
                if (btn) {
                    btn.disabled = true;
                    setPad(btn, 'off', PL.ic('lock', 44));
                }
            }
            else if (st.currentAnswerer) {
                // 誰か他の人が解答権獲得中 -> 自分は解答権なし。問題文は見せたまま、押し面は止める
                quizArea.classList.remove('hidden');
                { const ic = document.getElementById('player-input-container'); if (ic && ic.classList.contains('multi-mode-container')) ic.classList.add('pl-hide-input'); else ic?.classList.add('pl-hide'); }
                buzzArea.classList.remove('hidden');
                toggleInputEnabled(false);
                const order = Array.isArray(st.buzzOrder) ? st.buzzOrder : [];
                const myNo = order.indexOf(myPlayerId) + 1;
                const btn = document.getElementById('player-buzz-btn');
                // 「他の人の押し順：次の押し順へ」の時は、解答中でも押して後ろに並べる（誤答したら順に解答権が移る）
                const rc = roomConfig || {};
                const canQueue = rc.buzzRequeue !== 'reset' && rc.buzzPenalty !== 'reset_all'
                    && !p.lastResult && !p.buzzTime && !(p.buzzRest > 0) && !(p.buzzBannedUntil && p.buzzBannedUntil > Date.now())
                    && p.otetskiQ !== st.qIndex;
                if (btn) {
                    if (myNo < 1 && canQueue) {
                        btn.disabled = false;
                        setPad(btn, 'queue', ''); // 押せるが今は解答中の人がいる — 前は受付中と同じ明るい色で、だれも答えていないように見えた（2026-12-25 朝）
                    } else if (myNo < 1 && p.buzzTime) {
                        btn.disabled = true;
                        setPad(btn, 'lit', '');
                    } else {
                        btn.disabled = true;
                        // 2番目以降は押した順の数字が光ったまま。押していない人は鍵の印
                        if (myNo > 1) setPad(btn, 'lit', String(myNo)); else setPad(btn, 'off', PL.ic('lock', 44));
                    }
                }
                waitMsg.classList.add('hidden'); // 上の状態の帯（renderStateBanner）が「◯◯さんが解答中／◯番目に押しました」を出す
            }
            else {
                // 誰も解答権がない状態 (例: 誤答後リセット待ち、または開始前)
                // 基本的には isBuzzActive が true になるはずだが、念のためロック
                quizArea.classList.add('hidden');
                buzzArea.classList.add('hidden');
                toggleInputEnabled(false);
                waitMsg.classList.remove('hidden');
                plWait(waitMsg, 'info', '待機中');
            }
        } else {
            // 通常一斉解答 (Normal Mode) — 全員に解答権があるので常に表示
            quizArea.classList.remove('hidden');
            const isMultipleAttempts = (roomConfig.mode === 'normal' && roomConfig.answerAttempts === 'multiple');

            if (p.lastResult === 'win') {
                toggleInputEnabled(false);
                const changeArea = document.getElementById('change-btn-area');
                if (changeArea) changeArea.innerHTML = '';

                plWait(waitMsg, 'win', winMessageHtml(p, st));
            } else if (p.lastResult === 'lose') {
                if (isMultipleAttempts) {
                    toggleInputEnabled(false);
                    const changeArea = document.getElementById('change-btn-area');
                    if (changeArea) changeArea.innerHTML = '';

                    plWait(waitMsg, 'lose', loseMessageHtml(p, true));
                } else {
                    toggleInputEnabled(false);
                    const changeArea = document.getElementById('change-btn-area');
                    if (changeArea) changeArea.innerHTML = '';

                    plWait(waitMsg, 'lose', loseMessageHtml(p));
                }
            } else {
                handleNormalResponseUI(p, quizArea, waitMsg);
                toggleInputEnabled(true);
            }
        }
    }
    else if (st.step === 'closed') {
        quizArea.classList.remove('hidden');
        toggleInputEnabled(false);
        // 上のランプが「締め切り」。自分が送った答えは締め切りのあとも見せる（手書きは時間切れで画面から消えていた）
        //   早い者勝ちは、取った物がカードの所に出ている
        if (currentQuestion && currentQuestion.type && !/_oral$/.test(currentQuestion.type) && !window.App.RuleEngine.grabOn(roomConfig, currentQuestion)) plMine(waitMsg, p.lastAnswer);
        else waitMsg.classList.add('hidden');
    }
    else if (st.step === 'reveal_player' && currentQuestion && document.querySelector('#player-input-container .result-wrap')) {
        // 多答・ランキング・連想は「正解を表示」のあとに「正解者を表示」— 結果はもう出ているので描き直すだけ（前は下にもう1つ重なった）
        renderResultScreen(p);
    }
    else if (st.step === 'reveal_player') {
        playResultSeOnce(p); // 一斉で出題中に判定された時の正解音・不正解音は、ここで鳴らす
        // 択一・多答は選んだキーや答えのマスを残す。数・並べ替え・手書きは入力の欄をたたみ、自分の答えの札だけ（欄と札が重なった 2026-12-22）
        const keepQ = !!currentQuestion && /^(choice|multi|ranking|assoc)/.test(currentQuestion.type || '');
        const hasA = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
        quizArea.classList.toggle('hidden', !keepQ && hasA);
        toggleInputEnabled(false);
        waitMsg.classList.remove('hidden');

        if (p.lastResult === 'win') {
            plWait(waitMsg, 'win', winMessageHtml(p, st));
        } else if (p.lastResult === 'lose') {
            plWait(waitMsg, 'lose', loseMessageHtml(p));
        } else {
            // 上のランプが「発表中」とモニターの印（前は「みんなの解答をモニターに出しています」の白い札）。自分の答えは残す
            plMine(waitMsg, p.lastAnswer);
        }
    }
    else if (rpRevealWait(st, currentQuestion)) {
        // 順位予想の「下の順位から1つずつ」— 全部開くまでは正解を出さない（前はモニターより先に手元に全順位が出た）
        quizArea.classList.remove('hidden');
        toggleInputEnabled(false);
        plMine(waitMsg, p.lastAnswer); // 上のランプが「発表中」
    }
    else if (st.step === 'reveal_correct') {
        playResultSeOnce(p); // 一斉で出題中に判定された時の正解音・不正解音は、ここで鳴らす
        if (currentQuestion && currentQuestion.type === 'blackjack') {
            const container = document.getElementById('player-input-container');
            if (container) {
                const myNewTotal = p.bjTotal || 0;
                const target = st.bjTarget || 21;
                const isBusted = myNewTotal > target;
                const isPerfect = myNewTotal === target;
                const isStand = st.bjIsStand;
                let totalColor = '#16a34a';
                if (isPerfect) totalColor = '#d97706';
                else if (isBusted) totalColor = '#dc2626';
                else if (target - myNewTotal <= 3) totalColor = '#ea580c';
                container.innerHTML = `
                    <div style="padding:16px 14px;font-family:sans-serif;display:flex;flex-direction:column;gap:12px;">
                        <div style="text-align:center;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:14px;padding:14px;">
                            <div style="font-size:0.8em;color:#94a3b8;margin-bottom:6px;">${st.bjPickedPlayerName || ''} ${isStand ? 'がスタンド' : 'が引いたパネル'}</div>
                            ${isStand
                                ? `<div style="font-size:1.6em;font-weight:900;color:var(--pl-accent, #7c3aed);">スタンド</div>`
                                : `<div style="font-size:2.5em;font-weight:900;color:#d97706;">${st.bjPickedCard || '?'}</div>
                                   <div style="font-size:0.85em;color:#94a3b8;margin-top:4px;">+${st.bjPickedValue || 0}pt</div>`}
                        </div>
                        <div style="text-align:center;background:#fefce8;border:1.5px solid #fde68a;border-radius:14px;padding:14px;">
                            <div style="font-size:0.78em;font-weight:700;letter-spacing:0.1em;color:#a16207;margin-bottom:6px;">あなたの合計</div>
                            <div style="font-size:2.8em;font-weight:900;color:${totalColor};line-height:1;">${myNewTotal}</div>
                            <div style="font-size:0.78em;color:#94a3b8;margin-top:4px;">目標: ${target}</div>
                            ${isBusted ? '<div style="color:#dc2626;font-weight:700;margin-top:4px;">バースト</div>' : isPerfect ? '<div style="color:#d97706;font-weight:700;margin-top:4px;">ピタリ！</div>' : ''}
                        </div>
                    </div>`;
            }
            quizArea.classList.remove('hidden');
        } else if (currentQuestion && plWaitForJudge(plQOutcome(p)) && _resWait.had !== st.qIndex) {
            // 自分の判定が届くまでの間は、送った答えの札のまま（前は並べ替え・数字予想で、入力の欄が1秒ほど戻って見えた 2026-12-28 持ち主）
            const keepQ = /^(choice|multi|ranking|assoc)/.test(currentQuestion.type || '');
            const hasA = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
            quizArea.classList.toggle('hidden', !keepQ && hasA);
            toggleInputEnabled(false);
            if (hasA) { waitMsg.classList.remove('hidden'); plMine(waitMsg, p.lastAnswer); }
        } else if (currentQuestion) {
            renderResultScreen(p, true);
        }
    }
    else if (st.step === 'bj_result') {
        const container = document.getElementById('player-input-container');
        if (container) {
            const isPerfect = (st.bjWinnerTotal === (st.bjTarget || 21));
            const isWinner = (st.bjWinner === (p.name || ''));
            container.innerHTML = `
                <div style="padding:20px 14px;font-family:sans-serif;text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center;">
                    <div style="font-size:0.75em;font-weight:700;letter-spacing:0.15em;color:#94a3b8;">カウントアップの結果</div>
                    <div style="background:${isWinner ? '#fefce8' : '#f8fafc'};border:2px solid ${isWinner ? '#fde68a' : '#e2e8f0'};border-radius:18px;padding:18px 28px;width:100%;max-width:280px;box-sizing:border-box;">
                        <div style="font-size:0.78em;color:#94a3b8;margin-bottom:6px;">勝った人</div>
                        <div style="font-size:1.8em;font-weight:900;color:${isWinner ? '#d97706' : '#1e293b'};">${st.bjWinner || '---'}</div>
                        <div style="font-size:0.8em;color:#94a3b8;margin-top:8px;">合計 <strong style="color:${isPerfect ? '#d97706' : '#475569'};">${st.bjWinnerTotal || 0}</strong> / 目標 ${st.bjTarget || 21}</div>
                        ${isPerfect ? '<div style="color:#d97706;font-weight:700;margin-top:6px;">ピタリ！</div>' : ''}
                    </div>
                    ${isWinner ? '<div style="font-size:1em;font-weight:700;color:#16a34a;">おめでとうございます！</div>' : ''}
                </div>`;
        }
        quizArea.classList.remove('hidden');
    }
    else if (st.step === 'judging') {
        if (currentQuestion) renderResultScreen(p, false); // No commentary at judging if repetitive
    }
    else if (st.step === 'final_ranking') {
        showFinalResult(myRoomId, myPlayerId, st);
    }

    // 択一の「決定」ボタン: 解答を受け付けている間（自分が答えられて、まだ
    // 答えていない時）だけ出す — 正解発表の後や、解答済み・他の人の番の間に
    // 残っていると押せそうに見えて紛らわしい
    const choiceFooter = document.getElementById('choice-submit-footer');
    if (choiceFooter) {
        const answering = ['reveal_q', 'question', 'answering'].includes(st.step);
        const answered = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '' && !isReanswering;
        const lockedOut = (st.isNominateMode && st.currentAnswerer !== myPlayerId)
            || (st.isTurnMode && st.currentAnswerer && st.currentAnswerer !== myPlayerId)
            || !!p.lastResult || p.isAlive === false || !!p.cleared || !!p.sit;
        choiceFooter.style.display = (answering && !answered && !lockedOut) ? '' : 'none';
    }

    // 手書きの送信ボタン: 送信済みなら出さない（答えを変更する時だけ戻す）
    const writtenSubmitBtn = document.getElementById('written-submit-btn');
    if (writtenSubmitBtn) {
        // 一斉で✕のあと答え直せる時も、答えが空に戻ったら出す（前は隠れたままで、答え直しを送れなかった 2027-01-02）
        if (isReanswering || (roomConfig.mode === 'normal' && (p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === ''))) writtenSubmitBtn.classList.remove('hidden');
        else if (p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '') writtenSubmitBtn.classList.add('hidden');
    }

    // Update time limit UI based on state
    updateTimeLimitDisplay(st);
    renderStateBanner(st, p);
    renderScoreHeader(p);
    updateSpeedBadge(st, p); // 結果を描き直した後に、印の下へ置き直す
    // 見学中は答えられない（押し面・入力欄を出さない）— サドンデスで同点でない人も（G13）
    if (p.cleared || p.isAlive === false || p.sit) {
        document.getElementById('player-buzz-area')?.classList.add('hidden');
        // 正解の発表の間は、その問題の結果（〇✕・正解・自分の答え）は見せる — 脱落した問題の結果が出ていなかった
        const showingResult = ['reveal_correct', 'reveal_player', 'judging'].includes(st.step) && !!document.querySelector('#player-input-container .result-wrap');
        if (!showingResult) document.getElementById('player-input-container')?.classList.add('pl-hide');
        document.getElementById('player-oral-done-area')?.classList.add('hidden');
        if (!showingResult) toggleInputEnabled(false);
    }
}

// 画面の上の状態の帯 — あなたの番／◯◯さんが解答中／不正解／◯番目に正解 を大きく出す。
// 帯が出ている間は、同じことを言っている小さな表示（待機の文・解答中の札）は隠す。
function renderStateBanner(st, p) {
    const view = document.getElementById('player-game-view');
    if (!view) return;
    let el = document.getElementById('player-state-banner');
    if (!el) {
        el = document.createElement('div');
        el.id = 'player-state-banner';
        const bar = document.getElementById('player-status-bar');
        if (bar && bar.nextSibling) view.insertBefore(el, bar.nextSibling); else view.appendChild(el);
    }
    const q = currentQuestion;
    const mode = roomConfig.mode;
    const open = ['question', 'answering', 'reveal_q'].includes(st.step) && q;
    const esc = (t) => String(t || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const by = !q ? '' : (/_oral$/.test(q.type || '') || /^(multi|ranking|assoc)$/.test(q.type || '') || q.panel) ? 'oral' : /_written$/.test(q.type || '') ? 'written' : 'button';
    let kind = '', title = '', sub = '';
    // サドンデス: 同点の人だけが答える — ほかの人（sit）には、だれの勝負かを出す
    if (open && p.sit && st.sd) {
        kind = 'other'; title = window.App.RuleEngine.SUDDEN; sub = (st.sd.names || []).join('・');
    } else if (open && p.isAlive !== false && !p.cleared) {
        // カードのドボン: 引いて大丈夫だった時は「セーフ」、当たりを引いた時は「ドボン」（2026-12-21 持ち主: 3画面ともセーフ／ドボンにそろえる）
        const isDobQ = !!(q && (q.mode === 'dobon' || q.mode === 'multi' || mode === 'dobon'));
        // セーフのあと、次の人の番になったら「◯◯さんが解答中」とカードを見せる（前は画面が空になった 2026-12-22 夜）
        const dobOther = isDobQ && st.currentAnswerer && st.currentAnswerer !== myPlayerId && !(p.lastResult === 'win' && plDobSafeHold());
        // 多答を順番・指名で答える時も、自分の判定のあとに次の人の番になったら「◯◯さんが解答中」（前は自分が答えた後だけ札が消えた 2026-12-25 朝）
        const multiOther = !!(q && /^(multi|ranking)/.test(q.type || '') && ['turn', 'nominate'].includes(mode) && st.currentAnswerer && st.currentAnswerer !== myPlayerId);
        if (p.lastResult === 'win' && mode !== 'normal' && !dobOther && !multiOther) {
            kind = 'win';
            const cont = isWrittenBuzz() && roomConfig.wbAfterCorrect === 'continue';
            title = isDobQ ? 'セーフ' : p.winRank && (p.winRank > 1 || cont) ? `${p.winRank}番目に正解` : '正解';
            const parts = [];
            if (plScoreOn() && p.lastGain !== undefined && p.lastGain !== null && Number(p.lastGain) !== 0) parts.push(gainText(p));
            if (cont) {
                const limit = parseInt(roomConfig.wbWinCount) || 0;
                if (limit) parts.push(`あと${Math.max(0, limit - (st.wbWinners || []).length)}人`);
            }
            sub = parts.join('　');
        } else if (p.lastResult === 'lose' && mode !== 'normal' && !multiOther) {
            kind = 'lose';
            title = isDobQ ? 'ドボン' : '不正解';
            const pen = roomConfig.buzzPenalty || 'none';
            // 説明文はやめて短く（2026-12-22 新しい型）。また押せる・答えられるかは、ボタンが戻るかどうかで分かる
            sub = mode === 'buzz' && pen === 'rest' ? `次の${parseInt(roomConfig.buzzRestCount) || 1}問は休み` : '';
            if (_lastLoseDelta < 0 && plScoreOn()) sub = `${_lastLoseDelta}点`.replace('-', '−') + (sub ? `　${sub}` : '');
        } else if (st.currentAnswerer === myPlayerId && mode !== 'normal' && mode !== 'buzz' && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '' && !p.lastResult) {
            // 自分の番で書いて・選んで送ったあと（判定待ち）
            kind = 'done';
            title = '解答済み';
        } else if (st.currentAnswerer === myPlayerId && mode !== 'normal') {
            kind = 'me';
            title = mode === 'buzz' ? '解答権' : 'あなたの番';
            sub = ''; // 口頭で答えることは、押しボタンが金に光ることで伝える（前は「答えは口頭で」— 2026-12-22）
        } else if (mode === 'buzz' && st.currentAnswerer && Array.isArray(st.buzzOrder) && st.buzzOrder.indexOf(myPlayerId) > 0) {
            // 早押し: 押したが2番目以降 — 押し面は沈んだまま
            kind = 'queued';
            title = `${st.buzzOrder.indexOf(myPlayerId) + 1}番目に押しました`;
            sub = '';
        } else if (st.currentAnswerer && st.currentAnswerer !== myPlayerId) {
            kind = 'other';
            title = `${esc(st.currentAnswererName || '他の人')} さんが解答中`;
            // 解答中の案内は最小限（前は解答権の回り方まで説明していた 2026-12-20）。
            //   カードでセーフだった人の「セーフ」は添えない（次の人の名前の横に出て、その人の結果に見えた 2026-12-26 朝）
            sub = '';
        } else if (st.isNominateMode && !st.currentAnswerer) {
            kind = 'other';
            title = nominateWait(st);
        } else if (mode === 'buzz' && st.isBuzzActive && p.buzzTime && !(isWrittenBuzz() && wbQueue())) {
            // 押した直後（解答権が決まるまでの一瞬）
            kind = 'judging';
            title = '押しました';
            sub = '';
        } else if (mode === 'buzz' && st.isBuzzActive && st.judgeCue && st.judgeCue.ok === false && st.judgeCue.name && st.judgeCue.name !== (p.name || '') && Date.now() - (st.judgeCue.at || 0) < 15000) {
            // ほかの人が誤答して、また押せるようになった
            kind = 'again';
            title = `${esc(st.judgeCue.name)} さんが不正解`;
            sub = '';
        }
    }
    // 答えたあと・締め切り・発表中・観戦中も、このランプ1つで伝える（前は白い札「解答済み」「みんなの解答をモニターに出しています」— 2026-12-22）
    const hasAns = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
    const REb = window.App.RuleEngine;
    const out = (!!p.cleared && !(p.clearedQ !== undefined && Number(p.clearedQ) === Number(st.qIndex) && ['reveal_q', 'answering', 'closed', 'judging'].includes(st.step))) || p.isAlive === false || !!p.sit;
    if (!kind && q && out && st.step !== 'final_ranking') { kind = 'watch'; title = '観戦中'; }
    else if (!kind && q && REb.grabOn(roomConfig, q) && (open || window.App.Flow.won(st, q) >= 0)) { /* 早い者勝ち: 間違えても次のカードを取れる。取られた後は、カードに取った人が出ている */ }
    else if (!kind && q && open && hasAns && REb.answered(roomConfig, q, p.lastAnswer, st.step === 'closed') && !isReanswering && (!p.lastResult || resultHiddenUntilReveal(st))) { kind = 'done'; title = '解答済み'; }
    else if (!kind && q && st.step === 'closed') { kind = 'closed'; title = '締め切り'; }
    else if (!kind && q && rpRevealWait(st, q)) { kind = rpDeadNow(st, q, p) ? 'dead' : 'show'; title = kind === 'dead' ? 'ハズレ確定' : '発表中'; }
    else if (!kind && q && st.step === 'reveal_player' && !p.lastResult) { kind = 'show'; title = '発表中'; }
    else if (!kind && q && open && !hasAns && st.step !== 'reveal_q') { kind = 'ask'; title = '出題中'; }
    const icon = { me: '', done: 'check', closed: 'lock', show: 'monitor', dead: 'wrong', watch: 'eye', win: 'check', lose: 'wrong', other: 'user', queued: 'bolt', again: 'refresh' }[kind] || '';
    // 正解・不正解はランプではなく、大きな印（#player-wait-msg の 〇✕）で見せる
    const big = kind === 'win' || kind === 'lose';
    el.className = kind && !big ? `psb psb-${kind}` : 'psb hidden';
    // 「口頭で解答してください」は、帯が同じことを言う早押し・順番・指名では出さない。判定の後も出さない
    document.querySelectorAll('#player-input-container .oral-help').forEach(e => e.classList.toggle('hidden', mode !== 'normal' || !!p.lastResult));
    el.innerHTML = kind && !big ? `${icon ? `<i class="psb-ic">${PL.ic(icon, 15)}</i>` : '<i class="psb-dot"></i>'}<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}` : '';
    if (kind) {
        // 同じことを言っている小さな表示は隠す
        const waitMsg = document.getElementById('player-wait-msg');
        if (waitMsg && ['other', 'me', 'queued', 'judging'].includes(kind) && !(kind === 'me' && by !== 'oral')) waitMsg.classList.add('hidden');
        if (waitMsg && ['done', 'closed', 'show', 'dead', 'watch'].includes(kind) && waitMsg.dataset.tone !== 'mine' && waitMsg.dataset.tone !== 'win' && waitMsg.dataset.tone !== 'lose') waitMsg.classList.add('hidden');
        document.getElementById('current-turn-header-disp')?.classList.add('hidden');
        // 正解した後は、入力欄（手書き欄・送信）を片づける
        if (kind === 'win' || (kind === 'lose' && mode === 'buzz')) {
            const ic = document.getElementById('player-input-container');
            // 多答・ランキング・連想は、答えの一覧は残す（手書き欄と送信だけ片づける）
            // もう正解の画面（.result-wrap）を出している時は片づけない
            if (ic && ic.querySelector('.result-wrap')) { /* 正解の画面のまま */ }
            else if (ic && ic.classList.contains('multi-mode-container')) ic.classList.add('pl-hide-input');
            else ic?.classList.add('pl-hide');
        }
    }
}

// 上の帯の得点・順位 — デザインの「解答者の画面」（reveal.js scoreView）
//   score（既定）… 得点だけ ／ score_rank … 得点と順位 ／ none … 出さない（会場の発表で盛り上げる時）
function renderScoreHeader(p) {
    const area = document.getElementById('score-display-area');
    if (!area) return;
    const view = window.App.Reveal.scoreView(roomConfig);
    if (view === 'none') { area.classList.add('hidden'); return; }
    if (p.periodScore === undefined) return;
    area.classList.remove('hidden');
    const rankTxt = view === 'score_rank' && p.rank ? `<span class="score-rank">${p.rank}位</span>` : '';
    // サバイバル: 点の代わりに「あと◯回ミスで脱落」（どの画面にも出ていなかった）。勝ち抜け: 勝ち抜けまであと◯
    if (roomConfig.gameType === 'survival') {
        const lives = parseInt(roomConfig.survivalLives) || 1;
        const left = Math.max(0, lives - (parseInt(p.survivalMisses) || 0));
        area.innerHTML = p.isAlive === false ? '<span class="score-rank">脱落</span>' : `<span class="score-rank">あと${left}回ミスで脱落</span>`;
        return;
    }
    if (roomConfig.gameType === 'timerace') {
        area.innerHTML = `<span id="current-score-value">${p.periodScore || 0}</span>問正解${rankTxt}`;
        return;
    }
    // 勝ち抜けの「◯回ミスで失格」: 点の横に ✕の数
    const dq = roomConfig.gameType === 'winthrough' ? (parseInt(roomConfig.winDqMisses) || 0) : 0;
    const miss = dq ? `<span class="score-rank">✕${parseInt(p.survivalMisses) || 0}/${dq}</span>` : '';
    const medal = p.cleared && p.clearedRank ? `<span class="score-medal" aria-label="勝ち抜け${p.clearedRank}位">${p.clearedRank}</span>` : '';
    // 上の数は前のセットから引き継いだ分も入った持ち点なので、いつも「点」（パネルを枚数で数える時に「24枚」と出た 2026-12-28 持ち主。取った時の「+1点」もそろえる）
    // 競馬の発表中は、判定の前の点のまま（上の帯の点で先に当たり外れが分かった）
    const held = rpRevealWait(localStatus, currentQuestion) && _qRec.qi === localStatus.qIndex ? _qRec.start : p.periodScore;
    area.innerHTML = `${medal}<span id="current-score-value">${held}</span>点${rankTxt}${miss}`;
}

let playerTimeLimitTimerId = null;

function updateTimeLimitDisplay(st) {
    const timerDisp = document.getElementById('answer-timer-disp');
    if (!timerDisp) return;

    if (playerTimeLimitTimerId) {
        clearInterval(playerTimeLimitTimerId);
        playerTimeLimitTimerId = null;
    }

    // タイマーの動きは status.timer。見た目はスマホ用に決めた形（モニターのデザインは使わない）:
    //   いつも上の帯（名前・得点）のすぐ下に、細い棒と残り秒数。形式が変わっても場所を変えない
    const t = st.timer;
    if (!t || t.hidden || !['question', 'answering', 'reveal_q', 'closed'].includes(st.step) || !window.App || !window.App.TimerView) { // hidden: 時限爆弾の時間を隠す（G16）
        timerDisp.innerHTML = '';
        timerDisp.classList.add('hidden');
        return;
    }
    // 上の帯のすぐ下へ移す（最初の1回だけ）
    const bar = document.getElementById('player-status-bar');
    if (bar && timerDisp.previousElementSibling !== bar) bar.after(timerDisp);
    timerDisp.classList.remove('hidden');
    timerDisp.classList.add('pl-clock-wrap');
    let box = document.getElementById('pl-clock');
    if (!box) {
        timerDisp.innerHTML = '<div id="pl-clock"><div class="pl-clock-bar"><i></i></div><span class="pl-clock-num"><b></b><small>秒</small></span></div>';
        box = document.getElementById('pl-clock');
    }
    const design = (currentQuestion && currentQuestion.design) || {};
    const warnSec = (window.App.TimerView.settings ? window.App.TimerView.settings(design).warnSec : 5);
    const fill = box.querySelector('.pl-clock-bar i');
    const num = box.querySelector('.pl-clock-num b');
    const unit = box.querySelector('.pl-clock-num small');
    const tick = () => {
        const remain = window.App.TimerView.shownMs(t, Date.now() + _serverTimeOffset);
        const total = Number(t.totalMs) || 1;
        const sec = Math.ceil(Math.max(0, remain) / 1000);
        fill.style.width = `${Math.max(0, Math.min(100, (remain / total) * 100))}%`;
        num.textContent = remain > 0 ? String(sec) : '時間切れ';
        unit.style.display = remain > 0 ? '' : 'none';
        box.classList.toggle('pl-clock-warn', remain > 0 && sec <= warnSec);
        box.classList.toggle('pl-clock-over', remain <= 0);
        box.classList.toggle('pl-clock-stop', !t.running);
        if (t.running && remain <= 400 && _kbAutoSend) {
            const f = _kbAutoSend; _kbAutoSend = null;
            const la = localPlayerData && localPlayerData.lastAnswer;
            if (la === null || la === undefined || la === '') f();
        }
        if (remain <= 0 && playerTimeLimitTimerId) {
            clearInterval(playerTimeLimitTimerId);
            playerTimeLimitTimerId = null;
        }
    };
    tick();
    if (t.running) playerTimeLimitTimerId = setInterval(tick, 150);
}

function getTurnOrderHtml(st, myName) {
    if (!st.turnOrderNames || st.turnOrderNames.length === 0) return "";

    const isSolo = (roomConfig.mode === 'solo');
    const titleText = isSolo ? "チャレンジャー" : "答える順番";
    let itemsHtml = "";

    st.turnOrderNames.forEach((name, idx) => {
        const isMe = (name === myName);
        const isActive = (st.turnIndex === idx);
        itemsHtml += `
            <div class="turn-order-item ${isMe ? 'is-me' : ''} ${isActive ? 'is-active' : ''}">
                <div class="turn-order-num">${idx + 1}</div>
                <div class="turn-order-name">${name} ${isMe && name !== 'あなた' ? '（あなた）' : ''}</div>
            </div>
        `;
    });

    return `
        <div class="turn-order-list-container">
            <div class="turn-order-title">${titleText}</div>
            <div class="turn-order-grid">${itemsHtml}</div>
        </div>
    `;
}

// ★追加: 入力エリア（選択肢など）の有効/無効切り替え
function toggleInputEnabled(enabled) {
    const cont = document.getElementById('player-input-container');
    if (!cont) return;
    if (cont.classList.contains('pl-pick-dim')) {
        cont.classList.remove('pl-pick-dim');
        cont.querySelectorAll('.answer-btn').forEach(b => { b.style.opacity = ''; b.style.filter = ''; });
    }

    if (enabled) {
        cont.style.opacity = "1";
        [...cont.children].forEach(ch => { ch.style.opacity = ''; });
        cont.style.pointerEvents = "auto";
        cont.classList.remove('input-disabled-safe');
    } else if (cont.classList.contains('multi-mode-container')) {
        // 多答: 答えの一覧はみんなが見るものなので薄くしない（手書き欄・送信だけ薄く）
        cont.style.opacity = "1";
        [...cont.children].forEach(ch => { if (!ch.classList.contains('player-multi-grid')) ch.style.opacity = '0.4'; });
        cont.style.pointerEvents = "auto";
        cont.classList.add('input-disabled-safe');
    } else if (cont.querySelector('.fl-grab')) {
        // 流れる4択の早い者勝ち: 締め切った時は、取った人の名前と〇を見せている所
        cont.style.opacity = "1";
        cont.style.pointerEvents = "auto";
    } else if (cont.querySelector('.answer-btn.btn-selected')) {
        // 選んだ札は明るいまま、ほかだけ暗く（順番で答えた後、全部同じに暗くなり選んだ物が分からなかった — テスター60）
        cont.style.opacity = "1";
        cont.style.pointerEvents = "auto";
        cont.classList.add('input-disabled-safe', 'pl-pick-dim');
        cont.querySelectorAll('.answer-btn:not(.btn-selected)').forEach(b => { b.style.opacity = '0.35'; b.style.filter = 'grayscale(70%) brightness(0.5)'; });
    } else {
        cont.style.opacity = "0.4"; // 薄くする
        cont.style.pointerEvents = "auto"; // スクロールは可能にする
        cont.classList.add('input-disabled-safe');
    }
}

function showLoserMessage(lobby, buzzArea) {
    // 「不正解」は画面上の状態の帯（renderStateBanner）で大きく出す
    buzzArea.classList.add('hidden');
    // クイズエリアは隠さない（見学できるように）
}


// 数字予想（numgame）: 自分の番に項目をタップして選ぶ（近づけた人が勝ちは
// ストップも可）。選んだ項目は players/{me}/ngPick に書き、出題者側が処理する。
let _ngPendingSeq = null;
function renderPlayerNumGame(st, p) {
    const ng = st.ng || {};
    let box = document.getElementById('player-numgame');
    if (!box) {
        box = document.createElement('div');
        box.id = 'player-numgame';
        const gv = document.getElementById('player-game-view');
        const bar = document.getElementById('player-status-bar');
        gv.insertBefore(box, bar ? bar.nextSibling : gv.firstChild);
    }
    box.classList.remove('hidden');
    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const unit = esc(ng.unit || '');
    const isBJ = ng.rule !== 'burst';
    const items = ng.items || [];
    const values = ng.values || {};
    const used = new Set((ng.used || []).map(Number));
    const out = ng.out || {};
    const myTotal = (ng.totals || {})[myPlayerId] || 0;
    const isMyTurn = ng.turn === myPlayerId && !ng.finished;
    // 選んだ後、出題者側が処理するまでは押せないように
    if (_ngPendingSeq !== null && ng.seq !== _ngPendingSeq) _ngPendingSeq = null;
    const canPick = isMyTurn && !ng.resolved && !out[myPlayerId] && _ngPendingSeq === null;

    let status;
    if (ng.finished && !ng.showResult) {
        // 司会者が「結果発表」を押すまでは勝ち負けを出さない（モニターと同じ時に出す）
        status = `<div class="ng-status">ゲーム終了</div>`;
    } else if (ng.finished) {
        const r = ng.result || {};
        const iWon = (r.winners || []).includes(myName);
        const iLost = !isBJ && r.loser === myName;
        status = `<div class="ng-status ${iWon ? 'win' : (iLost || isBJ) ? 'lose' : ''}">${isBJ ? (iWon ? 'あなたの勝ち！' : '結果発表') : (iLost ? 'あなたの負け…' : 'セーフ！')}<small>${esc(r.text || '')}</small></div>`;
    } else if (isMyTurn && ng.resolved) {
        status = `<div class="ng-status">選択済み</div>`;
    } else if (isMyTurn) {
        status = `<div class="ng-status mine">あなたの番</div>`;
    } else if (out[myPlayerId]) {
        status = `<div class="ng-status">${out[myPlayerId] === 'bust' ? '目標を超えました…' : 'ストップしました'}（${myTotal}${unit}）</div>`;
    } else {
        status = `<div class="ng-status">${esc((ng.names || {})[ng.turn] || 'ほかの人')} さんの番です</div>`;
    }
    const score = isBJ
        ? `あなたの合計 <b>${myTotal}${unit}</b> ／ 目標 ${ng.target}${unit}`
        : `全体の合計 <b>${ng.shared || 0}${unit}</b> ／ ${ng.target}${unit} を超えたら負け`;

    box.innerHTML = `
        <div class="ng-head"><div class="ng-theme">${esc(ng.theme || '')}</div><div class="ng-score">${score}</div></div>
        ${status}
        ${isBJ && canPick && ng.canStop !== false ? '<button type="button" class="ng-stand-btn">ここでストップ</button>' : ''}
        <div class="ng-grid${items.length > 30 ? ' ng-dense' : ''}">${items.map((name, i) => {
            const u = used.has(i);
            const no = items.length > 30 ? `<i>No.${String(i + 1).padStart(items.length >= 100 ? 3 : 2, '0')}</i>` : '';
            return `<button type="button" class="ng-item ${u ? 'used' : ''}" data-i="${i}" ${u || !canPick ? 'disabled' : ''}>
                ${no}<span>${esc(name)}</span>${u ? `<b>${values[i] ?? ''}${unit}</b>` : ''}</button>`;
        }).join('')}</div>`;
    box.querySelectorAll('.ng-item:not(.used)').forEach(b => {
        b.onclick = () => {
            if (!canPick) return;
            const i = parseInt(b.dataset.i);
            // 1回タップで決定（2026-12-19 持ち主: 択一とそろえる。ストップだけは2回押す）
            _ngPendingSeq = ng.seq || 0;
            window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/ngPick`).set({ idx: i, t: firebase.database.ServerValue.TIMESTAMP });
            renderPlayerNumGame(st, p);
        };
    });
    const stand = box.querySelector('.ng-stand-btn');
    if (stand) stand.onclick = () => {
        if (!stand.classList.contains('ng-armed')) {
            stand.classList.add('ng-armed');
            stand.textContent = `もう一度押すとストップ（合計 ${myTotal}${ng.unit || ''}）`;
            return;
        }
        _ngPendingSeq = ng.seq || 0;
        window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/ngPick`).set({ stand: true, t: firebase.database.ServerValue.TIMESTAMP });
        renderPlayerNumGame(st, p);
    };
}

// 自分の解答を短い文字で（解答済みの表示用）— 手書きは「手書きの解答」
function describeMyAnswer(ans) {
    if (ans === null || ans === undefined || ans === '') return '';
    const q = currentQuestion || {};
    const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // 手書きは書いた絵をそのまま小さく（「手書きの解答」の字だけで、何を書いたか分からなかった — テスター88）
    if (typeof ans === 'string' && ans.startsWith('data:image')) return `<img class="pl-my-hw" src="${ans}" alt="手書きの解答">`;
    if (q.sides) return window.App.Flow.twoText(q, ans).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    if (q.type === 'choice') {
        const arr = Array.isArray(ans) ? ans : [ans];
        return arr.map(a => { const i = parseInt(a); return isNaN(i) ? esc(a) : plChoiceText(q, i); }).join('<i class="pl-sep"></i>'); // 〇✕は記号（A/B）を付けない
    }
    if (q.type === 'sort' && typeof ans === 'string') {
        const RPk = window.App.RankPick;
        // 予想は、券種（ルーレットは張った所）と賭けた点も（前は札が空・券種と点が出なかった 2026-12-28 持ち主）
        const head = plBetHead(q, localPlayerData);
        if (q.rp === 'rl' && RPk) return `${head}<span class="sort-res-list"><span class="sort-res-item"><span>${esc(RPk.ansText(q, ans))}</span></span></span>`;
        return head + sortOrderText(ans, null, !!(q.rp && q.rp !== 'hb' && RPk && RPk.unorderedFor && RPk.unorderedFor(q, localPlayerData && localPlayerData.rpBet)));
    }
    return esc(ans);
}

// 予想の札の上の行 — 券種・倍率・賭けた点（「3連単 ×100 ・ 5点」）。ルーレットは倍率と点だけ
function plBetHead(q, p) {
    const RPk = window.App && window.App.RankPick;
    if (!q || !q.rp || q.rp === 'hb' || !RPk) return '';
    const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const stakeOn = RPk.stakeOn(roomConfig, q);
    const ans = p && p.lastAnswer;
    let name = '', x = null;
    if (q.rp === 'rl') { x = stakeOn && window.App.Roulette ? window.App.Roulette.odds(roomConfig, ans, q) : null; }
    else {
        const key = RPk.betKeyOf(q, p && p.rpBet);
        const b = key && RPk.bet(key, RPk.topN(q, roomConfig), (q.c || []).length);
        name = b ? b.name : '';
        x = stakeOn && key ? RPk.odds(q, key, ans) : null;
    }
    const stake = stakeOn ? RPk.betBy(p) : 0;
    const bits = [name, x ? `×${x}` : '', stake ? `${stake}点` : ''].filter(Boolean);
    return bits.length ? `<span class="pl-bet-head">${esc(bits.join('  '))}</span>` : '';
}

function handleNormalResponseUI(p, quizArea, waitMsg) {
    // 流れる問題は、流れている物を最後まで見せる。押したボタンは flow_quiz.js が片づけるので、「変更」は出さない
    //   （前は「変更」が出て、押しても何も起きなかった — 流れた物はもう選べない）
    const REf = window.App.RuleEngine, fk = REf ? REf.flowKind(roomConfig, currentQuestion) : null;
    if (fk) {
        quizArea.classList.remove('hidden');
        document.getElementById('change-btn-area')?.remove();
        if (REf.grabOn(roomConfig, currentQuestion)) { if (waitMsg) waitMsg.classList.add('hidden'); return; } // 早い者勝ち: 取った物はカードの所に出る
        const a = localStatus.step === 'closed' ? REf.flowFinal(roomConfig, currentQuestion, p.lastAnswer) : p.lastAnswer;
        if (fk === 'pick' && REf.answered(roomConfig, currentQuestion, a)) plMine(waitMsg, a);
        else if (waitMsg) waitMsg.classList.add('hidden');
        return;
    }
    // 既に解答済みなら待機表示
    if (p.lastAnswer != null) {
        // 選び直せるのは受付中だけ（解答を表示・締め切りのあとも「選び直す」が出たままで、押しても何も起きなかった 2026-12-19）
        const stillOpen = ['question', 'answering', 'reveal_q'].includes(localStatus.step);
        // 判定が済んだ答え・順番や早押しで答えた答えは選び直せない（カードで自動判定の後も「選び直す」が出ていた 2026-12-20 16時）
        const canChange = (p.lastResult === null || p.lastResult === undefined) && !['turn', 'buzz', 'nominate'].includes(roomConfig.mode);
        if (roomConfig.normalLimit === 'unlimited' && stillOpen && canChange) {
            // 択一は選んだ札に印を付けてその場に残す。並べ替え・順位予想・書く形式は入力の欄を隠して「解答済み」だけ
            //   （前は送った後も並びとボタンが残り、下に同じ並びの「解答済み」が出て2回並んでいた 2026-12-20 17時）
            const keepInPlace = !!currentQuestion && (currentQuestion.type === 'choice' || /^(multi|ranking)/.test(currentQuestion.type || ''));
            if (isReanswering) {
                quizArea.classList.remove('hidden');
                if (currentQuestion && currentQuestion.rp && window.App.RankPick && window.App.RankPick._reopen) window.App.RankPick._reopen();
                unlockChoices();
                const area = document.getElementById('change-btn-area');
                if (area) area.innerHTML = '';
            } else {
                lockChoices(p.lastAnswer);
                if (!keepInPlace) quizArea.classList.add('hidden');
                // 選んだことが分かるように — 締め切りまでは選び直せる
                // 上のランプが「解答済み」。択一は選んだキーが光ったまま（鍵の印）なので札は出さない。ほかは自分の答えを小さな札で
                plMine(waitMsg, p.lastAnswer);
                let area = document.getElementById('change-btn-area');
                if (!area) { area = document.createElement('div'); area.id = 'change-btn-area'; waitMsg.insertAdjacentElement('afterend', area); }
                if (!area.querySelector('.pl-change-btn')) {
                    area.innerHTML = `<button type="button" class="pl-change-btn">${PL.ic('refresh', 16)}変更</button>`; // 書く形も「変更」にそろえる（前は「書き直し」2026-12-25 朝）
                    area.querySelector('.pl-change-btn').onclick = () => { isReanswering = true; updateUI(); };
                }
            }
        } else {
            // 解答済み＆修正不可
            // 多答・ランキングは答えのマスを見せたまま（前は形式の名前 multi_written などで外れ、送るとマスが隠れた 2026-12-19 試した人）
            const isMulti = !!currentQuestion && /^(multi|ranking)/.test(currentQuestion.type || '');
            if (!isMulti) quizArea.classList.add('hidden');

            plMine(waitMsg, p.lastAnswer); // 上のランプが「解答済み」

            if (isMulti) {
                const oralArea = document.getElementById('player-oral-done-area');
                if (oralArea) oralArea.classList.add('hidden');
                // 書く欄と送信は隠し、答えのマスだけ見せる（判定を待つ間）
                quizArea.querySelectorAll('.pm-input').forEach(e => e.classList.add('hidden'));
            }
        }
    } else {
        unlockChoices();
        quizArea.querySelectorAll('.pm-input').forEach(e => e.classList.remove('hidden'));
        let area = document.getElementById('change-btn-area');
        if (area) area.innerHTML = '';
        // 択一で答え直せるルールの時は、「変更」が出る場所を先に空けておく（答えた後に選択肢が上へ動いた 2026-12-22 夜）
        const willChange = !!currentQuestion && currentQuestion.type === 'choice' && roomConfig.normalLimit === 'unlimited'
            && !['turn', 'buzz', 'nominate'].includes(roomConfig.mode) && ['question', 'answering', 'reveal_q'].includes(localStatus.step);
        if (willChange && !area && waitMsg) { area = document.createElement('div'); area.id = 'change-btn-area'; waitMsg.insertAdjacentElement('afterend', area); }
        if (area) area.classList.toggle('is-reserved', willChange);

        // 多答の「口頭で解答」の帯は押しても何も起きないので出さない（上の帯が同じことを言う）
    }
}


function renderBlackjackCards(st, p) {
    const container = document.getElementById('player-input-container');
    if (!container) return;

    const cards = st.bjCards || [];
    const usedCards = st.bjUsedCards || [];
    const myTotal = p.bjTotal || 0;
    const target = st.bjTarget || 21;
    const myCardHistory = Array.isArray(p.bjCardHistory) ? p.bjCardHistory : [];
    const isMyTurn = (st.currentAnswerer === myPlayerId);

    // Score color
    const diff = target - myTotal;
    let scoreColor = '#16a34a';
    if (myTotal > target) scoreColor = '#dc2626';
    else if (myTotal === target) scoreColor = '#d97706';
    else if (diff <= 3) scoreColor = '#ea580c';

    // Already answered this turn
    if (p.lastAnswer !== null && p.lastAnswer !== undefined) {
        const isStandAnswer = (p.lastAnswer === 'stand');
        const pickedIdx = parseInt(p.lastAnswer);
        const pickedName = (!isStandAnswer && pickedIdx >= 0 && pickedIdx < cards.length) ? cards[pickedIdx] : null;
        container.innerHTML = `
            <div style="padding:20px 16px;font-family:sans-serif;display:flex;flex-direction:column;gap:14px;">
                <div style="background:${isStandAnswer ? 'rgba(124,58,237,0.08)' : 'rgba(22,163,74,0.08)'};border:1.5px solid ${isStandAnswer ? 'rgba(124,58,237,0.3)' : 'rgba(22,163,74,0.3)'};border-radius:16px;padding:16px;text-align:center;">
                    <div style="font-size:0.8em;font-weight:700;letter-spacing:0.1em;color:${isStandAnswer ? 'var(--pl-accent, #7c3aed)' : '#16a34a'};margin-bottom:8px;">${isStandAnswer ? 'スタンドしました' : '✓ パネルを選択しました'}</div>
                    ${pickedName ? `<div style="font-size:2em;font-weight:900;color:#d97706;">${pickedName}</div>` : ''}
                </div>
                <div style="text-align:center;color:#9ca3af;font-size:0.85em;">発表を待っています...</div>
            </div>`;
        return;
    }

    const progress = Math.min((myTotal / target) * 100, 100);

    container.innerHTML = `
        <div style="padding:16px 14px;font-family:sans-serif;display:flex;flex-direction:column;gap:14px;">

            <!-- Score display -->
            <div style="background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:16px;padding:14px 16px;">
                <div style="display:flex;justify-content:center;align-items:baseline;gap:8px;margin-bottom:10px;">
                    <span style="font-size:2.8em;font-weight:900;color:${scoreColor};line-height:1;">${myTotal}</span>
                    <span style="color:#94a3b8;font-size:1.2em;">/</span>
                    <span style="font-size:1.5em;font-weight:700;color:#d97706;">${target}</span>
                </div>
                <div style="background:#e2e8f0;border-radius:999px;height:8px;overflow:hidden;margin-bottom:6px;">
                    <div style="height:100%;width:${progress}%;background:${scoreColor};border-radius:999px;transition:width 0.6s ease;box-shadow:0 0 6px ${scoreColor}66;"></div>
                </div>
                <div style="text-align:center;font-size:0.78em;color:#94a3b8;font-weight:600;">
                    ${myTotal > target ? 'バースト' : myTotal === target ? 'ピタリ！' : `あと ${diff} pt`}
                </div>
            </div>

            <!-- My hand -->
            ${myCardHistory.length > 0 ? `
            <div style="background:#fefce8;border:1.5px solid #fef08a;border-radius:12px;padding:10px 12px;">
                <div style="font-size:0.72em;font-weight:700;letter-spacing:0.1em;color:#a16207;margin-bottom:8px;">MY HAND</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${myCardHistory.map(c => `
                        <div style="background:#fff;border:1.5px solid #fde68a;border-radius:8px;padding:4px 10px;display:flex;align-items:center;gap:5px;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
                            <span style="color:#92400e;font-weight:700;font-size:0.9em;">${c.name}</span>
                            <span style="color:#d97706;font-size:0.75em;font-weight:600;">+${c.value}</span>
                        </div>`).join('')}
                </div>
            </div>` : ''}

            <!-- Panels grid (only on my turn) -->
            ${isMyTurn ? `
            <div>
                <div style="font-size:0.72em;font-weight:700;letter-spacing:0.1em;color:#64748b;margin-bottom:8px;">PANELS — タップして選択</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                    ${cards.map((cardName, idx) => {
                        const isUsed = usedCards.includes(idx);
                        const val = currentQuestion && currentQuestion.values ? (currentQuestion.values[idx] !== undefined ? currentQuestion.values[idx] : '') : '';
                        return `
                            <button class="bj-card-btn" data-idx="${idx}" ${isUsed ? 'disabled' : ''}
                                style="padding:18px 10px;border-radius:14px;border:2px solid ${isUsed ? '#e2e8f0' : '#d97706'};background:${isUsed ? '#f1f5f9' : '#fffbeb'};color:${isUsed ? '#cbd5e1' : '#92400e'};font-weight:800;cursor:${isUsed ? 'not-allowed' : 'pointer'};opacity:${isUsed ? '0.5' : '1'};box-shadow:${isUsed ? 'none' : '0 4px 12px rgba(217,119,6,0.12)'};transition:all 0.15s;text-align:center;width:100%;">
                                <div style="font-size:1.1em;font-weight:900;">${cardName}</div>
                                ${val !== '' ? `<div style="font-size:0.75em;margin-top:4px;color:${isUsed ? '#cbd5e1' : '#d97706'};">${val}pt</div>` : ''}
                            </button>`;
                    }).join('')}
                </div>
            </div>

            <!-- Stand button -->
            <button id="bj-stand-btn" style="width:100%;padding:16px;border-radius:14px;border:2px solid color-mix(in srgb, var(--pl-accent, #7c3aed) 30%, transparent);background:color-mix(in srgb, var(--pl-accent, #7c3aed) 6%, transparent);color:var(--pl-accent, #7c3aed);font-size:1em;font-weight:700;cursor:pointer;letter-spacing:0.04em;transition:all 0.2s;">
                スタンド（このまま勝負）
            </button>
            ` : `
            <!-- Not my turn -->
            <div style="text-align:center;padding:24px;color:#94a3b8;font-size:0.9em;background:#f8fafc;border-radius:14px;border:1.5px solid #e2e8f0;">
                
                ${st.currentAnswererName ? `<strong style="color:#64748b;">${st.currentAnswererName}</strong> さんの番` : 'ほかの人の番'}
            </div>`}
        </div>`;

    // Event listeners
    container.querySelectorAll('.bj-card-btn:not([disabled])').forEach(btn => {
        btn.addEventListener('touchstart', () => { btn.style.transform = 'scale(0.96)'; btn.style.boxShadow = '0 0 0 3px rgba(217,119,6,0.25)'; }, { passive: true });
        btn.addEventListener('touchend', () => { btn.style.transform = ''; btn.style.boxShadow = ''; });
        btn.onclick = () => {
            const idx = parseInt(btn.getAttribute('data-idx'));
            submitAnswer(myRoomId, myPlayerId, idx);
        };
    });
    const standBtn = container.querySelector('#bj-stand-btn');
    if (standBtn) {
        standBtn.addEventListener('touchstart', () => { standBtn.style.background = 'rgba(124,58,237,0.15)'; }, { passive: true });
        standBtn.addEventListener('touchend', () => { standBtn.style.background = 'rgba(124,58,237,0.06)'; });
        standBtn.onclick = () => submitAnswer(myRoomId, myPlayerId, 'stand');
    }
}

// 並べ替えの順番を「A 平安 → B 鎌倉 → …」の形に（前は「1. 1　2. 2」のように番号と項目が混ざって読みにくかった）
// 「不正解」に添える減点（「 −1点」）。減っていなければ空
function loseDeltaText() {
    return _lastLoseDelta < 0 && plScoreOn() ? `　${_lastLoseDelta}点`.replace('-', '−') : '';
}
function sortOrderText(letters, mark, unordered) {
    const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const c = (currentQuestion && currentQuestion.c) || [];
    // 予想の枠連は枠番の2けた（「36」）
    //   その枠の候補の名前も（前は「3 枠」だけ 2026-12-28）
    if (/^\d+$/.test(String(letters || ''))) {
        const W = window.App.RankPick ? window.App.RankPick.wakuOf(c.length) : [];
        return `<span class="sort-res-list">${String(letters).split('').map(d => `<span class="sort-res-item"><b class="sr-waku">${d}枠</b><span>${esc(c.filter((_, k) => String(W[k]) === d).join('・'))}</span></span>`).join('')}</span>`;
    }
    // 1行に1つ、上から順に（矢印でつなぐと、行の切れ目で矢印だけが残って読みにくかった）
    //   mark(ch, i) … 部分点の時に、合った物 'hit'・外れた物 'miss'（外れた物だけ取り消し線）
    const unit = window.App.RankUnit(currentQuestion) && '<small>位</small>';
    const rows = String(letters || '').split('').filter(ch => /[A-Z]/.test(ch)).map((ch, i) => {
        const txt = c[ch.charCodeAt(0) - 65];
        const m = mark ? mark(ch, i) : '';
        // 外れた行には本当の順番（前は✕だけで、何位だったか分からなかった 2026-12-25 朝）
        const tp = m === 'miss' && mark && mark.right && !unordered ? mark.right.indexOf(ch) + 1 : 0;
        const truth = tp > 0 ? `<small class="sr-true">正解 ${tp}${currentQuestion && currentQuestion.rp ? '位' : '番目'}</small>` : '';
        // 順不同の券種（顔ぶれ）は順位の番号を付けない（1・2と付き、順番も当てる形に見えた — テスター92）
        return `<span class="sort-res-item${m ? ' is-' + m : ''}">${unordered ? '' : `<i>${i + 1}${unit}</i>`}<b>${window.App.SortMark(currentQuestion, ch.charCodeAt(0) - 65)}</b><span>${esc(txt)}</span>${truth}${m ? `<em class="sr-mk">${PL.ic(m === 'hit' ? 'check' : 'wrong', 16)}</em>` : ''}</span>`;
    }).join('');
    return `<span class="sort-res-list">${rows}</span>`;
}

// 並べ替え・順位予想の部分点で、自分の答えのどれが合ったか（順位予想の顔ぶれは上位に入っていれば合い、ほかは同じ位置なら合い）
function sortHitMark(q, bet) {
    const RP = window.App && window.App.RankPick;
    const right = q.rp && RP && RP.correctStr ? RP.correctStr(q)
        : Array.isArray(q.correct) ? q.correct.map(i => String.fromCharCode(65 + Number(i))).join('') : String(q.correct || '');
    const any = !!(q.rp && q.rp !== 'hb' && RP && RP.unorderedFor && RP.unorderedFor(q, bet)); // 顔ぶれなど順不同の券種
    const f = (ch, i) => (any ? right.includes(ch) : right[i] === ch) ? 'hit' : 'miss';
    f.right = right;
    return f;
}

// 答えを端末から送る形（口で答える形・早押し以外）で、何も送っていない
function plUnanswered(p) {
    const q = currentQuestion || {};
    if (!(p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === '')) return false;
    if (/_oral$|^assoc|^multi|^ranking/.test(q.type || '') || q.panel) return false;
    return (roomConfig && roomConfig.mode) === 'normal';
}
// 正解の発表の直後、司会者の判定（〇✕）が届くまでの一瞬は前の画面のまま待つ（前は「正解」の見出しと答えだけが約1秒出てから〇✕に変わった 2026-12-26 朝）
//   判定が来ない形（口で答える・判定しない）でも出せるよう、待つのは最初の2.5秒まで
let _resWait = { qi: null, at: 0, timer: null, had: null };
function plWaitForJudge(p) {
    const st = localStatus || {};
    if (p && p.lastResult) _resWait.had = st.qIndex;
    if (!p || p.lastResult || st.step !== 'reveal_correct' || roomConfig.mode !== 'normal') return false;
    // 判定を出した後に判定が消えた＝次の問題へ進むところ。〇✕を消して「正解」の字だけにしない（前は次の問題へで2秒ほど出た）
    if (_resWait.had === st.qIndex) return true;
    if (_resWait.qi !== st.qIndex) {
        if (_resWait.timer) clearTimeout(_resWait.timer);
        _resWait = { qi: st.qIndex, at: Date.now(), had: _resWait.had, timer: setTimeout(() => { _resWait.timer = null; updateUI(); }, 2600) };
    }
    return Date.now() - _resWait.at < 2500;
}
function renderResultScreen(p) {
    p = plQOutcome(p);
    if (plWaitForJudge(p)) return;
    const gameView = document.getElementById('player-game-view');
    if (gameView) gameView.classList.remove('multi-layout-active');

    const ansBox = document.getElementById('player-input-container');
    ansBox.style.opacity = "1";
    ansBox.style.pointerEvents = "auto";
    ansBox.classList.remove('input-disabled-safe'); // ensure no scroll lock
    let correctText = "";
    if (currentQuestion.sides) correctText = window.App.Flow.twoList(currentQuestion);
    else if (currentQuestion.type === 'choice') {
        if (Array.isArray(currentQuestion.correct)) {
            correctText = currentQuestion.correct.map(i => plChoiceText(currentQuestion, i)).join('<i class="pl-sep"></i>');
        } else {
            const idx = currentQuestion.correctIndex !== undefined ? currentQuestion.correctIndex : currentQuestion.correct;
            correctText = plChoiceText(currentQuestion, idx); // 〇✕は記号を付けない（前は「[A] 〇」）
        }
    } else if (currentQuestion.type === 'letter_select' && currentQuestion.steps) {
        correctText = currentQuestion.steps.map(s => s.correct).join('');
    } else if (currentQuestion.type === 'sort' && currentQuestion.rp === 'rl' && App.RankPick) {
        correctText = String(App.RankPick.correctText(currentQuestion, roomConfig)).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    } else if (currentQuestion.type === 'sort') {
        const correctStr = Array.isArray(currentQuestion.correct) ? currentQuestion.correct.map(idx => String.fromCharCode(65 + Number(idx))).join('') : String(currentQuestion.correct || '');
        correctText = sortOrderText(currentQuestion.rp && App.RankPick ? correctStr.slice(0, App.RankPick.revealLen(currentQuestion, roomConfig)) : correctStr);
    } else if (currentQuestion.type && (currentQuestion.type.startsWith('multi') || currentQuestion.type.startsWith('ranking') || currentQuestion.type.startsWith('assoc'))) {
        const isRanking = currentQuestion.type.startsWith('ranking');
        const isAssoc = currentQuestion.type.startsWith('assoc');
        const revealed = localStatus.revealedMulti || {};
        const choices = currentQuestion.c || [];

        // 白い答えの札の中に出すので、遊ぶ画面の一覧（紫の背景用の白い字）とは別の部品にする
        // （前は開いていないヒントが白地に白字で読めなかった 2026-12-21 朝）
        let gridHtml = '<div class="result-list">';
        choices.forEach((choice, i) => {
            const isRevealed = revealed[i];
            const indexLabel = isRanking ? `${i + 1}位` : `${i + 1}`;
            const byName = isRevealed && !isAssoc && localStatus.multiBy && localStatus.multiBy[i] ? String(localStatus.multiBy[i]).replace(/</g, '&lt;') : '';
            gridHtml += `<div class="result-list-item${isRevealed ? ' is-revealed' : ''}"><span class="result-list-index">${indexLabel}</span><span class="result-list-text">${choice}</span>${byName ? `<small class="result-list-by">${byName}</small>` : ''}</div>`;
        });
        gridHtml += '</div>';

        if (isAssoc) {
            // 答えを大きく、ヒントはその下に小さく（前は「[正解] すし」と札が付いていた）
            correctText = `<div class="result-assoc-answer">${currentQuestion.correct}</div>${gridHtml}`;
        } else {
            correctText = gridHtml;
        }
    } else {
        // 別解は「 / 」で区切る（モニターと同じ。前は「竹,笹」とカンマで出ていた 2026-12-20 16時）
        correctText = window.App.Deck.answer(currentQuestion);
    }

    // 部分点（並べ替え・順位予想で一部合った）— 「不正解」とは出さず、合った物は取り消し線にしない（2026-12-19 持ち主の通し試し）
    const partial = p.lastResult === 'lose' && Number(p.partialHits) > 0;
    // 流れる4択の早い者勝ち: 取った誤答のカード（正解を取った人も、その分の点が引かれている）
    const REg = window.App.RuleEngine, grabMiss = REg.grabOn(roomConfig, currentQuestion) ? REg.flowMarks(currentQuestion, p.lastAnswer).filter(x => !x.ok).map(x => x.i) : null;
    let myAnsText = p.lastAnswer || "(未解答)";
    if (p.lastAnswer !== null) {
        if (currentQuestion.sides) myAnsText = window.App.Flow.twoList(currentQuestion, p.lastAnswer, !!p.lastResult);
        else if (grabMiss) myAnsText = describeMyAnswer(grabMiss);
        else if (currentQuestion.type === 'choice') {
            // 複数正解は選んだ物を全部（前は1つ目だけだった 2027-01-01）
            const mine = (p.lastAnswer && typeof p.lastAnswer === 'object' ? Object.values(p.lastAnswer) : [p.lastAnswer]).map(x => parseInt(x)).filter(i => !isNaN(i) && currentQuestion.c && currentQuestion.c[i] !== undefined);
            if (mine.length) myAnsText = mine.map(i => plChoiceText(currentQuestion, i)).join('<i class="pl-sep"></i>');
        } else if (currentQuestion.type === 'sort' && currentQuestion.rp === 'rl' && window.App.RankPick) {
            myAnsText = String(window.App.RankPick.ansText(currentQuestion, p.lastAnswer)).replace(/&/g, '&amp;').replace(/</g, '&lt;');
        } else if (currentQuestion.type === 'sort') {
            const RPk = window.App.RankPick;
            const unord = !!(currentQuestion.rp && currentQuestion.rp !== 'hb' && RPk && RPk.unorderedFor && RPk.unorderedFor(currentQuestion, p.rpBet));
            // 外れた時は、外れた物だけ取り消し線（部分点なしでも合った物まで赤い線にしない F4）。全部合った時も行ごとに✓（2026-12-25 朝）
            myAnsText = sortOrderText(String(p.lastAnswer), p.lastResult ? sortHitMark(currentQuestion, p.rpBet) : null, unord);
        } else if (typeof p.lastAnswer === 'string' && p.lastAnswer.startsWith('data:image')) {
            // 手書き（記述式）— 描いた画像をそのまま表示。
            myAnsText = `<img src="${p.lastAnswer}" style="max-width:100%; max-height:140px; border-radius:8px; background:#fff;">`;
        }
    }

    let judgeHtml = '';
    // カードのドボンで自分が引いていない時は、だれが引いたか（前はだれのドボンか分からなかった 2026-12-26 朝）
    let dobWho = '';
    if (currentQuestion.mode === 'dobon' || currentQuestion.mode === 'multi' || roomConfig.mode === 'dobon') {
        const traps = (Array.isArray(currentQuestion.correct) ? currentQuestion.correct : [currentQuestion.correct]).map(Number);
        const tb = (localStatus && localStatus.takenBy) || {};
        const names = traps.map(i => tb[i]).filter(n => n && n !== (p.name || ''));
        if (names.length) dobWho = `<span class="pl-chip">${PL.ic('user', 15)}${String(names.join('・')).replace(/</g, '&lt;')}</span>`;
    }
    // 数字予想（近い数）は正解との差で決まるので、「不正解」の✕ではなく差を出す。差0は「ピタリ！」（2026-12-21 朝。モニターの「2位 差276」と食い違っていた）
    const REn = window.App && window.App.RuleEngine;
    const isNearQ = !!(REn && REn.isNear && REn.isNear(roomConfig, currentQuestion));
    const nearD = isNearQ && p.lastAnswer !== null && p.lastAnswer !== undefined ? REn.nearDiff(currentQuestion, p.lastAnswer) : null;
    const isDobR = currentQuestion.mode === 'dobon' || currentQuestion.mode === 'multi' || roomConfig.mode === 'dobon';
    // 結果は「大きな印・1語・入った点」の3つ（2026-12-22 新しい型。前は印・黒縁の札・白いカード2枚）
    const badge = (cls, word) => `<div class="result-badge ${cls}">${word}</div>`; // 試験（survival_flow）が .result-badge の文字を読む
    // 予想（競馬・ルーレット）は「的中／ハズレ」と、券種・倍率・賭けた点（2026-12-28 持ち主）
    const isBetQ = !!(currentQuestion.type === 'sort' && currentQuestion.rp && currentQuestion.rp !== 'hb');
    const betHead = isBetQ ? plBetHead(currentQuestion, p) : '';
    const betChip = betHead ? `<span class="pl-chip">${betHead}</span>` : '';
    // 自分の答えが正解そのものか。数字予想は、一番近くて勝った人の数も正解とは違う（前は差76でも正解の数に自分の印が付き、ぴったり当てたように見えた 2027-01-01 持ち主）
    const nearOff = isNearQ && nearD !== null && nearD > 0;
    // 正解と自分の答えを別の行にするか — 数字予想のほか、正解の数で競って勝った人も、全部は当てていないことがある
    const mineOff = nearOff || (plMost() && REn.mostHits(currentQuestion, p.lastAnswer) < currentQuestion.correct.length);
    if (p.lastResult === 'win' && !nearOff) {
        judgeHtml = `${PL.stamp('good')}${badge('badge-correct', isDobR ? 'セーフ' : nearD === 0 ? 'ピタリ！' : isBetQ ? '的中' : '正解')}${PL.gain(p)}${betChip}`;
    } else if (isNearQ && nearD !== null) {
        // 差を大きく。正解と自分の数を線の上に並べて、どれだけ離れたかを絵で（勝った人も外れた人も同じ形。違うのは〇✕と点だけ）
        const nearIsDate = REn.isNearDate(currentQuestion); // 日付は線の絵を出さない（数として並べられない）
        const right = nearIsDate ? NaN : Number(String(Array.isArray(currentQuestion.correct) ? currentQuestion.correct[0] : currentQuestion.correct).replace(/[^\d.\-]/g, ''));
        const mine = Number(String(p.lastAnswer).replace(/[^\d.\-]/g, ''));
        const line = isFinite(right) && isFinite(mine) && right !== mine ? (() => {
            const lo = Math.min(right, mine), hi = Math.max(right, mine);
            const pos = (v) => hi === lo ? 50 : 18 + (v - lo) / (hi - lo) * 64;
            return `<div class="pl-numline${p.lastResult === 'win' ? ' is-win' : ''}"><i class="nl-bar" style="left:${pos(lo)}%; width:${pos(hi) - pos(lo)}%"></i>`
                + `<span class="nl-pt is-ok" style="left:${pos(right)}%"><b>${right}</b><i></i></span>`
                + `<span class="nl-pt is-me" style="left:${pos(mine)}%"><b>${mine}</b><i>${PL.ic('user', 12)}</i></span></div>`;
        })() : '';
        // 外れた人には✕と+0点（前は差だけで、当たったのか外れたのか分からなかった 2026-12-22 夜）
        const miss = p.lastResult === 'lose';
        const zero = miss && !PL.loss() ? PL.zero() : '';
        const diffT = `${nearD}${nearIsDate ? '日' : ''}`; // 超えて失格した人は、「不正解」と同じ赤い言葉が主役で、差は小さく（差の数が一番大きいと、いい結果に見えた 2027-01-01 持ち主）
        // 差0は判定が届く前でも「ピタリ！」（前は発表の瞬間に約1秒「差 0」の画面が出てから「ピタリ！」に変わった 2026-12-30 朝）
        if (nearD === 0 && !miss) judgeHtml = `${PL.stamp('good')}${badge('badge-correct', 'ピタリ！')}${p.lastResult === 'win' ? PL.gain(p) : ''}`;
        else judgeHtml = `${miss ? PL.stamp('bad') : p.lastResult === 'win' ? PL.stamp('good') : ''}${REn.nearOut(roomConfig, currentQuestion, p.lastAnswer) ? `${badge('badge-wrong', '失格')}<div class="pl-diff-s">差 ${diffT}</div>` : `<div class="pl-diff-k">差</div>${badge('badge-partial pl-diff', diffT)}`}${line}${miss ? PL.loss() || zero : PL.gain(p)}`;
    } else if (partial) {
        const n = Number(p.partialHits) || 0;
        const total = currentQuestion.sides ? currentQuestion.c.length : currentQuestion.type === 'sort' ? String(p.lastAnswer || '').replace(/[^A-Z]/g, '').length : 0;
        const dots = total > 0 && total <= 12 ? `<div class="pl-dots">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>` : `<span class="pl-chip">${n}個</span>`;
        // 正解の数で競う: 当てたが一番ではない人（0点）
        judgeHtml = plMost() ? `${PL.stamp('part')}${badge('badge-partial', `${n}個正解`)}${PL.zero()}` : `${PL.stamp('part')}${badge('badge-partial', '部分点')}${dots}${PL.gain(p)}`;
    } else if (p.lastResult === 'lose' && !isDobR && plUnanswered(p)) {
        // 全員で答える形で何も送らなかった人は「未解答」（前は答えていないのに「不正解」と✕ 2026-12-23 朝）
        judgeHtml = `${badge('badge-wrong', '未解答')}${PL.loss()}`;
    } else if (p.lastResult === 'lose') {
        judgeHtml = `${PL.stamp(isDobR ? 'bomb' : 'bad')}${badge('badge-wrong', isDobR ? 'ドボン' : isBetQ ? 'ハズレ' : '不正解')}${dobWho}${PL.loss()}${betChip}`;
    } else if (localStatus && localStatus.gaveTo && localStatus.gaveTo.n === p.name && Number(localStatus.gaveTo.g) > 0 && plScoreOn()) {
        // 早押し「誤答◯回で相手に点」で点が入った人（正解ではないので〇は付けない）
        judgeHtml = `<div class="pl-gain"><b>+${Number(localStatus.gaveTo.g)}</b><span>点</span></div>`;
    }

    const isMultiResult = currentQuestion.type && (currentQuestion.type.startsWith('multi') || currentQuestion.type.startsWith('ranking') || currentQuestion.type.startsWith('assoc'));
    const isRows = currentQuestion.type === 'sort' || !!currentQuestion.sides; // 1行ずつ合い外れを付けて見せる答え
    const isList = isMultiResult || isRows;
    // 口頭で答える形式（多答・連想・一問一答の口頭）は答えが端末に残らないので、自分の札は出さない。未解答の時も出さない（前は取り消し線の「(未解答)」）
    const noAns = p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === '';
    const hideMyAns = noAns;
    // 並べ替え・順位予想は、自分の並びに✓✕を付けた1つの一覧（外れた時）。正解の一覧と2つ並べない
    const sortMine = isRows && !noAns && (p.lastResult === 'lose' || p.lastResult === 'win');
    // 正解の字が無い問題（司会者が口で出す早押しなど）は、空の札を出さない
    const noText = !isList && !String(correctText ?? '').trim();
    const correctHtml = noText ? '' : isList
        ? `<div class="pl-ans-list">${sortMine ? myAnsText : correctText}</div>`
        : PL.chip(correctText, isDobR ? 'bomb' : p.lastResult === 'win' && !noAns && !mineOff ? 'okmine' : 'ok');
    // カードで引いたのがドボンの札なら、ドボンの札の行だけ（前は同じ「4 浜松市」が2行並んだ 2026-12-22 夜）
    const mineIsTrap = isDobR && !noAns && (Array.isArray(currentQuestion.correct) ? currentQuestion.correct : [currentQuestion.correct]).map(Number).includes(Number(p.lastAnswer));
    const mineHtml = hideMyAns || isList || mineIsTrap || (grabMiss ? !grabMiss.length : p.lastResult === 'win' && !mineOff) ? '' : PL.chip(myAnsText, (grabMiss || p.lastResult === 'lose') && !partial && !isNearQ ? 'minebad' : 'mine');
    // 横向きでも〇✕・正解・自分の答えが一度に見えるよう、判定を左、答えを右に
    ansBox.innerHTML = `
        <div class="result-wrap${judgeHtml ? '' : ' no-judge'}">
        <div class="result-judge">${judgeHtml}</div>
        <div class="result-answers">
            ${judgeHtml || noText ? '' : `<div class="result-kicker">${isDobR ? 'ドボン' : '正解'}</div>`}
            <div class="result-correct-box${isDobR ? ' is-dobon' : ''}">${correctHtml}</div>
            ${judgeHtml ? '' : dobWho}
            ${mineHtml}
        </div>
        </div>
    `;
    document.getElementById('question-text-disp').textContent = playerQText(currentQuestion);
    showPlayerQImage(currentQuestion, myRoomId);
    document.getElementById('player-quiz-area').classList.remove('hidden');
}

// 最終結果。出している間だけ全員の点を受け取り、司会者が点を直したらすぐ変える（2027-01-02 前は開いた時に1回読むだけで、ほかの人の点は前のままだった）
const _final = { ref: null, cb: null, room: null, players: null };
function watchFinal(roomId, paint) {
    if (_final.ref && _final.room !== roomId) watchFinalOff();
    if (_final.ref) { _final.paint = paint; if (_final.players) paint(); return; }
    _final.room = roomId; _final.paint = paint;
    _final.ref = window.db.ref(`rooms/${roomId}/players`);
    // 外す時は自分の受け取り口だけ（watchLobbyRoster と同じ）
    _final.cb = _final.ref.on('value', snap => { _final.players = snap.val() || {}; _final.paint(); });
}
function watchFinalOff() {
    if (!_final.ref) return;
    _final.ref.off('value', _final.cb);
    _final.ref = _final.players = null;
}
function showFinalResult(roomId, myId, st) {
    const overlay = document.getElementById('player-ranking-overlay');
    overlay.classList.remove('hidden');

    watchFinal(roomId, () => {
        // 並べ方・順位・伏せる人は、司会者・モニターと同じ1か所から（rule_engine.js standings）
        const arr = window.App.RuleEngine.standings(_final.players, roomConfig, st && st.finalFrom).rows
            .map(({ id, p, rank, out, hide }) => ({ id, name: p.name, score: p.periodScore || 0, rank, out, hide }));
        const surv = roomConfig.gameType === 'survival';
        const outWord = roomConfig.gameType === 'winthrough' ? '失格' : '脱落';
        const unit = roomConfig.gameType === 'timerace' ? '問正解' : '点';

        const myData = arr.find(p => p.id === myId);
        if (myData) {
            const mine = myData.hide; // 上位は 3位 → 2位 → 1位 と司会者が1人ずつ発表する — まだの人は伏せる（モニターと同じ）
            // 自分の順位は金のメダル（2026-12-22 新しい型）。発表前は伏せる
            document.getElementById('player-my-rank').innerHTML = mine ? '<div class="pl-medal is-hidden"><b>？</b></div>' : myData.out ? outWord : PL.medal(myData.rank);
            document.getElementById('player-my-score').textContent = mine ? 'まもなく発表' : surv ? (myData.out ? `${myData.score}${unit}` : '勝ち残り') : `${myData.score}${unit}`;
        }

        const list = document.getElementById('player-leaderboard');
        list.innerHTML = '';
        arr.slice(0, 5).forEach((p) => {
            const div = document.createElement('div');
            div.className = "lb-row" + (p.id === myId ? " me" : "");
            div.innerHTML = p.hide
                ? `<span class="lb-rank">${p.out ? '—' : p.rank}</span><span class="lb-name">？？？</span><span class="lb-score">—</span>`
                : `<span class="lb-rank">${p.out ? '—' : p.rank}</span><span class="lb-name">${String(p.name || "").replace(/</g, "&lt;")}</span><span class="lb-score">${p.out ? outWord : surv ? '勝ち残り' : `${p.score}${unit}`}</span>`;
            list.appendChild(div);
        });
    });
}

let _choicePaint = null; // 「送信」で送る択一の、今選んである物の描き直し（renderPlayerQuestion が入れる）
function lockChoices(selectedIndex) {
    const footer = document.getElementById('choice-submit-footer');
    if (footer) footer.style.display = 'none';
    const btns = document.querySelectorAll('.answer-btn');
    btns.forEach(btn => {
        btn.disabled = true;
        btn.style.filter = '';
        if (btn.dataset.ans == selectedIndex) {
            btn.classList.add('btn-selected');
            btn.classList.remove('btn-dimmed');
            btn.style.opacity = '1';
        } else {
            btn.classList.add('btn-dimmed');
            btn.classList.remove('btn-selected');
        }
    });
}

function unlockChoices() {
    const btns = document.querySelectorAll('.answer-btn');
    btns.forEach(btn => {
        btn.disabled = false;
        btn.classList.remove('btn-selected', 'btn-dimmed');
    });
    if (_choicePaint) _choicePaint(); // 「送信」で送る択一は、選んである物の印を付け直す
}

// 最終結果を1人ずつ開く時の音 — 開く前はドラムロール、1位でファンファーレ（モニターと同じ）
function playFinalSfx(st, prev) {
    if (!st || st.step !== 'final_ranking' || !st.finalFrom) return;
    if (prev && prev.step === 'final_ranking' && prev.finalFrom === st.finalFrom) return;
    playerScene(st.finalFrom === 1 ? 'seFanfare' : 'seDrumroll');
}

// 遊ぶ場所（司会者が待合室で選ぶ）— スマホだけ（モニター無し）か
// 上の帯（名前・点数）の中の「第◯問」
function setPlayerQNo(t) {
    let el = document.getElementById('player-qno');
    if (!el) {
        const name = document.getElementById('player-name-disp');
        if (!name) return;
        el = document.createElement('span');
        el.id = 'player-qno';
        el.className = 'player-qno';
        name.after(el);
    }
    el.textContent = t || '';
}
// フリー（deck.js）は、番号の無い画面もあるので出さない
function playerQNo() { return localStatus && typeof localStatus.qIndex === 'number' && !roomConfig.deck ? `第${window.App.RuleEngine.qNo(localStatus.qIndex, localStatus.qNumBase)}問` : ''; }
function isPhoneOnly() { return !!(localStatus && (localStatus.playMode === 'phone' || localStatus.playerMonitor)); }
// 上の帯の番号 — サドンデスの間はその名前（status.sd）
function playerQNo() {
    const st = localStatus;
    if (st && st.sd) return st.sd.t;
    return st && typeof st.qIndex === 'number' ? `第${window.App.RuleEngine.qNo(st.qIndex, st.qNumBase)}問` : '';
}
function playerQText(q) {
    // 会場（モニターあり）では問題文はモニターで見てもらう（持ち主と決めた）
    if (!isPhoneOnly()) {
        document.body.classList.add('pl-venue');
        // 「問題はモニターで」の添え書きはやめた（持ち主の指示。番号だけ）。番号は上の名前・点数の帯に入れて1行に（2026-12-14）
        setPlayerQNo(playerQNo());
        return '';
    }
    document.body.classList.remove('pl-venue');
    // スマホだけの時も上の帯に「第◯問」（前は消していて、どの問題か分からなかった 2026-12-22 13時の確認）
    setPlayerQNo(playerQNo());
    // 一問一答の「読み上げ」は問題文が届かないので空のまま（「問題は司会者が読み上げます」の一文はやめた 2026-12-22 持ち主と決めた）
    return (q && q.q) || '';
}

// 問題文の画像（作成画面で問題文の欄に入れたもの）を問題文の上に。'@img:N' はルームの images から取る
function showPlayerQImage(q, roomId) {
    const disp = document.getElementById('question-text-disp');
    if (!disp) return;
    let img = document.getElementById('player-q-photo');
    if (!img) {
        img = document.createElement('img');
        img.id = 'player-q-photo';
        img.className = 'player-q-photo';
        img.alt = '';
        disp.parentNode.insertBefore(img, disp);
    }
    // 見た目で「解答者のスマホにも画像」を外した時は読み込まない
    const v = q && q.image && !playerImagesOff(q) ? q.image : null;
    const set = (src) => { if (src) { img.src = src; img.classList.remove('hidden'); } else { img.removeAttribute('src'); img.classList.add('hidden'); } };
    set('');
    resolvePlayerImage(v, roomId, (data) => { if (q.image === v) set(data); }); // 待っている間に次の問題に変わっていたら出さない
}

function playerImagesOff(q) { return !!(q && q.design && q.design.playerImages === 'off'); }

// 画像の参照 '@img:N' をルームの images から取って渡す（data URL ならそのまま）
function resolvePlayerImage(v, roomId, cb) {
    if (typeof v !== 'string' || !v) { cb(''); return; }
    if (!v.startsWith('@img:')) { cb(v); return; }
    const idx = v.slice(5);
    const cacheKey = `${roomId}/${roomConfig.mediaVer || 0}/${idx}`;
    if (_playerSoundCache[cacheKey]) { cb(_playerSoundCache[cacheKey]); return; }
    window.db.ref(`rooms/${roomId}/images/${idx}`).once('value').then(snap => {
        const data = snap.val() || '';
        _playerSoundCache[cacheKey] = data;
        cb(data);
    });
}

function renderPlayerQuestion(q, roomId, playerId) {
    const inputCont = document.getElementById('player-input-container');
    const qText = document.getElementById('question-text-disp');

    // Clean up fixed submit footer from previous question
    const existingFooter = document.getElementById('choice-submit-footer');
    if (existingFooter) existingFooter.remove();
    _choicePaint = null;

    const changeArea = document.getElementById('change-btn-area');
    if (changeArea) changeArea.innerHTML = '';

    _currentPad = null;
    _pendingBuzzAnswer = null;
    // 口頭式は早押しボタンを中央の円形に
    // 早押しボタンはいつも丸いボタン（2026-12-22 新しい型。前は口頭だけ丸く、ほかは横長の「PUSH!」）
    document.getElementById('player-buzz-btn')?.classList.add('buzz-round');
    document.body.classList.toggle('written-buzz', roomConfig.mode === 'buzz' && q.type === 'free_written');
    // 手書きの一問一答: 横向きでは問題文を上（約1/5）、手書き欄を下（約4/5）に
    document.body.classList.toggle('written-q', q.type === 'free_written');

    qText.textContent = playerQText(q);
    showPlayerQImage(q, roomId);
    qText.classList.add('new-q');
    setTimeout(() => qText.classList.remove('new-q'), 600);

    inputCont.innerHTML = '';
    if (q.type === 'slide') return; // フリーの「画面だけ」

    const gameView = document.getElementById('player-game-view');
    if (q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc'))) {
        gameView.classList.add('multi-layout-active');
        inputCont.classList.add('multi-mode-container');
    } else {
        gameView.classList.remove('multi-layout-active');
        inputCont.classList.remove('multi-mode-container', 'rp-done');
    }
    // Also remove any sortable specific classes if added later

    const flowKind = (window.App.Flow && window.App.RuleEngine) ? window.App.RuleEngine.flowKind(roomConfig, q) : null;
    if (flowKind) {
        // スライドショーの流れる問題（flow_quiz.js）— 流れた項目はもう答えられない
        window.App.Flow.mountPlayer(inputCont, q, {
            kind: flowKind,
            status: () => localStatus,
            now: () => Date.now() + _serverTimeOffset,
            answer: () => localPlayerData.lastAnswer,
            send: (a) => submitAnswer(roomId, playerId, a),
            hide: window.App.RuleEngine.flowHide(roomConfig),
            // 早い者勝ち: 押した物だけを送る。だれが取ったかは司会者の端末が決める（flow_quiz.js Grab）
            grab: window.App.RuleEngine.grabOn(roomConfig, q),
            pressed: () => !!(localPlayerData && localPlayerData.ngPick && localPlayerData.ngPick.q === localStatus.qIndex),
            take: (i) => {
                playerScene('seButton');
                window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/ngPick`).set({ q: localStatus.qIndex, i, t: firebase.database.ServerValue.TIMESTAMP, at: Date.now() + _serverTimeOffset });
            },
        });
    }
    else if (q.type === 'choice') {
        let choices = q.c.map((text, i) => ({ text: text, originalIndex: i }));

        // Forced Single Selection for Dobon/Turn mode even if q.multi is true
        const isDobonMode = (q.mode === 'dobon' || q.mode === 'multi');
        // 複数解答モード（択一で正解が複数）の時だけ複数選んで「決定」
        const isMulti = isDobonMode ? false : !!q.multiCorrect;

        const selected = new Set();
        const btns = [];
        // 1つ選ぶ択一は、タップした瞬間に確定（「決定」を押す手間をなくす）。
        // ルール「答え方」の詳細設定でオフにすると、従来どおり「決定」を押す。
        // ダウトも1回タップで決定（2026-12-19 持ち主: 確定のしかたを択一とそろえる。前は同じ所を2回タップ）
        const oneTap = isDobonMode || window.App.RuleEngine.tapSends(roomConfig, q);

        // Retrieve taken choices for Dobon/Turn
        const takenChoices = (localStatus && localStatus.takenChoices) ? localStatus.takenChoices : [];

        // --- Fixed sticky submit footer ---
        const submitFooter = document.createElement('div');
        submitFooter.id = 'choice-submit-footer';
        submitFooter.style.cssText = [
            'position:fixed', 'bottom:0', 'left:50%', 'transform:translateX(-50%)',
            'width:100%', 'max-width:600px', 'box-sizing:border-box',
            'padding:10px 16px', 'padding-bottom:calc(10px + env(safe-area-inset-bottom, 0px))',
            'background:rgba(248,250,255,0.97)',
            'backdrop-filter:blur(12px)', '-webkit-backdrop-filter:blur(12px)',
            'border-top:1px solid rgba(0,0,0,0.1)',
            'box-shadow:0 -4px 20px rgba(0,0,0,0.1)', 'z-index:1000'
        ].join(';');

        const submitBtn = document.createElement('button');
        submitBtn.className = 'btn-primary btn-block';
        submitBtn.textContent = '送信';
        submitBtn.disabled = true;
        submitBtn.style.cssText = 'opacity:0.38;cursor:not-allowed;transition:opacity 0.2s,background 0.2s;';
        submitBtn.onclick = () => {
            if (selected.size === 0) return;
            const ansArray = Array.from(selected).sort((a, b) => a - b);
            submitFooter.style.display = 'none'; // 消さずに隠す — 「変更」を押すと、出す・隠すを updateUI が決める（前は消していて、送り直せなかった 2027-01-02）
            if (isMulti) submitAnswer(roomId, playerId, ansArray);
            else submitAnswer(roomId, playerId, ansArray[0]);
        };
        submitFooter.appendChild(submitBtn);
        // 答えの決め方（T5）: 1つ選ぶ → タップで送る（ダウトも）／作って出す → 下の「送信」
        // 1人プレイの段は「決定の確認」で2回押す（ルール › 1人プレイ）
        const twoTap = !isDobonMode && roomConfig.mode === 'solo' && !!roomConfig.soloLadder && roomConfig.ladderConfirm !== false;
        // 2つ消す（司会者が押した時）— 消えた選択肢は出さない
        const hc = localStatus && localStatus.hideChoices;
        const hidden = hc && hc.q === localStatus.qIndex && Array.isArray(hc.idx) ? hc.idx.map(Number) : [];
        if (!oneTap && !twoTap) document.body.appendChild(submitFooter);

        // Helper: refresh submit button enabled state
        const refreshSubmit = () => {
            const hasSelection = selected.size > 0;
            submitBtn.disabled = !hasSelection;
            submitBtn.style.opacity = hasSelection ? '1' : '0.38';
            submitBtn.style.cursor = hasSelection ? 'pointer' : 'not-allowed';
        };

        if (!oneTap && !twoTap) _choicePaint = () => {
            if (selected.size) btns.forEach(b => { const on = selected.has(Number(b.dataset.ans)); b.classList.toggle('btn-selected', on); b.style.opacity = on || isMulti ? '1' : '0.45'; b.style.filter = on || isMulti ? '' : 'brightness(0.65)'; });
            refreshSubmit();
        };

        // Scrollable choice list — bottom padding so last item clears the fixed footer
        const choiceList = document.createElement('div');
        choiceList.className = 'player-choice-list';
        choiceList.style.paddingBottom = oneTap || twoTap ? '12px' : 'calc(72px + env(safe-area-inset-bottom, 0px))';
        // 〇×形式: ○ と × を左右に大きく並べる
        const isOx = !!q.ox && !isDobonMode;
        if (isOx) choiceList.style.cssText += 'display:grid; grid-template-columns:1fr 1fr; gap:12px;';
        // モニターと同じ列の数で並べる（2026-12-19 持ち主 — 前はスマホだけ縦1列）。画像を出さない設定なら画像なしの決まり
        let pCols = !isOx && !isDobonMode && App.ChoiceCols ? App.ChoiceCols(q, { noImg: playerImagesOff(q) }) : 1;
        let pRows = pCols > 1 ? App.ChoiceRows(q, { noImg: playerImagesOff(q) }) : 0;
        // 縦持ちのスマホで横に4つ並ぶと細長い柱になるので、2×2のキーにする（2026-12-22 新しい型。持ち主が案を見て決めた）
        if (pCols === 4 && pRows === 1 && choices.length === 4 && window.matchMedia && window.matchMedia('(orientation: portrait)').matches) { pCols = 2; pRows = 2; }
        //   行の数もモニターと同じ（style_player.css --pcl-rows）。高さは行の数で分ける
        if (pCols > 1) {
            choiceList.classList.add('pcl-grid');
            choiceList.style.setProperty('--pcl-w', pCols);
            choiceList.style.setProperty('--pcl-h', pRows);
            // 縦持ちのスマホは横4つまで（style_player.css。5つからは字が2〜3文字ずつ折れた 2027-01-02 持ち主「ほかも全部はい」）
            const few = Math.min(4, pCols);
            choiceList.style.setProperty('--pcl-few', few);
            choiceList.classList.toggle('pcl-slim', few === 4); // 横4つは細いので、記号を字の上に
            choiceList.style.setProperty('--pcl-few-rows', few < pCols ? Math.ceil(choices.length / few) : pRows);
        }
        // 文字の無い選択肢（記号だけ・画像だけ）は大きな記号のキー
        if (isDobonMode) { // カード（ドボン）はトランプの形の札。横持ちの横の数は、3段までに収まるように（style_player.css）
            choiceList.classList.add('pcl-cards');
            choiceList.style.setProperty('--pcl-n', Math.ceil(choices.length / (choices.length <= 6 ? 1 : choices.length <= 14 ? 2 : 3)));
        }
        if (!isOx && !isDobonMode && choices.every(c => !String(c.text || '').replace(/<[^>]*>/g, '').trim() || (Array.isArray(q.cImg) && q.cImg[c.originalIndex] && !playerImagesOff(q)))) choiceList.classList.add('pcl-keys');

        choices.forEach((item, i) => {
            const btn = document.createElement('button');
            btn.className = 'answer-btn';
            btn.style.cssText = 'opacity:1;';

            if (hidden.includes(item.originalIndex)) btn.style.visibility = 'hidden';
            // Check if taken
            // ダウトで引いた札・順番などで外れた選択肢（host_studio.js judgeBuzzAuto）
            if ((isDobonMode || ['turn', 'buzz', 'nominate'].includes(roomConfig.mode)) && takenChoices.map(Number).includes(item.originalIndex)) {
                btn.classList.add('btn-disabled-choice');
                btn.disabled = true;
            }

            // Alphabet label based on display order (i), not originalIndex
            const noCard = App.isNoCard(q, item.originalIndex, playerImagesOff(q));
            btn.classList.toggle('is-no', noCard); // 番号だけの札（style_player.css）
            btn.innerHTML = `<span class="choice-prefix">${App.ChoiceLabel(i, App.PrefixOf(q))}</span><span class="choice-text">${noCard ? App.ChoiceName(q, item.originalIndex) : item.text}</span>`;
            btn.dataset.ans = item.originalIndex;
            // 選択肢の画像（作成画面で行に入れたもの）
            const cImgRef = !isOx && !playerImagesOff(q) && Array.isArray(q.cImg) ? q.cImg[item.originalIndex] : null;
            if (cImgRef) {
                btn.classList.add('has-c-img');
                const im = document.createElement('img');
                im.className = 'answer-btn-img';
                im.alt = '';
                btn.insertBefore(im, btn.firstChild);
                resolvePlayerImage(cImgRef, roomId, (data) => { if (data) im.src = data; else im.remove(); });
            }
            if (isOx) {
                // 〇と✕は同じ大きさ・同じ太さの線で描く（前は字の形のままで、〇が大きく✕が小さく低かった 2026-12-28 持ち主）
                const t = String(item.text || '').trim();
                btn.innerHTML = /^[〇○◯OＯ]$/.test(t) ? '<svg class="pl-ox-mark" viewBox="0 0 100 100" aria-label="〇"><circle cx="50" cy="50" r="36" fill="none" stroke="currentColor" stroke-width="11"/></svg>'
                    : /^[✕×xXＸ✖]$/.test(t) ? '<svg class="pl-ox-mark" viewBox="0 0 100 100" aria-label="✕"><path d="M19 19L81 81M81 19L19 81" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/></svg>'
                    : item.text;
                // 地の色の上で見えるよう白い記号を真ん中に（前は赤地に赤の✕で見えず、〇が端に寄った — テスター55）
                btn.style.cssText += 'min-height:38vh; margin:0; padding:0; display:flex; align-items:center; justify-content:center; font-size:22vh; font-weight:900; line-height:1; text-align:center; color:#fff;';
            }

            const colorClasses = ['btn-blue', 'btn-red', 'btn-green', 'btn-yellow', 'btn-purple', 'btn-teal'];
            if (isDobonMode) {
                btn.classList.add('btn-neutral');
            } else {
                btn.classList.add(colorClasses[i % colorClasses.length]);
            }

            btn.onclick = () => {
                const val = item.originalIndex;
                if (isMulti) {
                    if (selected.has(val)) {
                        selected.delete(val);
                        btn.classList.remove('btn-selected');
                        btn.style.opacity = '1';
                        btn.style.filter = '';
                    } else {
                        selected.add(val);
                        btn.classList.add('btn-selected');
                        btn.style.opacity = '1';
                        btn.style.filter = '';
                    }
                } else {
                    // Single mode: highlight selected, dim others
                    selected.clear();
                    selected.add(val);
                    btns.forEach(b => {
                        b.classList.remove('btn-selected');
                        b.style.opacity = '0.45';
                        b.style.filter = 'brightness(0.65)';
                    });
                    btn.classList.add('btn-selected');
                    btn.style.opacity = '1';
                    btn.style.filter = '';
                    if (twoTap && btn.dataset.armed !== '1') {
                        btns.forEach(b => { delete b.dataset.armed; });
                        btn.dataset.armed = '1';
                        playerNotice(`もう一度押すと「${String(item.text).replace(/<[^>]*>/g, '')}」に決定`);
                        return;
                    }
                    if (oneTap || twoTap) {
                        try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { /* noop */ }
                        btns.forEach(b => { b.disabled = true; });
                        submitBtn.disabled = false;
                        submitBtn.onclick();
                        return;
                    }
                }
                refreshSubmit();
            };
            btns.push(btn);
            choiceList.appendChild(btn);
        });

        inputCont.appendChild(choiceList);
    }
    else if (q.type === 'letter_select') {
        let pool = [];
        if (q.steps) {
            q.steps.forEach(step => {
                pool.push(step.correct);
                if (step.dummies) pool.push(...step.dummies);
            });
        } else {
            const correctChars = q.correct.split('');
            const dummyChars = (q.dummyChars || '').split('');
            pool = [...correctChars, ...dummyChars];
        }
        pool = pool.filter(c => c && c.trim() !== '');
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const displayBox = document.createElement('div');
        displayBox.className = 'letter-display-box';
        displayBox.textContent = "";
        inputCont.appendChild(displayBox);

        const grid = document.createElement('div');
        grid.className = 'letter-panel-grid';
        pool.forEach(char => {
            const btn = document.createElement('button');
            btn.textContent = char; btn.className = 'letter-panel-btn';
            btn.onclick = () => { if (displayBox.textContent.length < 20) displayBox.textContent += char; };
            grid.appendChild(btn);
        });
        inputCont.appendChild(grid);

        const controlRow = document.createElement('div');
        controlRow.className = 'player-control-row';
        const clearBtn = document.createElement('button');
        clearBtn.textContent = '消す'; clearBtn.className = "btn-confirm-no btn-block";
        clearBtn.onclick = () => { displayBox.textContent = ""; };
        const submitBtn = document.createElement('button');
        submitBtn.textContent = '送信'; submitBtn.className = "btn-primary btn-block";
        submitBtn.onclick = () => {
            if (displayBox.textContent.length === 0) return;
            submitAnswer(roomId, playerId, displayBox.textContent);
        };
        controlRow.appendChild(clearBtn); controlRow.appendChild(submitBtn); inputCont.appendChild(controlRow);
    }
    else if (q.type === 'sort' && q.rp && window.App.RankPick) {
        // 順位予想（rank_pick.js）— 候補から上位◯位を選ぶ
        window.App.RankPick.renderPlayer(inputCont, q, roomId, playerId);
    }
    else if (q.type === 'sort') {
        const items = q.c || [];
        const n = items.length;

        // Shuffle is now handled server-side (host_studio.js shuffleQuestions).
        // Labels are assigned by display order.
        let zipped = items.map((txt, i) => ({ txt, label: String.fromCharCode(65 + i) }));

        inputCont.innerHTML = '';

        if (n <= 5) {
            // --- Click Order Mode (<= 5 items) ---
            // 「正しい順にタップ」の見出しはやめた（番号の枠で分かる 2026-12-20）
            // 選んだ順の一覧 — 記号だけでなく項目名も並べる（記号だけだと、どれを選んだか見返せなかった）
            const seqContainer = document.createElement('div');
            seqContainer.className = 'sort-seq-container sort-seq-list';
            inputCont.appendChild(seqContainer);

            const slots = [];
            for (let i = 0; i < n; i++) {
                const slot = document.createElement('div');
                slot.className = 'sort-seq-slot';
                slot.innerHTML = `<i>${i + 1}</i><span></span>`;
                // 入った枠を押すと、そこから後ろを選び直せる（前は1つ間違えたら「やり直す」で全部やり直しだった F4）
                slot.onclick = () => {
                    if (i >= currentSelection.length) return;
                    currentSelection.splice(i).forEach(lab => { const d = zipped.find(z => z.label === lab); if (d && d.btnEl) { d.btnEl.style.opacity = '1'; d.btnEl.style.pointerEvents = 'auto'; } });
                    updateSlots();
                };
                seqContainer.appendChild(slot);
                slots.push(slot);
            }

            // Buttons Container
            const btnContainer = document.createElement('div');
            btnContainer.className = 'sort-pick-list'; // 横長の画面では枠の右に並べる（style_player.css）
            btnContainer.style.display = 'grid';
            inputCont.appendChild(btnContainer);

            let currentSelection = []; // Array of labels

            const updateSlots = () => {
                slots.forEach((slot, i) => {
                    const lab = currentSelection[i];
                    const d = lab ? zipped.find(z => z.label === lab) : null;
                    slot.classList.toggle('on', !!d);
                    slot.innerHTML = `<i>${i + 1}</i>${d ? `<b>${d.label}</b><span>${d.txt}</span>` : '<span></span>'}`;
                });

                // 全部選んだら候補の一覧をたたみ、「送信」を画面の中に上げる（前は下に隠れて押せなかった 2026-12-20）
                //   画面に収まっている時は場所を空けたまま隠す（たたむと一覧が画面の中ほどへ跳んだ 2026-12-22 夜）
                const allIn = currentSelection.length === n;
                const fits = inputCont.getBoundingClientRect().bottom <= (window.innerHeight || 0);
                btnContainer.style.visibility = allIn && fits ? 'hidden' : '';
                btnContainer.style.display = allIn && !fits ? 'none' : 'grid';
                // Check completion
                if (currentSelection.length === n) {
                    submitBtn.disabled = false;
                    submitBtn.classList.remove('btn-disabled');
                    submitBtn.classList.add('btn-primary');
                } else {
                    submitBtn.disabled = true;
                    submitBtn.classList.add('btn-disabled');
                    submitBtn.classList.remove('btn-primary');
                }
            };

            zipped.forEach((itemData) => {
                const btn = document.createElement('button');
                btn.className = 'btn-choice-block sort-pick-btn';
                // 上の枠に入る記号（A〜）を項目にも付ける — 枠に「B D A C」と出ても、どれがBか分かるように
                btn.innerHTML = `<b>${itemData.label}</b><span>${itemData.txt}</span>`;

                btn.onclick = () => {
                    if (currentSelection.includes(itemData.label)) return; // Already selected

                    currentSelection.push(itemData.label);
                    // Visual disable
                    btn.style.opacity = '0.3';
                    btn.style.pointerEvents = 'none';
                    // 残りが1つなら、それは最後に決まる — 自動で入れる
                    if (currentSelection.length === n - 1) {
                        const last = zipped.find(d => !currentSelection.includes(d.label));
                        if (last) { currentSelection.push(last.label); if (last.btnEl) { last.btnEl.style.opacity = '0.3'; last.btnEl.style.pointerEvents = 'none'; } }
                    }
                    updateSlots();
                    // 全部そろっても、すぐには送らない（押し間違いを直せるように「送信」で送る）
                };
                btnContainer.appendChild(btn);

                // Attach reference to clear later
                itemData.btnEl = btn;
            });

            // やり直すと送信は横並び（順位予想と同じ形 2026-12-28 持ち主）
            const ctlRow = document.createElement('div');
            ctlRow.className = 'player-control-row';
            const resetBtn = document.createElement('button');
            resetBtn.textContent = 'やり直す';
            resetBtn.className = 'btn-confirm-no btn-block sort-reset';
            resetBtn.onclick = () => {
                currentSelection = [];
                updateSlots();
                zipped.forEach(d => {
                    d.btnEl.style.opacity = '1';
                    d.btnEl.style.pointerEvents = 'auto';
                });
            };
            ctlRow.appendChild(resetBtn);

            const submitBtn = document.createElement('button');
            submitBtn.className = 'btn-block btn-disabled sort-submit';
            submitBtn.textContent = '送信';
            submitBtn.disabled = true;
            submitBtn.onclick = () => {
                if (currentSelection.length !== n) return;
                submitAnswer(roomId, playerId, currentSelection.join(''));
            };
            ctlRow.appendChild(submitBtn);
            inputCont.appendChild(ctlRow);

        } else {
            // --- Drag & Drop Mode (>= 6 items) ---
            // 説明の文はやめた — 行の左の番号と、つまみの印で分かる（2026-12-22 解答者画面の新しい型）
            const sortList = document.createElement('div');
            sortList.id = 'player-sortable-list';
            sortList.className = 'sortable-list';

            zipped.forEach((itemData) => {
                const item = document.createElement('div');
                item.className = 'sortable-item';
                item.dataset.label = itemData.label;
                item.innerHTML = `
                    <i class="sortable-no"></i>
                    <b class="sortable-mark">${itemData.label}</b>
                    <div class="sortable-content">${itemData.txt}</div>
                    <div class="sortable-handle">${PL.ic('grid')}</div>
                `;
                sortList.appendChild(item);
            });
            inputCont.appendChild(sortList);

            if (window.Sortable) {
                new Sortable(sortList, {
                    animation: 150,
                    handle: '.sortable-handle',
                    ghostClass: 'sortable-ghost',
                    chosenClass: 'sortable-chosen',
                    dragClass: 'sortable-drag'
                });
            }

            const submitBtn = document.createElement('button');
            submitBtn.className = 'btn-primary btn-block sort-submit';
            submitBtn.textContent = '送信';
            submitBtn.onclick = () => {
                const sortedItems = sortList.querySelectorAll('.sortable-item');
                let answer = "";
                sortedItems.forEach(el => answer += el.dataset.label);
                if (answer.length !== n) { playerNotice('全部並べてから送信'); return; }
                submitAnswer(roomId, playerId, answer);
            };
            inputCont.appendChild(submitBtn);
        }
    }

    else if (q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc')) {
        const isRankingType = q.type.startsWith('ranking');
        const isAssocType = q.type.startsWith('assoc');
        inputCont.classList.add('multi-mode-container');
        // ★ For written, place the handwriting pad & Submit at the TOP
        // (below Question) — draw one answer, submit, pad clears for the
        // next one (repeated single-entry, same shape as before).
        if (q.type === 'multi_written' || q.type === 'ranking_written' || q.type === 'assoc_written') {
            const pad = createHandwritingCanvas();
            pad.el.classList.add('pm-input');
            inputCont.appendChild(pad.el);
            requestAnimationFrame(() => pad.initSize());

            const sub = document.createElement('button');
            sub.className = 'btn-primary btn-block';
            sub.textContent = '送信';
            sub.onclick = () => {
                if (!pad.hasDrawn()) return;
                submitAnswer(roomId, playerId, pad.getDataUrl());
                pad.clear(); // Ready for the next answer
            };
            // クリアと送信は1行に（下の答えの一覧を広く）
            const actions = document.createElement('div');
            actions.className = 'hw-actions pm-input';
            const clearBtn = pad.el.querySelector('button');
            if (clearBtn) actions.appendChild(clearBtn);
            actions.appendChild(sub);
            inputCont.appendChild(actions);
            bindDrawSend(pad, sub);
        } else {
            // multi_oral
            const helpText = document.createElement('div');
            helpText.className = 'player-sort-help oral-help';
            helpText.innerHTML = `${PL.ic('user')}<b>口頭で答える</b>`;
            inputCont.appendChild(helpText);
        }

        // Then Render Grid (Below Input)
        const grid = document.createElement('div');
        grid.className = 'player-multi-grid';
        // 項目が多い時（11個以上）は、番号付きの2列の詰めた一覧（スマホ1画面に30個ほど）
        const denseList = q.c.length > 10 && !isAssocType;
        grid.classList.toggle('pm-dense', denseList);
        grid.classList.toggle('pm-assoc', isAssocType);
        q.c.forEach((choice, i) => {
            const item = document.createElement('div');
            item.className = 'player-multi-item';
            item.id = `player-multi-item-${i}`;
            // 長いヒント（漢字を並べたヒントなど）は字を一回り小さく — 札の外へはみ出した（2026-12-26 遊んだ感想「ヒントがすごい潰れ方」）
            if (isAssocType && String(choice).replace(/\s/g, '').length > 16) item.classList.add('pm-long');

            const idx = document.createElement('div');
            idx.className = 'multi-index';
            idx.textContent = isRankingType ? `${i + 1}位` : (isAssocType ? (i + 1) : denseList ? `No.${String(i + 1).padStart(q.c.length >= 100 ? 3 : 2, '0')}` : (i + 1));

            const text = document.createElement('div');
            text.className = 'multi-text-hidden';
            text.textContent = isAssocType ? `ヒント${i + 1}` : '?????'; // ランキングも「?????」（前は「1位 ?位」と並び、どこに答えるか分からなかった F1）

            item.appendChild(idx);
            item.appendChild(text);
            grid.appendChild(item);
        });
        // 連想はヒントを上に（手書きの欄が上で、スマホだとヒントを見るのにスクロールした — テスター88）
        if (isAssocType) inputCont.insertBefore(grid, inputCont.firstChild); else inputCont.appendChild(grid);
    }
    else if (q.type === 'free_oral') {
        const helpText = document.createElement('div');
        helpText.className = 'player-sort-help oral-help';
        helpText.innerHTML = `${PL.ic('user')}<b>口頭で答える</b>`;
        inputCont.appendChild(helpText);
    }
    else if (window.App && window.App.RuleEngine && window.App.RuleEngine.wikiOn(roomConfig, q) && window.App.WikiSearch) {
        // Wiki検索 — 記事を検索して選び、「送信」で決める（押しただけでは送らない。文字を変えたら選び直し）
        //   早押しの「書く→押す」は、選んだ記事を押した時に送る（_currentPad と同じ形）
        const w = q.wiki || {};
        // 「◯◯ さんの解答」の見出しはやめた（上の帯に名前がある 2026-12-22）
        const sub = document.createElement('button');
        sub.id = 'written-submit-btn';
        sub.className = 'btn-primary btn-block ws-send';
        sub.textContent = '送信';
        sub.disabled = true;
        const ws = window.App.WikiSearch.mount(inputCont, {
            desc: !!w.desc, dab: w.dab !== false, hold: true, placeholder: '答えを入力',
            pick: (x) => { _wikiPick = x || null; sub.disabled = !x; },
        });
        ws.el.classList.add('ws-player');
        // スマホ・タブレットは端末のキーボードの代わりに、ひらがな・ABC・数字の盤（search_pad.js）
        //   欄・盤・送信は画面の下に止める（候補が増えても盤が動かない。候補は欄の上に出る — 2026-12-14 持ち主の指示）
        let dock = null;
        if (window.App.SearchPad && window.App.SearchPad.touch()) {
            const space = document.createElement('div');
            space.className = 'sp-space'; // 下に止めた分の空き（候補などが隠れないように）
            inputCont.appendChild(space);
            dock = document.createElement('div');
            dock.className = 'sp-dock';
            inputCont.appendChild(dock);
            dock.appendChild(ws.input);
            window.App.SearchPad.attach(ws.input, dock);
            ws.el.classList.add('ws-padded');
        }
        _wikiPick = null;
        sub.onclick = () => {
            const x = ws.selected();
            if (!x) return;
            submitAnswer(roomId, playerId, x.title);
        };
        (dock || inputCont).appendChild(sub);
        // 下に止めた分だけ、上の中身（候補など）が隠れないように空ける
        if (dock) requestAnimationFrame(() => document.documentElement.style.setProperty('--sp-dock-h', `${dock.offsetHeight}px`));
        _currentPad = { hasDrawn: () => !!ws.selected(), getDataUrl: () => (ws.selected() || {}).title || '', initSize: () => {} };
        _pendingBuzzAnswer = null;
    }
    else if (q.type === 'free_written' && roomConfig.mode === 'normal' && (roomConfig.writeBy === 'keyboard' || roomConfig.nearPin)) {
        // ニアピンは数だけを打つ（単位は正解の後ろの文字を横に出す）
        const RE = window.App && window.App.RuleEngine;
        const near = !!roomConfig.nearPin;
        const unit = near && RE ? RE.nearUnit(q) : '';
        // 日付の問題（正解が「3月15日」など）は月と日の2つの枠で打つ
        const nearDate = near && !!RE && RE.isNearDate(q);
        // 一斉 × キーボード — 打って送る（司会者が一覧で〇✕。正解と同じ文字は先に〇が付く）
        // 「◯◯ さんの解答」の見出しはやめた（上の帯に名前がある 2026-12-22）
        const row = document.createElement('div');
        row.className = 'kb-answer';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'kb-answer-input';
        inp.maxLength = 40;
        inp.autocomplete = 'off';
        inp.enterKeyHint = 'send';
        inp.placeholder = near ? '数' : '答え';
        const sub = document.createElement('button');
        sub.id = 'written-submit-btn';
        sub.className = 'btn-primary';
        sub.textContent = '送信';
        const send = () => {
            const v = inp.value.trim();
            if (!v) return;
            if (near && RE && (nearDate ? !RE.nearDate(v) : RE.nearValue(v) === null)) { inp.focus(); return; }
            inp.blur();
            submitAnswer(roomId, playerId, near && unit && !v.endsWith(unit) ? `${v}${unit}` : v);
        };
        sub.onclick = send;
        // 時間切れの直前に、打ちかけの答えを送る（ノンストップの10秒で書きかけが消えた — テスター67）
        _kbAutoSend = () => { if (inp.isConnected && !inp.disabled && inp.value.trim()) send(); };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
        if (near) {
            // 数字予想: 黒い表示板に金の数字、下に数字のキー（スマホは端末のキーボードを出さない）
            row.classList.add('is-near');
            if (window.App && App.SearchPad && App.SearchPad.touch()) inp.inputMode = 'none';
            const disp = document.createElement('div');
            disp.className = 'kb-near-disp';
            // 数は表示板の文字で見せる（欄そのものは透明にして上に重ね、PCのキーボードでも打てる）
            const val = document.createElement('span');
            val.className = 'kb-near-val';
            // 何も打っていない間は送れない形に（表示板の「0」を打った数と思って送れてしまった 2026-12-22 夜）
            // 日付: 月と日の枠。数字は今の枠に入り、月が決まると日へ移る。› で枠を移る
            const dt = { m: '', d: '', at: 'm' };
            const slotM = document.createElement('span'), slotD = document.createElement('span');
            const dateValue = () => {
                const m = Number(dt.m), d = Number(dt.d);
                return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${m}月${d}日` : '';
            };
            const paint = () => {
                if (nearDate) {
                    inp.value = dateValue();
                    slotM.textContent = dt.m || '-'; slotD.textContent = dt.d || '-';
                    slotM.classList.toggle('is-on', dt.at === 'm'); slotD.classList.toggle('is-on', dt.at === 'd');
                    slotM.classList.toggle('is-empty', !dt.m); slotD.classList.toggle('is-empty', !dt.d);
                } else {
                    val.textContent = inp.value.replace(/^-/, '−') || '0'; val.classList.toggle('is-empty', !inp.value);
                    val.style.setProperty('--n', val.textContent.length); // 長い数は小さく（左の「−」が切れない）
                }
                sub.disabled = nearDate || !RE ? !inp.value.trim() : RE.nearValue(inp.value) === null; // 「−」だけでは送れない sub.classList.toggle('btn-disabled', sub.disabled);
            };
            const dateKey = (k) => {
                if (k === 'del') {
                    if (dt.at === 'd' && !dt.d) dt.at = 'm';
                    dt[dt.at] = dt[dt.at].slice(0, -1);
                } else if (k === 'next') {
                    dt.at = dt.at === 'm' ? 'd' : 'm';
                } else {
                    const cur = dt[dt.at].length >= 2 ? '' : dt[dt.at];
                    dt[dt.at] = String(Number(cur + k) || (cur + k === '0' ? '0' : '')).slice(0, 2);
                    if (dt.at === 'm' && (dt.m.length >= 2 || Number(dt.m) > 1)) dt.at = 'd';
                }
                paint();
            };
            if (nearDate) {
                row.classList.add('is-date');
                inp.style.cssText = 'position:absolute; left:0; top:0; width:1px; height:1px; margin:0; padding:0; opacity:0;';
                inp.readOnly = true;
                inp.addEventListener('keydown', (e) => {
                    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); dateKey(e.key); }
                    else if (e.key === 'Backspace') { e.preventDefault(); dateKey('del'); }
                    else if (['Tab', 'ArrowRight', 'ArrowLeft', '/', '.'].includes(e.key)) { e.preventDefault(); dateKey('next'); }
                });
                const unitOf = (t) => { const u = document.createElement('span'); u.className = 'kb-answer-unit'; u.textContent = t; return u; };
                slotM.className = 'kb-near-val kb-date-slot'; slotD.className = 'kb-near-val kb-date-slot';
                slotM.onclick = () => { dt.at = 'm'; paint(); inp.focus(); };
                slotD.onclick = () => { dt.at = 'd'; paint(); inp.focus(); };
                disp.append(slotM, unitOf('月'), slotD, unitOf('日'), inp);
                paint();
            } else {
                inp.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; margin:0; padding:0; opacity:0;';
                inp.addEventListener('input', paint);
                paint();
                disp.append(val, inp);
            }
            if (unit) { const u = document.createElement('span'); u.className = 'kb-answer-unit'; u.textContent = unit; disp.appendChild(u); }
            const keys = document.createElement('div');
            keys.className = 'kb-near-keys';
            // 左下は「.」と「−」を半分ずつ（作る画面の盤と同じ並び）。「−」は正解がマイナスでなくても出す — 出たり消えたりすると答えが分かる
            const half = document.createElement('span');
            half.className = 'kb-near-half';
            ['1', '2', '3', '4', '5', '6', '7', '8', '9', ...(nearDate ? ['next'] : ['.', '-']), '0', 'del'].forEach(k => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'kb-near-key' + (k === 'del' ? ' is-del' : '');
                if (k === 'del') { b.innerHTML = PL.ic('erase'); b.setAttribute('aria-label', '1文字消す'); } else if (k === 'next') { b.textContent = '›'; b.setAttribute('aria-label', '月と日を切り替える'); } else b.textContent = k === '-' ? '−' : k;
                b.onclick = () => {
                    if (inp.disabled) return;
                    if (nearDate) { dateKey(k); return; }
                    inp.value = App.NumPad.press(inp.value, k, 14);
                    paint();
                };
                if (k === '.') keys.appendChild(half);
                (k === '.' || k === '-' ? half : keys).appendChild(b);
            });
            sub.className = 'btn-primary btn-block kb-near-send';
            sub.innerHTML = `${PL.ic('send')}送信`;
            row.append(disp, keys, sub);
        } else if (unit) {
            const u = document.createElement('span');
            u.className = 'kb-answer-unit';
            u.textContent = unit;
            row.append(inp, u, sub);
        } else row.append(inp, sub);
        inputCont.appendChild(row);
        _currentPad = null;
    }
    else {
        // デフォルト: 記述式 — 指で画面に書いて答える手書きキャンバス
        // （キーボード入力ではない）。手書きなので文字列比較の自動採点は
        // できず、記述式はもともと司会者の目視・手動判定。show the
        // player's own name directly above the pad (near the bottom of the
        // screen, where their thumb already is) as a clear "this is your
        // answer" cue.
        // 「◯◯ さんの解答」の見出しはやめた（上の帯に名前がある 2026-12-22）

        const pad = createHandwritingCanvas();
        inputCont.appendChild(pad.el);
        requestAnimationFrame(() => pad.initSize());
        _currentPad = pad;
        _pendingBuzzAnswer = null;

        const sub = document.createElement('button');
        sub.id = 'written-submit-btn';
        sub.className = 'btn-primary btn-block'; sub.textContent = '送信';
        sub.onclick = () => {
            if (!pad.hasDrawn()) return;
            submitAnswer(roomId, playerId, pad.getDataUrl());
        };
        bindDrawSend(pad, sub);
        // クリアと送信は1行に並べて、手書き欄の高さをできるだけ広く取る
        const actions = document.createElement('div');
        actions.className = 'hw-actions';
        const clearBtn = pad.el.querySelector('button');
        if (clearBtn) actions.appendChild(clearBtn);
        actions.appendChild(sub);
        inputCont.appendChild(actions);
    }
}

function updateMultiAnswers() {
    const q = currentQuestion;
    if (!q || !(q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc'))) return;
    const isAssocType = q.type.startsWith('assoc');
    const revealed = localStatus.revealedMulti || {};

    q.c.forEach((choice, i) => {
        const item = document.getElementById(`player-multi-item-${i}`);
        if (!item) return;

        const isRevealed = revealed[i];
        const textEl = item.querySelector('.multi-text-hidden, .multi-text-revealed') || item.querySelector('div:last-child'); // 名前の札（.pm-by）を足しても答えの欄を取れるように

        if (isRevealed && !item.classList.contains('is-revealed')) {
            item.classList.add('is-revealed');
            textEl.className = 'multi-text-revealed';
            textEl.textContent = choice;
        }
        // 開いた答えに、当てた人の名前（前は全部同じ金色で、だれが当てたか分からなかった 2026-12-25 朝）
        if (isRevealed && !isAssocType) {
            const who = (localStatus.multiBy || {})[i] || '';
            let by = item.querySelector('.pm-by');
            if (who && !by) { by = document.createElement('small'); by.className = 'pm-by'; item.appendChild(by); }
            if (by) by.textContent = who;
        } else if (!isRevealed) {
            item.querySelector('.pm-by')?.remove();
            item.classList.remove('is-revealed');
            textEl.className = 'multi-text-hidden';
            if (isAssocType) textEl.textContent = `ヒント${i + 1}`;
            else textEl.textContent = '?????';
        }
    });
}


// 記述式（手書き）— 指/マウスで実際に描いて答えるキャンバス。テキスト
// 入力ではなく、描いた内容を画像（data URL）として送信し、司会者側が
// 目で見て手動判定する（記述式の解答はもともと手動判定）。
// free_written / multi_written / ranking_written / assoc_written 共通で使う。
// 手書きの送信ボタン: 何も書いていない間は押せない形に（前は押しても何も起きなかった 2026-12-20 16時）
function bindDrawSend(pad, btn) {
    const sync = () => { const ok = pad.hasDrawn(); btn.disabled = !ok; btn.classList.toggle('btn-disabled', !ok); btn.classList.toggle('btn-primary', ok); };
    pad.onChange(sync);
    sync();
}

function createHandwritingCanvas() {
    const CANVAS_H = 180;
    const wrap = document.createElement('div');
    wrap.className = 'hw-pad';
    wrap.style.cssText = 'margin-bottom:15px;';

    const canvas = document.createElement('canvas');
    canvas.className = 'hw-canvas';
    canvas.height = CANVAS_H;
    canvas.style.cssText = `display:block; width:100%; height:var(--hw-h, ${CANVAS_H}px); background:#fff; touch-action:none; cursor:crosshair;`; // 枠と角はCSS（style_player.css .hw-canvas）
    wrap.appendChild(canvas);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'hw-clear';
    clearBtn.innerHTML = `${PL.ic('erase')}<span>消す</span>`;
    clearBtn.setAttribute('aria-label', '書いた物を消す');
    wrap.appendChild(clearBtn);

    const ctx = canvas.getContext('2d');
    let hasDrawn = false;
    const listeners = []; // 書いた・消した時に知らせる（送信ボタンを書くまで押せない形にする）
    let drawing = false;
    let lastX = 0, lastY = 0;

    // Canvas internal resolution needs actual pixel dimensions — sized to
    // match its own rendered CSS width once it's actually in the DOM
    // (clientWidth is 0 before layout), so drawing lines up 1:1 with the
    // pointer instead of being stretched/misaligned.
    const paintBlank = () => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    };
    const setPen = () => {
        ctx.strokeStyle = '#1a1a2e';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
    };
    // キャンバスの解像度は表示サイズに合わせる。問題が出た瞬間は解答
    // エリアが隠れていて幅0のことがあり（早押しの待ち中など）、その時に
    // 仮の幅で作ったまま表示されると、絵が引き伸ばされて粗く・指の位置と
    // ずれて描かれていた — 表示サイズが変わるたびに合わせ直す（書いた
    // 線はそのまま残す）。
    const fitToDisplay = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return; // 非表示中は何もしない（表示された時にやる）
        if (canvas.width === w && canvas.height === h) return;
        let keep = null;
        if (hasDrawn && canvas.width && canvas.height) {
            keep = document.createElement('canvas');
            keep.width = canvas.width;
            keep.height = canvas.height;
            keep.getContext('2d').drawImage(canvas, 0, 0);
        }
        canvas.width = w;
        canvas.height = h;
        paintBlank();
        if (keep) ctx.drawImage(keep, 0, 0);
        setPen();
    };
    const initSize = () => {
        canvas.width = canvas.clientWidth || wrap.clientWidth || 300;
        // 横向きの手書き問題では CSS で残りの高さいっぱいに広げている
        // （style_player.css body.written-q）
        canvas.height = canvas.clientHeight || CANVAS_H;
        paintBlank();
        setPen();
        fitToDisplay();
    };
    if (window.ResizeObserver) new ResizeObserver(() => fitToDisplay()).observe(canvas);

    // 指の位置（表示上の座標）を、キャンバスの解像度に換算する
    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const sx = rect.width ? canvas.width / rect.width : 1;
        const sy = rect.height ? canvas.height / rect.height : 1;
        return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
    };
    const start = (e) => {
        e.preventDefault();
        fitToDisplay();
        drawing = true;
        const was = hasDrawn;
        hasDrawn = true;
        if (!was) listeners.forEach(f => f());
        const p = getPos(e);
        lastX = p.x; lastY = p.y;
    };
    const move = (e) => {
        if (!drawing) return;
        e.preventDefault();
        const p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        lastX = p.x; lastY = p.y;
    };
    const end = () => { drawing = false; };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', end);

    clearBtn.onclick = () => { paintBlank(); hasDrawn = false; listeners.forEach(f => f()); };

    return {
        el: wrap,
        initSize,
        hasDrawn: () => hasDrawn,
        onChange: (f) => listeners.push(f),
        getDataUrl: () => canvas.toDataURL('image/png'),
        clear: () => clearBtn.onclick(),
    };
}

// 配点「賭ける」の画面（打っている途中で描き直さないよう、変わった時だけ書く）
function renderBetLobby(box, st, p) {
    const RE = window.App && window.App.RuleEngine;
    const score = Number(p.periodScore) || 0;
    const max = RE ? RE.betMax(roomConfig, score) : 0;
    const mine = p.bet && typeof p.bet === 'object' && p.bet.q === st.qIndex ? (Number(p.bet.v) || 0) : null;
    // 持ち点も鍵に入れる（0点→1点では上限が3点のまま変わらず、「持ち点 0点」が残っていた）
    const key = `${st.qIndex}|${score}|${max}|${mine}|${st.betTitle || ''}`;
    if (box.dataset.betKey === key && box.querySelector('.bet-box')) return;
    const prev = box.querySelector('.bet-input');
    const keep = prev && box.dataset.betKey && box.dataset.betKey.split('|')[0] === String(st.qIndex) ? prev.value : '';
    box.dataset.betKey = key;
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const qn = st.qNumLabel || `第${window.App.RuleEngine.qNo(st.qIndex, st.qNumBase)}問`;
    box.innerHTML = `
        <div class="bet-box">
            <div class="bet-q">${esc(qn)}</div>
            ${st.betTitle ? `<div class="bet-title">${esc(st.betTitle)}</div>` : ''}
            <div class="bet-max">持ち点 ${score}点・${max}点まで</div>
            <div class="bet-row">
                <input type="number" class="bet-input" inputmode="numeric" min="0" max="${max}" placeholder="0" value="${esc(keep)}">
                <span class="bet-unit">点</span>
                <button type="button" class="btn-primary bet-go">賭ける</button>
            </div>
            ${max > 0 ? `<div class="bet-quick">${[1, 2, 3].filter(v => v < max).map(v => `<button type="button" data-v="${v}">${v}</button>`).join('')}<button type="button" data-v="${max}">${max === score ? '全額' : max}</button></div>` : ''}
            <div class="bet-done">${mine !== null ? `${mine}点 賭けました` : ''}</div>
        </div>`;
    const inp = box.querySelector('.bet-input');
    const go = () => {
        let v = parseInt(inp.value, 10);
        if (isNaN(v)) v = 0;
        // 上限を超えたら黙って直さず、送らずに上限を出す（前は何も言わずに上限へ直していた）
        const done = box.querySelector('.bet-done');
        if (v > max) { if (done) { done.textContent = `${max}点まで`; done.classList.add('bet-over'); } inp.focus(); inp.select(); return; }
        if (done) done.classList.remove('bet-over');
        v = Math.max(0, v);
        inp.value = v;
        inp.blur();
        window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/bet`).set({ q: st.qIndex, v });
    };
    box.querySelector('.bet-go').onclick = go;
    // 1・2・3・全額は押すとすぐ賭ける（打つより速い F13）
    box.querySelectorAll('.bet-quick button').forEach(b => { b.onclick = () => { inp.value = b.dataset.v; go(); }; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
}

function submitAnswer(roomId, playerId, answer) {
    if (!['answering', 'question', 'reveal_q'].includes(localStatus.step)) {
        console.warn("Answer rejected: Not in answering phase (" + localStatus.step + ")");
        return;
    }

    playerScene('seButton', { fileOnly: true });

    // ★ Immediate Feedback Logic for Dobon/Turn Mode
    // Client-side judgment to show Red/Green immediately
    const q = currentQuestion;
    if (q && q.type === 'choice') {
        const isDobon = (q.mode === 'dobon' || q.mode === 'multi' || q.multi || roomConfig.mode === 'dobon');

        // Only apply immediate feedback for Dobon context (Turn mode + Dobon Q)
        // User requested "In Sequence Dobon".
        if (isDobon) {
            let pAns = [];
            if (Array.isArray(answer)) pAns = answer.map(Number);
            else pAns = [Number(answer)];

            let correctIndices = [];
            if (Array.isArray(q.correct)) correctIndices = q.correct;
            else if (typeof q.correct === 'number') correctIndices = [q.correct];

            // In Dobon: 'correct' holds the OUT (NG) indices
            const hitNG = pAns.some(idx => correctIndices.includes(idx));

            // Hit NG -> Lose (Out), No Hit -> Win (Safe/Correct)
            const result = hitNG ? 'lose' : 'win';

            // Apply locally immediately
            localOptimisticResult = result;
            localPlayerData.lastResult = result;
            localPlayerData.lastAnswer = answer;
            localPlayerData._optimistic = true;
            if (result === 'win') _dobSafeAt = Date.now();
            updateUI();
        }
    }

    isReanswering = false;
    // Wiki検索 — 送った名前が選んだ記事と同じ時だけ、記事の番号も送る（判定は rule_engine.js wikiJudge）
    const wikiExtra = {};
    if (window.App && window.App.RuleEngine && window.App.RuleEngine.wikiOn(roomConfig, currentQuestion)) {
        const pk = _wikiPick && typeof answer === 'string' && _wikiPick.title === answer ? _wikiPick : null;
        wikiExtra.lastWikiId = pk ? pk.id : null;
        wikiExtra.lastWikiTitle = pk ? pk.title : null;
    }
    window.db.ref(`rooms/${roomId}/players/${playerId}`).update({
        ...wikiExtra,
        // 連想: 送った時に開いていたヒントの数（一斉で、どのヒントの点か分からなかった — テスター74）
        answerHint: currentQuestion && /^assoc/.test(currentQuestion.type || '') ? Object.values(localStatus.revealedMulti || {}).filter(Boolean).length : null,
        lastAnswer: answer,
        answerTime: firebase.database.ServerValue.TIMESTAMP,
        // 押した瞬間（サーバー時計に補正）— 解答時間の順位に使う（rule_engine.js）
        answerPressAt: Date.now() + _serverTimeOffset
    });
    // 手書きの送信ボタンは送ったら消す（残っていると送れていないように見える）
    document.getElementById('written-submit-btn')?.classList.add('hidden');
}


// ---------------------------------------------------------
// 解答者のスマホの上にモニターを映す（司会者が待合室で「出す」にした時 — status.playerMonitor）
//   モニターと全く同じ画面（?vcode=部屋&embed=1）を上に入れ、問題文のカードはやめる。
//   下は今まで通り、形式ごとの操作（押し面・選択肢・書く欄など）。
// ---------------------------------------------------------
function syncPlayerMonitor(roomId, on) {
    const view = document.getElementById('player-game-view');
    let box = document.getElementById('player-monitor');
    if (!on || !roomId || !view) {
        if (box) box.remove();
        document.body.classList.remove('pl-mon');
        return;
    }
    if (!box) {
        box = document.createElement('div');
        box.id = 'player-monitor';
        const bar = document.getElementById('player-status-bar');
        view.insertBefore(box, bar ? bar.nextSibling : view.firstChild);
    }
    const local = new URLSearchParams(location.search).has('local') ? 'local=1&' : '';
    const src = `${location.pathname}?${local}vcode=${encodeURIComponent(roomId)}&embed=1`;
    let f = box.querySelector('iframe');
    if (!f || f.dataset.room !== roomId) {
        box.innerHTML = '<iframe title="モニター" tabindex="-1"></iframe>';
        f = box.querySelector('iframe');
        f.dataset.room = roomId;
        f.src = src;
    }
    document.body.classList.add('pl-mon');
}
