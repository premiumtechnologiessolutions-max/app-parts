import { heard, normalizeTerm, vocabulary } from './taxonomy.mjs';
import { parseDollars } from './money.mjs';

// The driver's own book about their car: what was done, what it cost, what comes next. Everything in it is their word.
// Dates are days as people say them, YYYY-MM-DD in Lebanon, and are counted without hours or time zones.
const DAY = 86400000;
/** @param {string} day */
const at = day => Date.parse(day + 'T00:00:00Z');
/** @param {unknown} v @returns {v is string} */
export const isDay = v =>
  typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && new Date(at(v)).toJSON()?.slice(0, 10) === v;
/** @param {string} day @param {number} n */
export const addDays = (day, n) => new Date(at(day) + n * DAY).toISOString().slice(0, 10);
/** @param {string} from @param {string} to */
export const daysBetween = (from, to) => Math.round((at(to) - at(from)) / DAY);
/** The same day some months later. The 31st becomes the last day of a shorter month.
 * @param {string} day @param {number} n */
export function addMonths(day, n) {
  const [y, m, d] = day.split('-').map(Number),
    last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export const today = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Beirut' });

/**
 * What a book has pages for. `kinds` are the parts to buy for it, the first one lending its photograph. `km` and
 * `months` are the choices offered for "again in": choices, not advice. The right number is in the car's handbook.
 */
export const topics = Object.freeze({
  oil: {
    ar: 'غيار زيت',
    en: 'Oil change',
    kinds: ['engine_oil', 'oil_filter'],
    km: [5000, 7500, 10000],
    months: [6, 12],
    words: [
      'زيت',
      'غيار زيت',
      'زيت موتور',
      'زيت وفلتر',
      'oil',
      'oil change',
      'huile',
      'vidange',
      'فيدانج',
      'سرفيس',
    ],
  },
  filters: {
    ar: 'فلاتر',
    en: 'Filters',
    kinds: ['air_filter', 'cabin_filter', 'fuel_filter'],
    km: [10000, 20000, 30000],
    months: [12, 24],
    words: ['فلتر', 'فلاتر', 'فلتر هوا', 'فلتر مكيف', 'فلتر بنزين', 'filter', 'filters', 'filtre'],
  },
  brakes: {
    ar: 'بريك',
    en: 'Brakes',
    kinds: ['brake_pads', 'brake_disc', 'brake_fluid'],
    km: [20000, 30000, 40000],
    months: [12, 24],
    words: [
      'بريك',
      'بريكات',
      'كوليه',
      'كوليهات',
      'فرام',
      'فران',
      'ديسك',
      'brakes',
      'brake',
      'frein',
      'pads',
      'plaquettes',
    ],
  },
  tyres: {
    ar: 'دواليب',
    en: 'Tyres',
    kinds: ['tyre', 'wheel_rim'],
    km: [10000, 40000, 50000],
    months: [24, 48],
    words: ['دولاب', 'دواليب', 'tyres', 'tires', 'tyre', 'pneu', 'ميزان', 'ترصيص', 'alignment', 'balancing'],
  },
  battery: {
    ar: 'بطارية',
    en: 'Battery',
    kinds: ['battery', 'alternator'],
    km: [],
    months: [24, 36, 48],
    words: ['بطارية', 'بطاريات', 'battery', 'batterie'],
  },
  spark_plugs: {
    ar: 'بوجيات',
    en: 'Spark plugs',
    kinds: ['spark_plug', 'ignition_coil'],
    km: [30000, 60000, 100000],
    months: [],
    words: ['بوجي', 'بوجيات', 'بواجي', 'bougie', 'bougies', 'spark plugs', 'كويل'],
  },
  timing: {
    ar: 'قشاط الكاتينا',
    en: 'Timing belt',
    kinds: ['timing_belt', 'timing_chain', 'water_pump'],
    km: [60000, 80000, 100000],
    months: [48, 60],
    words: ['كاتينا', 'قشاط', 'قشاط كاتينا', 'timing', 'timing belt', 'courroie', 'distribution'],
  },
  gearbox: {
    ar: 'فيتاس',
    en: 'Gearbox',
    kinds: ['gearbox_oil', 'clutch_kit'],
    km: [40000, 60000, 80000],
    months: [24, 48],
    words: [
      'زيت فيتاس',
      'زيت علبة سرعة',
      'فيتاس',
      'علبة سرعة',
      'دبرياج',
      'gearbox',
      'transmission',
      'clutch',
      'embrayage',
    ],
  },
  cooling: {
    ar: 'تبريد الموتور',
    en: 'Engine cooling',
    kinds: ['coolant', 'radiator', 'thermostat'],
    km: [40000, 60000],
    months: [24, 48],
    words: [
      'مي ردياتير',
      'ردياتير',
      'أنتيجيل',
      'تبريد',
      'coolant',
      'antifreeze',
      'antigel',
      'radiator',
      'radiateur',
    ],
  },
  ac: {
    ar: 'مكيّف',
    en: 'Air conditioning',
    kinds: ['ac_compressor', 'cabin_filter', 'ac_condenser'],
    km: [],
    months: [12, 24],
    words: ['مكيف', 'غاز مكيف', 'تعباية مكيف', 'فريون', 'freon', 'clim', 'air conditioning', 'ac gas'],
  },
  suspension: {
    ar: 'دوزان وتعليق',
    en: 'Suspension',
    kinds: ['shock_absorber', 'ball_joint', 'control_arm'],
    km: [40000, 60000],
    months: [],
    words: ['دوزان', 'أمورتيسور', 'مقصات', 'طابات', 'تعليق', 'suspension', 'amortisseur', 'shocks'],
  },
  fuel: {
    ar: 'بنزين',
    en: 'Fuel',
    kinds: [],
    km: [],
    months: [],
    words: ['بنزين', 'مازوت', 'fuel', 'essence', 'benzine', 'petrol', 'فول'],
  },
  wash: {
    ar: 'غسيل',
    en: 'Car wash',
    kinds: [],
    km: [],
    months: [],
    words: ['غسيل', 'غسلت', 'غسلتها', 'wash', 'lavage', 'تلميع'],
  },
  other: {
    ar: 'شي تاني',
    en: 'Something else',
    kinds: [],
    km: [5000, 10000, 20000],
    months: [1, 6, 12],
    words: [],
  },
});
/** Papers have a day they end, and the driver reads it off the paper. Nobody here knows the state's dates. */
export const papers = Object.freeze({
  registration: {
    ar: 'ميكانيك',
    en: 'Registration (mécanique)',
    months: [12],
    words: ['ميكانيك', 'mecanique', 'مكانيك', 'رسم ميكانيك'],
  },
  inspection: {
    ar: 'معاينة',
    en: 'Inspection',
    months: [12],
    words: ['معاينة', 'المعاينة', 'inspection', 'fahes', 'فحص ميكانيك'],
  },
  insurance: {
    ar: 'تأمين',
    en: 'Insurance',
    months: [6, 12],
    words: ['تأمين', 'insurance', 'assurance', 'بوليصة'],
  },
});
/** @param {unknown} k @returns {k is keyof typeof topics} */
export const isTopic = k => typeof k === 'string' && Object.hasOwn(topics, k);
/** @param {unknown} k @returns {k is keyof typeof papers} */
export const isPaper = k => typeof k === 'string' && Object.hasOwn(papers, k);
/** @param {unknown} k */
export const planFor = k =>
  isTopic(k) ? topics[k] : isPaper(k) ? { ...papers[k], kinds: [], km: [] } : topics.other;
/** What an entry or a reminder is called: its own words when it has some.
 * @param {{topic:string,label?:string}} entry @param {'ar'|'en'} lang */
export const nameOfTopic = ({ topic, label }, lang) => label || planFor(topic)[lang];
/** The page of the book that a kind of part belongs on.
 * @param {string} kind */
export const topicOfKind = kind =>
  Object.entries(topics).find(([, t]) => t.kinds.some(k => k === kind))?.[0] ?? 'other';

/** Where the odometer probably is now. Without two readings at least two weeks apart nothing is guessed.
 * @typedef {{readOn:string,km:number,perDay:number|null}} Odometer
 * @typedef {{dueKm:number|null,dueOn:string|null,everyKm?:number|null,everyMonths?:number|null}} Reminder
 * @param {Odometer|null} odometer @param {string} day */
export function estimateKm(odometer, day) {
  if (!odometer) return null;
  const days = Math.min(180, Math.max(0, daysBetween(odometer.readOn, day)));
  const more = odometer.perDay === null ? 0 : Math.round(odometer.perDay * days);
  return { km: odometer.km + more, sure: more === 0 && days < 14, days };
}
/**
 * How close something is. `left` counts what will run out first, `ratio` is how much of the way is gone, and `on` is
 * the day it is expected, which is only a guess (`about`) when it comes from kilometres.

 * @param {Odometer|null} odometer @param {string} day */
export const staleReading = (odometer, day) => !!odometer && daysBetween(odometer.readOn, day) > 60;
/** @param {Reminder} reminder @param {Odometer|null} odometer @param {string} day */
export function dueState(reminder, odometer, day) {
  // An old reading only proves a threshold already reached. Calendar dates still count.
  const stale = staleReading(odometer, day);
  const now =
      stale && odometer
        ? reminder.dueKm !== null && odometer.km >= reminder.dueKm
          ? odometer
          : null
        : estimateKm(odometer, day),
    pace = stale ? null : odometer?.perDay || null;
  const kmLeft = reminder.dueKm === null || !now ? null : reminder.dueKm - now.km,
    daysLeft = reminder.dueOn === null ? null : daysBetween(day, reminder.dueOn);
  const kmDays = kmLeft === null || !pace ? null : Math.ceil(kmLeft / pace);
  const late = (kmLeft !== null && kmLeft <= 0) || (daysLeft !== null && daysLeft <= 0),
    soon =
      late ||
      (kmLeft !== null && kmLeft <= Math.max(500, (pace ?? 0) * 14)) ||
      (daysLeft !== null && daysLeft <= 14);
  /** @param {number|null} left @param {number|null|undefined} whole */
  const gone = (left, whole) => (left === null || !whole ? 0 : 1 - left / whole);
  const byKm = gone(kmLeft, reminder.everyKm),
    byDays = gone(daysLeft, reminder.everyMonths ? reminder.everyMonths * 30.4 : reminder.dueOn ? 365 : 0);
  const kmFirst =
    kmLeft !== null && (daysLeft === null || (kmDays !== null ? kmDays < daysLeft : byKm >= byDays));
  return {
    state: /** @type {keyof typeof order} */ (late ? 'late' : soon ? 'soon' : 'fine'),
    kmLeft,
    daysLeft,
    first: kmFirst ? 'km' : 'days',
    ratio: Math.min(1, Math.max(0.03, kmFirst ? byKm : byDays)),
    on: kmFirst ? (kmDays === null ? null : addDays(day, Math.max(0, kmDays))) : reminder.dueOn,
    about: kmFirst,
  };
}
const order = { late: 0, soon: 1, fine: 2 };
/** Reminders with their state, the most pressing first.
 * @template {Reminder} T @param {T[]} reminders @param {Odometer|null} odometer @param {string} day */
export const byUrgency = (reminders, odometer, day) =>
  reminders
    .map(r => ({ ...r, due: dueState(r, odometer, day) }))
    .sort((a, b) => order[a.due.state] - order[b.due.state] || b.due.ratio - a.due.ratio);

// ---- One line, as someone would send it to a friend: "غيرت زيت مبارح 84 ألف ب 45$"

const spoken = [...Object.entries(topics), ...Object.entries(papers)].flatMap(([topic, { words }]) =>
  words.map(w => ({ topic, words: normalizeTerm(w).split(' ') })),
);
const known = vocabulary(spoken.flatMap(s => s.words)),
  exact = new Set(spoken.flatMap(s => s.words));
/** @param {string} s */
const digits = s => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
/** @type {[RegExp,number][]} */
const dayWords = [
  [/^(?:اول|awwal|awal) (?:مبارح|امبارح|mbere7|mbereh|embere7)/, -2],
  [/^(?:مبارح|امبارح|mbere7|mbereh|mbareh|embere7|yesterday|hier)/, -1],
  [/^(?:اليوم|هلق|هلا|lyom|lyoum|elyom|today|halla2|hala2)(?= |$)/, 0],
];
/** @type {[RegExp,number][]} */
const units = [
  [/^(?:سنتين|sentein|santen)/, 24],
  [/^(?:سنه|سنين|سنوات|sene|sne|sneh|year|years|an|ans)(?= |$)/, 12],
  [/^(?:شهرين|shahrein|shahren)/, 2],
  [/^(?:شهر|شهور|اشهر|شهرا|a?sh+[aeiou]*h[aeiou]*r|month|months|mois)(?= |$)/, 1],
];
const kmUnit = /^(?:كلم|كيلو|كم|kilo|km|kms|kilometer|kilometre|kilometres)(?= |$)/;
const again = /^(?:كل|بعد|kel|kell|every|ba3d|baad|in|chaque)$/;
const money = /^(?:دولار|dollar|dollars|usd|\$)(?= |$)/;
const paid = /^(?:ب|b|bi|cost|كلفت|كلفني|كلفتني|دفعت|dafa3et|dafaat|kalafne|kallafet)$/;
// Pounds are not turned into dollars: the rate of that day is not ours to guess.
const pounds = /^(?:ليره|ليرات|مليون|ملايين|ll|lbp|lira|lera|leera|malyoun|milyon|million)(?= |$)/;
const did =
  /^(?:غير(?:ت|نا|تلها|تلو)?|بدل(?:ت|نا)?|عمل(?:ت|نا|تلها)?|صلح(?:ت|نا)?|ركب(?:ت|نا)?|شحن(?:ت)?|عبي(?:ت|نا)?|حطي(?:ت|نا)?|كان|هيدا|السياره|سيارتي|ghay+a?r(?:e?t|na)?|bad+a?l(?:e?t|na)?|3mel(?:e?t|na)?|sal+a?[7h](?:e?t|na)?|rak+a?b(?:e?t|na)?|7at+(?:ay)?t|changed|replaced|fixed|did|the|my|car|j'ai|changé)$/;

/** The words that were not a number, a day or a verb, spelled as they were typed.
 * @param {unknown} text @param {Set<string>} words */
const nameOf = (text, words) =>
  String(text)
    .replace(/[،؛!؟?]/g, ' ')
    .split(/\s+/)
    .filter(w => words.has(normalizeTerm(digits(w))))
    .join(' ')
    .slice(0, 80);

/**
 * Reads what was done, when, at how many kilometres and for how much, in any order and either alphabet. What it does
 * not understand it leaves out: the form shows every field, so the driver corrects a guess instead of finding it later.

 * @param {unknown} text @param {string} day */
export function readLine(text, day) {
  /** @type {{topic:string|null,label:string,km:number|null,cost:number|null,on:string|null,everyKm:number|null,everyMonths:number|null,yearSaid?:boolean}} */
  const out = { topic: null, label: '', km: null, cost: null, on: null, everyKm: null, everyMonths: null };
  const line = normalizeTerm(digits(String(text ?? '')).slice(0, 200))
    .replace(/[،؛!؟?]/g, ' ')
    .replace(/(\d)[,.٬](?=\d{3}(?!\d))/g, '$1')
    .replace(/\$/g, ' $ ')
    .replace(/(^|\s)(ب|b)(?=\d)/g, '$1$2 ')
    // "84000km" and "84k" are two words. "3melet" is one: in chat a digit is a letter.
    .replace(/(^|\s)(\d{2,}(?:[.,٫]\d+)?|\d(?=(?:km|k|alf|\$)(?:\s|$)))(?=[^\d\s/.,:٫-])/g, '$1$2 ')
    .replace(/(^|\s)ل(?=\d)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const words = line.split(' ').filter(Boolean),
    used = new Set(),
    rest = /** @param {number} i */ i => words.slice(i).join(' ');
  /** @param {number} i @param {number} [n] */
  const take = (i, n = 1) => {
    for (let k = i; k < i + n; k++) used.add(k);
  };
  for (let i = 0; i < words.length; i++) {
    if (used.has(i)) continue;
    const w = words[i];
    const said = dayWords.find(([re]) => re.test(rest(i)));
    if (said) {
      out.on ??= addDays(day, said[1]);
      take(i, said[1] === -2 ? 2 : 1);
      continue;
    }
    // With a dot and no year it is a price: 12.50.
    const written =
      /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$|^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(w);
    if (written) {
      const [d, m, y] = written.slice(1).filter((x, k) => (written[1] ? k < 3 : k > 2)),
        make = /** @param {number} year */ year => `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      const year = y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : Number(day.slice(0, 4));
      if (isDay(make(year))) {
        out.on = make(year);
        out.yearSaid = !!y;
        take(i);
        continue;
      }
    }
    // "شهرين" and "سنة" need no number in front of them.
    const alone = i > 0 && again.test(words[i - 1]) && units.find(([re]) => re.test(w));
    if (alone) {
      out.everyMonths ??= alone[1];
      take(i - 1, 2);
      continue;
    }
    const n = /^\d+(?:[.,٫]\d{1,2})?$/.test(w) ? w : null;
    if (!n) continue;
    const thousand = /^(?:الف|الاف|alf|elf|k)(?= |$)/.test(rest(i + 1)) ? 1 : 0,
      after = rest(i + 1 + thousand),
      before = used.has(i - 1) ? '' : (words[i - 1] ?? ''),
      whole = Number(n.replace(/[,٫]/, '.')) * (thousand ? 1000 : 1),
      unit = units.find(([re]) => re.test(after));
    if (again.test(before) && unit) {
      out.everyMonths ??= Math.min(120, Math.round(whole * unit[1]));
      take(i - 1, 3 + thousand);
    } else if (again.test(before) && whole >= 500) {
      out.everyKm ??= Math.round(whole);
      take(i - 1, 2 + thousand + (kmUnit.test(after) ? 1 : 0));
    } else if (pounds.test(after) || (paid.test(before) && whole >= 500000)) {
      take(i, 1 + thousand + (pounds.test(after) ? 1 : 0));
    } else if (
      before === '$' ||
      money.test(after) ||
      (paid.test(before) && whole < 10000 && !kmUnit.test(after))
    ) {
      out.cost ??= parseDollars(n);
      take(i, 1 + (money.test(after) ? 1 : 0));
      if (paid.test(before) || before === '$') take(i - 1);
    } else if (whole >= 1000 && whole < 1000000 && Number.isInteger(whole)) {
      out.km ??= whole;
      take(i, 1 + thousand + (kmUnit.test(after) ? 1 : 0));
    }
  }
  // The longest name wins: "زيت فيتاس" is the gearbox, not an oil change.
  const left = words.map((w, i) => (used.has(i) ? '' : w)),
    strip = /** @param {string} w */ w => (w.length > 4 ? w.replace(/^(?:ال|لل)/, '') : w),
    plain = left.map(strip);
  /** @param {string[]} list */
  const find = list =>
    spoken
      .filter(s => list.some((_, i) => s.words.every((x, k) => list[i + k] === x)))
      .sort(
        (a, b) => b.words.length - a.words.length || b.words.join('').length - a.words.join('').length,
      )[0];
  const byEar = plain.map(w => (!w || exact.has(w) || did.test(w) ? w : (heard(w, known) ?? w))),
    hits = [find(plain), find(byEar)].map(h => h?.topic);
  out.topic = hits[0] ?? hits[1] ?? null;
  // Oil and its filter are one job, whichever was named first.
  if (out.topic === 'filters' && byEar.some(w => spoken.some(s => s.topic === 'oil' && s.words[0] === w)))
    out.topic = 'oil';
  if (!out.topic)
    out.label = nameOf(text, new Set(left.filter(w => w && w !== '$' && !paid.test(w) && !did.test(w))));
  // A paper is about the day it ends, so a day without a year is the next one. Work was done on the last one.
  if (out.on && !out.yearSaid) {
    const date = out.on,
      year = Number(date.slice(0, 4));
    /** @param {number} y */
    const move = y => (isDay(y + date.slice(4)) ? y + date.slice(4) : date);
    if (isPaper(out.topic) && out.on < day) out.on = move(year + 1);
    if (!isPaper(out.topic) && out.on > day) out.on = move(year - 1);
  }
  delete out.yearSaid;
  return out;
}

// ---- What the forms check, here and on the server

/** @param {unknown} v @param {number} min @param {number} max */
const whole = (v, min, max) => {
  const n = typeof v === 'number' ? v : Number(digits(String(v ?? '')).replace(/[\s,٬.]/g, '') || NaN);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
/** @param {unknown} v */
const blank = v => v === undefined || v === null || String(v).trim() === '';
/** @param {unknown} v */
export const parseKm = v => whole(v, 0, 2000000);
/** One entry. Kilometres, cost and "again in" may be left out; what is there must be right.
 * @param {Record<string, unknown>} input @param {string} day */
export function checkEntry(input, day) {
  const { topic, label, note, on, km, cost, everyKm, everyMonths } = input,
    errors = /** @type {Record<string,string>} */ ({});
  /** @param {string} name @param {unknown} v @param {(v:unknown)=>number|null} read @param {string} code */
  const optional = (name, v, read, code) => {
    if (blank(v)) return null;
    const value = read(v);
    if (value === null) errors[name] = code;
    return value;
  };
  const value = {
    topic: isTopic(topic) ? topic : null,
    label:
      topic === 'other'
        ? String(label ?? '')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 80)
        : '',
    note: String(note ?? '')
      .trim()
      .slice(0, 500),
    on: isDay(on) && on <= day && on >= '1990-01-01' ? on : null,
    km: optional('km', km, parseKm, 'INVALID_KM'),
    cost: optional('cost', cost, v => parseDollars(String(v)), 'INVALID_COST'),
    everyKm: optional('everyKm', everyKm, v => whole(v, 500, 300000), 'INVALID_EVERY'),
    everyMonths: optional('everyMonths', everyMonths, v => whole(v, 1, 120), 'INVALID_EVERY'),
  };
  if (!value.topic) errors.topic = 'INVALID_TOPIC';
  if (value.topic === 'other' && value.label.length < 2) errors.label = 'INVALID_WHAT';
  if (!value.on) errors.on = 'INVALID_DAY';
  if (value.everyKm && value.km === null) errors.km ??= 'KM_FOR_REMINDER';
  return { value, errors };
}
/** A reminder set by hand: a paper's last day, or anything else at a day or a number of kilometres.
 * @param {Record<string, unknown>} input @param {string} day */
export function checkReminder(input, day) {
  const { topic, label, dueOn, dueKm, everyMonths, cost } = input,
    errors = /** @type {Record<string,string>} */ ({}),
    paper = isPaper(topic);
  const value = {
    topic: paper || isTopic(topic) ? topic : null,
    label:
      topic === 'other'
        ? String(label ?? '')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 80)
        : '',
    dueOn: blank(dueOn)
      ? null
      : isDay(dueOn) && dueOn > day && dueOn <= addMonths(day, 180)
        ? dueOn
        : undefined,
    dueKm: blank(dueKm) ? null : (parseKm(dueKm) ?? undefined),
    cost: blank(cost) ? null : (parseDollars(String(cost)) ?? undefined),
    everyMonths: blank(everyMonths) ? null : (whole(everyMonths, 1, 120) ?? undefined),
  };
  if (!value.topic) errors.topic = 'INVALID_TOPIC';
  if (value.topic === 'other' && value.label.length < 2) errors.label = 'INVALID_WHAT';
  if (value.dueOn === undefined) errors.dueOn = 'INVALID_FUTURE_DAY';
  if (value.dueKm === undefined) errors.dueKm = 'INVALID_KM';
  if (value.everyMonths === undefined) errors.everyMonths = 'INVALID_EVERY';
  if (value.cost === undefined) errors.cost = 'INVALID_COST';
  if (value.dueOn === null && value.dueKm === null) errors.dueOn = 'INVALID_FUTURE_DAY';
  return { value, errors };
}

/** Before the rain and before the heat, a short round of the car. Null in between.
 * @param {string} day */
export function season(day) {
  const month = Number(day.slice(5, 7));
  if (month >= 11 || month <= 2)
    return { id: 'winter', year: month <= 2 ? Number(day.slice(0, 4)) - 1 : Number(day.slice(0, 4)) };
  if (month >= 5 && month <= 8) return { id: 'summer', year: Number(day.slice(0, 4)) };
  return null;
}
/** What to look at, each with the part to buy if it fails. The words are in the locales. */
export const rounds = Object.freeze({
  winter: {
    wipers: 'wiper_blades',
    tyres: 'tyre',
    battery: 'battery',
    lights: 'bulb',
    coolant: 'coolant',
    brakes: 'brake_pads',
  },
  summer: {
    ac: 'ac_compressor',
    coolant: 'coolant',
    tyres: 'tyre',
    cabin: 'cabin_filter',
    hoses: 'coolant_hose',
    battery: 'battery',
  },
});
