import { html } from './html.js';
import { t, errorText, pick, describe, money, carName } from './i18n.js';
import { partPhoto, carPhoto, icon } from './visuals.js';
export const $ = (s, r = document) => r.querySelector(s);
let timer;
export function toast(message, bad = false) {
  const live = $('.live');
  live.innerHTML = html`<div class="toast ${bad ? 'bad' : ''}">${message}</div>`.s;
  clearTimeout(timer);
  timer = setTimeout(
    () => {
      live.textContent = '';
    },
    bad ? 7000 : 4000,
  );
}
export function confirmBox(question, yes, no = t.back) {
  return new Promise(done => {
    const d = document.createElement('dialog');
    d.innerHTML =
      html`<form method="dialog"><p id="ask">${question}</p><div class="actions"><button class="btn stop" value="yes">${yes}</button><button class="btn plain" value="no" autofocus>${no}</button></div></form>`.s;
    d.setAttribute('aria-labelledby', 'ask');
    document.body.append(d);
    d.addEventListener('close', () => {
      d.remove();
      done(d.returnValue === 'yes');
    });
    d.showModal();
  });
}
// Runs an action once per press: the button stays locked until the server answers.
export async function busy(button, label, work) {
  if (button.disabled) return;
  const before = button.textContent;
  button.disabled = true;
  if (label) button.textContent = label;
  try {
    return await work();
  } finally {
    button.disabled = false;
    button.textContent = before;
  }
}
export const fail = e => toast(errorText(e), true);
export const carLabel = c =>
  html`<span><b>${c.nickname || carName(c)}</b><small>${c.nickname ? carName(c) + ' ' : ''}<span class="ltr">${c.year}</span></small></span>`;
export const mine = c =>
  html`<div class="mine">${c ? html`<a class="mycar" href="/garage">${carPhoto(c)}${carLabel(c)}<span class="swap">${t.changeCar}</span></a>` : html`<a class="mycar" href="/garage/add">${carPhoto(null)}<span><b>${t.addCar}</b><small>${t.addCarHint}</small></span>${icon('plus')}</a>`}</div>`;
export const finder = q =>
  html`<form class="finder" role="search" action="/parts">${icon('search')}<input class="input" name="q" type="search" maxlength="80" value="${q}" aria-label="${t.search}" placeholder="${t.search}" enterkeyhint="search"><button class="btn" aria-label="${t.searchGo}">${icon('next')}</button></form>`;
export const fitTag = fit =>
  fit
    ? html`<span class="fit ${fit}">${icon(fit === 'verified' ? 'check' : 'triangle')}${{ verified: t.fits, unknown: t.unknown, incompatible: t.never }[fit]}</span>`
    : '';
export const partRow =
  p => html`<li><a class="partrow" href="/parts/${p.id}">${partPhoto(p.kind)}<div><h3>${pick(p.name)}</h3><p class="small muted">${describe(p.description)}، ${p.manufacturer}</p>${fitTag(p.fit)}
 <div class="foot">${p.offers ? html`<span class="small muted">${t.offersN(p.offers)}</span><span><span class="small muted">${p.offers > 1 ? t.from : ''}</span> <span class="price">${money(p.fromMinor)}</span></span>` : html`<span class="small muted">${t.noOffers}</span>`}</div></div></a></li>`;
export const empty = (title, body, action) =>
  html`<div class="empty"><h2>${title}</h2><p class="muted">${body}</p>${action ?? ''}</div>`;
export const currentStep = o => o.events.at(-1).step;
export const steps = ['placed', 'confirmed', 'shipped', 'delivered'];
export function trip(order) {
  const at = Math.max(0, steps.indexOf(currentStep(order)));
  return html`<ol class="trip">${steps.map((s, i) => html`<li class="${i < at ? 'done' : ''} ${i === at && at === 3 ? 'end' : ''}" ${i === at ? html`aria-current="step"` : ''}><i>${icon('check')}</i>${t.step[s]}</li>`)}</ol>`;
}
