// Runs before the app, in each of the three frames. The app's questions go to the server in the page around it, and its
// address is kept in the tab's history instead of the address bar, because there is no server to answer a reload.
const side = window.name || 'driver',
  first = { driver: '/', shop: '/supplier', admin: '/admin' }[side],
  site = 'https://961.example',
  realFetch = window.fetch.bind(window),
  address = () => new URL(history.state?.at ?? first, site),
  whole = to => new URL(to ?? '', address()).href.slice(site.length);

// build.mjs makes the app read these two where it reads `location` and `history`.
window.where = {
  get pathname() {
    return address().pathname;
  },
  get search() {
    return address().search;
  },
  get hash() {
    return address().hash;
  },
  origin: site,
  assign(to) {
    history.replaceState({ at: whole(to) }, '');
    location.reload();
  },
};
window.trail = {
  get state() {
    return history.state;
  },
  set scrollRestoration(how) {
    history.scrollRestoration = how;
  },
  pushState: (state, _, to) =>
    history.pushState({ ...state, at: to ? whole(to) : where.pathname + where.search }, ''),
  replaceState: (state, _, to) =>
    history.replaceState({ ...state, at: to ? whole(to) : where.pathname + where.search }, ''),
  back: () => history.back(),
};
window.fetch = async (url, options = {}) => {
  if (!/^\/(v1|health)\//.test(url)) return realFetch(url, options);
  const { method, headers, body } = options,
    { status, text } = await parent.ask(side, url, { method, headers, body });
  return new Response(text, { status, headers: { 'Content-Type': 'application/json' } });
};
// Going back may land in a frame that is not on screen.
addEventListener('popstate', () => parent.show(side));
addEventListener(
  'click',
  e => {
    if (!e.target.closest?.('a[href^="/v1/"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    parent.say('بالتجربة ما بينزل ملفات. بالتطبيق الحقيقي بتشتغل.');
  },
  true,
);
