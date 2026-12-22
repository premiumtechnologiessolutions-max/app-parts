// The car's part of the home screen: what comes next, the line to write in, and the round before the season.
import { html } from './html.js';
import { store } from './store.js';
import { b } from './book-words.js';
import * as c from './book-components.js';
import { byUrgency, estimateKm, rounds, season, today } from './domain/car-book.mjs';
import { mountQuick, startWriting } from './views/book.js';

const NEXT = 2;
const roundKey = (car, s) => `${car.id}:${s.id}-${s.year}`;
export function bookCard(car) {
  const day = today(),
    next = byUrgency(car.reminders, car.odometer, day),
    now = estimateKm(car.odometer, day),
    fresh = !next.length && !now,
    s = season(day),
    href = '/garage/' + car.id;
  return html`<section class="section">
      <div class="head"><h2>${b.soonTitle}</h2><a class="textlink" href="${href}">${b.open}</a></div>
      ${now ? html`<p class="kms">${c.kmNow(now)}</p>` : ''}
      ${next.length ? c.dueList(next.slice(0, NEXT), car.odometer, { short: true, href }) : ''}
      ${fresh ? c.quickLine(b.start, b.startBody) : c.quickLine()}
    </section>
    ${s ? html`<section class="section" data-round>${c.roundCard(s.id, rounds[s.id], store.round(roundKey(car, s)))}</section>` : ''}`;
}
export function mountBookCard(root, car, go) {
  c.drive(root);
  mountQuick(root, draft => {
    startWriting(car.id, draft);
    go('/garage/' + car.id);
  });
  const s = season(today()),
    box = root.querySelector('[data-round]');
  box?.addEventListener('change', e => {
    const { check } = e.target.dataset,
      key = roundKey(car, s),
      done = store.round(key).filter(k => k !== check);
    if (e.target.checked) done.push(check);
    store.setRound(key, done);
    const all = Object.keys(rounds[s.id]).length;
    box.querySelector('[data-count]').textContent = b.seasonLeft(done.length, all);
    box.querySelector('summary small').textContent = done.length === all ? b.seasonDone : b.seasonBody;
  });
}
