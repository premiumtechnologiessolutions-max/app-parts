// All four views share one in-memory database and forget customer data on page reload.
const pieces = /* build.mjs writes the list here */ null;
const $ = s => document.querySelector(s);
const sides = [...document.querySelectorAll('[data-side]')];
const frames = new Map();
const params = new URLSearchParams(location.search);
const startSide = sides.some(b => b.dataset.side === params.get('view')) ? params.get('view') : 'tour';
let insurance = location.hash === '#insurance' || location.pathname === '/insurance';
let lang = params.get('lang') === 'en' ? 'en' : 'ar';
const tr = (ar, en) => (lang === 'en' ? en : ar);
let server, quiet, current;
// Choosing cars, comparing cover and printing a draft do not require the database.
// Only a feature which actually needs it waits for the remaining download.
async function waitForStock() {
  if (!server) {
    const wait = $('.wait'),
      resume = $('.resume');
    wait.hidden = false;
    wait.querySelector('figure').hidden = true;
    if ($('.retry').hidden) {
      $('.wait h1').textContent = tr('عم نجهّز المخزون', 'Loading demo stock');
      $('[data-note]').textContent = tr(
        'ما تسجّل أي طلب بعد. فيك ترجع للجولة وتخلّي التحميل يكمّل.',
        'No order has been placed. Return to the tour to keep browsing while it loads.',
      );
      showDownload(bar.parentNode.getAttribute('aria-valuenow') || '0');
    }
    for (const f of frames.values()) f.inert = true;
    for (const b of sides) b.disabled = true;
    resume.textContent = tr('ارجع للجولة', 'Back to tour');
    resume.hidden = false;
    resume.focus();
    const cancelled = new Promise(resolve => {
      resume.onclick = () => {
        wait.hidden = true;
        for (const f of frames.values()) f.inert = false;
        for (const b of sides) b.disabled = false;
        frames.get(current)?.focus();
        resolve(false);
      };
    });
    return Promise.race([boot.then(() => (server ? true : cancelled)), cancelled]);
  }
  return !!server;
}
const title = () => {
  document.documentElement.lang = lang;
  document.documentElement.dir = tr('rtl', 'ltr');
  document.title = '961 Auto Parts · ' + tr('جرّب التطبيق', 'Interactive demo');
  $('.sides').setAttribute('aria-label', tr('اختار طريقة العرض', 'Choose a view'));
  const labels = tr(['جولة', 'زبون', 'صاحب محل', 'إدارة'], ['Tour', 'Driver', 'Shop', 'Admin']);
  sides.forEach((button, i) => {
    button.textContent = labels[i];
    const frame = frames.get(button.dataset.side);
    if (frame) frame.title = labels[i];
  });
};
function setURL() {
  const search = new URLSearchParams();
  if (current !== 'tour') search.set('view', current);
  if (lang === 'en') search.set('lang', lang);
  const url = '/' + (search.size ? '?' + search : '') + (current === 'tour' && insurance ? '#insurance' : '');
  if (location.pathname + location.search + location.hash !== url) history.replaceState(null, '', url);
}
window.setInsurance = value => {
  insurance = value;
  setURL();
};
function memory() {
  const items = new Map();
  return {
    getItem: key => items.get(key) ?? null,
    setItem(key, value) {
      items.set(key, String(value));
      if (key === 'ap.lang') {
        lang = value === 'en' ? 'en' : 'ar';
        title();
        if (current) setURL();
      }
    },
    removeItem: key => items.delete(key),
  };
}
window.demoStorage = memory();
window.demoForms = Object.fromEntries(sides.map(b => [b.dataset.side, memory()]));
window.demoStorage.setItem('ap.lang', lang);
window.ask = async (side, path, options = {}) => {
  if (!server && !(await waitForStock())) return { status: 409, text: '{"error":{"code":"DEMO_CANCELLED"}}' };
  const answer = await server.ask(side, path, options);
  if (
    (side === 'driver' || side === 'tour') &&
    options.method === 'POST' &&
    path === '/v1/me/orders' &&
    answer.status === 201
  )
    $('[data-side=shop]').classList.add('new');
  if (
    answer.status < 300 &&
    (path.endsWith('/confirm') || (path === '/demo-action' && JSON.parse(options.body).step === 'confirm'))
  )
    $('[data-side=shop]').classList.remove('new');
  return answer;
};
window.say = what => {
  const box = $('.said');
  box.textContent = what;
  box.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => (box.hidden = true), 4000);
};
const show = (window.show = async (side, route) => {
  const tab = sides.find(b => b.dataset.side === side);
  if (!tab || (side !== 'tour' && !server && !(await waitForStock()))) return;
  const previous = current;
  current = side;
  const existing = frames.get(side);
  if (existing && route) {
    existing.remove();
    frames.delete(side);
  }
  if (!frames.has(side)) {
    const f = document.createElement('iframe');
    frames.set(side, f);
    f.name = side;
    f.title = tab.textContent;
    f.src =
      side === 'tour'
        ? '/tour.html' + (insurance ? '#insurance' : '')
        : '/app.html' + (route ? '?at=' + encodeURIComponent(route) : '');
    f.allow = 'clipboard-write';
    $('main').append(f);
  } else if (previous !== side) {
    const w = existing.contentWindow;
    if (w.document.documentElement.lang !== lang) {
      if (side === 'tour') existing.src = '/tour.html' + (insurance ? '#insurance' : '');
      else if (w.where) w.location.reload();
    } else if (side === 'tour' && !w.document.querySelector('.brief')) {
      w.document.querySelector('[data-action=refresh]')?.click();
    } else if (w.where) {
      w.dispatchEvent(new Event('demo-refresh'));
    }
  }
  for (const [k, f] of frames) f.hidden = k !== side;
  for (const b of sides) b.setAttribute('aria-pressed', b === tab);
  tab.classList.remove('new');
  setURL();
});
$('.sides').addEventListener('click', e => e.target.dataset.side && show(e.target.dataset.side));
const bar = $('.bar i');
$('.bar').setAttribute('aria-label', tr('التحميل', 'Loading'));
$('.wait h1').textContent = tr('عم نحضّر جولتك', 'Getting your demo ready');
$('[data-note]').textContent = tr(
  'المحلّات والطلبات للتجربة. بتبلّش جولة جديدة كلّ ما تعيد تحميل الصفحة.',
  'Sample shops and orders. Reload the page to start fresh.',
);
$('[data-what]').textContent = tr('أول زيارة بتنزل حوالي ١٢ ميغابايت.', 'About 12 MB on your first visit.');
function showDownload(p) {
  $('[data-what]').textContent =
    Number(p) === 100
      ? tr('عم نشغّل الكتالوغ…', 'Opening the catalogue…')
      : tr('أول زيارة · حوالي ١٢ ميغابايت', 'First visit · about 12 MB') + ' · ' + p + '%';
}
const tell = part => {
  const p = Math.round(part * 100);
  bar.style.width = p + '%';
  bar.parentNode.setAttribute('aria-valuenow', p);
  $('.sides').style.setProperty('--progress', p + '%');
  if (!$('.wait').hidden) showDownload(p);
};
if (startSide === 'tour') {
  $('.wait').hidden = true;
  for (const b of sides) b.disabled = false;
  show(startSide);
}
const boot = (async () => {
  try {
    // Give the small tour and its photos the connection before beginning the large stock download.
    if (startSide === 'tour' && document.readyState !== 'complete')
      await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
    const { start } = await import('./engine/engine.js');
    server = await start(pieces, tell);
    window.demoReady = true;
    $('.wait').remove();
    $('.sides').style.removeProperty('--progress');
    for (const f of frames.values()) f.inert = false;
    for (const b of sides) b.disabled = false;
    if (!current) show(startSide);
  } catch (e) {
    console.error(e);
    $('.sides').style.removeProperty('--progress');
    if (!current) $('.wait').hidden = false;
    $('.wait h1').textContent = tr('ما قدرنا نشغّل التطبيق هون', 'Couldn’t load the demo');
    $('[data-what]').textContent = tr(
      'تأكّد من الإنترنت أو جرّب متصفّح أحدث.',
      'Check your connection or try a newer browser.',
    );
    $('.bar').remove();
    const retry = $('.retry');
    retry.textContent = tr('جرّب مرّة تانية', 'Try again');
    retry.hidden = false;
    retry.onclick = () => location.reload();
  }
})();
