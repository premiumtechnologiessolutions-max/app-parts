import { html } from '../html.js';
import { api } from '../api.js';
import { carName, t } from '../i18n.js';
import { b } from '../book-words.js';
import { carPhoto } from '../visuals.js';
import { carLabel, notice } from '../components.js';
import { dayWords, entryRow } from '../book-components.js';

/** A car's book as its owner lets a buyer see it. */
export async function carHistory({ params }) {
  const { car, odometer, entries } = await api.sharedCar(params.token);
  return {
    title: `${carName(car)} ${car.year}`,
    body: html`<div class="wrap narrow stack">
      <div class="bookhead">
        <div><p class="muted">${b.shared.title}</p><h1>${carLabel(car)}</h1></div>
        ${carPhoto(car, { eager: true })}
      </div>
      ${notice('', b.shared.says)}
      ${odometer ? html`<dl class="facts"><dt>${b.shared.km}</dt><dd>${b.km(odometer.km)}${t.comma}${dayWords(odometer.readOn)}</dd></dl>` : ''}
      ${entries.length ? html`<ul class="rows booklog">${entries.map(e => entryRow(e, { own: false }))}</ul>` : html`<p class="muted">${b.shared.none}</p>`}
      <section class="panel stack">
        <h2>${b.shared.mine}</h2>
        <p class="muted">${b.shared.mineBody}</p>
        <a class="btn" href="/garage/add">${t.addCar}</a>
      </section>
    </div>`,
  };
}
