// Mirrors packages/domain/src/taxonomy.mjs; apps/web/test/copy.test.mjs fails if they drift.
export const symptoms = [
  { id: 'squeal', zone: 'brakes', ar: 'بتصفّر لما إكبس بريك', en: 'It squeals when I brake' },
  { id: 'no_start', zone: 'battery', ar: 'ما عم تدوّر الصبح', en: 'It won’t start in the morning' },
  { id: 'bumps', zone: 'suspension', ar: 'بتخبّط عالمطبّات', en: 'It knocks over bumps' },
  { id: 'dim', zone: 'lights', ar: 'ضوّها ضعيف بالليل', en: 'The lights are weak at night' },
  { id: 'loud', zone: 'exhaust', ar: 'صوتها صار عالي', en: 'It got loud' },
  { id: 'service', zone: 'service', ar: 'صار وقت تغيير الزيت', en: 'It’s due an oil change' },
];
