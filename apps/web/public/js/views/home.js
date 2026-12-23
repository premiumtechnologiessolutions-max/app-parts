import { brand } from '../brand.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick } from '../i18n.js';
import { carSpots, watchSpots, partPhoto, icon } from '../visuals.js';
import { carLabel, currentStep, trip, finder, helpRows, sectionTiles, installCard } from '../components.js';
import { faces } from '../vocabulary.js';
import { mountSuggest } from '../suggest.js';
import { install, installState } from '../install.js';
import { toast } from '../ui.js';
import { symptoms } from '../domain/taxonomy.mjs';
export async function home({ go }) {
  const car = store.car;
  // The car's book comes with its own code, and only to a driver who has a car.
  const [open, book] = await Promise.all([api.openOrder(), car && import('../book-card.js')]);
  return {
    title: brand,
    body: html`<div class="wrap">
 <div class="type-choice"><button class="textlink" type="button" data-type aria-pressed="${String(store.large)}"><bdi>A+</bdi> ${t.largeType} ${icon('check')}</button></div>${book ? book.overview(car) : ''}<section class="hero"><div>${book ? html`<h2>${t.ask}</h2>` : html`<h1>${t.ask}</h1>`}<p class="muted">${t.askSub}</p>${finder('', true)}
  <div class="quick-help"><button type="button" data-symptoms>${icon('search')}${t.symptomsTitle}${icon('next')}</button>
  <div hidden data-options><p class="muted small">${t.symptomsSub}</p><ul class="rows say">${symptoms.map(s => html`<li><a href="/parts?q=${encodeURIComponent(pick(s))}">${partPhoto(faces[s.zone])}<span>${pick(s)}</span>${icon('next')}</a></li>`)}</ul></div>
  ${helpRows()}</div></div>
  <div class="bay">${car ? html`<a class="mycar" href="/garage">${carLabel(car)}<span class="swap">${t.changeCar}</span></a>` : ''}
   ${car ? '' : html`<a class="btn wide" href="/garage/add">${t.addCar}</a><p class="small muted hint">${t.addCarHint}</p>`}${carSpots(car, z => '/parts?zone=' + z)}</div></section>
 ${open ? html`<section class="section"><div class="head"><h2>${t.openOrder}</h2><a class="textlink" href="/orders/${open.id}">${t.orderDetails}</a></div><div class="receipt stack"><div class="now">${partPhoto(open.kind)}<div><h3>${pick(open.name)}</h3><p class="small muted">${open.replyLate ? t.replyLate : t.stepNote[currentStep(open)]}</p></div></div>${trip(open)}</div></section>` : ''}
 ${book ? book.bookCard(car) : ''}
 <section class="section" data-offer hidden></section>
 <section class="section"><div class="head"><h2>${t.sections}</h2><a class="textlink" href="/parts">${t.allParts}</a></div>
  ${sectionTiles()}</section>
</div>`,
    mount(root) {
      const toggle = root.querySelector('[data-symptoms]'),
        choices = root.querySelector('[data-options]');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => {
        choices.hidden = !choices.hidden;
        toggle.setAttribute('aria-expanded', String(!choices.hidden));
      });
      const stop = watchSpots(root);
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
        stop();
        removeEventListener('installable', offer);
      };
    },
  };
}
