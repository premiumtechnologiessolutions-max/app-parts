import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick } from '../i18n.js';
import { carSpots, watchSpots, partPhoto, icon } from '../visuals.js';
import { carLabel, currentStep, trip, finder } from '../components.js';
import { symptoms } from '../symptoms.js';
export const face = {
  brakes: 'brake_disc',
  service: 'oil_filter',
  battery: 'battery',
  engine: 'engine',
  suspension: 'shock_absorber',
  tyres: 'tyre',
  lights: 'headlamp',
  exhaust: 'muffler',
};
export async function home({ go }) {
  const car = store.car;
  const open = (await api.orders()).find(o => ['processing', 'shipped'].includes(o.state));
  return {
    title: 'App Parts',
    body: html`<div class="wrap">
 <section class="hero"><div><h1>${t.ask}</h1><p class="muted">${t.askSub}</p>${finder('')}</div>
  <div class="bay">${car ? html`<a class="mycar" href="/garage">${carLabel(car)}<span class="swap">${t.changeCar}</span></a>` : ''}
   ${carSpots(car, z => '/parts?zone=' + z)}
   ${car ? '' : html`<a class="btn wide" href="/garage/add">${t.addCar}</a><p class="small muted hint">${t.addCarHint}</p>`}</div></section>
 ${open ? html`<section class="section"><div class="head"><h2>${t.openOrder}</h2><a class="textlink" href="/orders/${open.id}">${t.orderDetails}</a></div><div class="receipt stack"><div class="now">${partPhoto(open.kind)}<div><h3>${pick(open.name)}</h3><p class="small muted">${t.stepNote[currentStep(open)]}</p></div></div>${trip(open)}</div></section>` : ''}
 <section class="section"><div class="head"><h2>${t.sections}</h2><a class="textlink" href="/parts">${t.allParts}</a></div>
  <div class="tiles">${Object.entries(face).map(([z, k]) => html`<a href="/parts?zone=${z}">${t.zone[z]}<img src="/img/parts/${k}.webp" width="480" height="480" alt="" loading="lazy"></a>`)}</div></section>
 <section class="section"><h2>${t.symptomsTitle}</h2><p class="muted small">${t.symptomsSub}</p><br>
  <ul class="rows say">${symptoms.map(s => html`<li><a href="/parts?zone=${s.zone}">${partPhoto(face[s.zone])}<span>${pick(s)}</span>${icon('next')}</a></li>`)}</ul></section></div>`,
    mount(root) {
      const stop = watchSpots(root);
      root.querySelector('.finder').addEventListener('submit', e => {
        e.preventDefault();
        const q = e.target.q.value.trim();
        if (q) go('/parts?q=' + encodeURIComponent(q));
      });
      return stop;
    },
  };
}
