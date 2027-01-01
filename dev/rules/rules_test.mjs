// データベースの決まり（database.rules.json）の部屋の所を、Firebase の試験用データベース（エミュレーター）で確かめる
//   司会者（部屋を作った人）だけが進行を書ける・解答者は自分の欄の決まった項目だけ・ほかの人は書けない
//   使い方（リポジトリの一番上で）:
//     npm install --prefix dev/rules --no-save firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10
//     cd dev/rules && npx firebase emulators:exec --only database --project demo-qc "node rules_test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { ref, set, update, remove, get, serverTimestamp } from 'firebase/database';
const env = await initializeTestEnvironment({ projectId: 'demo-qc', database: { rules: readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 } });
const db = (uid) => uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database();
const H = db('host1'), A = db('pa'), B = db('pb'), X = db('evil');
const R = 'ABC234';
let ok = 0, ng = 0;
const t = async (name, p, want) => { try { await (want ? assertSucceeds(p) : assertFails(p)); ok++; } catch (e) { ng++; console.log('NG', name, String(e.message).slice(0, 160)); } };
await t('host creates room', set(ref(H, `rooms/${R}`), { host: 'host1', questions: [], status: { step: 'standby', qIndex: 0 }, config: { mode: 'normal' }, players: {} }), true);
await t('other overwrites room', set(ref(X, `rooms/${R}`), { host: 'evil', status: { step: 'x' } }), false);
await t('other writes status', update(ref(X, `rooms/${R}/status`), { step: 'final_ranking' }), false);
await t('other writes config', set(ref(X, `rooms/${R}/config/mode`), 'buzz'), false);
await t('host writes status', update(ref(H, `rooms/${R}/status`), { step: 'reveal_q', qIndex: 0, timer: { startAt: serverTimestamp(), remainMs: 1000 } }), true);
await t('host reuse room update', update(ref(H, `rooms/${R}`), { questions: [{ q: 'a' }], status: { step: 'standby' }, config: { mode: 'buzz' }, host: 'host1' }), true);
await t('host hands room to other', update(ref(X, `rooms/${R}`), { host: 'evil' }), false);
await t('unauth read', get(ref(db(null), `rooms/${R}`)), false);
await t('anon monitor read', get(ref(db('mon'), `rooms/${R}`)), true);
// 解答者
await t('A joins', set(ref(A, `rooms/${R}/players/pA`), { name: 'あか', uid: 'pa', isAlive: true, periodScore: 0, periodTime: 0, lastResult: null, buzzTime: null }), true);
await t('B joins', set(ref(B, `rooms/${R}/players/pB`), { name: 'あお', uid: 'pb', isAlive: true, periodScore: 0, periodTime: 0 }), true);
await t('X joins as A uid', set(ref(X, `rooms/${R}/players/pX`), { name: 'x', uid: 'pa', isAlive: true, periodScore: 0, periodTime: 0 }), false);
await t('X joins with score', set(ref(X, `rooms/${R}/players/pX`), { name: 'x', uid: 'evil', isAlive: true, periodScore: 100, periodTime: 0 }), false);
await t('X joins with extra', set(ref(X, `rooms/${R}/players/pX`), { name: 'x', uid: 'evil', isAlive: true, periodScore: 0, periodTime: 0, totalScore: 50 }), false);
await t('X overwrites A record', set(ref(X, `rooms/${R}/players/pA`), { name: 'x', uid: 'evil', isAlive: true, periodScore: 0, periodTime: 0 }), false);
await t('A buzz', update(ref(A, `rooms/${R}/players/pA`), { buzzTime: serverTimestamp(), buzzPressAt: Date.now() }), true);
await t('A fake early buzz', update(ref(A, `rooms/${R}/players/pA`), { buzzTime: 1000 }), false);
await t('A answers', update(ref(A, `rooms/${R}/players/pA`), { lastAnswer: 2, answerTime: serverTimestamp(), answerPressAt: Date.now(), answerHint: null, lastWikiId: null, lastWikiTitle: null }), true);
await t('A answers text', update(ref(A, `rooms/${R}/players/pA`), { lastAnswer: 'りんご', answerTime: serverTimestamp(), answerPressAt: Date.now(), answerHint: 2, lastWikiId: 123, lastWikiTitle: 'りんご' }), true);
await t('A answers object', update(ref(A, `rooms/${R}/players/pA`), { lastAnswer: { 0: 'a', 1: 'b' }, answerTime: serverTimestamp(), answerPressAt: Date.now() }), true);
await t('A sets own score', update(ref(A, `rooms/${R}/players/pA`), { periodScore: 99 }), false);
await t('A sets own result', set(ref(A, `rooms/${R}/players/pA/lastResult`), 'win'), false);
await t('A revives', set(ref(A, `rooms/${R}/players/pA/isAlive`), true), false);
await t('A uid change', set(ref(A, `rooms/${R}/players/pA/uid`), 'pb'), false);
await t('A renames', update(ref(A, `rooms/${R}/players/pA`), { name: 'あかね' }), true);
await t('A picks', set(ref(A, `rooms/${R}/players/pA/ngPick`), { idx: 1, t: serverTimestamp() }), true);
await t('A pbPick', set(ref(A, `rooms/${R}/players/pA/pbPick`), { idx: 3, t: serverTimestamp() }), true);
await t('A tpPick', set(ref(A, `rooms/${R}/players/pA/tpPick`), 7), true);
await t('A bet', set(ref(A, `rooms/${R}/players/pA/bet`), { q: 0, v: 3 }), true);
await t('A rpBet', update(ref(A, `rooms/${R}/players/pA`), { rpBet: 'umaren' }), true);
await t('A hb', update(ref(A, `rooms/${R}/players/pA`), { hbTries: 2, hbLog: ['ABC:1:1', 'ACB:3:0'] }), true);
await t('A writes B answer', update(ref(A, `rooms/${R}/players/pB`), { lastAnswer: 1 }), false);
await t('A writes status', update(ref(A, `rooms/${R}/status`), { step: 'reveal_correct' }), false);
await t('A removes B', remove(ref(A, `rooms/${R}/players/pB`)), false);
// 司会者は解答者の欄も
await t('host scores A', update(ref(H, `rooms/${R}/players/pA`), { periodScore: 10, lastResult: 'win', isAlive: false, buzzTime: null, lastAnswer: null, answerTime: null, totalScore: 10 }), true);
await t('host bulk reset', update(ref(H, `rooms/${R}/players`), { 'pA/periodScore': 0, 'pB/lastAnswer': null, 'pB/isAlive': true }), true);
await t('host removes B', remove(ref(H, `rooms/${R}/players/pB`)), true);
await t('A leaves', remove(ref(A, `rooms/${R}/players/pA`)), true);
// 前からある部屋（host なし）は、司会者が host を足すと使える
await env.withSecurityRulesDisabled(async (c) => { await set(ref(c.database(), 'rooms/OLD234'), { status: { step: 'standby' } }); });
await t('claim legacy room', update(ref(H, 'rooms/OLD234'), { host: 'host1', status: { step: 'standby' } }), true);
await t('other on claimed', update(ref(X, 'rooms/OLD234/status'), { step: 'x' }), false);
// 会場のPCのモニターを番号でつなぐ（monitor_pair.js）— 決まりを足さずに、待ち合わせの部屋と参加者の1行で
const M = db('mon');
await t('monitor makes pair room', set(ref(M, 'rooms/MON-4821'), { host: 'mon', status: { step: 'pair' } }), true);
await t('other takes pair room', set(ref(X, 'rooms/MON-4821'), { host: 'evil', status: { step: 'pair' } }), false);
await t('host links monitor', set(ref(H, 'rooms/MON-4821/players/hhost1'), { uid: 'host1', name: 'ABC234' }), true);
await t('host follows new room', set(ref(H, 'rooms/MON-4821/players/hhost1/name'), 'XYZ789'), true);
await t('host links with time', update(ref(H, 'rooms/MON-4821/players/hhost1'), { name: 'XYZ789', answerPressAt: 1 }), true);
await t('monitor marks open', set(ref(M, 'rooms/MON-4821/status/on'), true), true);
await t('other marks open', set(ref(X, 'rooms/MON-4821/status/on'), false), false);
await t('other moves host link', set(ref(X, 'rooms/MON-4821/players/hhost1/name'), 'EVIL22'), false);
await t('monitor reads link', get(ref(M, 'rooms/MON-4821/players')), true);
// 解答者が送る物は、決まりにある欄だけ — 1対多の手書きは pbPick の ink、競馬・ルーレットの賭けた点は bet（2027-01-01。pbAnswer・rpStake は解答者には書けず、答えと券種が届かなかった）
{ const P = 'rooms/PUT234/players/p1';
  await set(ref(H, 'rooms/PUT234'), { host: 'host1', status: { step: 'answering' } });
  await t('player for writes', set(ref(A, P), { uid: 'pa', name: 'a', isAlive: true, periodScore: 0, periodTime: 0 }), true);
  await t('player sends ink', set(ref(A, `${P}/pbPick`), { ink: 'data:image/png;base64,AA', t: serverTimestamp() }), true);
  await t('host keeps ink', update(ref(H, P), { pbPick: null, pbAnswer: { img: 'data:image/png;base64,AA', t: 1 } }), true);
  await t('player stakes', update(ref(A, P), { rpBet: 'tan', bet: { q: 0, v: 3, rp: true } }), true);
  await t('player writes other row', set(ref(A, `${P}/pbAnswer`), { img: 'x', t: 1 }), false); }
// 同じアカウントなら番号なし（monitor_pair.js keep）— 本人の待ち合わせの部屋に、司会が開いている部屋を書く
const S = 'rooms/MON-host1';
await t('account pair room', set(ref(H, `${S}/host`), 'host1'), true);
await t('account room says open', set(ref(H, `${S}/status/open/p1`), { room: 'ABC234', at: serverTimestamp(), d: 'x' }), true);
await t('account host again', set(ref(H, `${S}/host`), 'host1'), true);
await t('other opens room for account', set(ref(X, `${S}/status/open/p9`), { room: 'EVIL22', at: 1, d: 'x' }), false);
await t('other takes account pair room', set(ref(X, `${S}/host`), 'evil'), false);
await t('account row goes away', remove(ref(H, `${S}/status/open/p1`)), true);
// 音の出るモニターが開いているか（monitor_sound.js）— 部屋の無い所に、参加者の行だけを書く
await t('monitor says sound', set(ref(M, 'rooms/MV-ABC234/players/m1'), { uid: 'mon', name: 'off' }), true);
await t('monitor sound on', set(ref(M, 'rooms/MV-ABC234/players/m1/name'), 'on'), true);
await t('host reads monitor sound', get(ref(H, 'rooms/MV-ABC234/players')), true);
await t('other changes monitor sound', set(ref(X, 'rooms/MV-ABC234/players/m1/name'), 'off'), false);
await t('other removes monitor sound', remove(ref(X, 'rooms/MV-ABC234/players/m1')), false);
await t('monitor leaves', remove(ref(M, 'rooms/MV-ABC234/players/m1')), true);
// セットを消す・元に戻す（host_core.js _drop・_putBack）— 中身・一覧・公開の写しを1回の書き込みで
const me = env.authenticatedContext('own1', { firebase: { sign_in_provider: 'google.com' } }).database();
const pubSet = { owner: 'own1', set: { title: 'a' }, updatedAt: 1 }, pubMeta = { owner: 'own1', title: 'a', updatedAt: 1 };
const four = { 'saved_sets/own1/a': { title: 'a' }, 'saved_sets_meta/own1/a': { title: 'a', isPublic: true }, 'public_sets/own1_a': pubSet, 'public_sets_meta/own1_a': pubMeta };
const gone = (o) => Object.fromEntries(Object.keys(o).map(k => [k, null]));
const all = { ...four, 'saved_sets/own1/b': { title: 'b' }, 'saved_sets_meta/own1/b': { title: 'b' } };
await t('own sets', update(ref(me), all), true);
await t('someone plays', set(ref(A, 'public_sets_meta/own1_a/plays'), 1), true);
await t('other deletes', update(ref(X), gone(all)), false);
await t('delete with a copy that is not there', update(ref(me), { ...gone(all), 'public_sets/own1_b': null }), false); // だから、無い場所は書かない
await t('delete all at once', update(ref(me), gone(all)), true);
await t('put back with plays', update(ref(me), { ...all, 'public_sets_meta/own1_a': { ...pubMeta, plays: 5 } }), false); // だから、遊ばれた回数は戻さない
await t('put back', update(ref(me), { ...all, 'public_sets_meta/own1_a': { ...pubMeta, plays: null } }), true);
// 公開する・新しくする・やめる（public_sets.js）も1回の書き込みで — 一覧用の情報は欄ごとに書き、遊ばれた回数を残す
const pub1 = { 'public_sets/own1_c': { ...pubSet, set: { title: 'c' } }, 'public_sets_meta/own1_c/owner': 'own1', 'public_sets_meta/own1_c/title': 'c', 'public_sets_meta/own1_c/countLabel': null, 'public_sets_meta/own1_c/updatedAt': serverTimestamp(),
  'saved_sets/own1/c/publishInfo': { allowCopy: false }, 'saved_sets/own1/c/isPublic': true, 'saved_sets_meta/own1/c/isPublic': true };
await t('publish at once', update(ref(me), pub1), true);
await t('someone plays c', set(ref(A, 'public_sets_meta/own1_c/plays'), 1), true);
await t('publish again', update(ref(me), { ...pub1, 'public_sets_meta/own1_c/title': 'c2' }), true);
{ const v = (await get(ref(me, 'public_sets_meta/own1_c'))).val(); if (v && v.plays === 1 && v.title === 'c2') ok++; else { ng++; console.log('NG plays stay', JSON.stringify(v)); } }
await t('other publishes as me', update(ref(X), pub1), false);
await t('unpublish at once', update(ref(me), { 'public_sets/own1_c': null, 'public_sets_meta/own1_c': null, 'saved_sets/own1/c/isPublic': null, 'saved_sets_meta/own1/c/isPublic': null }), true);
// 公開の場所の決まりが貼られていないデータベース（2027-01-01 持ち主の写真）— 公開の場所は読むだけで断られ、混ぜて書くと全部が断られる。自分の場所だけなら消せる
{ const r = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'));
  delete r.rules.public_sets; delete r.rules.public_sets_meta;
  const env2 = await initializeTestEnvironment({ projectId: 'demo-qc-old', database: { rules: JSON.stringify(r), host: '127.0.0.1', port: 9000 } });
  const old = env2.authenticatedContext('own1', { firebase: { sign_in_provider: 'google.com' } }).database();
  const own = { 'saved_sets/own1/b': { title: 'b' }, 'saved_sets_meta/own1/b': { title: 'b' } };
  await t('old rules: own set', update(ref(old), own), true);
  await t('old rules: read copy', get(ref(old, 'public_sets/own1_b')), false);
  await t('old rules: delete with copy', update(ref(old), { ...gone(own), 'public_sets/own1_b': null }), false);
  await t('old rules: delete own only', update(ref(old), gone(own)), true);
  await t('old rules: put back', update(ref(old), own), true);
  await env2.cleanup(); }
console.log(`ok=${ok} ng=${ng}`);
await env.cleanup();
process.exit(ng ? 1 : 0);
