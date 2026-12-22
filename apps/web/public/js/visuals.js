import { html, raw } from './html.js';
import { t } from './i18n.js';
import { photos } from './photos.js';
import { photoOf } from './domain/car-photo.mjs';

export function carPhoto(car, { eager = false, cls = '' } = {}) {
  const key = photoOf(car),
    p = photos[key];
  return html`<img class="car ${cls}" src="/img/cars/${key}.webp" width="${p.w}" height="${p.h}" alt="" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`}>`;
}
export const partPhoto = (kind, cls = '') =>
  html`<span class="shot ${cls}"><img src="/img/parts/${kind}.webp" width="480" height="480" alt="" loading="lazy"></span>`;

// Four things you can point at from outside the car. Positions come with each photo.
const spots = [
  ['engine', 'hood', 'up'],
  ['lights', 'lamp', 'up'],
  ['brakes', 'front', 'down'],
  ['tyres', 'rear', 'down'],
];
export const carSpots = (car, href) =>
  html`<div class="spots" role="group" aria-label="${t.carMap}">${carPhoto(car, { eager: true })}${spots.map(
    ([zone, at, way]) => {
      const [x, y] = photos[photoOf(car)][at];
      return html`<a class="spot ${way}" data-zone="${zone}" data-x="${x}" data-y="${y}" href="${href(zone)}"><span>${t.zone[zone]}</span></a>`;
    },
  )}</div>`;
const AIR = 8; // px kept free around every label
const near = (a, b) => a.left < b.right + AIR && b.left < a.right + AIR;

/**
 * Pins the labels to the photograph, then keeps them apart: where two would touch, the outer one gets a
 * longer line, and the frame grows to hold it. The CSP forbids inline styles, so this goes through the CSSOM.
 */
export function placeSpots(root) {
  const frame = root.querySelector('.spots');
  if (!frame) return;
  const all = [...frame.querySelectorAll('.spot')];
  const box = s => s.querySelector('span').getBoundingClientRect();
  for (const s of all) {
    s.style.left = s.dataset.x + '%';
    s.style.top = s.dataset.y + '%';
    s.style.removeProperty('--reach');
  }
  for (const way of ['up', 'down']) {
    const [inner, outer] = all
      .filter(s => s.classList.contains(way))
      .sort((a, b) => (way === 'up' ? box(b).top - box(a).top : box(a).top - box(b).top));
    const i = box(inner),
      o = box(outer),
      short = AIR + (way === 'up' ? o.bottom - i.top : i.bottom - o.top);
    if (near(i, o) && short > 0) {
      const reach = parseFloat(getComputedStyle(outer).getPropertyValue('--reach'));
      outer.style.setProperty('--reach', `${Math.ceil(reach + short)}px`);
    }
  }
  const f = frame.getBoundingClientRect(),
    labels = all.map(box);
  frame.style.marginTop = `${Math.max(0, Math.ceil(f.top - Math.min(...labels.map(l => l.top)))) + 2 * AIR}px`;
  frame.style.marginBottom = `${Math.max(0, Math.ceil(Math.max(...labels.map(l => l.bottom)) - f.bottom)) + 2 * AIR}px`;
}
/** Places the labels now, and again whenever the frame changes width or the typeface arrives. */
export function watchSpots(root) {
  const again = new ResizeObserver(() => placeSpots(root));
  again.observe(root.querySelector('.spots'));
  document.fonts.ready.then(() => placeSpots(root));
  placeSpots(root);
  return () => again.disconnect();
}

const icons = {
  home: '<path d="M4 16v-3.2c0-1 .7-1.800 1.700-2L7.500 10.500l1.700-3.100A2.500 2.500 0 0 1 11.400 6h3.200c.9 0 1.700.5 2.200 1.200l1.900 3.300 1 .3c.8.2 1.300.9 1.300 1.700V16h-2M9.500 16h5"/><circle cx="7" cy="16.500" r="2"/><circle cx="17" cy="16.500" r="2"/>',
  services:
    '<path d="M14.500 6.500a4 4 0 0 1 5-1l-2.700 2.700 1.500 1.500L21 7a4 4 0 0 1-5.500 5L8 19.500a2.100 2.100 0 0 1-3-3L12.500 9a4 4 0 0 1 2-2.500z"/>',
  parts:
    '<path d="M12 3.500l7.400 4.250v8.500L12 20.500l-7.400-4.250v-8.500z"/><circle cx="12" cy="12" r="3.200"/>',
  orders: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>',
  garage: '<path d="M3.500 20V9.500L12 4l8.500 5.500V20M7 20v-7h10v7M7 16.500h10"/>',
  triangle: '<path d="M12 4.500l8.500 14.500h-17zM12 10v4M12 16.600v.1"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 21s-6.500-5.700-6.500-11a6.500 6.500 0 0 1 13 0c0 5.300-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  shop: '<path d="M4 9.500l1.500-5h13l1.500 5M4 9.500a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0 2.700 2.700 0 0 0 5.300 0M5.500 12.500V20h13v-7.500M10 20v-4.500h4V20"/>',
  admin:
    '<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z"/><path d="M9 12l2.200 2.200L15.200 10"/>',
  offline:
    '<path d="M3 9.500a13 13 0 0 1 4.500-2.700M21 9.500A13 13 0 0 0 11 6M6.200 13a8.500 8.500 0 0 1 4-2.200M17.800 13a8.500 8.500 0 0 0-2.300-1.600M9.500 16.300a4 4 0 0 1 5 0M12 19.500v.1M4 3.500l16 17"/>',
  bin: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>',
  badge: '<path d="M6 3.500h8.500L19 8v12.500H6zM14 3.500V8.500h5M9 12.500h7M9 16h5"/>',
  drop: '<path d="M12 3.500c3.500 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-11z"/>',
  pen: '<path d="M4.500 19.500l1-4L16 5l3 3L8.500 18.500zM13.500 7.500l3 3"/>',
  light:
    '<path d="M12 3.500v2M4.500 11h-2M21.500 11h-2M6.500 5.500L5 4M17.500 5.500L19 4M7.500 12.500a4.500 4.500 0 0 1 9 0V17h-9zM6 20.500h12"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500a2.200 2.200 0 0 0 4 0"/>',
  send: '<path d="M12 15V4M8 7.500L12 3.500l4 4M6 11v8.500h12V11"/>',
  chat: '<path d="M4 19.500l1.300-3.700A7.500 7.500 0 1 1 8.500 18.700z"/><path d="M8.700 11.500h6.600M8.700 14.200h4"/>',
  phone:
    '<path d="M6 4h3l1.500 4.500-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2.200 2A15 15 0 0 1 4 6.200 2 2 0 0 1 6 4z"/>',
};
export const icon = name =>
  raw(`<svg class="icon icon-${name}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`);
export const logo = raw(
  '<span class="logo" role="img" aria-label="961 Auto Parts"><svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10"/><path fill-rule="evenodd" d="M18 7.500l9.100 5.250v10.500L18 28.500l-9.100-5.250v-10.500zM18 13.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z"/></svg><b aria-hidden="true">961 Auto Parts</b></span>',
);
