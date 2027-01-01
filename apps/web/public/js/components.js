// Every reusable piece of the interface. Screens compose these; they do not invent their own.
// All states are on show at /library when the app runs with demo data.
import { html } from './html.js';
import { t, pick, describe, money, carName } from './i18n.js';
import { partPhoto, carPhoto, makeLogo, icon } from './visuals.js';
import { conditions, faces } from './vocabulary.js';
import { kinds } from './domain/taxonomy.mjs';
import { guide, guideSource } from './domain/guide.mjs';
import { isMobile, spokenPhone } from './domain/phone.mjs';

export const carText = (car, nickname) =>
  [nickname, carName(car), car.year, car.engine && t.engineSize(car.engine)].filter(Boolean).join(' · ');
export const carLabel = c =>
  html`<span><b>${c.nickname || carName(c)}</b><small>${c.nickname ? carName(c) + ' ' : ''}<span class="ltr">${c.year}</span>${c.engine ? html`${t.comma}${t.engineSize(c.engine)}` : ''}</small></span>`;
/** A used part may have lost its number. That is said, never left blank. */
export const partNo = p => (p.partNumber ? html`<span class="ltr">${p.partNumber}</span>` : t.noNumber);
export const mine = c =>
  html`<div class="mine">${c ? html`<a class="mycar" href="/garage">${carPhoto(c, { personal: true })}${carLabel(c)}<span class="swap">${t.changeCar}</span></a>` : html`<a class="mycar" href="/garage/add">${carPhoto(null)}<span><b>${t.addCar}</b><small>${t.addCarHint}</small></span>${icon('plus')}</a>`}</div>`;
/** What a finder offers while someone types, from `suggest` in the domain. */
export const suggestions = found =>
  found.map(
    ({ zone, kind }, i) =>
      html`<li
        role="option"
        id="suggest-${i}"
        aria-selected="false"
        data-to="${zone ? '/parts?zone=' + zone : '/parts?kind=' + kind}"
      >
        ${partPhoto(kind ?? faces[zone])}<span
          ><b>${zone ? t.wholeZone(t.zone[zone]) : pick(kinds[kind])}</b
          >${kind ? html`<small>${t.zone[kinds[kind].zone]}</small>` : ''}</span
        >
      </li>`,
  );
/** Pass `offers` where suggest.js runs, so that the field says what it does. */
export const finder = (q, offers = false) =>
  html`<form class="finder" role="search" action="/parts">${icon('search')}<input class="input" name="q" type="search" maxlength="80" value="${q}" aria-label="${t.search}" placeholder="${t.partHint}" enterkeyhint="search" ${offers ? html`role="combobox" autocomplete="off" aria-autocomplete="list" aria-expanded="false" aria-controls="suggest"` : ''}><button class="btn" aria-label="${t.searchGo}">${icon('next')}</button>${offers ? html`<ul class="suggest" id="suggest" role="listbox" aria-label="${t.offered}" hidden></ul>` : ''}</form>`;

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

export const fitTag = (fit, basis) =>
  fit
    ? html`<span class="fit ${fit}" data-basis="${basis ?? ''}"
        >${icon(basis === 'unverified' ? 'triangle' : fitIcon[fit])}${fitWord(fit, basis)}</span
      >`
    : '';
const fitWord = (fit, basis) =>
  fit === 'verified' && basis
    ? (t.basis[basis] ?? t.unknown)
    : { verified: t.fits, claimed: t.claimed, unknown: t.unknown, incompatible: t.never }[fit];
// The tick, like the green, is kept for reviewed evidence. A supplier's word gets a speech bubble.
const fitIcon = { verified: 'check', claimed: 'chat', unknown: 'triangle', incompatible: 'triangle' };

/** Whether this part fits this car. Green is reserved for reviewed evidence. */
export function fitBand(car, fit, basis) {
  if (!car)
    return html`<a class="fitband none" href="/garage/add"
      >${carPhoto(null, { eager: true })}<span><b>${t.addCar}</b><small>${t.noCarAsk}</small></span
      ><i>${icon('plus')}</i></a
    >`;
  return html`<div class="fitband ${fit}" data-basis="${basis ?? ''}">
    ${carPhoto(car, { eager: true, personal: true })}<span
      ><b>${fitWord(fit, basis)}</b><small>${carName(car)} <span class="ltr">${car.year}</span></small></span
    ><i>${icon(basis === 'unverified' ? 'triangle' : fitIcon[fit])}</i>
  </div>`;
}
export const fitAdvice = (car, fit, basis) =>
  !car || (fit === 'verified' && basis !== 'unverified')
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
    ${car ? ['reviewed', 'mine'].map(key => chip(here({ fit: fit === key ? '' : key }), fit === key, key === 'reviewed' ? t.partCheck.only : t.fitsMine)) : ''}${conditions
      .filter(c => c !== 'remanufactured' || condition === c)
      .map(c => chip(here({ condition: condition === c ? '' : c }), condition === c, t.condition[c]))}
  </nav>`;

/** @param {ReturnType<typeof html>|string} [more] */
const tile = (href, kind, name, more = '') =>
  html`<a href="${href}"
    ><img src="/img/part-thumbs/${kind}.webp" width="240" height="240" alt="" loading="lazy" /><b>${name}</b>${more}</a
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
    ${list.map(([href, words, car, make]) => html`<a class="pick" href="${href}">${car ? carPhoto(car) : make ? makeLogo(make) : ''}${words}</a>`)}
  </div>`;

/** What is being ordered, from whom, and for how much. */
export const orderBrief = (part, offer, quantity) =>
  html`<div class="receipt brief">
    ${partPhoto(part.kind)}
    <div>
      <h2>${pick(part.name)}</h2>
      <p class="small muted">${t.condition[offer.condition]}${t.comma}${t.pieces(quantity)}<br />${offer.supplier}</p>
      ${fitTag(part.fit, part.fitBasis)}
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

export const pageFrom = query =>
  /^[1-9][0-9]{0,7}$/.test(query.get('page')) ? Number(query.get('page')) : 1;
export function pager({ page = 1, truncated }, href) {
  if (page === 1 && !truncated) return '';
  return html`<nav class="pager" aria-label="${t.pageNav}">
    ${page > 1 ? html`<a rel="prev" class="btn sm plain" href="${href(page - 1)}">${t.prevPage}</a>` : ''}
    <span aria-current="page">${t.pageLabel} ${page}</span>
    ${truncated ? html`<a rel="next" class="btn sm plain" href="${href(page + 1)}">${t.nextPage}</a>` : ''}
  </nav>`;
}

/** Maker and number lead, because every part of one kind shares a name and a photograph. */
export const partCard = (p, condition) =>
  html`<li>
    <a class="partcard" href="/parts/${p.id}${p.claim ? '?offer=' + p.claim.offer : condition ? '?condition=' + condition : ''}"
      >${partPhoto(p.kind)}
      <div>
        <h3>${p.manufacturer}</h3>
        <p class="small muted">${describe(p.description)}<br />${partNo(p)}</p>
        ${referenceMatch(p.matchedReference)}
        ${fitTag(p.fit, p.fitBasis)}
        ${p.claim ? html`<p class="small">${t.condition[p.claim.condition]} · <bdi>${money(p.claim.unitMinor)}</bdi></p>` : ''}
        ${p.offers ? priceTags(p.prices) : html`<p class="small muted">${t.noOffers}</p>`}
      </div></a
    >
  </li>`;

export const referenceMatch = hit =>
  hit && (hit.kind !== 'number' || hit.exact)
    ? html`<p class="reference-hit small">${t.partCheck[hit.kind]} · ${hit.exact ? t.partCheck.same : t.partCheck.partial}<bdi dir="ltr">${hit.value}</bdi></p>`
    : '';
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

/** Says what is missing and offers the way on. `art` is a kind of part, or a picture of its own. */
export const empty = (title, body, action, art) =>
  html`<div class="empty">
    ${typeof art === 'string' ? html`<img class="art" src="/img/parts/${art}.webp" width="480" height="480" alt="" />` : art}
    <h2>${title}</h2>
    <p class="muted">${body}</p>
    ${action ?? ''}
  </div>`;

/** A screen that could not be loaded: what happened, what to do, and one button. `data-retry` is handled in app.js.
 * The picture is part of the app: a photograph could not be fetched just now either. */
export function broken(error) {
  if (error?.status === 404)
    return empty(t.notFound, t.notFoundBody, html`<a class="btn" href="/">${t.goHome}</a>`, 'side_mirror');
  const [title, body] = t.broken[error?.code] ?? t.broken.other;
  return empty(
    title,
    body,
    html`<button class="btn" data-retry type="button">${t.retry}</button>`,
    html`<span class="mark">${icon(error?.code === 'OFFLINE' ? 'offline' : 'triangle')}</span>`,
  );
}

/** A code from one device for another, in two halves that are easy to read out. */
export const codeCard = (code, how) =>
  html`<div role="status">
    <p>${how}</p>
    <p class="code ltr">${code.slice(0, 4)} ${code.slice(4)}</p>
  </div>`;
/** The same garage on another phone: a code to give, and a place to type one. */
export const otherPhone = hasCars =>
  html`<details class="panel fold" data-move ${hasCars ? '' : html`open`}>
    <summary><h2>${icon('phone')}${hasCars ? t.move.title : t.move.have}</h2>${icon('plus')}</summary>
    <div class="stack">
      ${
        hasCars
          ? html`<p class="muted">${t.move.why}</p>
              <button class="btn plain" type="button" data-make>${t.desk.makeCode}</button>
              <div data-made></div>`
          : ''
      }
      <form class="stack" novalidate>
        ${field('code', hasCars ? t.move.have : t.desk.code, html`<input class="input code" id="code" name="code" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="12" aria-describedby="code-h code-e" />`, t.move.where)}
        <button class="btn">${t.desk.enter}</button>
      </form>
    </div>
  </details>`;

/** Free delivery leaves nothing to agree to, so a confirmed order may already be settled. */
export const currentStep = o => {
  const { step } = o.events.at(-1);
  return step === 'confirmed' && o.agreed ? 'agreed' : step;
};
export const steps = ['placed', 'confirmed', 'shipped', 'delivered'];
/** `from` is the step this screen showed a moment ago: the line runs on from there instead of jumping. */
export function trip(order, from = steps.length) {
  const step = currentStep(order),
    at = Math.max(0, steps.indexOf(step === 'agreed' ? 'confirmed' : step));
  return html`<ol class="trip">
    ${steps.map(
      (s, i) =>
        html`<li
          class="${i < at ? 'done' : ''} ${i === at && at === 3 ? 'end' : ''} ${i > from && i <= at ? 'new' : ''}"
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
    <a class="btn plain sm" href="tel:${phone}">${icon('phone')}<span class="ltr">${spokenPhone(phone)}</span></a
    >${
      isMobile(phone)
        ? html`<a class="btn plain sm" href="https://wa.me/${phone.slice(1)}" target="_blank" rel="noopener"
            >${icon('chat')}${t.whatsapp}</a
          >`
        : ''
    }
  </div>`;

/** Whether a code proved the number. Not green: green is kept for reviewed evidence about a part. */
export const proofTag = proved =>
  proved === null
    ? ''
    : html`<span class="proof ${proved ? 'yes' : 'no'}"
        >${icon(proved ? 'phone' : 'triangle')}${proved ? t.proof.yes : t.proof.no}</span
      >`;
const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
/** The button for one more code. It counts down to the moment it works. */
export const againButton = seconds =>
  html`<button class="textlink" type="button" data-send ${seconds > 0 ? html`disabled` : ''}>
    ${seconds > 0 ? t.proof.againIn(clock(seconds)) : t.proof.again}
  </button>`;
/**
 * Proving a phone number, one step at a time. Behaviour is in phone-proof.js. `second` is true when the screen
 * already has a more important button, and `shown` is the code itself, which only the demo gives away.
 */
export function proofPanel(state, { phone, again = 0, shown = undefined, second = false }) {
  const said = spokenPhone(phone),
    main = `btn wide ${second ? 'plain' : ''}`,
    change = html`<button class="textlink" type="button" data-change>${t.proof.change}</button>`;
  const steps = {
    ask: () =>
      html`<p class="muted">${t.proof.why(said)}</p>
        <button class="${main}" type="button" data-send>${t.proof.send}</button>
        ${change}`,
    landline: () =>
      html`<p class="muted">${t.proof.landline(said)}</p>
        ${change}`,
    sent: () =>
      html`${shown ? notice('', t.proof.test(shown)) : ''}
        <form class="stack" data-code novalidate>
          ${field('code', t.proof.code, html`<input class="input code" id="code" name="code" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="12" aria-describedby="code-h code-e" />`, t.proof.sentTo(said))}
          <button class="${main}">${t.proof.check}</button>
        </form>
        <p class="small muted">${t.proof.noWorry}</p>
        <div class="actions">${againButton(again)}${change}</div>`,
    change: () =>
      html`<form class="stack" data-number novalidate>
        ${field('newPhone', t.phone, html`<input class="input" id="newPhone" name="newPhone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="24" aria-describedby="newPhone-h newPhone-e" value="${said}" />`, t.phoneHint)}
        <button class="${main}">${t.proof.save}</button>
        <button class="textlink" type="button" data-back>${t.back}</button>
      </form>`,
  };
  return html`<section class="panel stack" data-proof>
    <h2>${icon('phone')}${state === 'change' ? t.proof.changeTitle : t.proof.title}</h2>
    ${steps[state]()}
  </section>`;
}

const help = { services: 'services', lights: 'light' };
/** The ways out of trouble that are not a part: someone who can help, and what a light means. */
/** `state` is what this phone allows: see installState in install.js. */
export const installCard = state =>
  html`<div class="panel stack" data-install>
    <h2>${icon('home')}${t.install.title}</h2>
    <p class="muted">${t.install.why}</p>
    ${
      state === 'iphone'
        ? html`<ol class="steps">
            ${t.install.iphone.map(s => html`<li>${s}</li>`)}
          </ol>`
        : ''
    }
    <div class="actions">
      ${state === 'ready' ? html`<button class="btn" type="button" data-add>${t.install.add}</button>` : ''}<button
        class="textlink"
        type="button"
        data-later
      >
        ${t.install.later}
      </button>
    </div>
  </div>`;
export const helpRows = (which = Object.keys(help)) =>
  html`<ul class="rows say">
    ${which.map(
      k =>
        html`<li>
          <a href="/${k}"
            ><span class="shot mark">${icon(help[k])}</span><span>${t.help[k][0]}<br /><small class="muted">${t.help[k][1]}</small></span
            >${icon('next')}</a
          >
        </li>`,
    )}
  </ul>`;

const bone = kind => html`<span class="bone ${kind}"></span>`;
const bones = (list, cls = '') => html`<div class="${cls}">${list.map(bone)}</div>`;
const many = (n, make) => Array.from({ length: n }, make);
const head = ['title', 'line'];
const row = () =>
  html`<div class="partrow">${bone('thumb')}${bones(['word', 'line', 'short'], 'stack')}</div>`;
const chipBones = () =>
  bones(
    many(5, () => 'chip'),
    'chips',
  );
// Each outline is built on the grids of the real screen, so nothing jumps when the page arrives.
const shapes = {
  home: () => [
    bones([...head, 'bar'], 'stack'),
    bone('photo'),
    bones(
      many(6, () => 'tile'),
      'kinds sections',
    ),
  ],
  tiles: () => [
    bones(['title', 'bar'], 'stack'),
    chipBones(),
    bones(
      many(9, () => 'tile'),
      'kinds',
    ),
  ],
  cards: () => [
    bones(['title', 'bar'], 'stack'),
    chipBones(),
    bones(
      many(4, () => 'card'),
      'cards',
    ),
  ],
  finds: () => [bones(['title', 'bar'], 'stack'), chipBones(), many(5, row)],
  rows: () => [bones(['title'], 'stack'), many(5, row)],
  part: () => [bone('photo'), bones([...head, 'line'], 'stack'), bones(['choice', 'choice'], 'segments')],
  order: () => [bones(head, 'stack'), bone('bar'), bone('card'), bone('card')],
  form: () => [bone('title'), many(4, () => bones(['short', 'bar'], 'stack'))],
  wizard: () => [
    bones([...head, 'bar'], 'stack'),
    bones(
      many(10, () => 'choice'),
      'pickgrid',
    ),
  ],
  cars: () => [bone('title'), bone('photo')],
};
const wide = ['home', 'tiles', 'cards', 'finds'];
export const outlines = Object.keys(shapes);
export const skeleton = shape =>
  html`<div class="wrap stack waiting ${wide.includes(shape) ? '' : 'narrow'}" role="status">
    <span class="sr">${t.loading}</span>${shapes[shape]()}
  </div>`;
