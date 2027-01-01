import { usdText } from '../../../packages/domain/src/money.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';
import { guide } from '../../../packages/domain/src/guide.mjs';
import { photoOf } from '../../../packages/domain/src/car-photo.mjs';
import { ServiceError } from './service-error.mjs';

// What a link says about itself before anyone opens it: in WhatsApp, where most links here travel, and in a search
// engine. The app writes its own title once it runs; this is for those who only read the page.
const BRAND = '\u2066961 Auto Parts\u2069';
const pages = {
  '/': {
    title: `${BRAND}: قطع سيارات بلبنان`,
    says: 'اختار سيارتك وشوف القطع يلي بتركب عليها، جديدة ومستعملة، والدفع كاش لما توصل. ودفتر لسيارتك بيذكّرك بكل غيار.',
  },
  '/parts': {
    title: 'كل قطع السيارات',
    says: 'بريك، فلاتر، موتور، تعليق، أضوية وغيرها. قارن الأسعار بين المورّدين والدفع كاش لما توصل.',
  },
  '/services': {
    title: 'ميكانيسيان، ونش، كهربجي سيارات',
    says: 'فتّش عَ خدمة لسيارتك حسب المنطقة. اتّصل بالمحل لتتأكّد من الموعد والكلفة.',
  },
  '/lights': {
    title: 'شو يعني هاللمبة عالتابلو؟',
    says: 'عشر لمبات بتضوّي بالسيارة: شو يعنوا، وإذا لازم توقّف هلّق أو فيك تكمّل.',
  },
  '/roadside': {
    title: 'علقت عالطريق؟',
    says: 'أرقام الطوارئ بلبنان وخطوات للسلامة. التطبيق ما بيبعت ونش أو فريق إنقاذ.',
  },
};
const dollars = minor => usdText(minor, { fixed: true });
const ltr = s => `\u2066${s}\u2069`;
const escape = s =>
  String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const share = name => `/img/share/${name}.jpg`;

/** The lines of a page's head. `origin` makes its addresses whole, which chats and search engines insist on. */
export function renderHead({ title, says, image, path = null, product = null, hidden }, origin) {
  const name = title.includes('961 Auto Parts') ? title : `${title} | ${BRAND}`,
    meta = (key, value, kind = 'property') => `<meta ${kind}="${key}" content="${escape(value)}" />`;
  return [
    `<title>${escape(name)}</title>`,
    meta('description', says, 'name'),
    ...(hidden
      ? [meta('robots', 'noindex', 'name')]
      : [`<link rel="canonical" href="${escape(origin + path)}" />`]),
    meta('og:site_name', '961 Auto Parts'),
    meta('og:locale', 'ar_LB'),
    meta('og:type', product ? 'product' : 'website'),
    meta('og:title', title),
    meta('og:description', says),
    meta('og:image', origin + image),
    meta('og:image:width', '800'),
    meta('og:image:height', '420'),
    ...(hidden ? [] : [meta('og:url', origin + path)]),
    meta('twitter:card', 'summary_large_image', 'name'),
    // Data for search engines, not a script: nothing runs it, so the page's policy lets it be.
    ...(product
      ? [`<script type="application/ld+json">${JSON.stringify(product).replace(/</g, '\\u003c')}</script>`]
      : []),
  ].join('\n    ');
}

/** `shop` and `book` answer what a part or a shared history is; everything else is known here. */
export function createPageHeads({ shop, book }) {
  const about = {
    async part(id, origin) {
      const p = await shop.part(id, new URLSearchParams()),
        [low] = p.offers,
        what = p.description.split(' | ')[0],
        path = '/parts/' + p.id;
      return {
        title: `${p.name.ar}، ${p.manufacturer}`,
        says: [
          what,
          low ? `من ${ltr('$' + dollars(low.unitMinor).replace('.00', ''))}` : 'مش متوفّرة هلّق',
          'الدفع كاش لما توصل',
        ]
          .filter(Boolean)
          .join('. '),
        image: share(p.kind),
        path,
        product: {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: `${p.name.ar} ${p.manufacturer}`,
          description: what,
          image: origin + share(p.kind),
          brand: { '@type': 'Brand', name: p.manufacturer },
          ...(p.partNumber && { mpn: p.partNumber }),
          ...(low && {
            offers: {
              '@type': 'AggregateOffer',
              url: origin + path,
              priceCurrency: low.currency,
              lowPrice: dollars(low.unitMinor),
              highPrice: dollars(p.highMinor ?? p.offers.at(-1).unitMinor),
              offerCount: p.groups
                ? Object.values(p.groups).reduce((n, g) => n + g.offers, 0)
                : p.offers.length,
              availability: 'https://schema.org/InStock',
            },
          }),
        },
      };
    },
    /** A car for sale. Found by its link only, so search engines are asked to leave it alone. */
    async car(token) {
      const { car, odometer, entries } = await book.shared(token);
      return {
        title: `${car.makeAr ?? car.make} ${car.modelAr ?? car.model} ${car.year}: شو انعمل فيها`,
        says: [
          `${entries.length} شغلات مكتوبة بدفترها`,
          odometer && `آخر عدّاد ${ltr(odometer.km.toLocaleString('en-US'))} كلم`,
          'كتبها صاحبها وما راجعها حدا',
        ]
          .filter(Boolean)
          .join('. '),
        image: share(photoOf(car)),
        hidden: true,
      };
    },
  };
  const known = async (path, query, origin) => {
    const kind = query.get('kind');
    if (path === '/parts' && Object.hasOwn(kinds, kind ?? ''))
      return {
        title: `${kinds[kind].ar} للبيع بلبنان`,
        says: `${guide[kind].does.ar}. قارن الأسعار، جديدة ومستعملة، والدفع كاش لما توصل.`,
        image: share(kind),
        path: '/parts?kind=' + kind,
      };
    if (pages[path]) return { ...pages[path], image: share('body-suv'), path };
    const [, where, id] = /^\/(parts|car)\/([\w-]+)$/.exec(path) ?? [];
    if (where) return about[where === 'parts' ? 'part' : 'car'](id, origin);
    // Someone's own page: it says what the app is and stays out of search engines.
    return { ...pages['/'], image: share('body-suv'), hidden: true };
  };
  return {
    /** {head, status} for one address. Something that is gone says so; a database that is away costs only the preview. */
    async describe(url, origin) {
      const path = url.pathname.replace(/(.)\/$/, '$1');
      try {
        return { status: 200, head: renderHead(await known(path, url.searchParams, origin), origin) };
      } catch (e) {
        const gone = e instanceof ServiceError && e.status === 404;
        return {
          status: gone ? 404 : 200,
          head: renderHead({ ...pages['/'], image: share('body-suv'), hidden: true }, origin),
        };
      }
    },
    /** Every address worth finding: the open screens, the kinds of part, and the parts that are for sale. */
    async sitemap(origin) {
      const paths = [
        ...Object.keys(pages),
        ...Object.keys(kinds).map(k => '/parts?kind=' + k),
        ...(await shop.onSale()).map(id => '/parts/' + id),
      ];
      return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(p => `<url><loc>${escape(origin + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
    },
    robots: (origin, demo) =>
      demo
        ? 'User-agent: *\nDisallow: /\n'
        : `User-agent: *\nDisallow: /admin\nDisallow: /supplier\nDisallow: /order\nDisallow: /garage\nDisallow: /requests\nDisallow: /car/\nDisallow: /v1/me\nSitemap: ${origin}/sitemap.xml\n`,
  };
}
