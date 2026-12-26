// Public provider references, not endpoints for selling policies. Each URL is the source for covers.
/** @type {Record<string,{name:string,url:string,covers:string,logo:string}>} */
export const plans = {
  adir: { name: 'ADIR', url: 'https://car.adirinsurance.com/', covers: 'bmta', logo: 'adir.svg' },
  cumberland: {
    name: 'Cumberland',
    url: 'https://www.cumberland.com.lb/products/motor-insurance/',
    covers: 'a',
    logo: 'cumberland.png',
  },
  fidelity: {
    name: 'Fidelity',
    url: 'https://fidelity.com.lb/en/Products/Auto/Motor-Third-Party-Liability-Private-Car',
    covers: 'm',
    logo: 'fidelity.svg',
  },
  libano: {
    name: 'Libano-Suisse',
    url: 'https://libano-suisse.com/english/products/individuals/motor-insurance',
    covers: 'bmta',
    logo: 'libano.png',
  },
  medgulf: {
    name: 'MEDGULF',
    url: 'https://www.medgulf.com.lb/products/details/26/motor-vehicle-insurance',
    covers: 'bmta',
    logo: 'medgulf.png',
  },
};

// Published illustration only. Hide it on expiry until reviewed against the source again.
const tariff = {
  source: 'https://www.rtfinsurance.com/en/insurance/auto-insurance',
  provider: 'medgulf',
  checked: '2026-12-26',
  expires: '2027-03-26',
  mandatory: { amounts: [45], limits: [500000] },
  property: { amounts: [55, 65, 75], limits: [500000, 750000, 1000000] },
};
/** @param {string} company @param {string} type @param {string | undefined} body */
export function example(company, type, body, now = Date.now()) {
  if (
    company !== tariff.provider ||
    !['b', 'm'].includes(type) ||
    (body && ['pickup', 'van'].includes(body)) ||
    now < Date.parse(tariff.checked) ||
    now >= Date.parse(tariff.expires)
  )
    return null;
  return {
    source: tariff.source,
    checked: tariff.checked,
    ...(type === 'b' ? tariff.mandatory : tariff.property),
  };
}
/** @param {unknown} amount */
export function validAmount(amount) {
  return (
    typeof amount === 'number' &&
    amount >= 0.01 &&
    amount <= 999999 &&
    Math.round(amount * 100) / 100 === amount
  );
}
/** @param {string} key @returns {Record<string,number>} */
export function readQuotes(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return Object.fromEntries(
      Object.keys(plans)
        .filter(k => validAmount(saved?.[k]))
        .map(k => [k, saved[k]]),
    );
  } catch {
    return {};
  }
}
/** @param {string} key @param {string} company @param {number | null} amount */
export function saveQuote(key, company, amount) {
  if (!Object.hasOwn(plans, company) || (amount !== null && !validAmount(amount)))
    throw new RangeError('Invalid quote');
  const saved = readQuotes(key);
  if (amount === null) delete saved[company];
  else saved[company] = amount;
  if (Object.keys(saved).length) localStorage.setItem(key, JSON.stringify(saved));
  else localStorage.removeItem(key);
  return saved;
}
/** @typedef {{insurer:string,score:number,votes:number,mine:number|null}} Rating */
/** @param {unknown} value @returns {Rating[]} */
export function checkedRatings(value) {
  if (
    !Array.isArray(value) ||
    !value.every(
      r =>
        r &&
        typeof r.insurer === 'string' &&
        Number.isFinite(r.score) &&
        r.score >= 1 &&
        r.score <= 5 &&
        Number.isSafeInteger(r.votes) &&
        r.votes > 0 &&
        (r.mine === null || (Number.isInteger(r.mine) && r.mine >= 1 && r.mine <= 5)),
    )
  )
    throw new TypeError('Invalid ratings');
  return value;
}
