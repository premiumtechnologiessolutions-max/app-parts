import { html } from '/js/html.js';
import { api } from '/js/api.js';
import { store } from '/js/store.js';
import { icon, logo, makeLogo, modelId, partPhoto } from '/js/visuals.js';
import { usdText } from '/js/domain/money.mjs';
import { plans, example, tierChange } from '/js/insurance-data.js';
import { models } from './cars.js';

const main = document.querySelector('main'),
  alertBox = document.querySelector('#alert');
const tr = (a, e) => (store.lang === 'ar' ? a : e);
const money = n => html`<bdi dir="ltr">$${usdText(n, { fixed: true })}</bdi>`;
const step = () =>
  !order
    ? part
      ? 'offers'
      : 'cars'
    : order.state === 'delivered'
      ? 'done'
      : order.state === 'cancelled'
        ? 'cancelled'
        : order.state === 'shipped'
          ? 'sent'
          : order.agreed
            ? 'agreed'
            : order.confirmed
              ? 'confirmed'
              : 'placed';
const key = '961.rehearsal.v1';
let stock;
let active = 0,
  kind = 'brake_pads',
  part,
  selected,
  order,
  requestId,
  variant,
  inFlight = false,
  fee = '2.50',
  cover = 'm',
  tier = 0;
let insurance = location.hash === '#insurance';
const car = () => models[active];
const modelName = c => tr(c.ar, c.make + ' ' + c.model);
const partNames = {
  brake_pads: ['كوليهات بريك', 'Brake pads'],
  oil_filter: ['فلتر زيت', 'Oil filter'],
  headlamp: ['ضوّ أمامي', 'Headlamp'],
};
const shops = { الدورة: 'Dora', زحلة: 'Zahle', صيدا: 'Saida' };
const supplier = o => {
  const place = o.supplier.split('، ').at(-1);
  return tr('مستودع ' + place, (shops[place] || place) + ' warehouse');
};
const conditions = o => (o.condition === 'used' ? tr('مستعملة', 'Used') : tr('جديدة', 'New'));
const delivery = { 0: 0, '2.50': 250, '5.00': 500 };
const button = (action, label, cls = 'primary') =>
  html`<button type="button" class="${cls}" data-action="${action}">${label}${cls === 'primary' ? icon('next') : ''}</button>`;
const carRow = c =>
  html`<div class="vehicle" aria-live="polite">${makeLogo(c.make)}<div><strong>${modelName(c)}</strong><span>${c.year} · ${tr('لبنان', 'Lebanon')}</span></div></div>`;
const chosen = () => part.offers.find(o => o.id === selected);
const save = () =>
  sessionStorage.setItem(
    key,
    JSON.stringify({ active, kind, selected, requestId, id: order?.id, partId: part?.id, fee }),
  );
const reset = () => {
  stock = part = order = selected = variant = requestId = undefined;
  fee = '2.50';
  sessionStorage.removeItem(key);
};
const lookup = async () => {
  const c = car();
  variant = (await api.years(c.make, c.model)).find(x => x.year === c.year);
  if (!variant) throw Error('Missing vehicle');
};
async function offers() {
  await lookup();
  const results = await api.parts({ variant: variant.id, kind, fit: 'reviewed' });
  const matches = results.items
    .filter(i => i.fit === 'verified' && i.offers)
    .sort((a, b) => b.offers - a.offers || a.partNumber.localeCompare(b.partNumber));
  for (const match of matches) {
    const details = await api.part(match.id, variant.id);
    if (details.fit !== 'verified' || !details.offers.length) continue;
    part = details;
    selected = (details.offers.find(x => x.condition === 'new') || details.offers[0]).id;
    save();
    return;
  }
  throw Error('No reviewed offers');
}
async function place() {
  const o = chosen();
  const me = await api.config();
  if (!me.demo) throw Error('Demo only');
  const vehicle = me.me.garage.find(v => v.variantId === variant.id) ?? (await api.addCar(variant.id, {}));
  store.car = vehicle.id;
  requestId ??= crypto.randomUUID();
  save();
  const result = await api.placeOrder({
    requestId,
    offerId: o.id,
    quantity: 1,
    version: o.version,
    variantId: variant.id,
    vehicleId: vehicle.id,
    fullName: '961 Demo',
    phone: '01 000 029',
    governorate: 'beirut',
    address: 'Beirut · Demo only',
    note: '',
  });
  sessionStorage.setItem(key, JSON.stringify({ active, kind, id: result.id }));
  await updateOrder(result.id);
  save();
}
async function updateOrder(id) {
  order = await api.order(id);
  stock = null;
  try {
    const r = await fetch('/demo-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Parts': '1' },
      body: JSON.stringify({ id, version: order.version, step: 'stock' }),
      signal: AbortSignal.timeout(6000),
    });
    if (r.ok) stock = await r.json();
  } catch {
    /* A delayed stock counter never hides the order. */
  }
}
async function progress(action) {
  const { id, version } = order;
  if (action === 'agree') await api.agree(id, version);
  else if (action === 'cancel') await api.cancelOrder(id);
  else {
    const response = await fetch('/demo-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Parts': '1' },
      body: JSON.stringify({ id, version, step: action, delivery: fee }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error('Check order');
  }
  await updateOrder(id);
  save();
}
const nav = () => html`<div class="frame bar">
<a class="identity" href="/demo">${logo}</a>
<nav aria-label="${tr('الجولة', 'Tour')}"><button data-action="parts" aria-pressed="${!insurance}">${icon('parts')}${tr('القطع والتوصيل', 'Parts & delivery')}</button><button data-action="insurance" aria-pressed="${insurance}">${icon('admin')}${tr('التأمين', 'Insurance')}</button></nav>
<button class="lang" type="button" data-action="lang" lang="${tr('en', 'ar')}">${tr('English', 'العربية')}</button>
</div>`;
const road = () => {
  const stages = [
    tr('السيارة', 'Car'),
    tr('العروض', 'Offers'),
    tr('التوصيل', 'Delivery'),
    tr('الاستلام', 'Receipt'),
  ];
  const at = { cars: 0, offers: 1, placed: 2, confirmed: 2, agreed: 2, sent: 2, done: 3, cancelled: 2 }[
    step()
  ];
  return html`<ol aria-label="${tr('خطوات الطلب', 'Order steps')}" class="path">${stages.map((label, i) => html`<li class="${i < at ? 'passed' : ''}" ${i === at ? html`aria-current="step"` : ''}><span>${i < at ? icon('check') : i + 1}</span>${label}</li>`)}</ol>`;
};
const label = (ic, word) => html`<p class="role">${icon(ic)}${word}</p>`;
function hero() {
  const c = car(),
    id = modelId(c);
  return html`<div class="poster ${insurance ? 'coast' : ''}">${
    insurance
      ? html`<div class="scenic"><span>${tr('بيروت · لبنان', 'Beirut · Lebanon')}</span><h2>${tr('شو بتغطّي البوليصة؟', 'What does the policy cover?')}</h2><p>${tr('قارن سقف التغطية والتحمّل والاستثناءات قبل ما تختار.', 'Compare limits, deductibles and exclusions before deciding.')}</p></div>`
      : html`<div class="poster-title">${carRow(c)}<span class="plate" dir="ltr"><b>LB</b>961</span></div>
 <div class="camera"><img class="car-photo" fetchpriority="high" src="/img/models/${id}.jpg" alt="${modelName(c)}"></div>
 <div class="caption"><a aria-label="${tr('مصدر صورة الموديل', 'Model photo credit')}" href="/photos?car=${id}" target="_blank" rel="noopener">© <span>${tr('صورة مرجعية للموديل', 'Model reference photo')} ↗</span></a>${icon('home')}</div>`
  }
 ${step() === 'cars' && !insurance ? '' : html`<div class="poster-detail">${insurance ? carRow(c) : html`${partPhoto(kind)}<div><strong>${tr(...partNames[kind])}</strong><span dir="ltr">${order?.partNumber ?? part?.partNumber}</span></div>`}</div>`}</div>`;
}
const title = (text, detail) => html`<h1 tabindex="-1">${text}</h1><p class="sub">${detail}</p>`;
function start() {
  return html`${title(tr('شو بدها سيّارتك؟', 'What does your car need?'), tr('اختار سيارة وقطعة، ومنفرجيك العروض المتوفّرة إلها.', 'Pick a car and a part to see available offers.'))}
 <div class="choices" role="group" aria-label="${tr('السيارة', 'Vehicle')}">${models.map((c, i) => html`<button data-car="${i}" aria-label="${c.make} ${c.model} ${c.year}" aria-pressed="${i === active}">${makeLogo(c.make)}<span><bdi>${c.make}</bdi></span></button>`)}</div>
 <div class="choices kinds" role="group" aria-label="${tr('نوع القطعة', 'Part type')}">${Object.entries(partNames).map(([id, name]) => html`<button data-kind="${id}" aria-pressed="${id === kind}">${partPhoto(id)}${tr(...name)}</button>`)}</div>
 ${button('offers', tr('شوف العروض', 'Compare offers'))}`;
}
function compare() {
  return html`${title(tr('من أيّ مورّد؟', 'Choose a supplier'), tr('كلّ العروض لنفس رقم القطعة. التوافق بهالجولة تجريبي.', 'Same part number across offers. Fitment is illustrative.'))}
 <div class="offers" role="group" aria-label="${tr('العروض', 'Offers')}">${part.offers.map(o => html`<button aria-pressed="${o.id === selected}" data-offer="${o.id}"><span class="radio"></span><span><strong>${supplier(o)}</strong><small>${conditions(o)} · ${o.available} ${tr('بالمخزون', 'in stock')}</small></span><strong>${money(o.unitMinor)}</strong></button>`)}</div>
 <p class="note">${tr('طلب تجريبي لبيروت. المورّد بيحدّد التوصيل وإنت بتوافق قبل الشحن.', 'Demo order to Beirut. You approve the supplier’s delivery fee before shipping.')}</p>
 ${button('place', tr('ابعت الطلب التجريبي', 'Place demo order'))}${button('back', tr('غيّر السيارة أو القطعة', 'Change car or part'), 'plain')}`;
}
function desk() {
  const phase = step(),
    seller = ['placed', 'agreed', 'sent'].includes(phase);
  const text = {
    placed: [
      tr('قدّيش التوصيل لبيروت؟', 'Delivery fee to Beirut?'),
      tr(
        'وصلك طلب قطعة واحدة. حدّد بدل التوصيل لتبعت المجموع للسائق.',
        'You received an order for one part. Set the delivery fee to send the total to the driver.',
      ),
      'confirm',
      tr('ابعت المجموع للسائق', 'Send total to driver'),
    ],
    confirmed: [
      tr('مناسبك المجموع؟', 'Approve the total?'),
      tr(
        'المورّد حدّد كلفة التوصيل. الشحن بينطر موافقتك والدفع عند الاستلام.',
        'The supplier has set the fee. Shipping waits for approval. Cash on delivery.',
      ),
      'agree',
      tr('وافق عَ المجموع', 'Approve total'),
    ],
    agreed: [
      tr('السائق وافق', 'Driver approved'),
      tr(
        'فينا نتابع الشحنة بنفس السعر اللي وافق عليه السائق.',
        'The agreed price is locked in. The order can now ship.',
      ),
      'shipped',
      tr('سجّل خروج الطلب', 'Mark as shipped'),
    ],
    sent: [
      tr('الطلب عالطريق', 'Out for delivery'),
      tr(
        'أكّد الاستلام بس بعد ما توصل القطعة. بهالجولة منجرّب الخطوة من دون شحن حقيقي.',
        'In a real order, confirm only after receipt. This rehearsal does not dispatch a shipment.',
      ),
      'delivered',
      tr('جرّب تأكيد التسليم', 'Simulate delivery'),
    ],
    done: [
      tr('وصلت القطعة', 'Part delivered'),
      tr(
        'اكتملت الجولة. سجلّ الطلب محفوظ بحساب التجربة، وما صار أي دفع.',
        'Your demo order is in the order history. No payment was made.',
      ),
      'insurance',
      tr('جرّب مقارنة التأمين', 'Explore insurance'),
    ],
    cancelled: [
      tr('انلغى الطلب', 'Order cancelled'),
      tr('تحرّرت القطعة بالمخزون. فيك تجرّب طلب جديد.', 'The reserved part is available again.'),
      'reset',
      tr('جرّب مرّة تانية', 'Start again'),
    ],
  }[phase];
  const sending = phase === 'placed';
  const amount = sending ? BigInt(order.totalMinor) + BigInt(delivery[fee]) : order.dueMinor;
  return html`<div class="perspective">${label(seller ? 'shop' : 'home', seller ? tr('دور المورّد', 'Supplier view') : tr('دور السائق', 'Driver view'))}<bdi>#${order.id.slice(0, 8).toUpperCase()}</bdi></div>
 ${title(text[0], text[1])}
 ${stock && (seller || phase === 'done' || phase === 'cancelled') ? html`<div class="stockline" data-stock><span>${icon('orders')}${tr('مخزون المورّد', 'Supplier stock')}</span><span>${stock.onHand - stock.reserved} ${tr('متاح', 'available')} · ${stock.reserved} ${tr('محجوز', 'reserved')}</span></div>` : ''}
 ${sending ? html`<div class="choices fees" role="group" aria-label="${tr('بدل التوصيل', 'Delivery fee')}">${Object.entries(delivery).map(([f, n]) => html`<button data-fee="${f}" aria-pressed="${fee === f}">${n ? money(n) : tr('مجّاني', 'Free')}</button>`)}</div>` : ''}
 <dl class="bill">
 <div><dt>${supplier(order)} · ${conditions(order)}</dt><dd>${money(order.totalMinor)}</dd></div>
 <div><dt>${tr('توصيل لبيروت', 'Delivery to Beirut')}</dt><dd>${money(sending ? delivery[fee] : (order.deliveryMinor ?? 0))}</dd></div>
 <div aria-live="polite"><dt>${tr('المجموع', 'Total')}</dt><dd>${money(amount)}</dd></div>
 </dl>
 ${button(text[2], text[3])}
 ${sending ? button('cancel', tr('إلغاء الطلب كسائق', 'Cancel as driver'), 'plain') : phase === 'confirmed' ? button('declined', tr('جرّب إلغاء الطلب من جهة المورّد', 'Simulate supplier cancellation'), 'plain') : phase === 'done' ? html`<div class="ends"><a href="/orders/${order.id}" target="_blank" rel="noopener">${tr('سجلّ الطلب', 'Order history')}</a>${button('reset', tr('جولة جديدة', 'Start again'), 'plain')}</div>` : ''}`;
}

function coverage() {
  const types = {
    b: tr('إلزامي', 'Mandatory'),
    m: tr('ضدّ الغير', 'Third party'),
    t: tr('خسارة كلّية', 'Total loss'),
    a: tr('شامل', 'All risks'),
  };
  const hints = {
    b: tr(
      'للإصابات الجسدية عند الغير. تصليح سيارتك مش مشمول.',
      'For injury to others. Repairs to your car are excluded.',
    ),
    m: tr(
      'لأضرار ممتلكات الغير. شوف كيف بيتغيّر القسط مع سقف التغطية.',
      'For damage to other people’s property. Compare the premium at each limit.',
    ),
    t: tr(
      'اسأل عن قيمة السيارة ونسبة الضرر المطلوبة لاعتبارها خسارة كلّية.',
      'Check the vehicle valuation and threshold for a total loss.',
    ),
    a: tr(
      'قارن التحمّل والاستثناءات. تأكّد إذا التصليح بالوكالة والسرقة مشمولين.',
      'Check deductibles, exclusions, dealer repairs and theft cover.',
    ),
  };
  const source = example('medgulf', cover, car().make === 'Kia' ? 'suv' : 'sedan');
  if (!source || tier >= source.amounts.length) tier = 0;
  const delta = source && tierChange(source, tier);
  const companies = Object.entries(plans).filter(([, p]) => p.covers.includes(cover));
  const number = n => n.toLocaleString('en-US');
  return html`${title(tr('أي تغطية بتناسبك؟', 'Which cover do you need?'), hints[cover])}
 <div class="choices covers" role="group" aria-label="${tr('نوع التغطية', 'Coverage type')}">${Object.entries(types).map(([id, n]) => html`<button aria-pressed="${id === cover}" data-cover="${id}">${n}</button>`)}</div>
 ${
   source
     ? html`<div class="example"><div class="row"><strong>${tr('سقف التغطية بالدولار', 'Coverage limit in USD')}</strong><small>MEDGULF</small></div>
 <div class="choices limits" role="group" aria-label="${tr('السقف', 'Limit')}">${source.limits.map((limit, i) => (source.limits.length > 1 ? html`<button data-tier="${i}" aria-pressed="${i === tier}"><bdi>${number(limit)}</bdi></button>` : html`<bdi>${number(limit)}</bdi>`))}</div>
 <div class="row cost" aria-live="polite"><span>${tr('مثال قسط سنوي', 'Example annual premium')}</span><bdi dir="ltr">$${source.amounts[tier]}</bdi></div>
 ${tier ? html`<p class="delta"><bdi dir="ltr">+$${delta.premium}</bdi> ${tr('عن أوّل قسط سنوي مقابل زيادة بالسقف قدرها', 'above the first premium raises the limit by')} <bdi dir="ltr">$${number(delta.limit)}</bdi></p>` : ''}
 <p class="note">${tr('مثال منشور لسيارة ركّاب خصوصية. السعر الشخصي بدّه تأكيد.', 'Private passenger car illustration. Confirm eligibility and personal pricing.')} <a target="_blank" rel="noopener" href="${source.source}">RTF ↗</a> · <bdi>${source.checked}</bdi></p></div>`
     : html`<p class="note">${tr('ما في تعرفة منشورة سارية بالدليل لهالتغطية. فيك تحضّر طلب عرض من صفحة التأمين.', 'No current published illustration in the directory for this cover. Prepare a request on the insurance page.')}</p>`
 }
 <p class="available-cover">${tr('شركات بالدليل لهالتغطية', 'Listed for this cover')}</p><div class="companies">${companies.map(([id, p]) => html`<span class="logo-${id}"><img src="/img/insurance/${p.logo}" alt="${p.name}"></span>`)}</div>
 <a class="primary" href="/insurance?type=${cover}" target="_blank" rel="noopener">${tr('افتح دليل التأمين', 'Open insurance directory')} ${icon('next')}</a>`;
}
function draw(focus) {
  const lang = store.lang;
  Object.assign(document.documentElement, { lang, dir: lang === 'ar' ? 'rtl' : 'ltr' });
  document.title = tr('جولة بلبنان', 'Lebanon tour') + ' · 961 Auto Parts';
  document.querySelector('header').innerHTML = nav().s;
  const content = insurance ? coverage() : order ? desk() : part ? compare() : start();
  main.innerHTML = html`<div class="frame">
 <div class="topline"><span class="flag">${icon('pin')}${tr('لبنان', 'Lebanon')}</span> <span>${tr('جولة تجريبية · ما في دفع أو تواصل فعلي', 'Demo · No payment or external contact')}</span></div>
 <div class="board"><div class="panel">${insurance ? '' : road()}${content}</div>${hero()}</div>
 </div>`.s;
  document.querySelector('footer').innerHTML =
    html`<div class="frame foot"><a href="/" target="_blank" rel="noopener">${tr('افتح التطبيق الكامل', 'Open full app')} ↗</a><span>${tr('المخزون والطلبات للتجربة فقط', 'Sample stock and orders only')}</span>${button('refresh', tr('تحديث', 'Refresh'), 'plain')}</div>`.s;
  if (focus === 'title') {
    main.querySelector('h1').focus({ preventScroll: true });
    scrollTo(0, 0);
  } else if (focus) document.querySelector(focus)?.focus({ preventScroll: true });
}
async function restore() {
  if (!(await api.config()).demo) throw Error('Missing demo');
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(key) || 'null');
  } catch {
    reset();
    return;
  }
  if (
    !saved ||
    !Number.isInteger(saved.active) ||
    !models[saved.active] ||
    !Object.hasOwn(partNames, saved.kind)
  )
    return;
  active = saved.active;
  kind = saved.kind;
  if (Object.hasOwn(delivery, saved.fee)) fee = saved.fee;
  if (saved.id) {
    await updateOrder(saved.id);
    return;
  }
  if (saved.partId) {
    await lookup();
    const item = await api.part(saved.partId, variant.id);
    const match = item.offers.find(o => o.id === saved.selected);
    if (!match || item.fit !== 'verified' || item.kind !== kind) {
      reset();
      return;
    }
    part = item;
    selected = match.id;
    requestId = saved.requestId;
  }
}
async function change(b) {
  const d = b.dataset,
    a = d.action;
  const selector = Object.keys(d)[0];
  let focus = '[data-' + selector + '="' + d[selector] + '"]';
  if (a === 'lang') store.lang = tr('en', 'ar');
  else if (a === 'insurance' || a === 'parts') {
    insurance = a === 'insurance';
    history.replaceState(null, '', insurance ? '/demo#insurance' : '/demo');
    focus = 'title';
  } else if (d.cover) {
    cover = d.cover;
    tier = 0;
  } else if (d.tier != null) tier = Number(d.tier);
  else if (d.car != null) {
    active = Number(d.car);
    save();
  } else if (d.kind) {
    kind = d.kind;
    save();
  } else if (d.offer) {
    selected = d.offer;
    requestId = undefined;
    save();
  } else if (d.fee) {
    fee = d.fee;
    save();
  } else {
    focus = 'title';
    if (a === 'offers') await offers();
    else if (a === 'place') await place();
    else if (a === 'reset' || a === 'back') reset();
    else if (a === 'refresh') await restore();
    else if (order) await progress(a);
  }
  return focus;
}
async function run(b) {
  if (inFlight) return;
  inFlight = true;
  alertBox.textContent = '';
  main.setAttribute('aria-busy', 'true');
  b?.setAttribute('aria-disabled', 'true');
  try {
    const focus = b ? await change(b) : await restore();
    draw(focus);
  } catch (e) {
    if (e.status === 404 || e.status === 401 || e.code === 'OFFER_UNAVAILABLE' || e.code === 'OFFER_CHANGED')
      reset();
    try {
      await restore();
    } catch {
      /* Keep the last known state while offline. */
    }
    draw();
    alertBox.textContent = tr(
      'تأكّد من الاتصال وحدّث الطلب قبل ما تكمّل.',
      'Check your connection and refresh the order before continuing.',
    );
    alertBox.tabIndex = -1;
    alertBox.focus();
  } finally {
    main.removeAttribute('aria-busy');
    inFlight = false;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) void run(b);
});
void run();
