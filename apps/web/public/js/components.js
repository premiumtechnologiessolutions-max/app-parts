// Every reusable piece of the interface. Screens compose these; they do not invent their own.
// All states are on show at /library when the app runs with demo data.
import { html } from './html.js';
import { t, pick, describe, money, carName } from './i18n.js';
import { partPhoto, carPhoto, icon } from './visuals.js';

export const carLabel = c =>
  html`<span><b>${c.nickname || carName(c)}</b><small>${c.nickname ? carName(c) + ' ' : ''}<span class="ltr">${c.year}</span></small></span>`;
export const mine = c =>
  html`<div class="mine">${c ? html`<a class="mycar" href="/garage">${carPhoto(c)}${carLabel(c)}<span class="swap">${t.changeCar}</span></a>` : html`<a class="mycar" href="/garage/add">${carPhoto(null)}<span><b>${t.addCar}</b><small>${t.addCarHint}</small></span>${icon('plus')}</a>`}</div>`;
export const finder = q =>
  html`<form class="finder" role="search" action="/parts">${icon('search')}<input class="input" name="q" type="search" maxlength="80" value="${q}" aria-label="${t.search}" placeholder="${t.search}" enterkeyhint="search"><button class="btn" aria-label="${t.searchGo}">${icon('next')}</button></form>`;

export const notice = (kind, body) => html`<p class="notice ${kind}">${body}</p>`;

/** Label, hint, control and a place for its error. The control must carry id=name. */
export const field = (name, label, control, hint) =>
  html`<div class="field">
    <label for="${name}">${label}</label>
    ${hint ? html`<small id="${name}-h">${hint}</small>` : ''}${control}
    <p class="error" id="${name}-e" hidden></p>
  </div>`;

/** Lists every field that still needs attention, each one a button that goes to it. */
export const fixList = names =>
  html`<div class="fixlist" role="alert">
    <strong>${t.fixCount(names.length)}</strong><br />${names.map(
      ([id, label]) => html`<button type="button" data-focus="${id}">${label}</button>`,
    )}
  </div>`;

export const fitTag = fit =>
  fit
    ? html`<span class="fit ${fit}"
        >${icon(fit === 'verified' ? 'check' : 'triangle')}${fitWord(fit)}</span
      >`
    : '';
const fitWord = fit => ({ verified: t.fits, unknown: t.unknown, incompatible: t.never })[fit];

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
    ><i>${icon(fit === 'verified' ? 'check' : 'triangle')}</i>
  </div>`;
}
export const fitAdvice = (car, fit) =>
  !car || fit === 'verified'
    ? ''
    : notice(fit === 'incompatible' ? 'bad' : '', fit === 'incompatible' ? t.neverAsk : t.unknownAsk);

export const stage = kind =>
  html`<div class="stage">
    <img src="/img/parts/${kind}.webp" width="480" height="480" alt="" fetchpriority="high" />
  </div>`;

/** Maker and number lead, because every part of one kind shares a name and a photograph. */
export const partCard = p =>
  html`<li>
    <a class="partcard" href="/parts/${p.id}"
      >${partPhoto(p.kind)}
      <div>
        <h3>${p.manufacturer}</h3>
        <p class="small muted">${describe(p.description)}<br /><span class="ltr">${p.partNumber}</span></p>
        ${fitTag(p.fit)}
        <div class="foot">
          ${
            p.offers
              ? html`<span class="small muted">${t.offersN(p.offers)}</span
                ><span
                  ><span class="small muted">${p.offers > 1 ? t.from : ''}</span>
                  <span class="price">${money(p.fromMinor)}</span></span
                >`
              : html`<span class="small muted">${t.noOffers}</span>`
          }
        </div>
      </div></a
    >
  </li>`;

/** Parts under a heading per kind, in the order the server ranked them. */
export function partGroups(items) {
  const groups = new Map();
  for (const p of items) groups.set(p.kind, [...(groups.get(p.kind) ?? []), p]);
  return [...groups.values()].map(
    list =>
      html`<section class="group">
        <div class="head"><h2>${pick(list[0].name)}</h2></div>
        <ul class="cards">
          ${list.map(partCard)}
        </ul>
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

export const currentStep = o => o.events.at(-1).step;
export const steps = ['placed', 'confirmed', 'shipped', 'delivered'];
export function trip(order) {
  const at = Math.max(0, steps.indexOf(currentStep(order)));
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
