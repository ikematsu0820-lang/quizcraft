/* =========================================================
 * sw.js — 一度読んだファイルを端末にしまっておく（電波が弱くても画面が崩れないように）
 *   ・画面（index.html など）: まず取りに行き、4秒で返事が無いか失敗したら、しまってある物を使う
 *   ・?v=N の付いたファイル: 中身は変わらないので、しまってある物をすぐ使う（無ければ取りに行ってしまう）
 *   ・そのほかの同じサイトのファイル・Google の書体: しまってある物をすぐ使い、裏で新しくする
 *   ・データベース（Firebase）などほかのサイト: さわらない
 * 新しい ?v=N を取ったら、同じファイルの古い版は消す（たまり続けないように）。
 * =======================================================*/
const CACHE = 'qc-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith('qc-') && k !== CACHE).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

async function put(req, res) {
    if (!res || !(res.ok || res.type === 'opaque')) return;
    const c = await caches.open(CACHE);
    const u = new URL(req.url);
    if (u.origin === self.location.origin && u.searchParams.has('v')) {
        // 同じファイルの古い版を消す
        const olds = await c.keys();
        await Promise.all(olds.filter(r => { const o = new URL(r.url); return o.pathname === u.pathname && o.search !== u.search; }).map(r => c.delete(r)));
    }
    await c.put(req, res);
}

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const u = new URL(req.url);
    const same = u.origin === self.location.origin;
    if (!same && !FONT_HOSTS.includes(u.hostname)) return;
    if (same && u.searchParams.has('r')) return; // 読み直し（index.html の qcCssRetry）はそのまま取りに行く

    // 画面: 新しい物を優先。電波が弱い時はしまってある物
    if (req.mode === 'navigate') {
        e.respondWith((async () => {
            const net = fetch(req).then(res => { put(req, res.clone()); return res; });
            try { return await Promise.race([net, timeout(4000)]); }
            catch (err) {
                const hit = await caches.match(req, { ignoreSearch: true });
                if (hit) return hit;
                return net; // しまってある物が無ければ、待って取る
            }
        })());
        return;
    }

    // ?v=N 付き: しまってある物をすぐ
    if (same && u.searchParams.has('v')) {
        e.respondWith((async () => {
            const hit = await caches.match(req);
            if (hit) return hit;
            const res = await fetch(req);
            put(req, res.clone());
            return res;
        })());
        return;
    }

    // そのほか: しまってある物をすぐ使い、裏で新しくする
    e.respondWith((async () => {
        const hit = await caches.match(req);
        const net = fetch(req).then(res => { put(req, res.clone()); return res; });
        if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
        return net;
    })());
});
