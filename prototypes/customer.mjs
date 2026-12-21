import {copy} from './customer-copy.mjs';
import {createVehicleVisualIndex} from './vehicle-visual.mjs';
const assetBase=new URL('../packages/assets/',import.meta.url);
let visualIndex=createVehicleVisualIndex(null);
const fallbackPath='images/garage-crossover-v1.webp';
const failedVisuals=new Set();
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
function renderVisual() {
  const match=vehicle ? visualIndex.resolve(vehicle) : null;
  const asset=match&&!failedVisuals.has(match.path)?match:null;
  for(const [imageId,statusId,genericAlt] of [
    ['hero-vehicle-image','hero-visual-status','heroAlt'],
    ['garage-vehicle-image','garage-visual-status','genericVehicleAlt']
  ]) {
    const image=byId(imageId),status=byId(statusId);
    const url=new URL(asset?.path??fallbackPath,assetBase).href;
    if(image.src!==url) image.src=url;
    image.alt=asset ? t('referenceAlt')+' — '+asset.referenceMake+' '+asset.referenceModel+' '+asset.referenceYear : t(genericAlt);
    image.width=asset?.width??1440; image.height=asset?.height??810;
    status.hidden=!vehicle;
    status.textContent=vehicle?t(asset?'referenceVisual':'missingVisual'):'';
  }
}
function options(id,values) {
  byId(id).replaceChildren(...values.map(value=>{const option=document.createElement('option');option.value=String(value);return option;}));
}
function updateSuggestions() {
  const make=byId('make').value,model=byId('model').value;
  options('vehicle-makes',visualIndex.makes);
  options('vehicle-models',visualIndex.models(make));
  options('vehicle-years',visualIndex.years(make,model));
}
function renderState() {
  renderVisual();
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

for(const id of ['make','model']) byId(id).addEventListener('input',updateSuggestions);
fetch(new URL('manifest.json',assetBase)).then(response=>{
  if(!response.ok) throw Error('Visual manifest unavailable');
  return response.json();
}).then(manifest=>{
  visualIndex=createVehicleVisualIndex(manifest);
  updateSuggestions();
  renderVisual();
}).catch(()=>{renderVisual();}); // vehicle draft works even when visuals fail

for(const id of ['hero-vehicle-image','garage-vehicle-image']) {
  byId(id).addEventListener('error',()=>{
    const match=vehicle?visualIndex.resolve(vehicle):null;
    if(match && byId(id).src===new URL(match.path,assetBase).href) {
      failedVisuals.add(match.path);
      renderVisual();
    }
  });
}
