import { html } from '../html.js';
import { store } from '../store.js';
import { t, errorText } from '../i18n.js';
import { toast, confirmBox } from '../ui.js';
import * as c from '../components.js';

const colours = ['ink', 'soft', 'edge', 'line', 'mist', 'red', 'red-deep', 'blush', 'ok', 'ok-soft', 'warn'];
const sizes = ['3xl', '2xl', 'xl', 'lg', 'md', 'sm', 'xs'];
const car = {
  make: 'Toyota',
  makeAr: 'تويوتا',
  model: 'Corolla',
  modelAr: 'كورولا',
  year: 2016,
  body: 'sedan',
};
const part = (fit, offers) => ({
  id: 'sample',
  kind: 'brake_pads',
  name: { ar: 'كوليهات بريك', en: 'Brake pads' },
  manufacturer: 'Demo',
  description: 'طقم أمامي، 4 قطع | Front set, 4 pads',
  partNumber: 'DEMO-000',
  fit,
  offers,
  prices: { new: '2000', used: '1000' },
});
const section = (title, body) => html`<section class="section stack"><h2>${title}</h2>${body}</section>`;
const order = step => ({ events: [{ step }] });

export async function library() {
  // The samples would mislead a customer, so the page exists only beside the demo banner.
  if (!store.demo) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND', status: 404 });
  const l = t.lib;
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
          ${['verified', 'unknown', 'incompatible', null].map(
            fit => html`<div>${c.stage('brake_pads')}${c.fitBand(fit && car, fit)}</div>`,
          )}
        </div>`,
      )}
      ${section(l.cards, c.partGroups([part('verified', 2), part('unknown', 1), part(null, 0)]))}
      ${section(l.filters, [
        c.filters({ car, fit: 'verified', condition: '', here: () => '/library' }),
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
      ])}
      ${section(
        l.progress,
        c.steps.map(s => c.trip(order(s))),
      )}
      ${section(l.empty, c.empty(t.noOrders, t.noOrdersBody, '', 'oil_filter'))}
      ${section(l.loading, html`<div class="cards">${c.skeleton('list')}${c.skeleton('part')}</div>`)}
      ${section(
        l.feedback,
        html`<div class="lib-row">
          <button class="btn plain" type="button" data-try="good">${l.good}</button
          ><button class="btn plain" type="button" data-try="bad">${l.bad}</button
          ><button class="btn plain" type="button" data-try="ask">${l.ask}</button>
        </div>`,
      )}
    </div>`,
    mount(root) {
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
      };
      root.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', act[b.dataset.try]));
    },
  };
}
