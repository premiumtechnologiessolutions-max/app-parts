import {copy} from './customer-copy.mjs';
const byId = id => document.getElementById(id);
const screens = [...document.querySelectorAll('[data-screen]')];
const navLinks = [...document.querySelectorAll('[data-nav]')];
const primaryPages = { explore: 'explore', garage: 'garage', services: 'services', roadside: 'services', orders: 'orders', parts: 'explore' };
let locale = 'en';
let vehicle = null;
let garageMessage = null;
let catalogMessage = null;
let roadsideDraft = null;
let roadsideError = false;
const t = key => {
  if (!Object.hasOwn(copy,key)) throw new Error('Missing copy key: '+key);
  return copy[key][locale];
};
function renderState() {
  if (vehicle) {
    const name = [vehicle.year, vehicle.make, vehicle.model, vehicle.engine].join(' · ');
    byId('saved-vehicle').textContent = name;
    byId('vehicle-summary').textContent = name + ' — ' + t('draftFitment');
    byId('garage-action').querySelector('[data-copy]').textContent = t('viewVehicle');
  } else {
    byId('saved-vehicle').textContent = t('noVehicle');
    byId('vehicle-summary').textContent = t('emptyGarage');
    byId('garage-action').querySelector('[data-copy]').textContent = t('addVehicle');
  }
  byId('garage-status').textContent = garageMessage ? t(garageMessage) : '';
  byId('search-result').textContent = catalogMessage ? t(catalogMessage) : '';
  byId('roadside-review').textContent = roadsideError ? t('invalidRoadside')
    : roadsideDraft
      ? [t(roadsideDraft.issueKey), roadsideDraft.location, roadsideDraft.description, t('draftOnly')].join(' · ')
      : t('completeReview');
}
function applyLocale() {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  for (const element of document.querySelectorAll('[data-copy]')) element.textContent = t(element.dataset.copy);
  for (const attribute of ['placeholder','aria-label','alt']) {
    for (const element of document.querySelectorAll('[data-copy-'+attribute+']')) {
      element.setAttribute(attribute,t(element.getAttribute('data-copy-'+attribute)));
    }
  }
  const button = byId('language-switch');
  button.textContent = locale === 'ar' ? 'English' : 'العربية';
  button.lang = locale === 'ar' ? 'en' : 'ar';
  button.setAttribute('aria-label',t(locale === 'ar' ? 'switchToEnglish' : 'switchToArabic'));
  renderState();
}
byId('language-switch').addEventListener('click', () => {
  locale = locale === 'en' ? 'ar' : 'en';
  applyLocale();
});
function activate({ focus = true } = {}) {
  const requested = location.hash.slice(1);
  const screen = Object.hasOwn(primaryPages, requested) ? requested : 'explore';
  for (const element of screens) element.hidden = element.id !== screen;
  for (const link of navLinks) {
    if (link.hash === '#' + primaryPages[screen]) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (focus) byId('content').focus();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => activate());
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); byId('content').focus(); });
applyLocale();
activate({ focus: false });

byId('vehicle-form').addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  const draft = { make: String(fields.get('make')).trim(), model: String(fields.get('model')).trim(), year: String(fields.get('year')), engine: String(fields.get('engine')).trim() };
  if (!draft.make || !draft.model || !draft.engine) {
    garageMessage = 'invalidVehicle';
    renderState();
    return;
  }
  vehicle = draft;
  garageMessage = 'savedSession';
  renderState();
});
byId('search').addEventListener('submit', event => {
  event.preventDefault();
  const query = byId('query').value.trim();
  if (!query) return;
  catalogMessage = /brak|rotor|caliper|pad|فرامل|مكابح|قرص|ديسك|كاليبر|فحمات/i.test(query) ? 'catalogFound' : 'catalogNotFound';
  renderState();
  location.hash = 'parts';
});
byId('roadside-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const description = String(form.get('description')).trim();
  const location = String(form.get('location')).trim();
  const issueKey = byId('issue').selectedOptions[0]?.dataset.copy;
  roadsideError = !description || !location || !issueKey || issueKey === 'chooseIssue';
  if (!roadsideError) roadsideDraft = {issueKey, description, location};
  renderState();
});
