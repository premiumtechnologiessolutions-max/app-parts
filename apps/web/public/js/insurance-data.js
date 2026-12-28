import { parseDollars, usdText } from './domain/money.mjs';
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

/** @typedef {{state:'requested'|'received',premium:number|null,deductible:number|null,limit:number|null,exclusions:string,recorded:string|null,validUntil?:string}} Quote */
/** @param {number|null|undefined} n */
export const decimal = n => (n == null ? '' : usdText(n));
/** @param {unknown} amount */
export function validAmount(amount) {
  const n = parseDollars(String(amount));
  return typeof amount === 'number' && n !== null && n >= 1 && n <= 99999900;
}
/** @param {any} q @returns {q is Quote} */
function valid(q) {
  if (
    !q ||
    (q.validUntil !== undefined && (q.state !== 'received' || !isQuoteDate(q.validUntil))) ||
    typeof q.exclusions !== 'string' ||
    q.exclusions.length > 200 ||
    !(q.recorded === null || (typeof q.recorded === 'string' && Number.isFinite(Date.parse(q.recorded))))
  )
    return false;
  if (q.state === 'requested')
    return q.premium === null && q.deductible === null && q.limit === null && q.exclusions === '';
  return (
    q.state === 'received' &&
    Number.isSafeInteger(q.premium) &&
    q.premium >= 1 &&
    q.premium <= 99999900 &&
    (q.deductible === null ||
      (Number.isSafeInteger(q.deductible) && q.deductible >= 0 && q.deductible <= 99999999)) &&
    (q.limit === null || (Number.isSafeInteger(q.limit) && q.limit >= 1 && q.limit <= 99999999999))
  );
}
/** @param {string} key @returns {Record<string,Quote>} */
export function readPolicies(key) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? '{}');
  } catch {
    return {};
  }
  /** @type {Record<string,Quote>} */
  const rows = {};
  for (const company of Object.keys(plans)) {
    const q = saved?.[company];
    if (validAmount(q))
      rows[company] = {
        state: 'received',
        premium: parseDollars(String(q)),
        limit: null,
        deductible: null,
        exclusions: '',
        recorded: null,
      };
    else if (valid(q)) rows[company] = q;
  }
  return rows;
}
/** @param {string} key @param {string} company @param {Quote|null} quote */
export function savePolicy(key, company, quote) {
  if (!Object.hasOwn(plans, company) || (quote !== null && !valid(quote)))
    throw new RangeError('Invalid quote');
  const rows = readPolicies(key);
  if (quote === null) delete rows[company];
  else rows[company] = quote;
  if (Object.keys(rows).length) localStorage.setItem(key, JSON.stringify(rows));
  else localStorage.removeItem(key);
  return rows;
}
// Compatibility for callers expecting dollar numbers. Only the v2 integer record is persisted.
/** @param {string} key */
export function readQuotes(key) {
  return Object.fromEntries(
    Object.entries(readPolicies(key))
      .filter(([, q]) => q.state === 'received')
      .map(([k, q]) => [k, Number(decimal(q.premium))]),
  );
}
/** @param {string} key @param {string} company @param {number|null} amount */
export function saveQuote(key, company, amount) {
  if (amount !== null && !validAmount(amount)) throw new RangeError('Invalid quote');
  savePolicy(
    key,
    company,
    amount === null
      ? null
      : {
          state: 'received',
          premium: parseDollars(String(amount)),
          limit: null,
          deductible: null,
          exclusions: '',
          recorded: new Date().toISOString(),
        },
  );
  return readQuotes(key);
}
/** @param {string} raw */
export function parseLimit(raw) {
  const s = raw
    .trim()
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
    .replace('٫', '.');
  const plain = /^\d{1,3}(?:[,٬]\d{3}){1,2}(?:\.\d{1,2})?$/.test(s) ? s.replace(/[,٬]/g, '') : s;
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(plain);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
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

/** Difference from the first published tier, in whole USD. Never compare personal records to a tariff.
 * @param {{limits:number[],amounts:number[]}} source
 * @param {number} index */
export function tierChange(source, index) {
  const { amounts, limits } = source;
  if (!Number.isInteger(index) || index < 0 || index >= limits.length || amounts.length !== limits.length)
    throw new RangeError('Invalid tier');
  const values = [amounts[0], amounts[index], limits[0], limits[index]];
  if (
    !values.every(n => Number.isSafeInteger(n) && n >= 0) ||
    amounts[index] < amounts[0] ||
    limits[index] < limits[0]
  )
    throw new RangeError('Invalid comparison');
  return { premium: amounts[index] - amounts[0], limit: limits[index] - limits[0] };
}

/** @param {string} raw @returns {boolean} */
export function isQuoteDate(raw) {
  return (
    typeof raw === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw) &&
    !raw.startsWith('0000') &&
    Number.isFinite(Date.parse(raw)) &&
    new Date(raw).toISOString().slice(0, 10) === raw
  );
}
/** Valid through the last local calendar day, even when the user travels.
 * @param {Quote} quote @param {string} zone @param {Date} now */
export function quoteExpired(quote, zone, now = new Date()) {
  if (!quote.validUntil || !isQuoteDate(quote.validUntil)) return false;
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return quote.validUntil < local;
}

/** Shared input rules for the driver directory and the presentation. Amounts are exact USD cents.
 * @param {{premium:string,deductible:string,limit:string,exclusions:string,validUntil:string}} fields
 * @returns {{error:'premium'|'deductible'|'limit'|'validUntil'|'exclusions'} | {record:Quote}} */
export function quoteFromFields(fields) {
  const premium = parseLimit(fields.premium);
  const deductible = fields.deductible.trim() ? parseLimit(fields.deductible) : null;
  const limit = fields.limit.trim() ? parseLimit(fields.limit) : null;
  const validUntil = fields.validUntil.trim();
  const exclusions = fields.exclusions.trim();
  if (!premium || premium > 99999900) return { error: 'premium' };
  if (fields.deductible.trim() && (deductible === null || deductible > 99999999))
    return { error: 'deductible' };
  if (fields.limit.trim() && !limit) return { error: 'limit' };
  if (validUntil && !isQuoteDate(validUntil)) return { error: 'validUntil' };
  if (exclusions.length > 200) return { error: 'exclusions' };
  return {
    record: {
      state: 'received',
      premium,
      deductible,
      limit,
      exclusions,
      recorded: new Date().toISOString(),
      ...(validUntil ? { validUntil } : {}),
    },
  };
}
