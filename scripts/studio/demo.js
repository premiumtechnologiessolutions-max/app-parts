import { html } from '/js/html.js';
import { api } from '/js/api.js';
import { store } from '/js/store.js';
import { t } from '/js/i18n.js';
import { governorates } from '/js/domain/contact.mjs';
import { icon, logo, makeLogo, modelId, partPhoto } from '/js/visuals.js';
import { usdText } from '/js/domain/money.mjs';
import { quoteKey } from '/js/quote-storage.js';
import { market } from '/js/domain/market.mjs';
import {
  plans,
  example,
  tierChange,
  decimal,
  quoteExpired,
  quoteFromFields,
  readPolicies,
  savePolicy,
} from '/js/insurance-data.js';
import { models } from './cars.js';
import { findPart, partNames, validSelection } from './offers.js';

// The Vercel build supplies the opening offers from the seeded database until it is ready in this tab.
const openingOffers = null;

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
  destination = 'beirut',
  insuranceCar,
  kind = 'brake_pads',
  part,
  selected,
  order,
  requestId,
  variant,
  inFlight = false,
  fee = '2.50',
  cover = 'm',
  provider = 'medgulf',
  preview = false,
  tier = 0;
let insurance = location.hash === '#insurance';
const selectedCar = () => (insurance && insuranceCar != null ? insuranceCar : active);
const car = () => models[selectedCar()];
const modelName = c => tr(c.ar, c.make + ' ' + c.model);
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
const changeCar = () =>
  html`<button type="button" data-action="cars" aria-haspopup="dialog" class="switch-car">${icon('pen')}${tr('غيّر السيارة', 'Change car')}</button>`;
const chosen = () => part.offers.find(o => o.id === selected);
const save = () =>
  sessionStorage.setItem(
    key,
    JSON.stringify({
      active,
      destination,
      insuranceCar,
      kind,
      selected,
      requestId,
      id: order?.id,
      partId: part?.id,
      fee,
      cover,
      tier,
      provider,
    }),
  );
const reset = () => {
  stock = part = order = selected = variant = requestId = undefined;
  fee = '2.50';
  save();
};
const lookup = async (c = car()) => {
  variant = (await api.years(c.make, c.model)).find(x => x.year === c.year);
  if (!variant) throw Error('Missing vehicle');
};
async function offers() {
  const initial = openingOffers?.();
  if (initial) part = initial;
  else {
    await lookup();
    part = await findPart(api, variant.id, kind);
  }
  selected = (part.offers.find(x => x.condition === 'new') || part.offers[0]).id;
  save();
}
async function loadGarage() {
  const config = await api.config();
  if (!config.demo) throw Error('Missing demo');
  store.garage = config.me.garage;
}
async function useVehicle() {
  await loadGarage();
  await lookup();
  let vehicle = store.garage.find(v => v.variantId === variant.id);
  if (!vehicle) {
    vehicle = await api.addCar(variant.id, {});
    store.garage = [...store.garage, { ...car(), ...vehicle }];
  }
  store.car = vehicle.id;
  return vehicle;
}
async function place() {
  const o = chosen();
  // Recheck even if the shop changed price or fit in another view. A retry keeps its idempotency key.
  if (!requestId) {
    await lookup();
    const fresh = await api.part(part.id, variant.id);
    if (!validSelection(part, fresh, selected))
      throw Object.assign(Error('Check the offer'), { code: 'OFFER_CHANGED' });
    part = fresh;
  }
  const vehicle = await useVehicle();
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
    governorate: destination,
    address: '961 Demo · ' + t.gov[destination],
    note: '',
  });
  sessionStorage.setItem(key, JSON.stringify({ active, insuranceCar, destination, kind, id: result.id }));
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
<nav aria-label="${tr('الجولة', 'Tour')}"><button data-action="parts" aria-pressed="${String(!insurance)}">${icon('parts')}${tr('القطع والتوصيل', 'Parts & delivery')}</button><button data-action="insurance" aria-pressed="${String(insurance)}">${icon('admin')}${tr('التأمين', 'Insurance')}</button></nav>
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
      : html`<div class="poster-title">${carRow(c)}${step() === 'cars' ? changeCar() : html`<span class="plate" dir="ltr"><b>LB</b>961</span>`}</div>
 <div class="camera"><img class="car-photo" fetchpriority="high" src="/img/models/${id}.jpg" alt="${modelName(c)}"></div>
 <div class="caption"><a aria-label="${tr('مصدر صورة الموديل', 'Model photo credit')}" href="/photos?car=${id}" target="_blank" rel="noopener">© <span>${tr('صورة مرجعية للموديل', 'Model reference photo')} ↗</span></a>${icon('home')}</div>`
  }
 ${step() === 'cars' && !insurance ? '' : html`<div class="poster-detail">${insurance ? html`${carRow(c)}${!preview ? changeCar() : ''}` : html`${partPhoto(kind)}<div><strong>${tr(...partNames[kind])}</strong><span dir="ltr">${order?.partNumber ?? part?.partNumber}</span></div>`}</div>`}</div>`;
}
const title = (text, detail) => html`<h1 tabindex="-1">${text}</h1><p class="sub">${detail}</p>`;
function start() {
  const shortlist = [0, 1, active > 2 ? active : 2];
  return html`${title(tr('شو بدها سيّارتك؟', 'What does your car need?'), tr('اختار سيارة وقطعة، ومنفرجيك العروض المتوفّرة إلها.', 'Pick a car and a part to see available offers.'))}
 <div class="choices" role="group" aria-label="${tr('السيارة', 'Vehicle')}">${shortlist.map(i => {
   const c = models[i];
   return html`<button data-car="${i}" aria-label="${c.make} ${c.model} ${c.year}" aria-pressed="${String(i === active)}">${makeLogo(c.make)}<span><bdi>${c.make === 'Mercedes-Benz' ? 'Mercedes' : c.make}</bdi></span></button>`;
 })}</div>
 <div class="choices kinds" role="group" aria-label="${tr('نوع القطعة', 'Part type')}">${Object.entries(partNames).map(([id, name]) => html`<button data-kind="${id}" aria-pressed="${String(id === kind)}">${partPhoto(id)}${tr(...name)}</button>`)}</div>
 ${button('offers', tr('شوف العروض', 'Compare offers'))}`;
}
function compare() {
  return html`${title(tr('من أيّ مورّد؟', 'Choose a supplier'), tr('نفس رقم القطعة. التوافق للتجربة بس.', 'Same part number. Sample fitment only.'))}
 <div class="offers" role="group" aria-label="${tr('العروض', 'Offers')}">${part.offers.map(o => html`<button aria-pressed="${String(o.id === selected)}" data-offer="${o.id}"><span class="radio"></span><span><strong>${supplier(o)}</strong><small>${conditions(o)} · ${o.available} ${tr('بالمخزون', 'in stock')}</small></span><strong>${money(o.unitMinor)}</strong></button>`)}</div>
 <label class="destination">${icon('pin')}<span>${tr('التوصيل', 'Deliver to')}</span>
 <select name="destination" ${requestId ? html`disabled` : ''}>${governorates.map(g => html`<option value="${g}" ${g === destination ? html`selected` : ''}>${t.gov[g]}</option>`)}</select></label>
 <p class="note">${tr('السعر قبل التوصيل. بتوافق عَ أي زيادة قبل الشحن.', 'Price before delivery. You approve any extra fee before shipping.')}</p>
 <button type="button" class="primary" data-action="place"><span>${tr('اطلب للتجربة', 'Place demo order')}</span>${money(chosen().unitMinor)}${icon('next')}</button>${button('back', tr('غيّر السيارة أو القطعة', 'Change car or part'), 'plain')}`;
}
function desk() {
  const phase = step(),
    seller = ['placed', 'agreed', 'sent'].includes(phase);
  const text = {
    placed: [
      tr('قدّيش كلفة التوصيل؟', 'How much is delivery?'),
      tr(
        'وصلك طلب قطعة واحدة. إذا في كلفة توصيل، السائق لازم يوافق عَ المجموع قبل الشحن.',
        'One part ordered. If delivery costs extra, the driver must approve the new total before shipping.',
      ),
      'confirm',
      fee === '0'
        ? tr('أكّد التوصيل المجّاني', 'Confirm free delivery')
        : tr('ابعت المجموع للسائق', 'Send total to driver'),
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
      order.deliveryMinor === '0'
        ? tr('التوصيل مجّاني', 'Free delivery')
        : tr('السائق وافق', 'Driver approved'),
      order.deliveryMinor === '0'
        ? tr(
            'السعر ما تغيّر، فما في حاجة لموافقة إضافية. فيك تسجّل خروج الطلب.',
            'The total is unchanged. No extra approval is needed before shipping.',
          )
        : tr(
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
 ${sending ? html`<div class="choices fees" role="group" aria-label="${tr('بدل التوصيل', 'Delivery fee')}">${Object.entries(delivery).map(([f, n]) => html`<button data-fee="${f}" aria-pressed="${String(fee === f)}">${n ? money(n) : tr('مجّاني', 'Free')}</button>`)}</div>` : ''}
 <dl class="bill">
 <div><dt>${supplier(order)} · ${conditions(order)}</dt><dd>${money(order.totalMinor)}</dd></div>
 <div><dt>${tr('التوصيل', 'Delivery')} · ${t.gov[order.governorate]}</dt><dd>${money(sending ? delivery[fee] : (order.deliveryMinor ?? 0))}</dd></div>
 <div aria-live="polite"><dt>${tr('المجموع', 'Total')}</dt><dd>${money(amount)}</dd></div>
 </dl>
 ${button(text[2], text[3])}
 ${sending ? button('cancel', tr('إلغاء الطلب كسائق', 'Cancel as driver'), 'plain') : phase === 'confirmed' ? html`${button('cancel', tr('ارفض الكلفة وألغِ الطلب', 'Decline total and cancel order'), 'plain')}${button('declined', tr('جرّب الإلغاء من جهة المورّد', 'Simulate supplier cancellation'), 'plain')}` : phase === 'done' ? html`<div class="ends"><a href="/orders/${order.id}" target="_blank" rel="noopener">${tr('سجلّ الطلب', 'Order history')}</a>${button('reset', tr('جولة جديدة', 'Start again'), 'plain')}</div>` : ''}`;
}

function coverTypes() {
  return {
    b: tr('إلزامي', 'Mandatory'),
    m: tr('ضدّ الغير', 'Third party'),
    t: tr('خسارة كلّية', 'Total loss'),
    a: tr('شامل', 'All risks'),
  };
}
function coverage() {
  const types = coverTypes();
  const hints = {
    b: tr(
      'للإصابات الجسدية عند الغير. تصليح سيارتك مش مشمول.',
      'For injury to others. Repairs to your car are excluded.',
    ),
    m: tr(
      'لأضرار ممتلكات الغير. تأكّد من سقف التعويض لكلّ حادث.',
      'For damage to other people’s property. Check the limit per accident.',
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
  const source = example(provider, cover, car().body);
  if (!source || tier >= source.amounts.length) tier = 0;
  const delta = source && tierChange(source, tier);
  const companies = Object.entries(plans).filter(([, p]) => p.covers.includes(cover));
  const number = n => n.toLocaleString('en-US');
  const c = car(),
    company = plans[provider];
  const current = store.car;
  const saved = current && current.make === c.make && current.model === c.model && current.year === c.year;
  const directory = saved
    ? html`<a class="directory" href="/insurance?type=${cover}&amp;company=${provider}${source ? html`&amp;limit=${source.limits[tier]}` : ''}" target="_blank" rel="noopener">${tr('افتح دليل التأمين', 'Open insurance directory')} ↗</a>`
    : button(
        'garage',
        tr('احفظ السيارة بغاراج التجربة لفتح الدليل', 'Save car in demo garage to use directory'),
        'plain',
      );
  if (preview) {
    const question = {
      b: tr(
        'شو سقف التعويض عن الإصابات للشخص وللحادث؟ وشو المستندات المطلوبة؟',
        'What are the injury limits per person and per accident? Which documents do I need?',
      ),
      m: tr(
        'شو سقف التعويض لأضرار ممتلكات الغير بكل حادث؟ والونش مشمول؟',
        'What is the property damage limit per accident? Is towing included?',
      ),
      t: tr(
        'كيف بتحدّدوا قيمة السيارة؟ من أي نسبة ضرر بتعتبروها خسارة كلّية؟',
        'How do you value the car? What damage threshold counts as a total loss?',
      ),
      a: tr(
        'هل السرقة والكوارث مشمولة؟ وفيني صلّح السيارة بالوكالة؟',
        'Are theft and natural hazards covered? Can I use a dealership for repairs?',
      ),
    }[cover];
    return html`<div class="brief">${title(tr('مسوّدة طلب عرض', 'Quote request draft'), tr('للمراجعة بس. ما انبعت شي للشركة.', 'For review only. Nothing has been sent.'))}
    <dl class="bill">
      <div><dt>${tr('الشركة', 'Company')}</dt><dd><bdi>${company.name}</bdi></dd></div>
      <div><dt>${tr('السيارة', 'Car')}</dt><dd><bdi>${c.make} ${c.model} ${c.year}</bdi></dd></div>
      <div><dt>${tr('التغطية', 'Cover')}</dt><dd>${types[cover]}</dd></div>
      ${source ? html`<div><dt>${tr('السقف المطلوب', 'Requested limit')}</dt><dd><bdi dir="ltr">$${number(source.limits[tier])}</bdi></dd></div>` : ''}
    </dl>
    <h2>${tr('شو بدّي أعرف؟', 'Questions for the insurer')}</h2>
    <ul><li>${tr('قدّيش القسط السنوي مع كلّ الرسوم؟ ولإيمتى العرض صالح؟', 'What is the annual premium including fees? When does the offer expire?')}</li>
      <li>${question}</li><li>${tr('شو الاستثناءات؟ وقدّيش بدفع من جيبتي عند كلّ حادث؟', 'What is excluded? How much do I pay out of pocket per accident?')}</li>
    </ul>
    ${button('edit', tr('عدّل الاختيارات', 'Edit choices'))}
    ${button('print', tr('اطبع المسوّدة', 'Print draft'), 'plain')}</div>${directory}`;
  }
  return html`${title(tr('أي تغطية بتناسبك؟', 'Which cover do you need?'), hints[cover])}
 <div class="choices covers" role="group" aria-label="${tr('نوع التغطية', 'Coverage type')}">${Object.entries(types).map(([id, n]) => html`<button aria-pressed="${String(id === cover)}" data-cover="${id}">${n}</button>`)}</div>
 <div class="row provider-head"><p class="available-cover" id="companies">${tr('اختار شركة', 'Choose an insurer')}</p><button type="button" data-action="providers" aria-haspopup="dialog">${tr('قارن الشركات', 'Compare insurers')}${icon('next')}</button></div>
 <div role="group" aria-labelledby="companies" class="companies">${companies.map(([id, p]) => html`<button class="logo-${id}" data-provider="${id}" aria-pressed="${String(id === provider)}"><img src="/img/insurance/${p.logo}" alt="${p.name}"></button>`)}</div>
 ${
   source
     ? html`<div class="example"><div class="row"><strong>${tr('سقف التغطية بالدولار', 'Coverage limit in USD')}</strong><small>MEDGULF</small></div>
 <div class="choices limits" role="group" aria-label="${tr('السقف', 'Limit')}">${source.limits.map((limit, i) => (source.limits.length > 1 ? html`<button data-tier="${i}" aria-pressed="${String(i === tier)}"><bdi>${number(limit)}</bdi></button>` : html`<bdi>${number(limit)}</bdi>`))}</div>
 <div class="row cost" aria-live="polite"><span>${tr('مثال قسط سنوي', 'Example annual premium')}</span><bdi dir="ltr">$${source.amounts[tier]}</bdi></div>
 ${tier ? html`<p class="delta"><bdi dir="ltr">+$${delta.premium}</bdi> ${tr('بالسنة، وبيزيد السقف', 'per year raises the limit by')} <bdi dir="ltr">$${number(delta.limit)}</bdi></p>` : ''}
 <p class="note">${tr('مثال منشور لسيارة ركّاب خصوصية. السعر الشخصي بدّه تأكيد.', 'Private passenger car illustration. Confirm eligibility and personal pricing.')} <a target="_blank" rel="noopener" href="${source.source}">RTF ↗</a> · <bdi>${source.checked}</bdi></p></div>`
     : html`<div class="example"><strong><bdi>${company.name}</bdi></strong><p class="note">${tr('ما في سعر منشور ساري بالدليل لهالخيار. حضّر أسئلتك لتعرف القسط وشروط التغطية.', 'No current price in the directory for this selection. Prepare questions about the premium and terms.')}</p></div>`
 }
 ${button('preview', tr('حضّر طلب عرض', 'Draft quote request'))}
 <button class="plain" type="button" data-action="quotes" aria-haspopup="dialog">${saved ? tr('سجّل عروضك وقارن', 'Record & compare your quotes') : tr('احفظ السيارة وقارن عروضك', 'Save car & compare your quotes')}</button>
 ${directory}`;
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
  await loadGarage();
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
  destination = governorates.includes(saved.destination) ? saved.destination : 'beirut';
  insuranceCar =
    Number.isInteger(saved.insuranceCar) && models[saved.insuranceCar] ? saved.insuranceCar : undefined;
  kind = saved.kind;
  if (
    ['b', 'm', 't', 'a'].includes(saved.cover) &&
    typeof saved.provider === 'string' &&
    Object.hasOwn(plans, saved.provider) &&
    plans[saved.provider].covers.includes(saved.cover)
  ) {
    cover = saved.cover;
    provider = saved.provider;
    tier = Number.isInteger(saved.tier) && saved.tier >= 0 ? saved.tier : 0;
  }
  if (Object.hasOwn(delivery, saved.fee)) fee = saved.fee;
  if (saved.id) {
    await updateOrder(saved.id);
    return;
  }
  if (saved.partId) {
    await lookup(models[active]);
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
    preview = false;
    insurance = a === 'insurance';
    history.replaceState(null, '', insurance ? '/demo#insurance' : '/demo');
    focus = 'title';
  } else if (a === 'preview' || a === 'edit') {
    preview = a === 'preview';
    focus = 'title';
  } else if (a === 'garage' || a === 'quotes') {
    await useVehicle();
    save();
    focus = a === 'quotes' ? '[data-action=quotes]' : '.directory';
  } else if (d.choose) {
    if (!plans[d.choose]?.covers.includes(cover)) return;
    if (provider !== d.choose) tier = 0;
    provider = d.choose;
    save();
    focus = '[data-provider="' + provider + '"]';
  } else if (d.cover || d.provider || d.tier != null) {
    if (d.cover) {
      cover = d.cover;
      if (!plans[provider].covers.includes(cover)) provider = 'medgulf';
    }
    if (d.provider) provider = d.provider;
    tier = Number(d.tier ?? 0);
    save();
  } else if (d.car != null || d.pick != null) {
    const index = Number(d.car ?? d.pick);
    if (!models[index]) return;
    if (insurance && (order || part)) insuranceCar = index;
    else {
      active = index;
      insuranceCar = undefined;
    }
    if (d.pick != null) focus = '[data-action="cars"]';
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
    if (b?.dataset.action === 'quotes') showQuotes();
  } catch (e) {
    if (e.code === 'DEMO_CANCELLED') {
      b?.removeAttribute('aria-disabled');
      b?.focus();
      return;
    }
    const offerChanged = ['OFFER_UNAVAILABLE', 'OFFER_CHANGED'].includes(e.code);
    if (e.status === 404 || e.status === 401 || offerChanged) reset();
    try {
      await restore();
    } catch {
      /* Keep the last known state while offline. */
    }
    draw();
    alertBox.textContent = offerChanged
      ? tr(
          'تغيّر العرض. ما تسجّل طلب جديد. راجع السعر والمخزون وجرّب من جديد.',
          'Offer changed. No new order was placed. Review the price and stock before trying again.',
        )
      : tr(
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
// Use the garage ID and current cover, exactly as the driver's directory does.
// Never copy a published illustration into a personal quote.
function showQuotes() {
  const current = store.car;
  if (!current || current.make !== car().make || current.model !== car().model || current.year !== car().year)
    return;
  const storage = quoteKey(current.id, cover);
  const words = t.quoteTerms;
  const title = tr('عروضي بالدولار', 'My quotes in USD');
  const until = tr('آخر يوم للعرض', 'Valid through');
  const eligible = Object.entries(plans).filter(([, company]) => company.covers.includes(cover));
  const dialog = document.createElement('dialog');
  dialog.className = 'chooser personal';
  dialog.setAttribute('aria-labelledby', 'personal-title');
  dialog.setAttribute('aria-describedby', 'personal-note');
  dialog.innerHTML = html`
    <div class="row chooser-head"><h2 id="personal-title">${title}</h2>
    <button type="button" data-dismiss aria-label="${tr('سكّر', 'Close')}" autofocus>×</button></div>
    <p id="personal-note"><strong>${modelName(car())} · ${current.year} · ${coverTypes()[cover]}</strong><br>
    ${tr('العروض بهالجولة مؤقّتة. ما بينبعت شي للشركات.', 'Temporary demo quotes. Nothing goes to insurers.')}</p>
    <p role="status" tabindex="-1"></p><div class="your-prices"></div>
    <form novalidate>
    <label>${tr('شركة التأمين', 'Insurer')}<select name="company">${eligible.map(([id, company]) => html`<option value="${id}" ${provider === id ? html`selected` : ''}>${company.name}</option>`)}</select></label>
    <label>${words.premium} *<input required dir="ltr" inputmode="decimal" name="premium" maxlength="20" aria-describedby="price-error"></label>
    <p>${words.hint}</p>
    ${['deductible', 'limit'].map(f => html`<label>${words[f]}<input dir="ltr" inputmode="decimal" name="${f}" maxlength="20" aria-describedby="price-error"></label>`)}
    <label>${until}<input name="validUntil" type="date" dir="ltr" aria-describedby="price-error"></label>
    <label>${words.exclusions}<textarea name="exclusions" rows="2" dir="auto" maxlength="200"></textarea></label>
    <p id="price-error" role="alert"></p>
    <button class="primary" type="submit">${tr('احفظ وقارِن', 'Save & compare')}</button>
    <button class="plain" data-remove type="button" hidden>${tr('امحِ هالعرض', 'Remove quote')}</button>
    </form>`.s;
  const form = dialog.querySelector('form'),
    fields = form.elements;
  const list = dialog.querySelector('.your-prices'),
    message = dialog.querySelector('[role=status]'),
    error = dialog.querySelector('[role=alert]');
  const clearError = () => {
    error.textContent = '';
    form.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
  };
  const display = () => {
    const records = readPolicies(storage);
    const relevant = eligible.filter(([id]) => records[id]);
    list.innerHTML = html`${relevant.map(([id, p]) => {
      const q = records[id],
        expired = quoteExpired(q, market.zone);
      const amount = n =>
        n == null ? words.unknown : html`<bdi dir="ltr">$${usdText(n, { group: true })}</bdi>`;
      return html`<article data-personal="${id}"><div class="row"><strong><bdi>${p.name}</bdi></strong><button type="button" data-edit="${id}" aria-label="${tr('عدّل', 'Edit')} ${p.name}">${tr('عدّل', 'Edit')}</button></div>
      ${
        q.state === 'requested'
          ? html`<p>${words.pending}</p>`
          : html`
      <dl>${['premium', 'deductible', 'limit'].map(f => html`<div class="row"><dt>${words[f]}</dt><dd>${amount(q[f])}</dd></div>`)}
      <dt>${words.exclusions}</dt><dd dir="auto">${q.exclusions || words.unknown}</dd></dl>
      <p data-validity class="${expired ? 'outdated' : ''}">${expired ? tr('انتهى العرض', 'Expired') : until} · <bdi>${q.validUntil || words.unknown}</bdi></p>`
      }
      </article>`;
    })}`.s;
    const q = records[fields.company.value];
    for (const name of ['premium', 'deductible', 'limit']) fields[name].value = decimal(q?.[name]);
    fields.exclusions.value = q?.exclusions ?? '';
    fields.validUntil.value = q?.validUntil ?? '';
    form.querySelector('[data-remove]').hidden = !q;
    clearError();
  };
  const save = record => {
    try {
      savePolicy(storage, fields.company.value, record);
      display();
      message.textContent = record
        ? tr('انحفظ العرض. فيك تضيف عرض لشركة تانية.', 'Saved. Choose another insurer to add a quote.')
        : tr('انمحى العرض.', 'Quote removed.');
      message.focus();
      dialog.scrollTop = 0;
    } catch {
      error.textContent = tr('ما قدرنا نحفظ العرض.', 'Could not save this quote.');
    }
  };
  form.oninput = clearError;
  form.onsubmit = e => {
    e.preventDefault();
    const result = quoteFromFields(Object.fromEntries(new FormData(form)));
    const issue = fields.validUntil.validity.badInput ? 'validUntil' : result.error;
    if (issue) {
      error.textContent =
        issue === 'validUntil'
          ? tr('تأكّد من التاريخ.', 'Check the date.')
          : issue === 'premium'
            ? tr('اكتب القسط بين ٠٫٠١ و٩٩٩٬٩٩٩ دولار.', 'Enter a premium from $0.01 to $999,999.')
            : words.error;
      fields[issue].setAttribute('aria-invalid', 'true');
      fields[issue].focus();
      return;
    }
    save(result.record);
  };
  fields.company.onchange = () => {
    message.textContent = '';
    display();
  };
  dialog.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-dismiss')) dialog.close();
    if (b.hasAttribute('data-remove')) save(null);
    if (b.dataset.edit) {
      fields.company.value = b.dataset.edit;
      display();
      fields.premium.focus();
    }
  });
  display();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function showChoices(cars) {
  const dialog = document.createElement('dialog');
  dialog.className = 'chooser';
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.setAttribute('aria-describedby', 'dialog-note');
  const types = coverTypes();
  const options = cars
    ? html`<div class="car-grid">${models.map((c, i) => html`<button type="button" data-pick="${i}" aria-pressed="${String(i === selectedCar())}"><img src="/img/models/${modelId(c)}.jpg" alt=""><span><strong>${modelName(c)}</strong><small dir="ltr">${c.year}</small></span>${i === selectedCar() ? icon('check') : ''}</button>`)}</div>`
    : html`<div class="provider-list">${Object.entries(plans)
        .filter(([, p]) => p.covers.includes(cover))
        .sort(([a], [b]) => Number(b === provider) - Number(a === provider))
        .map(([id, p]) => {
          const sample = example(id, cover, car().body);
          const level = sample && id === provider && sample.amounts[tier] != null ? tier : 0;
          return html`<article><div class="row"><strong class="insurer-name"><img class="logo-${id}" src="/img/insurance/${p.logo}" alt=""><bdi>${p.name}</bdi></strong><a href="${p.url}" target="_blank" rel="noopener noreferrer" aria-label="${tr('مصدر التغطيات', 'Coverage source')} · ${p.name}">${tr('المصدر', 'Source')} ↗</a></div>
        <p>${[...p.covers].map(code => types[code]).join(' · ')}</p>
        <div class="row quote-line"><span>${sample ? html`${tr('مثال سنوي', 'Annual example')} <bdi dir="ltr">$${sample.amounts[level]}</bdi><br>${tr('سقف', 'Limit')} <bdi dir="ltr">$${sample.limits[level].toLocaleString('en-US')}</bdi> <a href="${sample.source}" target="_blank" rel="noopener noreferrer">RTF ↗</a>` : tr('السعر بطلب عرض', 'Request a price')}</span><button type="button" aria-pressed="${String(id === provider)}" aria-label="${tr('اختار', 'Select')} ${p.name}" data-choose="${id}">${id === provider ? icon('check') : ''}${id === provider ? tr('مختارة', 'Selected') : tr('اختار', 'Select')}</button></div></article>`;
        })}</div>`;
  dialog.innerHTML =
    html`<div class="row chooser-head"><h2 id="dialog-title">${cars ? tr('اختار سيّارتك', 'Choose your car') : tr('شركات التأمين', 'Compare insurers')}</h2><button type="button" data-dismiss aria-label="${tr('سكّر', 'Close')}" autofocus>×</button></div>
  <p id="dialog-note">${cars ? tr('سيّارات الجولة · الصور مرجع للموديل.', 'Tour vehicles · Model reference photos.') : html`<strong>${types[cover]} · ${modelName(car())}</strong><br>${tr('منعرض التغطيات المذكورة بمصادرنا لكل شركة. أكّد الشروط والسعر مع الشركة.', 'Other listed cover is shown for each insurer. Confirm terms and pricing with the insurer.')}`}</p>${options}`.s;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
}
document.addEventListener('change', e => {
  if (e.target.name !== 'destination') return;
  if (inFlight || requestId || !governorates.includes(e.target.value)) {
    e.target.value = destination;
    return;
  }
  destination = e.target.value;
  save();
});
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || inFlight) return;
  const dialog = b.closest('dialog');
  if (dialog?.classList.contains('personal')) return;
  if (dialog) {
    dialog.close();
    if (b.hasAttribute('data-dismiss')) return;
  }
  if (['cars', 'providers'].includes(b.dataset.action)) return showChoices(b.dataset.action === 'cars');
  if (b?.dataset.action === 'print') window.print();
  else if (b) void run(b);
});
void run();
