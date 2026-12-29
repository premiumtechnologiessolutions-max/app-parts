// Reusable pieces of the supplier's side. Customers never download this file.
import { html } from './html.js';
import { t, pick, describe, money, when, carName } from './i18n.js';
import { partPhoto, icon } from './visuals.js';
import { kinds, zones, kindsInZone } from './domain/taxonomy.mjs';
import { currentStep, field, priceLines, reach, notice, partNo, proofTag } from './components.js';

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
          ${o.manufacturer} ${partNo(o)}${t.comma}${t.condition[o.condition]}<br />${when(o.createdAt)}
        </p>
      </div>
    </div>
    <p class="forcar">
      ${icon('home')}<span
        >${
          o.car
            ? html`${t.desk.forCar}
                <strong>${carName(o.car)} <span class="ltr">${o.car.year}</span></strong
                  >${t.comma}${o.car.engine ? t.engineSize(o.car.engine) : t.desk.noEngine}`
            : t.desk.noCar
        }</span
      >
    </p>
    <p class="who"><strong>${o.fullName}</strong><br />${t.gov[o.governorate]}${t.comma}${o.address}</p>
    ${o.note ? html`<p class="small">«${o.note}»</p>` : ''}
    <div class="stack tight">${proofTag(o.phoneProved)}${reach(o.phone)}</div>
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
      <p class="small muted">${o.fullName}${t.comma}${when(o.createdAt)}</p>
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
          ${o.manufacturer} ${partNo(o)}${t.comma}${t.condition[o.condition]}<br />${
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
        ${p.manufacturer} ${partNo(p)}<br />${describe(p.description)}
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
/** 2014, 2015, 2016, 2019 reads as "2014–2016, 2019". */
export const yearSpans = years => {
  const spans = [];
  for (const y of [...new Set(years)].sort((a, b) => a - b))
    spans.at(-1)?.[1] === y - 1 ? (spans.at(-1)[1] = y) : spans.push([y, y]);
  return spans.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ');
};
/** Cars grouped for reading: {name, years, ids} per model, by name. `makes` gives the names in both languages. */
export const typeCode = c =>
  [c.profile?.generation, c.profile?.trim, c.profile?.chassis, c.engine].filter(Boolean).join(' · ');
export function groupCars(makes, cars) {
  const groups = new Map();
  for (const c of cars) {
    const make = makes.find(m => m.make === c.make),
      name =
        carName({
          ...c,
          makeAr: make?.makeAr,
          modelAr: make?.models.find(m => m.model === c.model)?.modelAr,
        }) + (typeCode(c) ? ' · ' + typeCode(c) : '');
    if (!groups.has(name)) groups.set(name, { name, years: [], ids: [] });
    groups.get(name).years.push(c.year);
    groups.get(name).ids.push(c.id);
  }
  return [...groups.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(g => ({ ...g, years: yearSpans(g.years) }));
}
export const saidCars = groups =>
  groups.map(
    g =>
      html`<li>
        <span><strong>${g.name}</strong> <span class="ltr">${g.years}</span></span
        ><button type="button" class="textlink" data-drop="${g.ids.join()}" aria-label="${t.remove}: ${g.name}">
          ${t.remove}
        </button>
      </li>`,
  );
/** What the form keeps of each chosen car, so that a reload can name it without asking the server. */
export const keepCars = cars =>
  JSON.stringify(
    cars.map(({ id, make, model, year, engine, profile }) => ({
      id,
      make,
      model,
      year,
      engine,
      profile: profile && { generation: profile.generation, trim: profile.trim, chassis: profile.chassis },
    })),
  );
const choice = (name, label) =>
  field(
    name,
    label,
    html`<select class="input" id="${name}" name="${name}" disabled>
      <option value="">${t.choose}</option>
    </select>`,
  );
/** Behaviour is in car-picker.js. The hidden field is what the form sends and what a reload restores. */
export const carPicker = (makes, cars, { title = t.desk.cars, hint = t.desk.carsHint } = {}) =>
  html`<fieldset class="carpicker stack">
    <legend><h2>${title}</h2></legend>
    <p class="small muted">${hint}</p>
    <input type="hidden" name="cars" value="${keepCars(cars)}" />
    <ul class="rows said"></ul>
    <div class="two">
      ${field(
        'pickMake',
        t.make,
        html`<select class="input" id="pickMake" name="pickMake">
          <option value="">${t.choose}</option>
          ${makes.map(m => html`<option value="${m.make}">${pick({ ar: m.makeAr, en: m.make })}</option>`)}
        </select>`,
      )}${choice('pickModel', t.model)}${choice('pickFrom', t.desk.fromYear)}${choice('pickTo', t.desk.toYear)}
    </div>
    <label hidden data-type>${t.engine}<select class="input" id="pickType"></select></label>
    <button type="button" class="btn plain" data-add disabled>${icon('plus')}${t.desk.addCars}</button>
  </fieldset>`;
/** Every kind under its section, for someone listing a part. */
export const kindOptions = chosen =>
  zones.map(
    z =>
      html`<optgroup label="${t.zone[z]}">
        ${kindsInZone(z).map(k => html`<option value="${k}" ${k === chosen ? html`selected` : ''}>${pick(kinds[k])}</option>`)}
      </optgroup>`,
  );
