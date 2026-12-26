import { html } from '../html.js';
import { store } from '../store.js';
import { credits } from '../photo-credits.js';
export function photoPage({ query }) {
  const id = query.get('car'),
    ar = store.lang === 'ar',
    title = ar ? 'مصادر الصور' : 'Photo credits';
  const entries = Object.hasOwn(credits, id) ? [[id, credits[id]]] : Object.entries(credits);
  return {
    title,
    body: html`<div class="wrap narrow stack"><h1>${title}</h1><p>${ar ? 'صور حقيقية من ويكيميديا كومنز. السنة والفئة ممكن تختلف عن سيارتك. الصور ما بتحدّد توافق القطع.' : 'Photographs from Wikimedia Commons. Years and trims vary. Do not use photos to determine fitment.'}</p>
 <a class="textlink" href="/garage/add">${ar ? 'اختار سيارة' : 'Choose a car'}</a> · <a class="textlink" href="https://github.com/filippofilip95/car-logos-dataset">${ar ? 'مصدر الشعارات' : 'Logo credits'}</a>
 ${entries.map(([key, [name, page, lic, link, author]]) => html`<article class="photo-source"><img src="/img/models/${key}.jpg" loading="lazy" alt=""><div dir="ltr"><h2>${name}</h2><p>${author}</p><a class="textlink" href="${page}">Commons ↗</a> · <a class="textlink" href="${link}">${lic} ↗</a></div></article>`)}
 ${id ? html`<a class="textlink" href="/photos">${ar ? 'كل الصور' : 'All photos'}</a>` : ''}</div>`,
  };
}
