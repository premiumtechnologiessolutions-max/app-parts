// All four views share one in-memory database and forget customer data on page reload.
const pieces = /* build.mjs writes the list here */ null;
const $ = s => document.querySelector(s);
const sides = [...document.querySelectorAll('[data-side]')];
const frames = new Map();
const params = new URLSearchParams(location.search);
const startSide = sides.some(b => b.dataset.side === params.get('view')) ? params.get('view') : 'tour';
let insurance = location.hash === '#insurance' || location.pathname.replace(/\/$/, '') === '/insurance';
let lang = params.get('lang') === 'en' ? 'en' : 'ar';
const tr = (ar, en) => (lang === 'en' ? en : ar);
let server, quiet, current;
// Keep choices on interrupted downloads. Only a ready worker may receive an order.
let pending,
  progress = 0,
  phase = 'download',
  lost = false;
function enableViews(enabled) {
  for (const f of frames.values()) f.inert = !enabled;
  for (const b of sides) b.disabled = !enabled;
}
function loadingText() {
  $('.wait h1').textContent = tr('عم نجهّز المخزون', 'Loading demo stock');
  $('[data-note]').textContent = pending
    ? tr(
        'ما تسجّل طلب بعد. فيك ترجع للجولة وتخلّي التحميل يكمّل.',
        'No order yet. Going back cancels this request and keeps the download running.',
      )
    : tr(
        'فيك تجرّب السيارات والتأمين بالجولة ريثما يجهز المخزون.',
        'You can explore cars and insurance in the tour while the catalogue loads.',
      );
  showDownload();
}
function waitForStock() {
  if (server) return Promise.resolve(true);
  if (pending || lost) return Promise.resolve(false);
  const resume = $('.resume');
  $('.wait').hidden = false;
  $('.wait figure').hidden = true;
  enableViews(false);
  resume.textContent = tr('ارجع للجولة', 'Back to tour');
  resume.hidden = false;
  resume.focus();
  return new Promise(resolve => {
    pending = resolve;
    if ($('.retry').hidden) loadingText();
  });
}
$('.resume').onclick = () => {
  $('.wait').hidden = true;
  enableViews(true);
  if (!current) show('tour');
  else frames.get(current)?.focus();
  pending?.(false);
  pending = undefined;
};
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
const megabytes = Math.ceil(Object.values(pieces).reduce((n, p) => n + p.size, 0) / 1e6);
function showDownload() {
  $('[data-what]').textContent =
    phase === 'download'
      ? (pieces.snapshot
          ? tr('تجهيز المخزون', 'Preparing stock')
          : tr(
              'تحميل المخزون · أقلّ من ' + megabytes + ' ميغابايت',
              'Stock download · under ' + megabytes + ' MB',
            )) +
        ' · ' +
        progress +
        '%'
      : phase === 'install'
        ? tr('عم نشغّل الكتالوغ…', 'Opening the catalogue…')
        : tr('عم نجهّز السيارات والقطع…', 'Preparing vehicles and parts…');
}
function tell(fraction, stage) {
  phase = stage;

  progress = Math.round(stage === 'download' ? fraction * 85 : stage === 'install' ? 86 : 88 + fraction * 11);
  bar.style.width = progress + '%';
  bar.parentNode.setAttribute('aria-valuenow', progress);
  $('.sides').style.setProperty('--progress', progress + '%');
  if (!$('.wait').hidden) showDownload();
}
function connect() {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/engine/engine.js', { type: 'module' });
    const active = new Map();
    let next = 0;
    let online = false;
    const fail = () => {
      worker.terminate();
      if (!online) return reject(Error('Could not start local catalogue'));
      for (const finish of active.values()) finish({ status: 503, text: '{"error":{"code":"OFFLINE"}}' });
      active.clear();
      server = undefined;
      window.demoReady = false;
      // An empty database cannot contain this session's orders. Never retry writes on a fresh one.
      lost = true;
      showFailure();
      $('.resume').hidden = true;
    };
    worker.onerror = worker.onmessageerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.failed) return fail();
      if (data.stage) return tell(data.fraction, data.stage);
      if (data.ready) {
        online = true;
        resolve({
          ask(...args) {
            return new Promise(done => {
              const id = ++next;
              active.set(id, done);
              worker.postMessage({ id, args });
            });
          },
        });
        return;
      }
      active.get(data.id)?.(data.answer);
      active.delete(data.id);
    };
    worker.postMessage({ pieces });
  });
}
function showFailure() {
  $('.sides').style.removeProperty('--progress');
  if (lost || !current) {
    $('.wait').hidden = false;
    enableViews(false);
  }
  const retry = $('.retry');
  $('.wait h1').textContent = lost
    ? tr('توقّفت جلسة التجربة', 'Demo session ended')
    : tr('ما قدرنا نحمّل المخزون', 'Stock download interrupted');
  $('[data-what]').textContent = lost
    ? tr('إعادة التشغيل بتفتح جولة جديدة.', 'Restarting opens a fresh demo.')
    : tr('تأكّد من الاتصال وجرّب من جديد.', 'Check your connection and retry.');
  $('[data-note]').textContent = lost
    ? tr('الطلبات مؤقتة وبتنمسح مع الجلسة.', 'Temporary orders only last for this session.')
    : tr(
        'ما تسجّل أي طلب. اختياراتك بعدها محفوظة بالجولة.',
        'No order placed. Your choices are still in the tour.',
      );
  bar.parentNode.hidden = true;
  retry.textContent = lost ? tr('جولة جديدة', 'Start again') : tr('جرّب مرّة تانية', 'Try again');
  retry.hidden = false;
  retry.onclick = lost ? () => location.reload() : boot;
  if (!$('.wait').hidden) retry.focus();
}
async function boot() {
  $('.retry').hidden = true;
  bar.parentNode.hidden = false;
  if (!$('.wait').hidden) loadingText();
  tell(0, 'download');
  try {
    server = await connect();
  } catch {
    showFailure();
    return;
  }
  window.demoReady = true;
  $('.wait').hidden = true;
  $('.sides').style.removeProperty('--progress');
  enableViews(true);
  if (!current) show(startSide);
  pending?.(true);
  pending = undefined;
}
if (startSide === 'tour') {
  $('.wait').hidden = true;
  enableViews(true);
  show(startSide);
} else {
  $('.resume').hidden = false;
  $('.resume').textContent = tr('افتح الجولة', 'Explore the tour');
}
if (startSide === 'tour' && document.readyState !== 'complete')
  window.addEventListener('load', boot, { once: true });
else boot();
