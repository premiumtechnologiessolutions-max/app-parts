const byId = id => document.getElementById(id);
const screens = [...document.querySelectorAll('[data-screen]')];
const navLinks = [...document.querySelectorAll('[data-nav]')];
const primaryPages = { explore: 'explore', garage: 'garage', services: 'services', roadside: 'services', orders: 'orders', parts: 'explore' };
let vehicle = null;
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
activate({ focus: false });

byId('vehicle-form').addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  vehicle = { make: String(fields.get('make')).trim(), model: String(fields.get('model')).trim(), year: String(fields.get('year')), engine: String(fields.get('engine')).trim() };
  if (!vehicle.make || !vehicle.model || !vehicle.engine) {
    byId('garage-status').textContent = 'Enter vehicle details without blank fields.';
    return;
  }
  const name = [vehicle.year, vehicle.make, vehicle.model, vehicle.engine].join(' · ');
  byId('saved-vehicle').textContent = name;
  byId('vehicle-summary').textContent = name + ' — draft, fitment not verified.';
  byId('garage-action').textContent = 'View vehicle draft ›';
  byId('garage-status').textContent = 'Vehicle draft saved for this session only.';
});
byId('search').addEventListener('submit', event => {
  event.preventDefault();
  const query = byId('query').value.trim();
  if (!query) return;
  const matches = /brak|rotor|caliper|pad/i.test(query);
  byId('search-result').textContent = matches
    ? 'Showing the educational brake assembly. No inventory or fitment data is connected.'
    : 'No match in the prototype catalog. The brake assembly is shown as an example.';
  location.hash = 'parts';
});
byId('roadside-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const description = String(form.get('description')).trim();
  const location = String(form.get('location')).trim();
  byId('roadside-review').textContent = description && location
    ? [form.get('issue'), location, description, 'Draft only — no request sent.'].join(' · ')
    : 'Enter a description and approximate location.';
});
