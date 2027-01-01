// Runs before the application module in each same-origin demo frame.
const side = window.name;
const first = { driver: '/', shop: '/supplier', admin: '/admin', tour: '/demo' }[side];
if (parent === window || !first || !parent.ask)
  location.replace('/?view=' + (location.pathname === '/tour.html' ? 'tour' : 'driver'));
const site = location.origin;
const realFetch = window.fetch.bind(window);
const route = new URLSearchParams(location.search).get('at');
const initial =
  side === 'driver' && /^\/(?:insurance\?|photos\?|orders\/[\da-f-]+$|$)/.test(route) ? route : first;
const address = () => new URL(history.state?.at ?? initial, site);
const whole = to => {
  const u = new URL(to ?? '', address());
  return u.origin === site ? u.pathname + u.search + u.hash : first;
};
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
  reload: () => location.reload(),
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
  pushState: (state, _, to) => history.pushState({ ...state, at: whole(to) }, ''),
  replaceState: (state, _, to) => history.replaceState({ ...state, at: whole(to) }, ''),
  back: () => history.back(),
};
window.fetch = async (url, options = {}) => {
  if (!/^\/(v1|health)\//.test(url) && url !== '/demo-action') return realFetch(url, options);
  const { method, headers, body } = options;
  const { status, text } = await parent.ask(side, url, { method, headers, body });
  return new Response(status === 204 ? null : text, {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
};
addEventListener('popstate', () => parent.show(side));
const stop = e => {
  e.preventDefault();
  e.stopImmediatePropagation();
};
function intercept(e) {
  const a = e.target.closest?.('a[href]');
  const href = a?.getAttribute('href') ?? '';
  const en = document.documentElement.lang === 'en';
  if (
    /^(tel:|sms:|mailto:|https:\/\/wa\.me\/|\/v1\/)/.test(href) ||
    e.target.closest?.('[data-send],[data-share], [data-made] [data-copy]') ||
    (address().pathname.startsWith('/admin/suppliers/') && e.target.closest?.('[data-make]'))
  ) {
    stop(e);
    parent.say(
      en
        ? 'Calls, invitations and external sharing are off in this demo.'
        : 'الاتّصال والدعوات والمشاركة الخارجيّة موقوفين بالتجربة.',
    );
    return;
  }
  if (side === 'tour' && href.startsWith('/')) {
    stop(e);
    if (href === '/demo') document.querySelector('[data-action=parts]').click();
    else parent.show('driver', href);
    return;
  }
  if (href.startsWith('/markets/LB?')) {
    stop(e);
    location.assign(en ? '/LB-en.html' : '/LB-ar.html');
  }
}
addEventListener('click', intercept, true);
addEventListener('auxclick', intercept, true);
