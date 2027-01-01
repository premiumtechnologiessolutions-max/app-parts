// Reusable pieces of the car's book. Downloaded once there is a car to write about.
import { usdText } from './domain/money.mjs';
import { html } from './html.js';
import { store } from './store.js';
import { t, money, when } from './i18n.js';
import { w } from './expense-words.js';
import { b } from './book-words.js';
import { icon, partPhoto } from './visuals.js';
import { field, notice } from './components.js';
import {
  byUrgency,
  estimateKm,
  staleReading,
  isPaper,
  nameOfTopic,
  papers,
  planFor,
  today,
  topics,
} from './domain/car-book.mjs';

/** A day of the book, as people say it. The year is said only when it is not this one. */
export const dayWords = day =>
  day === today() ? b.today : when(day + 'T12:00:00', { year: day.slice(0, 4) !== today().slice(0, 4) });
export const topicName = r => nameOfTopic(r, store.lang);
const face = {
  registration: 'badge',
  inspection: 'badge',
  insurance: 'badge',
  fuel: 'drop',
  wash: 'drop',
  other: 'pen',
};
/** The photograph of the part the work is about, or a drawing where there is no part. */
export const topicFace = topic =>
  face[topic]
    ? html`<span class="shot mark">${icon(face[topic])}</span>`
    : partPhoto(topics[topic]?.kinds[0] ?? 'engine_oil');

/** An estimate is never said to the last kilometre. */
const roughly = n => (n > 500 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10);
/** Where the odometer is: as it was read, or about where it should be by now. */
export const kmNow = now => (now.sure ? b.km(now.km) : b.about(roughly(now.km)));

/** What is left until something is due, in the unit that runs out first. */
export function dueWords({ due, dueKm }) {
  if (due.kmLeft === null && due.daysLeft === null) return b.noKm(dueKm);
  const km = () => (due.kmLeft > 0 ? b.kmLeft(roughly(due.kmLeft)) : b.kmOver(roughly(-due.kmLeft))),
    days = () => (due.daysLeft > 0 ? b.daysLeft(due.daysLeft) : b.daysOver(-due.daysLeft));
  if (due.first === 'days') return `${days()}${t.comma}${b.onDay(dayWords(due.on))}`;
  return due.on && due.kmLeft > 0 ? `${km()}${t.comma}${b.around(dayWords(due.on))}` : km();
}
/** The road to the next time: the car is where you are now, the flag is when it is due. */
const road = ({ due }) =>
  html`<div class="road" data-at="${Math.round(due.ratio * 100)}"><i>${icon('home')}</i>${icon('flag')}</div>`;
/** The CSP forbids inline styles, so the car is put on the road through the CSSOM. */
export const drive = root =>
  root.querySelectorAll('.road').forEach(r => r.style.setProperty('--at', r.dataset.at / 100));

/** One reminder. `short` is the home screen's: it says what is next and goes to the book. */
export const dueCard = (r, { short = false, href = '' } = {}) => {
  const paper = isPaper(r.topic),
    [kind] = planFor(r.topic).kinds ?? [],
    head = html`${topicFace(r.topic)}<span
        ><b>${topicName(r)}</b><small>${dueWords(r)}</small></span
      ><span class="when">${b.state[r.due.state]}</span>`;
  return html`<li class="due ${r.due.state}" data-reminder="${r.id}">
    ${short ? html`<a class="duehead" href="${href}">${head}</a>` : html`<div class="duehead">${head}</div>`} ${road(r)}
    ${
      short
        ? ''
        : html`<div class="actions">
            <button class="textlink" type="button" data-done="${r.topic}" data-label="${r.label}">
              ${paper ? b.renew : b.done}</button
            >${kind ? html`<a class="textlink" href="/parts?kind=${kind}&fit=mine">${b.buy}</a>` : ''}<button
              class="textlink"
              type="button"
              data-forget="${r.id}"
            >
              ${b.drop}
            </button>
          </div>`
    }
  </li>`;
};
export const dueList = (reminders, odometer, options) =>
  html`<ul class="dues">
    ${byUrgency(reminders, odometer, today()).map(r => dueCard(r, options))}
  </ul>`;

/** The one line that everything can be written in. */
export const quickLine = (label = b.ask, hint = b.askHint) =>
  html`<form class="quick-entry stack" data-quick>
    <div class="field">
      <label for="line">${label}</label>
      <small id="line-h">${hint}</small>
      <div class="quickrow">
        <input class="input" id="line" name="line" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="${b.example}" aria-describedby="line-h line-read" /><button
          class="btn"
        >
          ${b.write}
        </button>
      </div>
    </div>
    <p class="read" id="line-read" role="status"></p>
  </form>`;
/** What was understood, piece by piece, while it is being typed. */
export const readBack = r => {
  const bits = [
    r.topic ? topicName({ topic: r.topic }) : r.label,
    r.km !== null && b.km(r.km),
    r.cost !== null && money(r.cost),
    r.on && dayWords(r.on),
    r.everyKm && b.everyKm(r.everyKm),
    r.everyMonths && b.everyMonths(r.everyMonths),
  ].filter(Boolean);
  return bits.length ? html`${b.understood}: ${bits.map(x => html`<span class="tag">${x}</span>`)}` : '';
};
const first = ['oil', 'brakes', 'tyres', 'battery', 'fuel'];
/** The usual things, one tap each. */
export const topicChips = () =>
  html`<div class="chips wrapped" role="group" aria-label="${b.or}">
    ${[...first, 'registration', 'insurance', 'other'].map(
      k => html`<button type="button" data-topic="${k}">${planFor(k)[store.lang]}</button>`,
    )}
  </div>`;

const option = (name, value, words, on) =>
  html`<label><input type="radio" name="${name}" value="${value}" ${on ? html`checked` : ''} />${words}</label>`;
/** Where the reminder is chosen. A choice from last time, or one that was typed, is already made. */
function remindFields({ topic, everyKm, everyMonths, asked }) {
  const plan = planFor(topic),
    kms = [...new Set([...plan.km, everyKm].filter(Boolean))].sort((x, y) => x - y),
    months = [...new Set([...plan.months, everyMonths].filter(Boolean))].sort((x, y) => x - y);
  return html`<fieldset class="remind stack" id="remind" tabindex="-1">
    <legend><h2>${b.remind}</h2></legend>
    <p class="small muted">${b.remindHint}</p>
    ${
      kms.length
        ? html`<div class="field">
            <span class="label">${b.byKm}</span>
            <div class="choices some">
              ${kms.map(n => option('everyKm', n, b.everyKm(n), n === everyKm))}${option('everyKm', '', b.noKmReminder, asked && !everyKm)}
            </div>
          </div>`
        : ''
    }
    ${
      months.length
        ? html`<div class="field">
            <span class="label">${b.byTime}</span>
            <div class="choices some">
              ${months.map(n => option('everyMonths', n, b.everyMonths(n), n === everyMonths))}${option('everyMonths', '', b.noKmReminder, asked && !everyMonths)}
            </div>
          </div>`
        : ''
    }
    <p class="error" id="remind-e" hidden></p>
  </fieldset>`;
}
const topicPick = topic =>
  html`<fieldset>
    <legend><h2>${b.what}</h2></legend>
    <div class="choices some">
      ${[...Object.keys(topics), ...Object.keys(papers)].map(k => option('topic', k, planFor(k)[store.lang], k === topic))}
    </div>
  </fieldset>`;
const text = (name, type, more) =>
  html`<input class="input" id="${name}" name="${name}" type="${type}" ${more} />`;
/**
 * The page of the book that is being written. `d` is what is known so far: from the line, from a tap, from last time.
 * `km` is where the odometer probably is.
 */
export const entryForm = (d, km) => {
  const paper = isPaper(d.topic),
    money$ = field(
      'cost',
      d.orderId ? t.installedCost : b.cost,
      text(
        'cost',
        'text',
        html`dir="ltr" inputmode="decimal" maxlength="12" autocomplete="off" aria-describedby="cost-e" value="${d.cost === null || d.cost === undefined ? '' : usdText(d.cost)}"`,
      ),
    );
  return html`<form class="panel stack writing" data-entry novalidate>
    <div class="head">
      <h2>${d.topic ? html`${topicFace(d.topic)}${planFor(d.topic)[store.lang]}` : b.notUnderstood}</h2>
      <div class="actions">
        ${d.topic && !d.orderId ? html`<button class="textlink" type="button" data-retopic>${b.change}</button>` : ''}<button
          class="textlink"
          type="button"
          data-cancel
        >
          ${b.cancel}
        </button>
      </div>
    </div>
    ${d.orderId ? html`<p class="small muted" data-install-hint>${t.installedHint}</p>` : ''}
    <div data-fix></div>
    ${d.topic ? html`<input type="hidden" name="topic" value="${d.topic}" />` : topicPick(null)}
    ${d.topic === 'other' ? field('label', b.whatLabel, text('label', 'text', html`maxlength="80" autocomplete="off" aria-describedby="label-e" value="${d.label ?? ''}"`)) : ''}
    ${
      !d.topic
        ? ''
        : paper
          ? html`${field('dueOn', b.untilDay, text('dueOn', 'date', html`min="${today()}" aria-describedby="dueOn-h dueOn-e" value="${d.on && d.on > today() ? d.on : ''}"`), b.papersHint)}${money$}`
          : html`<div class="two">
                ${field('on', b.day, text('on', 'date', html`max="${today()}" aria-describedby="on-e" value="${d.on ?? today()}"`))}
                ${field('km', b.kmField, text('km', 'text', html`dir="ltr" inputmode="numeric" maxlength="11" autocomplete="off" aria-describedby="km-h km-e" value="${d.km ?? ''}"`), km ? b.kmHint(roughly(km)) : b.kmHintNone)}
              </div>
              ${money$}
              ${field('note', b.note, html`<input class="input" id="note" name="note" maxlength="500" autocomplete="off" value="${d.note ?? ''}" />`)}
              ${planFor(d.topic).km.length || planFor(d.topic).months.length ? remindFields(d) : ''}`
    }
    ${d.topic ? html`<button class="btn wide">${paper ? b.savePaper : b.save}</button>` : ''}
  </form>`;
};

/** Where the odometer is, or a word about why we ask. */
export const odometerCard = odometer => {
  const stale = staleReading(odometer, today()),
    now = stale ? null : estimateKm(odometer, today());
  return html`<section class="odo panel">
    <div>
      <h2>${b.odometer}</h2>
      <p class="kms">${stale ? b.km(odometer.km) : now ? kmNow(now) : ''}</p>
      <p class="small muted">${stale ? html`${b.readOn(dayWords(odometer.readOn))} · ${w.stale}` : now ? html`${b.odometerHow(odometer.perDay)}<br />${b.readOn(dayWords(odometer.readOn))}` : b.odometerNone}</p>
    </div>
    <button class="btn plain sm" type="button" data-odo>${b.update}</button>
  </section>`;
};
export const odometerForm = km =>
  html`<form class="stack" data-odometer novalidate>
    ${field('newKm', b.newKm, text('newKm', 'text', html`dir="ltr" inputmode="numeric" maxlength="11" autocomplete="off" aria-describedby="newKm-e" value="${km ?? ''}"`))}
    <div class="actions"><button class="btn">${b.update}</button><button class="textlink" type="button" data-cancel>${b.cancel}</button></div>
  </form>`;

export const entryRow = (e, { own = true } = {}) =>
  html`<li class="entry">
    ${topicFace(e.topic)}
    <div>
      <h3>${topicName(e)}</h3>
      <p class="small muted">
        ${dayWords(e.on)}${e.km !== null ? html`${t.comma}${b.km(e.km)}` : ''}${e.later ? html`<br />${b.shared.later}` : ''}
      </p>
      ${e.note ? html`<p class="small">${e.note}</p>` : ''}
    </div>
    ${e.cost ? html`<span class="price">${money(e.cost)}</span>` : ''}
    ${own ? html`<button class="bin" type="button" data-erase="${e.id}" aria-label="${b.remove}: ${topicName(e)}">${icon('bin')}</button>` : ''}
  </li>`;
/** What the car cost in one year, and on what. The bars are drawn through the CSSOM. */
export const spentCard = (year, list) => {
  const sum = list.reduce((n, x) => n + BigInt(x.cost), 0n);
  return html`<section class="panel stack">
    <p class="sumline"><span class="label">${b.spent(year)}</span><span class="price">${money(sum)}</span></p>
    <ul class="bars">
      ${list
        .slice(0, 5)
        .map(
          x =>
            html`<li><span>${planFor(x.topic)[store.lang]}</span><i data-part="${x.cost / list[0].cost}"></i><span class="ltr">${money(x.cost)}</span></li>`,
        )}
    </ul>
  </section>`;
};
export const drawBars = root =>
  root.querySelectorAll('.bars i').forEach(i => i.style.setProperty('--share', i.dataset.part));

/** How this phone can be made to ring: a notification, or the calendar every phone has. */
export const tellBox = (state, carId, dated) =>
  html`<section class="panel stack">
    <h2>${icon('bell')}${b.tell}</h2>
    <p class="muted">${state === 'on' ? b.tellOn : state === 'off' ? b.tellHint : state === 'install' ? b.tellInstall : state === 'denied' ? t.desk.alertsIs.denied : b.tellNo}</p>
    ${state === 'off' ? html`<button class="btn" type="button" data-tell>${t.desk.alertsTurnOn}</button>` : ''}
    ${dated ? html`<a class="textlink" href="/v1/me/cars/${carId}/reminders.ics?lang=${store.lang}" target="_blank" rel="noopener">${b.calendar}</a>` : ''}
  </section>`;
export const shareBox = (link, canSend) =>
  html`<section class="panel stack" data-sell>
    <h2>${icon('shop')}${b.sell}</h2>
    <p class="muted">${b.sellHint}</p>
    ${
      link
        ? html`<div class="field"><label for="link">${b.linkOn}</label><input class="input" id="link" readonly dir="ltr" value="${link}" /></div>
            <div class="actions">
              ${canSend ? html`<button class="btn sm" type="button" data-send>${b.share}</button>` : ''}<button class="btn plain sm" type="button" data-copy>${b.copy}</button
              ><a class="textlink" href="${new URL(link).pathname}">${b.see}</a
              ><button class="textlink" type="button" data-unshare>${b.stopLink}</button>
            </div>`
        : html`<button class="btn plain" type="button" data-share>${b.makeLink}</button>`
    }
  </section>`;

/** A walk around the car before the season. `done` are the things already looked at. */
export const roundCard = (season, parts, done) => {
  const all = Object.keys(parts),
    left = all.filter(k => !done.includes(k));
  return html`<details class="panel round" ${done.length && left.length ? html`open` : ''}>
    <summary>
      <span><b>${b.season[season]}</b><small>${left.length ? b.seasonBody : b.seasonDone}</small></span
      ><span class="tag" data-count>${b.seasonLeft(done.length, all.length)}</span>
    </summary>
    <ul>
      ${all.map(
        k =>
          html`<li>
            <label class="check"
              ><input type="checkbox" data-check="${k}" ${done.includes(k) ? html`checked` : ''} /><span>${b.check[k]}</span></label
            ><a class="textlink" href="/parts?kind=${parts[k]}&fit=mine" aria-label="${b.buyPart}: ${b.check[k]}">${b.buyPart}</a>
          </li>`,
      )}
    </ul>
  </details>`;
};
export const ownerWord = () => notice('', b.shared.says);
