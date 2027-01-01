// Reusable pieces of the directory, the driver's own people and the warning lights.
import { openSlots } from './visits.js';
import { html } from './html.js';
import { store } from './store.js';
import { t, pick, when } from './i18n.js';
import { v } from './service-words.js';
import { icon } from './visuals.js';
import { field, reach } from './components.js';
import { reportReasons, roadside, services } from './domain/services.mjs';
import { governorates } from './domain/contact.mjs';

export const kindWords = kinds => kinds.map(k => services[k][store.lang]).join(t.comma);
/** Someone the driver knows. */
export const personRow = (p, { drop = true } = {}) =>
  html`<li class="person">
    <div>
      <h3>${p.name}</h3>
      <p class="small muted">${kindWords([p.kind])}</p>
    </div>
    ${reach(p.phone)}
    ${drop ? html`<button class="textlink" type="button" data-drop="${p.id}">${v.drop}</button>` : ''}
  </li>`;
export const personForm = ({ kind = '', open = false } = {}) =>
  html`<details class="panel fold" ${open ? html`open` : ''}>
    <summary><h2>${icon('phone')}${v.addMine}</h2>${icon('plus')}</summary>
    <form class="stack" data-person novalidate>
    <p class="muted">${v.mineHint}</p>
    <div data-fix></div>
    ${field('kind', v.kind, html`<select class="input" id="kind" name="kind" aria-describedby="kind-e"><option value="">${t.choose}</option>${Object.entries(services).map(([k, x]) => html`<option value="${k}" ${k === kind ? html`selected` : ''}>${pick(x)}</option>`)}</select>`)}
    ${field('personName', v.personName, html`<input class="input" id="personName" name="personName" maxlength="60" autocomplete="off" aria-describedby="personName-e" />`)}
    ${field('phone', v.phone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="off" maxlength="24" aria-describedby="phone-e" />`)}
    <button class="btn wide">${v.save}</button>
  </form></details>`;

/** A place from the directory. Everything on it was said by the place itself when an admin called. */
export const placeRow = (p, { kept = false, plain = false } = {}) =>
  html`<li class="place panel" data-place="${p.id}">
    <h3>${p.name}</h3>
    <p class="small muted">${kindWords(p.kinds)}<br />${p.area}${t.comma}${t.gov[p.governorate]}</p>
    ${p.comes || p.always ? html`<p class="tags">${p.comes ? html`<span class="tag">${v.comes}</span>` : ''}${p.always ? html`<span class="tag"><span class="ltr">${v.always}</span></span>` : ''}</p>` : ''}
    ${reach(p.phone)}
    ${plain ? '' : openSlots(p)}<p class="small muted">${v.checked(when(p.checkedOn + 'T12:00:00'))}</p>
    ${
      plain
        ? ''
        : html`<div class="actions">
      ${kept ? '' : html`<button class="textlink" type="button" data-keep="${p.id}">${v.keep}</button>`}<button class="textlink" type="button" data-wrong="${p.id}">${v.wrong}</button>
    </div>`
    }
  </li>`;
export const wrongForm = () =>
  html`<div class="actions" role="group" aria-label="${v.wrongAsk}">
    ${reportReasons.map(r => html`<button class="btn plain sm" type="button" data-reason="${r}">${v.reasons[r]}</button>`)}
  </div>`;
/** What a place is and where. A customer fills it in to suggest one, an admin after calling it. */
export const placeFields = (p = {}) =>
  html`${field('placeName', v.placeName, html`<input class="input" id="placeName" name="placeName" maxlength="80" autocomplete="off" aria-describedby="placeName-e" value="${p.name ?? ''}" />`)}
    <fieldset id="kinds" tabindex="-1">
      <legend><h2>${v.kinds}</h2></legend>
      <p class="small muted">${v.kindsHint}</p>
      <div class="choices some">
        ${Object.entries(services).map(([k, x]) => html`<label><input type="checkbox" name="kinds" value="${k}" ${p.kinds?.includes(k) ? html`checked` : ''} />${pick(x)}</label>`)}
      </div>
      <p class="error" id="kinds-e" hidden></p>
    </fieldset>
    ${field('phone', v.phone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="off" maxlength="24" aria-describedby="phone-e" value="${p.phone ?? ''}" />`)}
    <div class="two">
      ${field('governorate', v.governorate, html`<select class="input" id="governorate" name="governorate" aria-describedby="governorate-e"><option value="">${t.choose}</option>${governorates.map(g => html`<option value="${g}" ${g === p.governorate ? html`selected` : ''}>${t.gov[g]}</option>`)}</select>`)}
      ${field('area', v.area, html`<input class="input" id="area" name="area" maxlength="60" autocomplete="off" aria-describedby="area-h area-e" value="${p.area ?? ''}" />`, v.areaHint)}
    </div>
    <div>
      <label class="check"><input type="checkbox" name="comes" ${p.comes ? html`checked` : ''} /><span>${v.comesLong}</span></label>
      <label class="check"><input type="checkbox" name="always" ${p.always ? html`checked` : ''} /><span>${v.alwaysLong}</span></label>
    </div>`;
export const placeLabels = () => ({
  placeName: v.placeName,
  kinds: v.kinds,
  phone: v.phone,
  governorate: v.governorate,
  area: v.area,
});
export const placeValues = form => {
  const data = new FormData(form);
  return {
    ...Object.fromEntries(data),
    kinds: data.getAll('kinds'),
    comes: data.has('comes'),
    always: data.has('always'),
  };
};

/** On the side of the road: the driver's own people first, then tow trucks from the directory. */
export const whoComes = (people, tow) => {
  // Whoever can come to the car, then the mechanic to ask.
  const near = k => (roadside.includes(k) ? roadside.indexOf(k) : roadside.length);
  const mine = [...people].sort((x, y) => near(x.kind) - near(y.kind)).slice(0, 5);
  return html`<section class="section">
    <h2>${v.callNow}</h2>
    ${mine.length ? html`<ul class="rows">${mine.map(p => personRow(p, { drop: false }))}</ul>` : ''}
    ${tow.length ? html`<ul class="places">${tow.map(p => placeRow(p, { plain: true }))}</ul>` : mine.length ? '' : html`<p class="muted">${v.callNone}</p>`}
  </section>`;
};
