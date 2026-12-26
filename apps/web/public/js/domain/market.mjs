// A rollout list, never a country switch on a live Lebanese session.
export const markets = [
  ['LB', '961', 'لبنان', 'Lebanon'],
  ['JO', '962', 'الأردن', 'Jordan'],
  ['SY', '963', 'سوريا', 'Syria'],
  ['IQ', '964', 'العراق', 'Iraq'],
  ['KW', '965', 'الكويت', 'Kuwait'],
  ['SA', '966', 'السعودية', 'Saudi Arabia'],
].map(([code, prefix, ar, en]) => ({
  code,
  prefix,
  ar,
  en,
  brand: prefix + ' Auto Parts',
  active: code === 'LB',
}));
export const market = {
  ...markets[0],
  currency: 'USD',
  zone: 'Asia/Beirut',
  emergency: { redCross: 140, civil: 125, police: 112, fire: 175 },
  insurers: ['adir', 'cumberland', 'fidelity', 'libano', 'medgulf'],
};
