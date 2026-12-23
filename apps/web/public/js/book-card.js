// The car's part of the home screen: what comes next, the line to write in, and the round before the season.
import { html } from './html.js';
import { store } from './store.js';
import { b } from './book-words.js';
import * as c from './book-components.js';
import { carPhoto, icon } from './visuals.js';
import { carName, t } from './i18n.js';
import { w } from './expense-words.js';
import { expenseValue } from './domain/expenses.mjs';
import { byUrgency, staleReading, rounds, season, today } from './domain/car-book.mjs';
import { mountQuick, startWriting } from './views/book.js';

const NEXT = 2;
const roundKey = (car, s) => `${car.id}:${s.id}-${s.year}`;
export function bookCard(car) {
  const day = today(),
    next = byUrgency(car.reminders, car.odometer, day),
    now = car.odometer,
    fresh = !next.length && !now,
    s = season(day),
    href = '/garage/' + car.id;
  return html`<section class="section">
      <div class="head"><h2>${next.length > 1 ? b.soonTitle : b.title}</h2><a class="textlink" href="${href}">${b.open}</a></div>

      ${next.length > 1 ? c.dueList(next.slice(1, NEXT + 1), car.odometer, { short: true, href }) : ''}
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
export function spendLink(car) {
  const data = car.spending?.month === today().slice(0, 7) ? car.spending : null;
  const currencies = ['USD', 'LBP'].filter(k => data && Number(data[k]) > 0);
  return html`<a class="spend-link" href="/garage/${car.id}/expenses"><span>${w.current}
 <b>${currencies.length ? currencies.map(k => html`<bdi dir="ltr">${expenseValue(data[k], k)} ${k}</bdi>`) : w.add}</b></span>${icon('next')}</a>`;
}
export function overview(car) {
  const day = today(),
    next = byUrgency(car.reminders, car.odometer, day)[0],
    href = '/garage/' + car.id;
  const stale = staleReading(car.odometer, day);
  return html`<section class="owner-start">
 <div class="owner-car"><div>
 <a class="textlink" href="/garage">${t.yourGarage} ${icon('next')}</a>
 <h1>${car.nickname || carName(car)}</h1><p class="muted">${car.nickname ? carName(car) : ''} ${car.year} ${car.engine ? html` · ${t.engineSize(car.engine)}` : ''}</p>
 </div>${carPhoto(car, { eager: true })}</div>
 <div class="owner-details">
 <div class="head"><h2>${next ? w.nextDue : w.owner}</h2><a class="textlink" href="${href}">${b.open}</a></div>
 ${next ? c.dueList([next], car.odometer, { short: true, href }) : html`<a class="btn wide" href="${href}">${w.plan}</a>`}
 ${car.odometer ? html`<a href="${href}?odometer=1" class="meter-link"><span class="kms">${w.last} · ${b.km(car.odometer.km)}</span><span>${b.update}</span></a>${stale ? html`<p class="notice">${w.stale}</p>` : ''}` : ''}
 ${spendLink(car)}</div></section>`;
}
