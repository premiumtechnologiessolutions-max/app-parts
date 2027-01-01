import { photoControls, mountPhotos } from '../photo-controls.js';
import { ownerPhoto } from '../owner-photo.js';
import { brand } from '../brand.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, money } from '../i18n.js';
import { carSpots, makeLogo, partPhoto, icon, modelId } from '../visuals.js';
import {
  carLabel,
  carText,
  currentStep,
  trip,
  finder,
  helpRows,
  sectionTiles,
  installCard,
} from '../components.js';
import { faces } from '../vocabulary.js';
import { mountSuggest } from '../suggest.js';
import { install, installState } from '../install.js';
import { toast } from '../ui.js';
import { symptoms } from '../domain/taxonomy.mjs';
const approval = o => html`<a class="review-order" href="/orders/${o.id}">
  ${partPhoto(o.kind)}
  <div><strong>${t.driverHome.pending}</strong>
  <p class="small">${pick(o.name)} · ${t.condition[o.condition]}</p>
  ${o.car ? html`<p class="small muted">${carText(o.car, store.garage.find(c => c.id === o.vehicleId)?.nickname)}</p>` : ''}</div>
  <div class="review-bill"><span class="small">${t.delivery} <bdi dir="ltr">${money(o.deliveryMinor)}</bdi></span>
  <span class="small">${t.driverHome.total} <bdi class="price" dir="ltr">${money(o.dueMinor)}</bdi></span></div>
  <span class="btn sm">${t.driverHome.review}${icon('next')}</span>
 </a>`;
export async function home({ go, reload }) {
  const car = store.car;
  const shortcuts = [
    ['admin', '/insurance', t.driverHome.insurance],
    ['services', '/services', t.driverHome.services],
    ['speed', '/lights', t.driverHome.lights],
    ['book', car ? '/garage/' + car.id : '/garage/add', t.driverHome.book],
  ];
  // The car's book comes with its own code, and only to a driver who has a car.
  const order = api.openOrder().catch(() => null);
  const book = car && (await import('../book-card.js').catch(() => null));
  return {
    title: brand,
    body: html`<div class="wrap driver">
 <div data-decision aria-live="polite"></div>
 <section class="hero"><div class="welcome"><a target="_self" class="eyebrow country-link" href="/markets/LB?lang=${store.lang}"><svg aria-hidden="true" width="25" height="17" viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><path stroke="#df211b" stroke-width="5" d="M0 2.5h30M0 17.5h30"/><path fill="#008550" d="M15 4l-4 4h2l-4 3h3l-4 2h6v3h2v-3h6l-4-2h3l-4-3h2z"/></svg>${t.marketName} ${icon('next')}</a>
 <h1>${car ? t.driverHome.ask : t.ask}</h1>
 <p class="muted">${car ? html`<bdi>${car.nickname || car.make + ' ' + car.model} · ${car.year}</bdi>` : t.driverHome.search}</p>
 ${finder('', true)}
 <nav class="quick" aria-label="${t.driverHome.shortcuts}">${shortcuts.map(([ic, to, label]) => html`<a href="${to}">${icon(ic)}<span>${label}</span></a>`)}</nav></div>
 <div class="bay">${car ? html`<a class="mycar" href="/garage">${makeLogo(car.make)}${carLabel(car)}<span class="swap">${t.changeCar}</span></a>` : ''}
 <div class="vehicle-stage">${carSpots(car, z => '/parts?zone=' + z)}
 ${car ? html`${photoControls(car.id)}${ownerPhoto(car.id) ? '' : car.credit || modelId(car) ? html`<p class="small muted hint">${t.driverHome.modelPhoto}</p>` : html`<a class="textlink" data-add-photo href="/garage">${t.garage} ${icon('next')}</a>`}` : html`<a class="btn primary-car" href="/garage/add">${icon('camera')}<span><b>${t.addCar}</b><small>${t.driverHome.addPhoto}</small></span>${icon('plus')}</a>`}</div></div></section>
 <a href="/insurance" class="ins-banner"><span><b>${t.driverHome.cover}</b><small>${t.driverHome.compare}</small></span>${icon('arrow')}</a>
 <div data-order aria-live="polite"></div>
 ${book ? book.bookCard(car) : ''}<div class="reading-size"><button class="textlink" type="button" data-type aria-pressed="${String(store.large)}"><bdi>A+</bdi> ${t.largeType} ${icon('check')}</button></div>
 <section class="section" data-offer hidden></section>
 <section class="section"><div class="head"><h2>${t.sections}</h2><a class="textlink" href="/parts">${t.allParts}</a></div>
  ${sectionTiles()}</section>
 <section class="section">${helpRows()}</section>
 <section class="section"><h2>${t.symptomsTitle}</h2><p class="muted small">${t.symptomsSub}</p><br>
  <ul class="rows say">${symptoms.map(s => html`<li><a href="/parts?zone=${s.zone}">${partPhoto(faces[s.zone])}<span>${pick(s)}</span>${icon('next')}</a></li>`)}</ul></section></div>`,
    mount(root) {
      if (car) mountPhotos(root, reload);
      const slot = root.querySelector('[data-order]');
      order.then(open => {
        if (!slot.isConnected || open === undefined) return;
        if (open && currentStep(open) === 'confirmed') {
          root.querySelector('[data-decision]').innerHTML = approval(open).s;
          return;
        }
        slot.innerHTML = (
          open
            ? html`<section class="section"><div class="head"><h2>${t.openOrder}</h2><a class="textlink" href="/orders/${open.id}">${t.orderDetails}</a></div><div class="receipt stack"><div class="now">${partPhoto(open.kind)}<div><h3>${pick(open.name)}</h3><p class="small muted">${t.stepNote[currentStep(open)]}</p></div></div>${trip(open)}</div></section>`
            : html`<a class="textlink" href="/orders">${t.orderUnavailable} · ${t.orders}</a>`
        ).s;
      });
      book?.mountBookCard(root, car, go);
      mountSuggest(root.querySelector('.finder'), go);
      root.querySelector('.finder').addEventListener('submit', e => {
        e.preventDefault();
        const q = e.target.q.value.trim();
        if (q) go('/parts?q=' + encodeURIComponent(q));
      });
      // The browser may say only later that it can put the app on the home screen.
      const box = root.querySelector('[data-offer]'),
        offer = () => {
          const state = installState();
          box.hidden = !state;
          box.innerHTML = state ? installCard(state).s : '';
        };
      box.addEventListener('click', async e => {
        if (e.target.closest('[data-add]')) {
          if (await install()) toast(t.install.done);
        } else if (e.target.closest('[data-later]')) store.installAsked = true;
        else return;
        offer();
      });
      addEventListener('installable', offer);
      offer();
      return () => {
        removeEventListener('installable', offer);
      };
    },
  };
}
