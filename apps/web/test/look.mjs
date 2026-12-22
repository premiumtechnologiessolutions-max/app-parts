// Checks the look of every screen by rule, not by eye: contrast, names and roles (axe), text of at least
// 12.5px, 44px targets, no sideways scroll, no stretched photographs, no colliding
// labels and nothing sticking out of its card. Needs the seeded demo app at BASE_URL.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const [first] = (await (await fetch(`${base}/v1/shop/parts?zone=brakes`)).json()).data.items;
const [offer] = (await (await fetch(`${base}/v1/shop/parts/${first.id}`)).json()).data.offers;
const [corolla] = (await (await fetch(`${base}/v1/shop/vehicles`)).json()).data
  .find(m => m.make === 'Toyota')
  .models.find(m => m.model === 'Corolla').variants;
const screens = [
  '/',
  '/parts',
  `/parts/${first.id}`,
  '/parts?q=zzzz',
  '/parts?zone=brakes&condition=new',
  `/order/${offer.id}?part=${first.id}`,
  '/orders',
  '/garage',
  '/garage/add',
  '/garage/add?make=Toyota&model=Corolla',
  '/roadside',
  '/supplier',
  '/library',
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const problems = [];

/** Lays the four labels out on every car photograph we have, and reports the ones that touch or leave the frame. */
const labelClashes = async () => {
  const { photos } = await import('/js/photos.js');
  const { placeSpots } = await import('/js/visuals.js');
  const img = document.querySelector('.spots .car');
  const out = [];
  for (const [name, p] of Object.entries(photos)) {
    img.width = p.w;
    img.height = p.h;
    img.src = `/img/cars/${name}.webp`;
    await img.decode();
    const at = { engine: 'hood', lights: 'lamp', brakes: 'front', tyres: 'rear' };
    const boxes = [...document.querySelectorAll('.spot')].map(s => {
      [s.dataset.x, s.dataset.y] = p[at[s.dataset.zone]];
      return s.querySelector('span');
    });
    placeSpots(document);
    const r = boxes.map(b => b.getBoundingClientRect());
    const bay = document.querySelector('.bay').getBoundingClientRect();
    r.forEach((m, i) => {
      if (m.left < 0 || m.right > innerWidth || m.top < bay.top || m.bottom > bay.bottom)
        out.push(`${name}: a label leaves its frame`);
      for (const n of r.slice(i + 1))
        if (m.left < n.right && n.left < m.right && m.top < n.bottom && n.top < m.bottom)
          out.push(`${name}: labels touch`);
    });
  }
  return out;
};

async function check(lang, width, hasCar = true) {
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  await context.addInitScript(l => localStorage.setItem('ap.lang', l), lang);
  if (hasCar) {
    const headers = { 'X-App-Parts': '1' };
    await context.request.post(`${base}/v1/session`, { headers });
    const added = await context.request.post(`${base}/v1/vehicles`, {
      headers,
      data: { variantId: corolla.id },
    });
    assert.equal(added.status(), 201);
  }
  const page = await context.newPage();
  for (const path of screens) {
    const at = `${path.replace(first.id, ':id').replace(offer.id, ':offer')} ${lang} ${width}${hasCar ? '' : ' without a car'}`;
    // CI refuses to store files with characters such as "?" in their names.
    const name =
      path.replace(offer.id, 'offer').replace(first.id, 'part').replace(/\W+/g, '-').replace(/^-/, '') ||
      'home';
    await page.goto(base + path);
    await page.locator('main h1, main .empty h2').first().waitFor();
    // A form is judged at its busiest: every field wrong at once.
    if (path.startsWith('/order/')) await page.locator('form .btn.wide').click();
    await page.evaluate(axe);
    const found = await page.evaluate(async () => {
      const out = [];
      const over = document.documentElement.scrollWidth - innerWidth;
      if (over > 0) out.push(`scrolls sideways by ${over}px`);
      const seen = e => e.checkVisibility({ opacityProperty: true }) && !e.closest('.sr, .skip');
      for (const e of document.querySelectorAll('body *')) {
        const text = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        if (text && seen(e) && parseFloat(getComputedStyle(e).fontSize) < 12.5)
          out.push(`small text: ${e.className || e.tagName}`);
      }
      for (const e of document.querySelectorAll('button, .btn, .textlink, .tabs a, .chips a, select')) {
        const r = e.getBoundingClientRect();
        if (seen(e) && r.height < 43.5)
          out.push(`${Math.round(r.height)}px target: ${e.className || e.tagName}`);
      }
      for (const i of document.images) {
        const r = i.getBoundingClientRect();
        if (!r.height || !i.naturalHeight || getComputedStyle(i).objectFit !== 'fill') continue;
        const stretch = r.width / r.height / (i.naturalWidth / i.naturalHeight);
        if (Math.abs(stretch - 1) > 0.03) out.push(`stretched image: ${i.className || i.src}`);
      }
      for (const box of document.querySelectorAll('.mycar, .brief, .partcard, .fitband, .segment, .btn')) {
        const b = box.getBoundingClientRect();
        for (const e of box.children) {
          const r = e.getBoundingClientRect();
          if (seen(e) && r.width && (r.left < b.left - 1 || r.right > b.right + 1))
            out.push(`${e.className || e.tagName} sticks out of ${box.className}`);
        }
      }
      const result = await globalThis.axe.run(document, {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      });
      for (const v of result.violations) out.push(`${v.id}: ${v.nodes.map(n => n.target).join(' ')}`);
      return [...new Set(out)];
    });
    if (shots && hasCar && width !== 320)
      await page.screenshot({
        path: `${shots}/${name}-${lang}-${width}.png`,
        fullPage: true,
      });
    // Last, because it swaps the photograph under the labels.
    if (path === '/') found.push(...(await page.evaluate(labelClashes)));
    problems.push(...found.map(f => `${at}: ${f}`));
  }
  await context.close();
}
try {
  await Promise.all([
    ...['ar', 'en'].flatMap(lang => [320, 390, 1280].map(width => check(lang, width))),
    check('en', 320, false),
    check('ar', 390, false),
  ]);
  assert.deepEqual(problems, []);
  console.log(`${screens.length} screens pass at 3 widths in 2 languages`);
} finally {
  await browser.close();
}
