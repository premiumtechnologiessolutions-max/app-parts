// Every reusable piece of the interface. Screens compose these; they do not invent their own.
// All states are on show at /library when the app runs with demo data.
import { html } from './html.js';
import { t, pick, describe, money, carName } from './i18n.js';
import { partPhoto, carPhoto, icon } from './visuals.js';
import { conditions, faces } from './vocabulary.js';
import { kinds } from './domain/taxonomy.mjs';
import { guide, guideSource } from './domain/guide.mjs';

export const carLabel = c =>
  html`<span><b>${c.nickname || carName(c)}</b><small>${c.nickname ? carName(c) + ' ' : ''}<span class="ltr">${c.year}</span>${c.engine ? html`، ${t.engineSize(c.engine)}` : ''}</small></span>`;
/** A used part may have lost its number. That is said, never left blank. */
export const partNo = p => (p.partNumber ? html`<span class="ltr">${p.partNumber}</span>` : t.noNumber);
export const mine = c =>
  html`<div class="mine">${c ? html`<a class="mycar" href="/garage">${carPhoto(c)}${carLabel(c)}<span class="swap">${t.changeCar}</span></a>` : html`<a class="mycar" href="/garage/add">${carPhoto(null)}<span><b>${t.addCar}</b><small>${t.addCarHint}</small></span>${icon('plus')}</a>`}</div>`;
export const finder = q =>
  html`<form class="finder" role="search" action="/parts">${icon('search')}<input class="input" name="q" type="search" maxlength="80" value="${q}" aria-label="${t.search}" placeholder="${t.search}" enterkeyhint="search"><button class="btn" aria-label="${t.searchGo}">${icon('next')}</button></form>`;

export const notice = (kind, body) => html`<p class="notice ${kind}">${body}</p>`;

/** Label, hint, control and a place for its error. The control must carry id=name. */
export const field = (name, label, control, hint) =>
  html`<div class="field">
    <label for="${name}">${label}</label>
    ${hint ? html`<small id="${name}-h">${hint}</small>` : ''}<span class="control">${control}${icon('check')}</span>
    <p class="error" id="${name}-e" hidden></p>
  </div>`;

/** Lists every field that still needs attention, each one a button that goes to it. */
export const fixList = (names, title = t.fixCount) =>
  html`<div class="fixlist" role="alert">
    <strong>${title(names.length)}</strong><br />${names.map(
      ([id, label]) => html`<button type="button" data-focus="${id}">${label}</button>`,
    )}
  </div>`;

export const fitTag = fit =>
  fit
    ? html`<span class="fit ${fit}"
        >${icon(fitIcon[fit])}${fitWord(fit)}</span
      >`
    : '';
const fitWord = fit =>
  ({ verified: t.fits, claimed: t.claimed, unknown: t.unknown, incompatible: t.never })[fit];
// The tick, like the green, is kept for reviewed evidence. A supplier's word gets a speech bubble.
const fitIcon = { verified: 'check', claimed: 'chat', unknown: 'triangle', incompatible: 'triangle' };

/** Whether this part fits this car. Green is reserved for reviewed evidence. */
export function fitBand(car, fit) {
  if (!car)
    return html`<a class="fitband none" href="/garage/add"
      >${carPhoto(null, { eager: true })}<span><b>${t.addCar}</b><small>${t.noCarAsk}</small></span
      ><i>${icon('plus')}</i></a
    >`;
  return html`<div class="fitband ${fit}">
    ${carPhoto(car, { eager: true })}<span
      ><b>${fitWord(fit)}</b><small>${carName(car)} <span class="ltr">${car.year}</span></small></span
    ><i>${icon(fitIcon[fit])}</i>
  </div>`;
}
export const fitAdvice = (car, fit) =>
  !car || fit === 'verified'
    ? ''
    : notice(
        fit === 'incompatible' ? 'bad' : '',
        { claimed: t.claimedAsk, incompatible: t.neverAsk }[fit] ?? t.unknownAsk,
      );

export const stage = kind =>
  html`<div class="stage">
    <img src="/img/parts/${kind}.webp" width="480" height="480" alt="" fetchpriority="high" />
  </div>`;

/** New and used each show their own lowest price, so the number on the list is the number on the part page. */
const priceTags = prices =>
  html`<dl class="prices">
    ${conditions
      .filter(c => prices[c])
      .map(
        c =>
          html`<div>
            <dt>${t.fromCondition[c]}</dt>
            <dd class="price">${money(prices[c])}</dd>
          </div>`,
      )}
  </dl>`;

/** New or used, as large choices. With one condition there is nothing to choose, so it only says which. */
export const conditionPicker = (list, chosen) =>
  list.length < 2
    ? html`<p class="only"><strong>${t.condition[list[0].condition]}</strong></p>`
    : html`<fieldset>
        <legend><h2>${t.pickCondition}</h2></legend>
        <div class="segments">
          ${list.map(
            x =>
              html`<label class="segment"
                ><input type="radio" name="condition" value="${x.condition}" ${x.condition === chosen ? html`checked` : ''} /><span
                  >${t.condition[x.condition]}</span
                ><span class="price">${money(x.fromMinor)}</span
                ><small>${t.offersN(x.offers)}</small></label
              >`,
          )}
        </div>
      </fieldset>`;

const chip = (href, on, body) =>
  html`<a href="${href}" ${on ? html`aria-current="true"` : ''}>${on ? icon('check') : ''}${body}</a>`;
/** Tapping a filter that is on turns it off. `here` builds the link for a changed choice. */
export const filters = ({ car, fit, condition, here }) =>
  html`<nav class="chips filters" aria-label="${t.filter}">
    ${car ? chip(here({ fit: fit ? '' : 'mine' }), fit, t.fitsMine) : ''}${conditions
      .filter(c => c !== 'remanufactured' || condition === c)
      .map(c => chip(here({ condition: condition === c ? '' : c }), condition === c, t.condition[c]))}
  </nav>`;

const tile = (href, kind, name, more = '') =>
  html`<a href="${href}"
    ><img src="/img/parts/${kind}.webp" width="480" height="480" alt="" loading="lazy" /><b>${name}</b>${more}</a
  >`;
export const sectionTiles = () =>
  html`<div class="kinds sections">
    ${Object.entries(faces).map(([zone, kind]) => tile('/parts?zone=' + zone, kind, t.zone[zone]))}
  </div>`;

const priceFrom = fromMinor =>
  fromMinor
    ? html`<span class="from">${t.from(money(fromMinor))}</span>`
    : html`<span class="muted">${t.noOffers}</span>`;
/** The kinds of a section as small photographs. `stock` holds the lowest price of each kind on sale. */
export const kindTiles = (list, stock) =>
  html`<div class="kinds">
    ${list.map(k => tile('/parts?kind=' + k, k, pick(kinds[k]), html`<small>${priceFrom(stock[k])}</small>`))}
  </div>`;
/** The same kinds with what each one does, for a driver who does not know which they need. */
export const kindRows = (list, stock) =>
  html`<ul class="rows partlist">
    ${list.map(
      k =>
        html`<li>
          <a class="partrow" href="/parts?kind=${k}"
            >${partPhoto(k)}
            <div>
              <h3>${pick(kinds[k])}</h3>
              <p class="small muted">${pick(guide[k].does)}</p>
              <p class="small">${priceFrom(stock[k])}</p>
            </div></a
          >
        </li>`,
    )}
  </ul>`;
export const guideNote = () => html`<p class="small muted">${t.guide.source(guideSource.reviewedBy)}</p>`;
/** General knowledge about one kind of part, and who stands behind it. */
export const guideCard = kind =>
  html`<section class="panel stack guide">
    <h2>${t.guide.title(pick(kinds[kind]))}</h2>
    <dl>
      ${['does', 'check', 'match'].map(
        k =>
          html`<div>
            <dt>${t.guide[k]}</dt>
            <dd>${pick(guide[kind][k])}</dd>
          </div>`,
      )}
    </dl>
    ${guideNote()}
  </section>`;

/** Answers to one question of the car wizard: [address, words, car to show]. */
export const picks = (list, cls = '') =>
  html`<div class="pickgrid ${cls}">
    ${list.map(([href, words, car]) => html`<a class="pick" href="${href}">${car ? carPhoto(car) : ''}${words}</a>`)}
  </div>`;

/** What is being ordered, from whom, and for how much. */
export const orderBrief = (part, offer, quantity) =>
  html`<div class="receipt brief">
    ${partPhoto(part.kind)}
    <div>
      <h2>${pick(part.name)}</h2>
      <p class="small muted">${t.condition[offer.condition]}، ${t.pieces(quantity)}<br />${offer.supplier}</p>
      ${fitTag(part.fit)}
    </div>
    <span class="price">${money(BigInt(offer.unitMinor) * BigInt(quantity))}</span>
  </div>`;

/** Until the supplier sets the delivery fee it is named as missing, never left out of the total. */
export const priceLines = (totalMinor, deliveryMinor = null, due = t.pay) =>
  html`<dl class="lines">
    <div>
      <dt>${t.partPrice}</dt>
      <dd><span class="price">${money(totalMinor)}</span></dd>
    </div>
    <div>
      <dt>${t.delivery}</dt>
      ${
        deliveryMinor === null
          ? html`<dd class="muted">${t.deliveryBySupplier}</dd>`
          : html`<dd>
              ${deliveryMinor === '0' ? t.freeDelivery : html`<span class="price">${money(deliveryMinor)}</span>`}
            </dd>`
      }
    </div>
    <div class="sum">
      <dt>${due}</dt>
      <dd>
        <span class="price">${money(BigInt(totalMinor) + BigInt(deliveryMinor ?? 0))}</span>
        ${deliveryMinor === null ? t.plusDelivery : ''}
      </dd>
    </div>
  </dl>`;

/** Maker and number lead, because every part of one kind shares a name and a photograph. */
export const partCard = (p, condition) =>
  html`<li>
    <a class="partcard" href="/parts/${p.id}${condition ? '?condition=' + condition : ''}"
      >${partPhoto(p.kind)}
      <div>
        <h3>${p.manufacturer}</h3>
        <p class="small muted">${describe(p.description)}<br />${partNo(p)}</p>
        ${fitTag(p.fit)}
        ${p.offers ? priceTags(p.prices) : html`<p class="small muted">${t.noOffers}</p>`}
      </div></a
    >
  </li>`;

export const partCards = (items, condition) =>
  html`<ul class="cards">
    ${items.map(p => partCard(p, condition))}
  </ul>`;
/** Parts under a heading per kind, in the order the server ranked them. */
export function partGroups(items, condition) {
  const groups = new Map();
  for (const p of items) groups.set(p.kind, [...(groups.get(p.kind) ?? []), p]);
  return [...groups.values()].map(
    list =>
      html`<section class="group">
        <div class="head"><h2>${pick(list[0].name)}</h2></div>
        ${partCards(list, condition)}
      </section>`,
  );
}

/** Says what is missing and offers the way on. `art` is a part photograph. */
export const empty = (title, body, action, art) =>
  html`<div class="empty">
    ${art ? html`<img class="art" src="/img/parts/${art}.webp" width="480" height="480" alt="" />` : ''}
    <h2>${title}</h2>
    <p class="muted">${body}</p>
    ${action ?? ''}
  </div>`;

/** Free delivery leaves nothing to agree to, so a confirmed order may already be settled. */
export const currentStep = o => {
  const { step } = o.events.at(-1);
  return step === 'confirmed' && o.agreed ? 'agreed' : step;
};
export const steps = ['placed', 'confirmed', 'shipped', 'delivered'];
export function trip(order) {
  const step = currentStep(order),
    at = Math.max(0, steps.indexOf(step === 'agreed' ? 'confirmed' : step));
  return html`<ol class="trip">
    ${steps.map(
      (s, i) =>
        html`<li
          class="${i < at ? 'done' : ''} ${i === at && at === 3 ? 'end' : ''}"
          ${i === at ? html`aria-current="step"` : ''}
        >
          <i>${icon('check')}</i>${t.step[s]}
        </li>`,
    )}
  </ol>`;
}

/** Ways to reach someone. Only mobile numbers can be on WhatsApp. */
export const reach = phone =>
  html`<div class="reach">
    <a class="btn plain sm" href="tel:${phone}">${icon('phone')}<span class="ltr">${phone}</span></a
    >${
      /^\+961(3|7|81)/.test(phone)
        ? html`<a class="btn plain sm" href="https://wa.me/${phone.slice(1)}" target="_blank" rel="noopener"
            >${icon('chat')}${t.whatsapp}</a
          >`
        : ''
    }
  </div>`;

const bone = kind => html`<span class="bone ${kind}"></span>`;
const shapes = {
  home: ['title', 'line', 'block', 'photo'],
  list: ['title', 'block', 'card', 'card', 'card', 'card'],
  part: ['photo', 'title', 'line', 'block', 'block'],
  form: ['title', 'block', 'block', 'block', 'block'],
};
export const skeleton = shape =>
  html`<div class="wrap narrow stack" role="status">
    <span class="sr">${t.loading}</span>${shapes[shape].map(bone)}
  </div>`;
