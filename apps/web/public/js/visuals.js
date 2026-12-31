import { html, raw } from './html.js';
import { t } from './i18n.js';
import { ownerPhoto } from './owner-photo.js';
import { models } from './model-images.js';
export const markKey = make =>
  make
    .toLowerCase()
    .replaceAll('ë', 'e')
    .replace(/[^a-z0-9]/g, '');
const knownMakes = new Set(Object.keys(models).map(x => x.split('|')[0]));
export const makeLogo = make =>
  !knownMakes.has(make)
    ? html`<bdi>${make}</bdi>`
    : html`<img class="make-mark" alt="" width="54" height="42" loading="lazy" src="/img/makes/${markKey(make)}.png">`;
export const modelId = c =>
  c?.credit || c?.profile?.chassis || c?.profile?.hint || c?.year < 2010
    ? null
    : c
      ? models[c.make + '|' + c.model]
      : 'Q914069';
export function carPhoto(car, { eager = false, cls = '', personal = false } = {}) {
  if (personal && car?.id) {
    const photo = ownerPhoto(car.id);
    if (photo)
      return html`<img class="car real personal ${cls}" src="${photo}" alt="${t.driverHome.ownPhoto}">`;
  }
  if (car?.credit)
    return html`<img class="car real ${cls}" src="/v1/shop/photo/${car.variantId || car.id}?revision=${car.revision}" alt="" title="${car.credit}">`;
  const id = modelId(car);
  return id
    ? html`<img class="car real ${cls}" src="/img/models/${id}.jpg" alt="" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`}>`
    : makeLogo(car.make);
}
export const partPhoto = (kind, cls = '') =>
  html`<span class="shot ${cls}"><img src="/img/part-thumbs/${kind}.webp" width="240" height="240" alt="" loading="lazy"></span>`;

// A different angle for each model makes fixed hotspots misleading. Use labelled part shortcuts.
export const carSpots = (
  car,
  href,
) => html`<div class="spots road-photo">${carPhoto(car, { eager: true, personal: true })}
${modelId(car) && !(car?.id && ownerPhoto(car.id)) ? html`<a class="credit" href="/photos?car=${modelId(car)}" aria-label="${t.photoNote}">©</a>` : ''}</div>
<div class="zones" role="group" aria-label="${t.carMap}">${['engine', 'lights', 'brakes', 'tyres'].map((zone, i) => html`<a data-zone="${zone}" href="${href(zone)}">${partPhoto(['engine', 'headlamp', 'brake_pads', 'tyre'][i])}<span>${t.zone[zone]}</span></a>`)}</div>`;
const icons = {
  triangle: '<path d="M12 4.500l8.500 14.500h-17zM12 10v4M12 16.600v.1"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  pin: '<path d="M12 21s-6.500-5.700-6.500-11a6.500 6.500 0 0 1 13 0c0 5.300-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  shop: '<path d="M4 9.500l1.500-5h13l1.500 5M4 9.500a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0 2.700 2.700 0 0 0 5.300 0M5.500 12.500V20h13v-7.500M10 20v-4.500h4V20"/>',
  offline:
    '<path d="M3 9.500a13 13 0 0 1 4.500-2.700M21 9.500A13 13 0 0 0 11 6M6.200 13a8.500 8.500 0 0 1 4-2.200M17.800 13a8.500 8.500 0 0 0-2.300-1.600M9.500 16.300a4 4 0 0 1 5 0M12 19.500v.1M4 3.500l16 17"/>',
  bin: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>',
  badge: '<path d="M6 3.500h8.500L19 8v12.500H6zM14 3.500V8.500h5M9 12.500h7M9 16h5"/>',
  drop: '<path d="M12 3.500c3.500 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-11z"/>',
  pen: '<path d="M4.500 19.500l1-4L16 5l3 3L8.500 18.500zM13.500 7.500l3 3"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500a2.200 2.200 0 0 0 4 0"/>',
  send: '<path d="M12 15V4M8 7.500L12 3.500l4 4M6 11v8.500h12V11"/>',
  chat: '<path d="M4 19.500l1.300-3.700A7.500 7.500 0 1 1 8.500 18.700z"/><path d="M8.700 11.500h6.600M8.700 14.200h4"/>',
  phone:
    '<path d="M6 4h3l1.500 4.500-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2.200 2A15 15 0 0 1 4 6.200 2 2 0 0 1 6 4z"/>',
  // Lucide 0.468.0, see /LICENSE-Lucide.txt.
  home: '<path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8" /><path d="M7 14h.01" /><path d="M17 14h.01" /><rect width="18" height="8" x="3" y="10" rx="2" /><path d="M5 18v2" /><path d="M19 18v2" />',
  services:
    '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />',
  parts:
    '<path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z" /><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /><path d="M12 2v2" /><path d="M12 22v-2" /><path d="m17 20.66-1-1.73" /><path d="M11 10.27 7 3.34" /><path d="m20.66 17-1.73-1" /><path d="m3.34 7 1.73 1" /><path d="M14 12h8" /><path d="M2 12h2" /><path d="m20.66 7-1.73 1" /><path d="m3.34 17 1.73-1" /><path d="m17 3.34-1 1.73" /><path d="m11 13.73-4 6.93" />',
  orders:
    '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" /><path d="m7.5 4.27 9 5.15" />',
  garage:
    '<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z" /><path d="M6 18h12" /><path d="M6 14h12" /><rect width="12" height="12" x="6" y="10" />',
  light:
    '<path d="M7 18v-6a5 5 0 1 1 10 0v6" /><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z" /><path d="M21 12h1" /><path d="M18.5 4.5 18 5" /><path d="M2 12h1" /><path d="M12 2v1" /><path d="m4.929 4.929.707.707" /><path d="M12 12v6" />',
  admin:
    '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" />',
  camera:
    '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" />',
  book: '<path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',
  world:
    '<circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" />',
  down: '<path d="m6 9 6 6 6-6" />',
  external: '<path d="M7 7h10v10" /><path d="M7 17 17 7" />',
  road: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" />',
  draft:
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M13 8H7" /><path d="M17 12H7" />',
  speed: '<path d="m12 14 4-4" /><path d="M3.34 19a10 10 0 1 1 17.32 0" />',
  search: '<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />',
  next: '<path d="m9 18 6-6-6-6" />',
  plus: '<path d="M5 12h14" /><path d="M12 5v14" />',
  arrow: '<path d="M5 12h14" /><path d="m12 5 7 7-7 7" />',
};
export const icon = name =>
  raw(`<svg class="icon icon-${name}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`);
export const logo = raw(
  '<span class="logo" role="img" aria-label="961 Auto Parts"><span class="sr">961 Auto Parts</span><strong aria-hidden="true">961</strong><b aria-hidden="true">Auto<br>Parts</b></span>',
);
