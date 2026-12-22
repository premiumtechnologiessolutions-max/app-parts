// The page around the app. It holds the one server and database, and shows one of three people's screens at a time.
const pieces = /* build.mjs writes the list here */ null;
const $ = s => document.querySelector(s),
  frames = {},
  home = $('main');
let server, quiet;
window.ask = (side, path, options) =>
  server.ask(side, path, options).then(answer => {
    // An order that was just sent is waiting on the shop's side.
    if (side === 'driver' && options.method === 'POST' && path === '/v1/me/orders' && answer.status === 201)
      $('[data-side=shop]').classList.add('new');
    return answer;
  });
window.say = what => {
  const box = $('.said');
  box.textContent = what;
  box.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => (box.hidden = true), 4000);
};
const show = (window.show = side => {
  if (!frames[side]) {
    const f = (frames[side] = document.createElement('iframe'));
    f.name = side;
    f.title = $(`[data-side=${side}]`).textContent;
    f.src = 'app.html';
    f.allow = 'clipboard-write';
    home.append(f);
  }
  for (const [k, f] of Object.entries(frames)) f.hidden = k !== side;
  for (const b of document.querySelectorAll('[data-side]'))
    b.setAttribute('aria-pressed', b.dataset.side === side);
  $(`[data-side=${side}]`).classList.remove('new');
});
$('.sides').addEventListener('click', e => e.target.dataset.side && show(e.target.dataset.side));
const bar = $('.bar i'),
  tell = part => {
    const p = Math.round(part * 100);
    bar.style.width = p + '%';
    bar.parentNode.setAttribute('aria-valuenow', p);
    if (p === 100) $('[data-what]').textContent = 'وصل. عم نشغّله…';
  };
try {
  const { start } = await import('./engine/engine.js');
  server = await start(pieces, tell);
  $('.wait').remove();
  for (const b of document.querySelectorAll('[data-side]')) b.disabled = false;
  show('driver');
} catch (e) {
  console.error(e);
  $('.wait h1').textContent = 'ما قدرنا نشغّل التطبيق هون';
  $('[data-what]').textContent =
    'جرّب تفتح الصفحة من جديد، أو من متصفّح أحدث مثل Chrome أو Safari. ' + (e?.message ?? '');
  $('.bar').remove();
}
