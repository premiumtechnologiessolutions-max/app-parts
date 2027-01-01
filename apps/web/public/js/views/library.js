import { partCheck, mountPartCheck } from '../part-check.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { t, errorText } from '../i18n.js';
import { mountCarPicker } from '../car-picker.js';
import { toast, confirmBox, busy } from '../ui.js';
import * as c from '../components.js';
import * as s from '../supplier-components.js';
import * as m from '../admin-components.js';
import * as k from '../book-components.js';
import * as h from '../service-components.js';
import { lightCards, lightsNote } from '../light-components.js';
import { addDays, rounds, today } from '../domain/car-book.mjs';

const colours = ['ink', 'soft', 'edge', 'line', 'mist', 'red', 'red-deep', 'blush', 'ok', 'ok-soft', 'warn'];
const sizes = ['3xl', '2xl', 'xl', 'lg', 'md', 'sm', 'xs'];
const car = {
  make: 'Toyota',
  makeAr: 'تويوتا',
  model: 'Corolla',
  modelAr: 'كورولا',
  year: 2016,
  engine: '1.6',
  body: 'sedan',
};
const part = (fit, offers) => ({
  id: 'sample',
  kind: 'brake_pads',
  name: { ar: 'كوليهات بريك', en: 'Brake pads' },
  manufacturer: 'Demo',
  description: 'طقم أمامي 4 قطع | Front set, 4 pads',
  partNumber: 'DEMO-000',
  fit,
  offers,
  prices: { new: '2000', used: '1000' },
});
const section = (title, body) => html`<section class="section stack"><h2>${title}</h2>${body}</section>`;
const order = step => ({ events: [{ step }] });
const mobile = { phone: '+96170000000' };

const desk = (step, more) => ({
  ...part(),
  id: `sample-${step}`,
  version: 0,
  quantity: 1,
  condition: 'new',
  createdAt: '2026-01-02T10:00:00Z',
  car,
  fullName: 'Demo',
  governorate: 'bekaa',
  address: 'Demo',
  note: '',
  phone: '+96170000000',
  totalMinor: '2000',
  deliveryMinor: null,
  dueMinor: '2000',
  agreed: step === 'agreed',
  events: [{ step }],
  phoneProved: null,
  ...more,
});
const makes = [{ ...car, models: [car] }];
const sampleYears = [2019, 2018, 2017, 2016, 2014].map(year => ({ ...car, id: String(year), year }));

const adminOrder = (stands, more) => ({
  ...desk(stands),
  id: `sample-admin-${stands}`,
  stands,
  step: stands,
  state: stands === 'shipped' ? 'shipped' : 'processing',
  since: new Date(Date.now() - 9 * 3600000).toISOString(),
  late: true,
  supplierId: 'sample',
  supplier: 'Demo',
  supplierPhone: '+96170000000',
  supplierActive: true,
  ...more,
});
const adminPart = { ...part(), hidden: false, unchecked: true, cars: 3, suppliers: 2, wanted: 1 };
const said = sampleYears.map(c => ({ ...c, supplier: 'Demo', source: 'Demo 2026', revision: '2026-01-02' }));

const odometer = { km: 84000, readOn: addDays(today(), -30), perDay: 40 };
const reminder = o => ({
  id: 'sample',
  topic: 'oil',
  label: '',
  dueOn: null,
  dueKm: null,
  everyKm: null,
  everyMonths: null,
  ...o,
});
const reminders = [
  reminder({ dueKm: 84500, everyKm: 5000 }),
  reminder({ topic: 'insurance', dueOn: addDays(today(), 9), everyMonths: 12 }),
  reminder({ topic: 'other', label: 'Demo', dueOn: addDays(today(), 200), everyMonths: 12 }),
];
const place = {
  id: 'sample',
  kinds: ['tow', 'battery'],
  name: 'Demo',
  governorate: 'bekaa',
  area: 'Demo',
  phone: '+9611000000',
  comes: true,
  always: true,
  checkedOn: '2026-01-02',
};

export async function library() {
  // The samples would mislead a customer, so the page exists only beside the demo banner.
  if (!store.demo) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND', status: 404 });
  const l = t.lib;
  /** @param {ReturnType<typeof html>|string} [state] */
  const input = (id, state = '') => html`<input class="input" id="${id}" ${state} />`;
  return {
    title: l.title,
    body: html`<div class="wrap">
      <h1>${l.title}</h1>
      <p class="muted">${l.sub}</p>
      ${section(
        l.colour,
        html`<div class="lib-swatches">
          ${colours.map(k => html`<div><i data-colour="${k}"></i><small class="ltr">${k}</small></div>`)}
        </div>`,
      )}
      ${section(
        l.type,
        html`<ul class="lib-type">
          ${sizes.map(k => html`<li data-size="${k}">${l.sample} <span class="ltr">${k}</span></li>`)}
        </ul>`,
      )}
      ${section(
        l.buttons,
        html`<div class="lib-row">
          <button class="btn" type="button">${t.buy}</button
          ><button class="btn plain" type="button">${t.back}</button
          ><button class="btn stop" type="button">${t.cancelOrder}</button
          ><button class="btn sm" type="button">${t.addCar}</button
          ><button class="btn" type="button" disabled>${l.off}</button
          ><button class="textlink" type="button">${t.allParts}</button>
        </div>`,
      )}
      ${section(
        l.fields,
        html`<div class="two">
            ${c.field('lib-ok', t.name, html`<input class="input" id="lib-ok" value="${t.name}" />`)}${c.field(
              'lib-bad',
              l.wrong,
              input('lib-bad', html`aria-invalid="true" aria-describedby="lib-bad-e"`),
              t.addressHint,
            )}
          </div>
          ${c.fixList([
            ['lib-ok', t.name],
            ['lib-bad', l.wrong],
          ])}`,
      )}
      ${section(l.notices, [
        c.notice('', t.unknownAsk),
        c.notice('good', t.pay),
        c.notice('bad', t.neverAsk),
      ])}
      ${section(
        l.fit,
        html`<div class="cards">
          ${['verified', 'claimed', 'unknown', 'incompatible', null].map(
            fit => html`<div>${c.stage('brake_pads')}${c.fitBand(fit && car, fit)}</div>`,
          )}
        </div>`,
      )}
      ${section(l.cards, c.partGroups([part('verified', 2), part('claimed', 1), part('unknown', 1), { ...part(null, 0), partNumber: null, matchedReference: { kind: 'oem', value: 'DEMO-000', exact: true } }]))}
      ${section(l.catalogue, [
        partCheck(
          {
            ...part('claimed', 1),
            references: [
              { kind: 'oem', value: 'DEMO-000', publisher: 'DEMO', revision: '1', reviewedAt: '2026-12-01' },
            ],
          },
          car,
          { condition: 'new', fit: 'claimed' },
        ),
        c.finder('', true),
        c.pager({ page: 2, truncated: true }, page => '/parts?kind=brake_pads&page=' + page),
        c.sectionTiles(),
        c.kindTiles(['radiator', 'water_pump', 'thermostat'], { radiator: '9200', thermostat: '1700' }),
        c.kindRows(['radiator', 'water_pump'], { radiator: '9200' }),
        c.guideCard('radiator'),
      ])}
      ${section(l.wizard, [
        c.picks([
          ['/library', t.zone.tyres],
          ['/library', t.addCar, car],
          ['/library', t.addCar, { body: 'van' }],
        ]),
        c.picks(
          sampleYears.map(x => ['/library', x.year]),
          'years',
        ),
      ])}
      ${section(l.filters, [
        c.filters({ car, fit: 'mine', condition: '', here: () => '/library' }),
        c.conditionPicker(
          [
            { condition: 'new', fromMinor: '2000', offers: 1 },
            { condition: 'used', fromMinor: '1000', offers: 2 },
          ],
          'new',
        ),
      ])}
      ${section(l.summary, [
        c.orderBrief(part('verified', 1), { supplier: 'Demo', condition: 'new', unitMinor: '2000' }, 2),
        c.priceLines('4000'),
        c.priceLines('4000', '300'),
        c.priceLines('4000', '0'),
      ])}
      ${section(
        l.progress,
        c.steps.map(s => c.trip(order(s))),
      )}
      ${section(
        l.proof,
        html`<div class="lib-shapes">
          ${[
            c.proofPanel('ask', mobile),
            c.proofPanel('sent', { ...mobile, again: 45, shown: '000000' }),
            c.proofPanel('landline', { phone: '+9611000000' }),
          ]}
        </div>
        ${c.proofTag(true)} ${c.proofTag(false)}`,
      )}
      ${section(l.reach, c.reach('+96170000000'))}
      ${section(
        l.desk,
        html`${s.deskTabs('orders', 3)}
          <ul class="desklist">
            ${[
              desk('placed', { car: null, phoneProved: false }),
              desk('placed', {
                id: 'sample-bare',
                car: { ...car, engine: null },
                partNumber: null,
                phoneProved: true,
              }),
              desk('confirmed', { deliveryMinor: '300', dueMinor: '2300' }),
              desk('agreed', { deliveryMinor: '0', dueMinor: '2000' }),
              desk('shipped', { deliveryMinor: '300', dueMinor: '2300' }),
            ].map(s.deskOrder)}
          </ul>
          <ul class="rows">
            ${s.doneOrder(desk('delivered', { dueMinor: '2300' }))}
          </ul>`,
      )}
      ${section(l.deskParts, [
        html`<ul class="rows">
          ${[
            { status: 'active', onHand: 4, cars: 3 },
            { status: 'paused', onHand: 4, cars: 1 },
            { status: 'active', onHand: 0, cars: 0 },
          ].map(o =>
            s.offerRow({ ...part(), condition: 'used', reserved: 0, unitMinor: '1250', ...o, id: 'sample' }),
          )}
        </ul>`,
        s.partBrief(part()),
        s.carPicker(makes, sampleYears.slice(1)),
      ])}
      ${section(l.deskShop, [
        ['on', 'off', 'denied', 'install', 'unsupported', 'unavailable'].map(s.alertsBox),
        s.phoneForm({ id: 'sample', phone: '' }, t.desk.phoneFirst),
        c.codeCard('0A1B2C3D', t.desk.codeHow),
        c.otherPhone(true),
      ])}
      ${section(l.admin, [
        m.waitCards({ late: 2, claims: 14, fresh: 1, missed: 0, places: 3, errors: 0 }),
        m.weekFigures({ placed: 21, delivered: 12, stopped: 3, answerMinutes: 95 }),
        html`<ul class="desklist">
          ${[
            adminOrder('placed'),
            adminOrder('confirmed', { supplierPhone: null }),
            adminOrder('agreed', { supplierActive: false }),
            adminOrder('shipped', { late: false }),
          ].map(m.adminOrder)}
        </ul>`,
        html`<ul class="rows">
          ${m.adminPart(adminPart)}${m.adminPart({ ...part(), hidden: true })}
        </ul>`,
        html`<ul class="rows told">
          ${m.evidenceLines(
            makes,
            said.map((c, i) => ({ ...c, status: i < 3 ? 'verified' : 'incompatible' })),
          )}${m.claimLines(makes, said)}
        </ul>`,
        html`<ul class="rows">
          ${[
            { status: 'active', parts: 12, open: 2, late: 1, devices: 2 },
            { status: 'suspended', parts: 0, open: 0, late: 0, devices: 0 },
          ].map(x => m.supplierRow({ id: 'sample', name: 'Demo', ...x }))}
        </ul>`,
        m.supplierFigures({ parts: 12, open: 2, done: 30, missed: 1, answerMinutes: null }),
        html`<ul class="rows lines2">
          ${m.sellerLine({ supplierId: 'sample', supplier: 'Demo', condition: 'used', status: 'paused', unitMinor: '1250' })}
          ${m.deviceLine({ id: 'sample', joined: '2026-01-02T10:00:00Z', alerts: true })}
          ${m.searchLine({ term: 'demo', times: 3, lastAt: '2026-01-02T10:00:00Z' })}
          ${m.logLine({ who: 'Demo', action: 'fit_confirmed', subjectId: 'sample', detail: { cars: 3, source: 'Demo 2026' }, at: '2026-01-02T10:00:00Z' })}
          ${m.errorLine({ id: 'sample', message: 'Demo is not defined', place: '/garage/:id', release: 'demo', times: 2, lastAt: '2026-01-02T10:00:00Z' })}
          ${m.accessLine({ id: 'sample', name: 'Demo', until: '2026-01-02T10:00:00Z', mine: true })}
        </ul>`,
        m.linkCard('https://example.com/supplier#invite=demo', true),
      ])}
      ${section(l.book, [
        k.quickLine(),
        k.topicChips(),
        html`<p class="read">${k.readBack({ topic: 'oil', label: '', km: 84000, cost: 4500, on: today(), everyKm: 5000, everyMonths: null })}</p>`,
        k.dueList(reminders, odometer),
        k.dueList(reminders.slice(0, 1), null, { short: true, href: '/library' }),
        html`<div class="lib-shapes">
          ${[
            k.entryForm(
              { topic: 'oil', km: 84000, cost: 4500, on: today(), everyKm: 5000, asked: true },
              84000,
            ),
            k.entryForm({ topic: 'insurance' }, null),
            k.entryForm({ topic: null }, null),
          ]}
        </div>`,
        k.odometerCard(odometer),
        k.odometerCard(null),
        html`<ul class="rows booklog">
          ${k.entryRow({ id: 'sample', topic: 'oil', label: '', on: '2026-01-02', km: 79000, cost: 4500, note: 'Demo' })}
          ${k.entryRow({ id: 'sample', topic: 'other', label: 'Demo', on: '2026-01-02', km: null, later: true }, { own: false })}
        </ul>`,
        k.spentCard(2026, [
          { topic: 'insurance', cost: 22000 },
          { topic: 'oil', cost: 9000 },
        ]),
        ['on', 'off', 'denied', 'install', 'unsupported'].map(x => k.tellBox(x, 'sample', true)),
        k.shareBox('https://example.com/car/demo', true),
        k.shareBox(null),
        k.roundCard('winter', rounds.winter, ['wipers']),
      ])}
      ${section(l.services, [
        html`<ul class="rows">${h.personRow({ id: 'sample', kind: 'mechanic', name: 'Demo', phone: '+96170000000' })}</ul>`,
        h.personForm({ open: true }),
        html`<ul class="places">${h.placeRow(place)}</ul>`,
        h.wrongForm(),
        html`<ul class="rows partlist">
          ${m.placeLine({ ...place, state: 'suggested', wrongNumber: 0, closed: 0 })}${m.placeLine({ ...place, state: 'listed', wrongNumber: 2, closed: 1, checkedAt: '2026-01-02T10:00:00Z' })}
        </ul>`,
        [c.helpRows(), c.installCard('ready'), c.installCard('iphone')],
      ])}
      ${section(l.lights, [lightCards(), lightsNote()])}
      ${section(l.empty, c.empty(t.noOrders, t.noOrdersBody, '', 'oil_filter'))}
      ${section(
        l.broken,
        html`<div class="lib-shapes">
          ${[{ code: 'OFFLINE' }, { code: 'SLOW_DOWN' }, {}, { status: 404 }].map(c.broken)}
        </div>`,
      )}
      ${section(l.loading, html`<div class="lib-shapes">${c.outlines.map(c.skeleton)}</div>`)}
      ${section(
        l.feedback,
        html`<div class="lib-row">
          <button class="btn plain" type="button" data-try="good">${l.good}</button
          ><button class="btn plain" type="button" data-try="bad">${l.bad}</button
          ><button class="btn plain" type="button" data-try="ask">${l.ask}</button
          ><button class="btn" type="button" data-try="wait">${l.wait}</button>
        </div>`,
      )}
    </div>`,
    mount(root) {
      mountPartCheck(root, part('claimed', 1), car);
      k.drive(root);
      k.drawBars(root);
      mountCarPicker(root, makes, { years: async () => sampleYears });
      root.querySelectorAll('[data-colour]').forEach(i => {
        i.style.background = `var(--color-${i.dataset.colour})`;
      });
      root.querySelectorAll('[data-size]').forEach(li => {
        li.style.fontSize = `var(--text-${li.dataset.size})`;
      });
      root.querySelector('#lib-ok').closest('.field').classList.add('good');
      const wrong = root.querySelector('#lib-bad-e');
      wrong.textContent = t.err.INVALID_ADDRESS;
      wrong.hidden = false;
      const act = {
        good: () => toast(t.carSaved),
        bad: () => toast(errorText({ code: 'OFFLINE' }), true),
        ask: () => confirmBox(t.cancelSure, t.cancelOrder),
        wait: e => busy(e.currentTarget, () => new Promise(r => setTimeout(r, 2500))),
      };
      root.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', act[b.dataset.try]));
    },
  };
}
