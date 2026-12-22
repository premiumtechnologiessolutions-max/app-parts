// Reusable pieces of the supplier's side. Customers never download this file.
import { html } from './html.js';
import { t, pick, describe, money, when, carName } from './i18n.js';
import { partPhoto, icon } from './visuals.js';
import { currentStep, field, priceLines, reach, notice } from './components.js';

/** Money as someone would type it, for a field that already has an answer. */
export const typedPrice = minor => (minor == null ? '' : money(minor).replace(/[^\d.]/g, ''));

export const ordersTab = waiting =>
  html`${t.desk.orders}${waiting ? html`<b class="count">${waiting}</b>` : ''}`;
export const deskTabs = (current, waiting) =>
  html`<nav class="chips desktabs" aria-label="${t.desk.tabs}">
    ${[
      ['orders', '/supplier'],
      ['parts', '/supplier/parts'],
      ['shop', '/supplier/shop'],
    ].map(
      ([k, href]) =>
        html`<a href="${href}" ${k === current ? html`aria-current="page"` : ''}
          >${k === 'orders' ? ordersTab(waiting) : t.desk[k]}</a
        >`,
    )}
  </nav>`;

const feeForm = o => {
  const id = 'fee-' + o.id;
  return html`<form class="stack fee" data-fee novalidate>
    ${field(
      id,
      t.desk.fee,
      html`<input
        class="input"
        id="${id}"
        name="${id}"
        inputmode="decimal"
        dir="ltr"
        maxlength="8"
        autocomplete="off"
        aria-describedby="${id}-h ${id}-e"
        value="${typedPrice(o.deliveryMinor)}"
      />`,
      t.desk.feeHint,
    )}
    <p class="sumline" aria-live="polite" hidden>
      <span class="label">${t.desk.sum}</span><span class="price" data-sum></span>
    </p>
    <button class="btn wide">${t.desk.sendTotal}</button>
  </form>`;
};
const actions = {
  placed: o => feeForm(o),
  confirmed: o =>
    html`${notice('', t.desk.waitingFor(money(o.dueMinor)))}
      <details>
        <summary class="textlink">${t.desk.changeFee}</summary>
        ${feeForm(o)}
      </details>`,
  agreed: () => html`<button class="btn wide" type="button" data-step="shipped">${t.do.shipped}</button>`,
  shipped: () =>
    html`<button class="btn wide" type="button" data-step="delivered">${t.do.delivered}</button>`,
};

/** One open order: what, for which car, for whom, how much, and the single next thing to do. */
export const deskOrder = o => {
  const step = currentStep(o);
  return html`<li class="deskorder" data-order="${o.id}" data-version="${o.version}">
    <div class="brief">
      ${partPhoto(o.kind)}
      <div>
        <h3>${pick(o.name)} <span class="ltr">×${o.quantity}</span></h3>
        <p class="small muted">
          ${o.manufacturer} <span class="ltr">${o.partNumber}</span>، ${t.condition[o.condition]}<br />${when(
            o.createdAt,
          )}
        </p>
      </div>
    </div>
    <p class="forcar">
      ${icon('home')}<span
        >${
          o.car
            ? html`${t.desk.forCar}
                <strong>${carName(o.car)} <span class="ltr">${o.car.year}، ${o.car.engine}</span></strong>`
            : t.desk.noCar
        }</span
      >
    </p>
    <p class="who"><strong>${o.fullName}</strong><br />${t.gov[o.governorate]}، ${o.address}</p>
    ${o.note ? html`<p class="small">«${o.note}»</p>` : ''} ${reach(o.phone)}
    ${step === 'placed' ? html`<p class="sumline"><span>${t.partPrice}</span><span class="price">${money(o.totalMinor)}</span></p>` : priceLines(o.totalMinor, o.deliveryMinor, t.desk.sum)}
    ${actions[step](o)}
    <button class="textlink" type="button" data-step="declined">${t.do.declined}</button>
  </li>`;
};
export const doneOrder = o =>
  html`<li class="partrow">
    ${partPhoto(o.kind)}
    <div>
      <h3>${pick(o.name)} <span class="ltr">×${o.quantity}</span></h3>
      <p class="small muted">${o.fullName}، ${when(o.createdAt)}</p>
      <div class="foot">
        <strong>${t.step[currentStep(o)]}</strong><span class="price">${money(o.dueMinor)}</span>
      </div>
    </div>
  </li>`;

export const offerState = o =>
  o.status === 'paused' ? 'paused' : o.onHand > o.reserved ? 'onSale' : 'soldOut';
export const offerRow = o =>
  html`<li>
    <a class="partrow" href="/supplier/parts/${o.id}"
      >${partPhoto(o.kind)}
      <div>
        <h3>${pick(o.name)}</h3>
        <p class="small muted">
          ${o.manufacturer} <span class="ltr">${o.partNumber}</span>، ${t.condition[o.condition]}<br />${
            o.cars ? t.desk.carsN(o.cars) : t.desk.carsNone
          }
        </p>
        <div class="foot">
          <span
            ><strong class="state ${offerState(o)}">${t.desk[offerState(o)]}</strong>
            <span class="small muted">${t.desk.have(o.onHand)}</span></span
          ><span class="price">${money(o.unitMinor)}</span>
        </div>
      </div></a
    >
  </li>`;
/** The part being sold, at the top of its form. */
export const partBrief = p =>
  html`<div class="receipt brief">
    ${partPhoto(p.kind)}
    <div>
      <h2>${pick(p.name)}</h2>
      <p class="small muted">
        ${p.manufacturer} <span class="ltr">${p.partNumber}</span><br />${describe(p.description)}
      </p>
    </div>
  </div>`;

/** Notifications on this device, whatever the browser allows. */
export const alertsBox = state =>
  html`<section class="panel stack" data-alerts>
    <h2>${icon('bell')}${t.desk.alerts}</h2>
    <p class="muted">${t.desk.alertsIs[state]}</p>
    ${
      state === 'install'
        ? html`<ol class="steps">
            ${t.desk.install.map(s => html`<li>${s}</li>`)}
          </ol>`
        : ''
    }${state === 'off' ? html`<button class="btn" type="button" data-alerts-on>${t.desk.alertsTurnOn}</button>` : ''}${
      state === 'on'
        ? html`<button class="textlink" type="button" data-alerts-off>${t.desk.alertsTurnOff}</button>`
        : ''
    }
  </section>`;
export const phoneForm = (shop, title) =>
  html`<form class="panel stack" data-phone="${shop.id}" novalidate>
    <h2>${icon('phone')}${title}</h2>
    ${field(
      'shopPhone',
      t.desk.shopPhone,
      html`<input
        class="input"
        id="shopPhone"
        name="shopPhone"
        type="tel"
        dir="ltr"
        inputmode="tel"
        autocomplete="tel"
        maxlength="24"
        aria-describedby="shopPhone-h shopPhone-e"
        value="${shop.phone}"
      />`,
      t.desk.phoneWhy,
    )}
    <button class="btn">${t.desk.save}</button>
  </form>`;
export const codeCard = code =>
  html`<div role="status">
    <p>${t.desk.codeHow}</p>
    <p class="code ltr">${code.slice(0, 4)} ${code.slice(4)}</p>
  </div>`;

/** Cars grouped for reading: {make, model, label, years, ids} per model, in catalogue order. */
export function groupCars(makes, ids) {
  const wanted = new Set(ids),
    out = [];
  for (const m of makes)
    for (const model of m.models) {
      const hit = model.variants.filter(v => wanted.has(v.id));
      if (hit.length)
        out.push({
          name: carName({ make: m.make, makeAr: m.makeAr, model: model.model, modelAr: model.modelAr }),
          years: [...new Set(hit.map(v => v.year))].sort((a, b) => a - b),
          ids: hit.map(v => v.id),
        });
    }
  return out;
}
export const saidCars = groups =>
  groups.map(
    g =>
      html`<li>
        <span><strong>${g.name}</strong> <span class="ltr">${g.years.join(', ')}</span></span
        ><button type="button" class="textlink" data-drop="${g.ids.join()}" aria-label="${t.desk.removeCar(g.name)}">
          ${t.remove}
        </button>
      </li>`,
  );
export const yearToggles = (variants, chosen) => {
  const twice = v => variants.filter(x => x.year === v.year).length > 1;
  return html`<button type="button" data-years aria-pressed="${variants.every(v => chosen.has(v.id))}">
      ${t.desk.allYears}</button
    >${variants.map(
      v =>
        html`<button type="button" data-car="${v.id}" aria-pressed="${chosen.has(v.id)}">
          <span class="ltr">${v.year}${twice(v) ? ` ${v.engine}` : ''}</span>
        </button>`,
    )}`;
};
/** Behaviour is in car-picker.js. The hidden field is what the form sends and what a reload restores. */
export const carPicker = (makes, ids) =>
  html`<fieldset class="carpicker stack">
    <legend><h2>${t.desk.cars}</h2></legend>
    <p class="small muted">${t.desk.carsHint}</p>
    <input type="hidden" name="cars" value="${ids.join()}" />
    <ul class="rows said"></ul>
    <div class="two">
      ${field(
        'pickMake',
        t.make,
        html`<select class="input" id="pickMake" name="pickMake">
          <option value="">${t.choose}</option>
          ${makes.map(m => html`<option value="${m.make}">${pick({ ar: m.makeAr, en: m.make })}</option>`)}
        </select>`,
      )}${field(
        'pickModel',
        t.model,
        html`<select class="input" id="pickModel" name="pickModel" disabled>
          <option value="">${t.choose}</option>
        </select>`,
      )}
    </div>
    <div class="toggles" role="group" aria-label="${t.year}" hidden></div>
  </fieldset>`;
