import { usdText } from '../../../packages/domain/src/money.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';
import { nameOfTopic } from '../../../packages/domain/src/car-book.mjs';

// What each notification says. A lock screen is public, so it never carries a customer's name, phone or address.
const words = {
  ar: {
    hello: () => ['الإشعارات شغّالة', 'هيك رح نخبّرك بكل جديد.'],
    placed: o => [`طلب جديد: ${o.part}`, `الكمية ${o.quantity}، ${o.price}. افتح الطلب لتأكّد.`],
    agreed: o => ['الزبون وافق عالمجموع', `${o.part}، ${o.due} كاش. فيك تبعتها.`],
    cancelled: o => ['الزبون لغى الطلب', `${o.part}. رجعت عالمخزون.`],
    confirmed: o =>
      o.settled
        ? [`${o.supplier} أكّد طلبك`, `${o.part}، المجموع ${o.due}. عم يحضّرها.`]
        : [`${o.supplier} أكّد طلبك`, `${o.part}، المجموع مع التوصيل ${o.due}. وافق ليبعتها.`],
    shipped: o => ['طلبك عالطريق', `${o.part}. حضّر ${o.due} كاش.`],
    declined: o => ['المورّد ما قدر يكمّل الطلب', `${o.part}. ما دفعت شي، فيك تجرّب مورّد تاني.`],
    closed: o => ['وقّفنا الطلب', `${o.part}. ما كمل بوقتو. ما دفعت شي، وفيك تجرّب مورّد تاني.`],
    stopped: o => ['وقّفنا طلب ما تحرّك', `${o.part}. رجعت عالمخزون، فما تبعتها.`],
    due: (car, late, soon) => [
      `${car}: ${late.length ? 'صار وقتها' : 'قرّب الوقت'}`,
      [
        late.length && soon.length ? `صار وقت: ${late.join('، ')}` : late.join('، '),
        soon.length && late.length ? `وقرّب: ${soon.join('، ')}` : soon.join('، '),
      ]
        .filter(Boolean)
        .join('. '),
    ],
    plus: ' + التوصيل',
  },
  en: {
    hello: () => ['Notifications are on', 'This is how we will tell you about anything new.'],
    placed: o => [`New order: ${o.part}`, `Quantity ${o.quantity}, ${o.price}. Open it to confirm.`],
    agreed: o => ['The customer agreed to the total', `${o.part}, ${o.due} cash. You can send it.`],
    cancelled: o => ['The customer cancelled', `${o.part}. It is back in your stock.`],
    confirmed: o =>
      o.settled
        ? [`${o.supplier} confirmed your order`, `${o.part}, total ${o.due}. They are preparing it.`]
        : [
            `${o.supplier} confirmed your order`,
            `${o.part}, ${o.due} with delivery. Agree so they can send it.`,
          ],
    shipped: o => ['Your order is on its way', `${o.part}. Have ${o.due} ready in cash.`],
    declined: o => [
      'The supplier could not complete the order',
      `${o.part}. You paid nothing and can try another supplier.`,
    ],
    closed: o => [
      'We closed your order',
      `${o.part}. It did not move in time. You paid nothing and can try another supplier.`,
    ],
    stopped: o => [
      'We closed an order that stood still',
      `${o.part}. It is back in your stock, so do not send it.`,
    ],
    due: (car, late, soon) => [
      `${car}: ${late.length ? 'it is time' : 'coming up'}`,
      [
        late.length && soon.length ? `Due: ${late.join(', ')}` : late.join(', '),
        soon.length && late.length ? `Soon: ${soon.join(', ')}` : soon.join(', '),
      ]
        .filter(Boolean)
        .join('. '),
    ],
    plus: ' + delivery',
  },
};
export const notices = Object.freeze(Object.keys(words.ar).filter(k => k !== 'plus'));
const forSupplier = ['placed', 'agreed', 'cancelled', 'stopped'];
const dollars = minor => '$' + usdText(minor);

export function writeNotice(row) {
  const w = words[row.lang];
  if (row.notice === 'hello') {
    const [title, body] = w.hello();
    return { title, body, lang: row.lang, tag: 'hello', url: row.sells ? '/supplier' : '/' };
  }
  if (row.notice === 'due') {
    const named = state => row.detail.filter(d => d.state === state).map(d => nameOfTopic(d, row.lang)),
      { make, makeAr, model, modelAr } = row.car,
      car = row.lang === 'ar' ? `${makeAr ?? make} ${modelAr ?? model}` : `${make} ${model}`;
    const [title, body] = w.due(car, named('late'), named('soon'));
    return { title, body, lang: row.lang, tag: row.vehicleId, url: `/garage/${row.vehicleId}` };
  }
  // Inside an Arabic sentence $35 would otherwise be drawn as 35$.
  const say = minor => (row.lang === 'ar' ? `\u2066${dollars(minor)}\u2069` : dollars(minor));
  const price = BigInt(row.unitMinor) * BigInt(row.quantity);
  const [title, body] = w[row.notice]({
    part: kinds[row.kind]?.[row.lang] ?? row.partNumber,
    quantity: row.quantity,
    supplier: row.supplier,
    price: say(price),
    due: say(price + BigInt(row.deliveryMinor ?? 0)) + (row.deliveryMinor === null ? w.plus : ''),
    settled: row.agreed,
  });
  return {
    title,
    body,
    lang: row.lang,
    tag: row.orderId,
    url: forSupplier.includes(row.notice) ? '/supplier' : `/orders/${row.orderId}`,
  };
}
