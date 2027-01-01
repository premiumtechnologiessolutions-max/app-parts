// The page itself comes from the network, so a release is live on the next load. Everything it names is kept.
const CACHE = 'shell-3';
const offlineModules = [/* offline modules */];
const PATIENCE = 2500; // how long a weak signal may hold up a page we already have
// The first visit is not seen by a worker it has only just installed, so the page is fetched once more to keep it.
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    fetch('/')
      .then(keep)
      .catch(() => {}),
  );
});
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
const pathOf = request => new URL(request.url).pathname;
/** Keeps a page once everything it names is here, so that what is kept always opens whole. Then drops older releases. */
async function keep(res) {
  // Only a public, generic head may be used as the offline home page.
  if (!res.ok || new URL(res.url).pathname !== '/') return;
  const cache = await caches.open(CACHE),
    named = [...new Set((await res.clone().text()).match(/\/r\/[\w-]+\/[^"]+/g) ?? [])];
  if (!named.length) return;
  const release = named[0].split('/')[2];
  const paths = new Set([...named, ...offlineModules.filter(p => p.startsWith('/r/' + release + '/'))]);
  await Promise.all([...paths].map(async path => (await cache.match(path)) ?? cache.add(path)));
  await cache.put('/', res);
  for (const k of await cache.keys()) {
    const [, r, of] = pathOf(k).split('/');
    if (r === 'r' && of !== release) await cache.delete(k);
  }
}
async function page(e) {
  const fresh = fetch(e.request).then(res => {
    e.waitUntil(keep(res.clone()).catch(() => {}));
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  const kept = await caches.match('/');
  if (!kept) return fresh;
  const enough = new Promise(done => setTimeout(done, PATIENCE, kept));
  return Promise.race([fresh, enough]).catch(() => kept);
}
/** Photographs are shown from here and refreshed behind the scenes; a release never changes. */
async function asset(e, path) {
  const cache = await caches.open(CACHE),
    kept = await cache.match(e.request);
  if (kept && !path.startsWith('/img/')) return kept;
  const fresh = fetch(e.request).then(res => {
    if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
    return res;
  });
  if (!kept) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return kept;
}
self.addEventListener('fetch', e => {
  const { origin, pathname } = new URL(e.request.url);
  if (e.request.method !== 'GET' || origin !== location.origin) return;
  // Everything else goes straight to the network. Customer data is never cached.
  if (e.request.mode === 'navigate') {
    if (pathname === '/markets' || pathname.startsWith('/markets/')) return;
    if (!pathname.startsWith('/v1/') && !pathname.startsWith('/health/')) e.respondWith(page(e));
  } else if (/^\/(r|img|fonts)\//.test(pathname)) e.respondWith(asset(e, pathname));
});

self.addEventListener('push', e => {
  const n = e.data?.json() ?? {};
  e.waitUntil(
    self.registration.showNotification(n.title ?? '961 Auto Parts', {
      body: n.body,
      lang: n.lang,
      dir: n.lang === 'en' ? 'ltr' : 'rtl',
      tag: n.tag,
      renotify: !!n.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: n.url ?? '/' },
    }),
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url } = e.notification.data;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async open => {
      const page = open.find(c => new URL(c.url).pathname === url) ?? open[0];
      if (!page) return self.clients.openWindow(url);
      await page.focus();
      page.postMessage({ go: url });
    }),
  );
});
