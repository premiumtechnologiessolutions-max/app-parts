import { markets } from '../../../packages/domain/src/market.mjs';

// A public preview is deliberately a standalone document. No app boot, cookie resolution, local state or checkout.
const labels = {
  ar: {
    title: 'اختار البلد',
    active: 'نسخة لبنان',
    preview: 'قيد التحضير',
    explain: 'التسوّق وخدمات الطوارئ بهالبلد بعدن مش متاحين. سيّارتك وطلباتك بيضلّوا ببلد الحساب.',
    live: 'القطع والخدمات هون خاصّة بلبنان. اختيار بلد تاني بيفتح معاينة منفصلة.',
    back: 'ارجع لتطبيق لبنان',
    language: 'English',
    region: 'المنطقة الزمنية',
    currency: 'العملة المحلّية',
  },
  en: {
    title: 'Choose a country',
    active: 'Lebanon app',
    preview: 'In preparation',
    explain:
      'Shopping and emergency services are unavailable here. Your cars and orders stay in the original market.',
    live: 'Parts and services here are for Lebanon. Other countries open as separate previews.',
    back: 'Return to the Lebanon app',
    language: 'العربية',
    region: 'Time zone',
    currency: 'Local currency',
  },
};
const clean = value => String(value).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function page(selected, lang, preview) {
  const t = labels[lang],
    rtl = lang === 'ar',
    available = selected.active && !preview;
  return `<!doctype html><html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${clean(selected.brand)} · ${t.title}</title>
 ${['tokens', 'base', 'components', 'driver'].map(k => `<link rel="stylesheet" href="/css/${k}.css">`).join('')}</head>
 <body><main class="wrap narrow stack market-page">
 <div class="head"><bdi dir="ltr">${clean(selected.brand)}</bdi><a class="textlink" lang="${rtl ? 'en' : 'ar'}" href="?lang=${rtl ? 'en' : 'ar'}">${t.language}</a></div>
 <h1>${t.title}</h1>
 <nav aria-label="${t.title}">${markets
   .map(
     p => `<a href="/markets/${p.code}?lang=${lang}" ${p.code === selected.code ? 'aria-current="page"' : ''}>
 <span>${clean(p[lang])}</span><bdi dir="ltr">+${p.prefix}</bdi><small>${p.active && !preview ? t.active : t.preview}</small></a>`,
   )
   .join('')}</nav>
 <section class="panel stack"><h2>${clean(selected[lang])}</h2><p>${available ? t.live : t.explain}</p><p class="small muted">${t.currency} · <bdi>${selected.localCurrency.code}</bdi><br>${t.region} · <bdi>${clean(selected.zone)}</bdi></p></section>
 ${preview ? '' : `<a href="/" class="btn wide">${t.back}</a>`}</main></body></html>`;
}
export function countrySite({ pack, preview }, site) {
  return (req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      res.statusCode = 400;
      res.end();
      return true;
    }
    const path = url.pathname;
    const iso = pack.code;
    res.setHeader('X-Market', iso);
    const end = (status, body, html = false) => {
      res.statusCode = status;
      res.setHeader('Content-Type', html ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      );
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.end(req.method === 'HEAD' ? undefined : html ? body : JSON.stringify(body));
      return true;
    };
    const requested = [...url.searchParams.getAll('market')];
    if (req.headers['x-market'] !== undefined) requested.push(req.headers['x-market']);
    if (requested.some(x => x !== iso)) return end(409, { error: { code: 'MARKET_MISMATCH' } });
    if (
      (path.startsWith('/markets/') || path === '/markets' || (preview && path === '/')) &&
      ['GET', 'HEAD'].includes(req.method)
    ) {
      const code = path === '/' || path === '/markets' ? iso : path.slice('/markets/'.length);
      const p = markets.find(m => m.code === code);
      if (!p) return end(404, { error: { code: 'UNKNOWN_MARKET' } });
      return end(200, page(p, url.searchParams.get('lang') === 'en' ? 'en' : 'ar', preview), true);
    }
    if (preview) {
      if (req.method === 'GET' && ['/health/live', '/health/ready', '/health/version'].includes(req.url))
        return false;
      if (
        ['GET', 'HEAD'].includes(req.method) &&
        /^\/(css\/(base|tokens|components|driver)\.css|fonts\/[\w.-]+\.woff2)$/.test(path)
      )
        return site?.(req, res) ?? end(404, {});
      return end(403, { error: { code: 'MARKET_PREVIEW' } });
    }
    return site?.(req, res) ?? false;
  };
}
