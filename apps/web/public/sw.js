// Network first, so a release is live on the next load; the cached shell only covers lost signal.
const CACHE = 'shell-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Customer data is never cached.
  if (
    e.request.method !== 'GET' ||
    url.origin !== location.origin ||
    url.pathname.startsWith('/v1/') ||
    url.pathname.startsWith('/health/')
  )
    return;
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(key)) ?? Response.error()),
  );
});

self.addEventListener('push', e => {
  const n = e.data?.json() ?? {};
  e.waitUntil(
    self.registration.showNotification(n.title ?? 'App Parts', {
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
