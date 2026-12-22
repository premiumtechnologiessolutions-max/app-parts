// One vocabulary for the catalogue, search and the car map. Aliases are words drivers in Lebanon actually say.
export const zones = Object.freeze([
  'engine',
  'service',
  'battery',
  'lights',
  'brakes',
  'tyres',
  'suspension',
  'exhaust',
]);
export const kinds = Object.freeze({
  brake_pads: {
    zone: 'brakes',
    ar: 'كوليهات بريك',
    en: 'Brake pads',
    aliases: [
      'بريك',
      'بريكات',
      'فرام',
      'فرامات',
      'فرامل',
      'كوليه',
      'كوليهات',
      'كوليات',
      'فحمات',
      'plaquette',
      'brakes',
    ],
  },
  brake_disc: {
    zone: 'brakes',
    ar: 'ديسك بريك',
    en: 'Brake disc',
    aliases: ['بريك', 'بريكات', 'فرام', 'فرامات', 'فرامل', 'ديسك', 'ديسكات', 'disque', 'rotor', 'brakes'],
  },
  battery: { zone: 'battery', ar: 'بطارية', en: 'Battery', aliases: ['بطاريه', 'batterie', '12v'] },
  oil_filter: {
    zone: 'service',
    ar: 'فلتر زيت',
    en: 'Oil filter',
    aliases: ['فلتر', 'فلاتر', 'زيت', 'filtre', 'service'],
  },
  air_filter: {
    zone: 'service',
    ar: 'فلتر هوا',
    en: 'Air filter',
    aliases: ['فلتر', 'فلاتر', 'هواء', 'filtre', 'service'],
  },
  spark_plug: {
    zone: 'engine',
    ar: 'بوجي',
    en: 'Spark plug',
    aliases: ['بوجيات', 'بواجي', 'بوجيه', 'شمعات', 'bougie', 'موتور', 'motor'],
  },
  drive_belt: {
    zone: 'engine',
    ar: 'قشاط موتور',
    en: 'Drive belt',
    aliases: ['قشاط', 'قشط', 'courroie', 'موتور', 'motor'],
  },
  headlamp: {
    zone: 'lights',
    ar: 'ضو أمامي',
    en: 'Headlamp',
    aliases: ['ضو', 'ضواو', 'فنار', 'لمبه', 'phare', 'headlight'],
  },
  shock_absorber: {
    zone: 'suspension',
    ar: 'أمورتيسور',
    en: 'Shock absorber',
    aliases: ['امورتيسور', 'امورتيسورات', 'تعليق', 'دوزان', 'مساعد', 'amortisseur'],
  },
  tyre: {
    zone: 'tyres',
    ar: 'دولاب',
    en: 'Tyre',
    aliases: ['دواليب', 'اطار', 'كاوتشوك', 'pneu', 'tire', 'wheel'],
  },
  muffler: {
    zone: 'exhaust',
    ar: 'إشكمان',
    en: 'Exhaust muffler',
    aliases: ['اشكمان', 'اشبمان', 'عادم', 'echappement', 'silencer'],
  },
});
// Shortcuts into the catalogue, never a diagnosis.
export const symptoms = Object.freeze([
  { id: 'squeal', zone: 'brakes', ar: 'بتصفّر لما إكبس بريك', en: 'It squeals when I brake' },
  { id: 'no_start', zone: 'battery', ar: 'ما عم تدوّر الصبح', en: 'It won’t start in the morning' },
  { id: 'bumps', zone: 'suspension', ar: 'بتخبّط عالمطبّات', en: 'It knocks over bumps' },
  { id: 'dim', zone: 'lights', ar: 'ضوّها ضعيف بالليل', en: 'The lights are weak at night' },
  { id: 'loud', zone: 'exhaust', ar: 'صوتها صار عالي', en: 'It got loud' },
  { id: 'service', zone: 'service', ar: 'صار وقت تغيير الزيت', en: 'It’s due an oil change' },
]);
export function normalizeTerm(text) {
  return text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}
const index = Object.entries(kinds).map(([kind, k]) => [kind, [k.ar, k.en, ...k.aliases].map(normalizeTerm)]);
export function kindsInZone(zone) {
  return Object.keys(kinds).filter(k => kinds[k].zone === zone);
}
// Best-matching kinds win, so "brake disc" lists discs, while "بريك" lists every brake part.
export function matchKinds(query) {
  const terms = normalizeTerm(query)
    .split(/\s+/)
    .map(t => (t.length > 4 ? t.replace(/^ال/, '') : t))
    .filter(t => t.length >= 2);
  const scored = index.map(([kind, words]) => [
    kind,
    terms.filter(t => words.some(w => w.split(' ').some(x => x === t || (t.length >= 3 && x.startsWith(t)))))
      .length,
  ]);
  const best = Math.max(0, ...scored.map(s => s[1]));
  return best ? scored.filter(s => s[1] === best).map(s => s[0]) : [];
}
