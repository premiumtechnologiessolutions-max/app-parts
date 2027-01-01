// Public country packs. Unknown operational data is deliberately empty.
import { governorates } from './contact.mjs';
export const requirements = Object.freeze([
  'supply',
  'suppliers',
  'vehicles',
  'fitment',
  'money',
  'payments',
  'logistics',
  'returns',
  'insurance',
  'quotes',
  'services',
  'roadside',
  'emergency',
  'language',
  'privacy',
  'support',
  'operations',
  'testing',
]);
const sources = {
  dial: 'https://www.itu.int/oth/T0202.aspx?parent=T0202',
  currency:
    'https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml',
  zone: 'https://data.iana.org/time-zones/tzdb/zone.tab',
};
/** @param {string} url @param {string} [owner] */
const review = (url, owner = 'market operations') => ({
  url,
  owner,
  checked: '2026-12-26',
  reviewBy: '2027-03-26',
  confidence: 'official',
});
const reference = Object.fromEntries(Object.entries(sources).map(([key, url]) => [key, review(url)]));
const lb = {
  evidence: {
    money: { ...reference.currency, status: 'partial' },
    emergency: { ...review('https://www.redcross.org.lb/get-in-touch/'), status: 'partial' },
    insurance: {
      ...review('https://www.rtfinsurance.com/en/insurance/auto-insurance', 'insurance operations'),
      status: 'partial',
    },
  },
  emergency: { redCross: 140, civil: 125, police: 112 },
  emergencySources: {
    redCross: review('https://www.redcross.org.lb/get-in-touch/'),
    civil: review('https://civildefense.gov.lb/contact/'),
    police: review('https://isf.gov.lb/contact-us/'),
  },
  insurers: ['adir', 'cumberland', 'fidelity', 'libano', 'medgulf'],
  covers: ['b', 'm', 't', 'a'],
  languages: ['ar-LB', 'en-GB'],
  dialect: 'ar-LB',
  address: { fields: ['governorate', 'address'], divisions: [...governorates], cities: [] },
  fulfilment: { areas: [], fee: 'supplier-approval', methods: ['cod'] },
  channels: ['web-push', 'whatsapp-opt-in'],
  catalogue: 'LB',
  terminology: 'ar-LB',
  settlement: { code: 'USD', digits: 2 },
};
/** @param {string} code @param {string} prefix @param {string} ar @param {string} en
 * @param {string} zone @param {string} currency @param {number} digits
 * @param {Partial<typeof lb>} [local] */
function pack(code, prefix, ar, en, zone, currency, digits, local = {}) {
  return {
    code,
    prefix,
    ar,
    en,
    brand: prefix + ' Auto Parts',
    zone,
    reference,
    localCurrency: { code: currency, digits },
    settlement: null,
    exchange: null,
    languages: ['ar-' + code, 'en-GB'],
    dialect: null,
    directions: { ar: 'rtl', en: 'ltr' },
    measurement: 'metric',
    address: { fields: [], divisions: [], cities: [] },
    fulfilment: { areas: [], fee: null, methods: [] },
    taxes: null,
    invoicing: null,
    onboarding: null,
    catalogue: null,
    registration: null,
    vin: null,
    terminology: null,
    insurers: [],
    covers: [],
    roadside: [],
    emergency: {},
    emergencySources: /** @type {Record<string,Source>} */ ({}),
    support: null,
    privacy: null,
    retention: null,
    consumerProtection: null,
    channels: [],
    evidence: { money: { ...reference.currency, status: 'partial' } },
    ...local,
  };
}
/** @template T @param {T} obj @returns {T} */
const freeze = obj => {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.values(obj).forEach(freeze);
    Object.freeze(obj);
  }
  return obj;
};
/** @typedef {ReturnType<typeof review>} Source
 * @typedef {ReturnType<typeof pack>} Country
 * @param {Source|undefined} r */
function validSource(r) {
  /** @param {unknown} x */
  const date = x =>
    typeof x === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString().startsWith(x);
  return !!(
    r &&
    typeof r.owner === 'string' &&
    r.owner.trim() &&
    URL.canParse(r.url) &&
    new URL(r.url).protocol === 'https:' &&
    ['official', 'verified'].includes(r.confidence) &&
    date(r.checked) &&
    date(r.reviewBy) &&
    r.checked < r.reviewBy
  );
}
/** @param {Country[]} packs */
export function validatePacks(packs) {
  const codes = new Set(),
    brands = new Set();
  for (const p of packs) {
    /** @param {{code:string,digits:number}} x */
    const validMoney = x =>
      /^[A-Z]{3}$/.test(x?.code) && Number.isInteger(x.digits) && x.digits >= 0 && x.digits <= 4;
    /** @type {Record<string,Source>} */
    const emergencySources = p.emergencySources;
    if (
      !/^[A-Z]{2}$/.test(p.code) ||
      codes.has(p.code) ||
      !/^\d{1,4}$/.test(p.prefix) ||
      brands.has(p.brand) ||
      !p.ar ||
      !p.en ||
      !p.brand ||
      !validMoney(p.localCurrency) ||
      (p.settlement !== null && !validMoney(p.settlement)) ||
      !p.languages.length ||
      p.languages.some(l => !Object.hasOwn(p.directions, l.split('-')[0])) ||
      !p.zone ||
      !Array.isArray(p.fulfilment.methods) ||
      !Array.isArray(p.address.divisions) ||
      Object.entries(p.evidence).some(
        ([key, r]) =>
          !requirements.includes(key) || !validSource(r) || !['approved', 'partial'].includes(r.status),
      ) ||
      Object.values(p.reference).some(r => !validSource(r)) ||
      Object.entries(p.emergency).some(
        ([key, n]) => !/^\d{2,6}$/.test(String(n)) || !validSource(emergencySources[key]),
      )
    )
      throw new TypeError('Invalid country pack');
    new Intl.DateTimeFormat(p.languages, { timeZone: p.zone });
    codes.add(p.code);
    brands.add(p.brand);
  }
  return packs;
}
export const packs = freeze(
  validatePacks([
    pack('LB', '961', 'لبنان', 'Lebanon', 'Asia/Beirut', 'LBP', 2, lb),
    pack('JO', '962', 'الأردن', 'Jordan', 'Asia/Amman', 'JOD', 3),
    pack('SY', '963', 'سوريا', 'Syria', 'Asia/Damascus', 'SYP', 2),
    pack('IQ', '964', 'العراق', 'Iraq', 'Asia/Baghdad', 'IQD', 3),
    pack('KW', '965', 'الكويت', 'Kuwait', 'Asia/Kuwait', 'KWD', 3),
    pack('SA', '966', 'السعودية', 'Saudi Arabia', 'Asia/Riyadh', 'SAR', 2),
  ]),
);
/** @param {string} code */
export function country(code) {
  const p = packs.find(p => p.code === code);
  if (!p) throw new RangeError('Unsupported MARKET_CODE');
  return p;
}
// A release is separate from a pack. LB is the grandfathered engineering deployment.
export const markets = freeze(packs.map(p => ({ ...p, active: p.code === 'LB' })));
const live = markets.find(p => p.active);
if (!live?.settlement) throw new Error('Missing active market settlement currency');
export const market = freeze({ ...live, currency: live.settlement.code });
/** @param {{evidence:Record<string,Source & {status:string}>}} p @param {number} asOf */
export function blockers(p, asOf) {
  if (!Number.isFinite(asOf)) throw new RangeError('Expected timestamp');
  return requirements.filter(key => {
    const record = p.evidence[key];
    return !(
      record?.status === 'approved' &&
      validSource(record) &&
      record.confidence === 'verified' &&
      Date.parse(record.checked) <= asOf &&
      asOf < Date.parse(record.reviewBy)
    );
  });
}
export function deployment(code = 'LB', mode = 'active') {
  const selected = country(code);
  if (mode === 'preview') return { pack: selected, preview: true };
  if (mode !== 'active' || code !== market.code) throw new Error('Market release blocked');
  return { pack: selected, preview: false };
}

// Plain decimal string to exact integer minor units. Currency is never inferred from the brand.
/** @param {string} iso @param {unknown} text @param {string} [denomination] */
export function marketAmount(iso, text, denomination = 'localCurrency') {
  const pack = country(iso);
  if (
    (denomination !== 'localCurrency' && denomination !== 'settlement') ||
    !pack[denomination] ||
    typeof text !== 'string' ||
    text.length > 24
  )
    return null;
  const { code, digits } = pack[denomination];
  const normalized = text
    .trim()
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
    .replace('٫', '.');
  const match = /^(\d{1,15})(?:\.(\d{1,4}))?$/.exec(normalized);
  if (!match || (match[2]?.length ?? 0) > digits) return null;
  const value = BigInt(match[1] + (match[2] ?? '').padEnd(digits, '0'));
  return value > 9223372036854775807n
    ? null
    : { market: iso, currency: code, minor: value.toString(), digits };
}
