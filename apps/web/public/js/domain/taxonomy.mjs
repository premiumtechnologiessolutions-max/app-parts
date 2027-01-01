// One vocabulary for the catalogue, search and the car map. Aliases are words drivers in Lebanon actually say.
// Sections are listed in the order drivers see them.
export const zones = Object.freeze([
  'brakes',
  'service',
  'engine',
  'cooling',
  'electrics',
  'lights',
  'suspension',
  'steering',
  'gearbox',
  'exhaust',
  'ac',
  'tyres',
  'body',
]);
export const kinds = Object.freeze({
  brake_pads: {
    zone: 'brakes',
    ar: 'كوليهات بريك',
    en: 'Brake pads',
    aliases: [
      'فرامات',
      'فحمات',
      'كوليه',
      'كوليهات',
      'كوليات',
      'فحمه',
      'بريك قدام',
      'plaquettes',
      'plaquette',
      'koulier',
      'بلاكات',
      'pads',
    ],
  },
  brake_disc: {
    zone: 'brakes',
    ar: 'ديسك بريك',
    en: 'Brake disc',
    aliases: ['ديسكات', 'ديسك', 'disque', 'disques', 'disc', 'rotor'],
  },
  brake_caliper: {
    zone: 'brakes',
    ar: 'كاليبر بريك',
    en: 'Brake caliper',
    aliases: ['كاليبر', 'كاليبرات', 'étrier', 'caliper'],
  },
  brake_shoes: {
    zone: 'brakes',
    ar: 'فرام طبلة',
    en: 'Brake shoes',
    aliases: ['صباطات', 'فرام ورا', 'صباط بريك', 'شوز', 'mâchoires', 'shoes', 'drum'],
  },
  brake_master_cylinder: {
    zone: 'brakes',
    ar: 'ماستر بريك',
    en: 'Brake master cylinder',
    aliases: ['ماستر', 'طرمبة بريك', 'maître-cylindre', 'master cylinder', 'maitre cylindre'],
  },
  abs_sensor: {
    zone: 'brakes',
    ar: 'حسّاس ABS',
    en: 'ABS sensor',
    aliases: ['حساس بريك', 'ا ب س', 'capteur ABS', 'abs', 'ABS wheel speed sensor'],
  },
  brake_fluid: {
    zone: 'brakes',
    ar: 'زيت بريك',
    en: 'Brake fluid',
    aliases: ['سائل فرامل', 'liquide de frein', 'dot 4', 'dot4', 'dot 3'],
  },
  oil_filter: {
    zone: 'service',
    ar: 'فلتر زيت',
    en: 'Oil filter',
    aliases: ['فلتر', 'فلاتر', 'فيلتر زيت', 'filtre à huile', 'filtre'],
  },
  air_filter: {
    zone: 'service',
    ar: 'فلتر هوا',
    en: 'Air filter',
    aliases: ['فلتر', 'فلاتر', 'هواء', 'فيلتر هوا', 'hawa', 'filtre à air', 'filtre'],
  },
  fuel_filter: {
    zone: 'service',
    ar: 'فلتر بنزين',
    en: 'Fuel filter',
    aliases: ['فلتر', 'فلاتر', 'فلتر مازوت', 'فيلتر بنزين', 'filtre à essence', 'filtre', 'gas filter'],
  },
  cabin_filter: {
    zone: 'service',
    ar: 'فلتر مكيّف',
    en: 'Cabin filter',
    aliases: ['فلتر', 'فلاتر', 'فلتر بولن', 'filtre habitacle', 'pollen', 'filtre', 'ac filter'],
  },
  engine_oil: {
    zone: 'service',
    ar: 'زيت موتور',
    en: 'Engine oil',
    aliases: ['زيت', 'زيوت', 'زيت محرك', 'غيار زيت', 'huile moteur', '5w30', '5w40', '10w40', 'motor oil'],
  },
  spark_plug: {
    zone: 'engine',
    ar: 'بوجي',
    en: 'Spark plug',
    aliases: ['بوجيات', 'بواجي', 'بوجيه', 'شمعات', 'bougie'],
  },
  ignition_coil: {
    zone: 'engine',
    ar: 'كويل',
    en: 'Ignition coil',
    aliases: ['بوبين', 'كويلات', 'بوبينه', 'bobine', 'coil'],
  },
  drive_belt: {
    zone: 'engine',
    ar: 'قشاط موتور',
    en: 'Drive belt',
    aliases: ['قشاط', 'قشط', 'قشاط دينامو', 'courroie', 'serpentine'],
  },
  timing_belt: {
    zone: 'engine',
    ar: 'قشاط كاتينا',
    en: 'Timing belt',
    aliases: ['كاتينا', 'قشاط', 'قشط', 'توقيت', 'courroie de distribution', 'distribution'],
  },
  timing_chain: {
    zone: 'engine',
    ar: 'جنزير كاتينا',
    en: 'Timing chain',
    aliases: ['كاتينا', 'جنزير', 'جنزير موتور', 'chaîne de distribution', 'distribution'],
  },
  belt_tensioner: {
    zone: 'engine',
    ar: 'شدّاد قشاط',
    en: 'Belt tensioner',
    aliases: ['بكرة', 'شداد', 'بكرة قشاط', 'tendeur', 'tensioner'],
  },
  valve_cover_gasket: {
    zone: 'engine',
    ar: 'كوليه غطا',
    en: 'Valve cover gasket',
    aliases: ['جوان غطا', 'جوان', 'جوانات', 'كوليه', 'joint cache culbuteur', 'gasket'],
  },
  head_gasket: {
    zone: 'engine',
    ar: 'جوان كولاس',
    en: 'Head gasket',
    aliases: ['جوان', 'جوانات', 'كولاس', 'joint de culasse', 'culasse', 'gasket'],
  },
  engine_mount: {
    zone: 'engine',
    ar: 'كرسي موتور',
    en: 'Engine mount',
    aliases: ['قاعدة موتور', 'كرسي', 'كراسي موتور', 'قاعده', 'support moteur', 'mount'],
  },
  oxygen_sensor: {
    zone: 'engine',
    ar: 'حسّاس أوكسجين',
    en: 'Oxygen sensor',
    aliases: ['لامبدا', 'حساس اوكسيجين', 'لمبدا', 'sonde lambda', 'lambda', 'o2'],
  },
  crankshaft_sensor: {
    zone: 'engine',
    ar: 'حسّاس كرنك',
    en: 'Crankshaft sensor',
    aliases: ['حساس', 'كرنك', 'capteur PMH', 'crank', 'pmh'],
  },
  air_flow_sensor: {
    zone: 'engine',
    ar: 'مقياس هوا',
    en: 'Air flow sensor',
    aliases: ['حساس هوا', 'hawa', 'débitmètre', 'maf', 'debitmetre', 'Mass air flow sensor'],
  },
  fuel_pump: {
    zone: 'engine',
    ar: 'طرمبة بنزين',
    en: 'Fuel pump',
    aliases: ['طرمبه', 'طلمبة بنزين', 'مضخة بنزين', 'pompe à essence', 'pompe'],
  },
  fuel_injector: {
    zone: 'engine',
    ar: 'بخّاخ',
    en: 'Fuel injector',
    aliases: ['بخاخات', 'انجكتور', 'injecteur', 'injection'],
  },
  radiator: {
    zone: 'cooling',
    ar: 'ردياتير',
    en: 'Radiator',
    aliases: ['رادياتور', 'رادياتير', 'رديتر', 'radiateur'],
  },
  water_pump: {
    zone: 'cooling',
    ar: 'طرمبة مي',
    en: 'Water pump',
    aliases: ['طرمبه', 'طلمبة مي', 'مضخة مي', 'may', 'pompe à eau', 'pompe'],
  },
  thermostat: { zone: 'cooling', ar: 'ترموستات', en: 'Thermostat', aliases: ['بلف حرارة', 'بلف', 'حراره'] },
  radiator_fan: {
    zone: 'cooling',
    ar: 'مروحة ردياتير',
    en: 'Radiator fan',
    aliases: ['مروحه', 'فان', 'مروحة موتور', 'ventilateur', 'fan'],
  },
  coolant_hose: {
    zone: 'cooling',
    ar: 'خرطوم مي',
    en: 'Coolant hose',
    aliases: ['نربيش', 'خرطوم', 'خراطيم', 'نربيج', 'may', 'durite', 'tuyau', 'hose'],
  },
  coolant: {
    zone: 'cooling',
    ar: 'مي ردياتير',
    en: 'Coolant',
    aliases: ['أنتيجيل', 'مي حمرا', 'مي خضرا', 'may', 'antigel', 'antifreeze'],
  },
  battery: { zone: 'electrics', ar: 'بطارية', en: 'Battery', aliases: ['بطاريات', 'batterie', '12v'] },
  alternator: {
    zone: 'electrics',
    ar: 'دينامو',
    en: 'Alternator',
    aliases: ['دينمو', 'دينامو شحن', 'alternateur'],
  },
  starter: {
    zone: 'electrics',
    ar: 'مارش',
    en: 'Starter motor',
    aliases: ['سلف', 'مرش', 'ديماروز', 'démarreur', 'demarreur'],
  },
  fuse: { zone: 'electrics', ar: 'فيوز', en: 'Fuse', aliases: ['فيوزات', 'فاصمه', 'فيوزيبل', 'fusible'] },
  window_motor: {
    zone: 'electrics',
    ar: 'موتور قزاز',
    en: 'Window motor',
    aliases: ['قزاز كهربا', 'ماكينة قزاز', 'شباك', 'lève-vitre', 'leve vitre', 'window regulator'],
  },
  headlamp: {
    zone: 'lights',
    ar: 'ضو أمامي',
    en: 'Headlamp',
    aliases: ['فنار', 'ضو قدام', 'ضواو', 'فنارات', 'phare', 'headlight', 'front light'],
  },
  tail_lamp: {
    zone: 'lights',
    ar: 'ضو خلفي',
    en: 'Tail lamp',
    aliases: ['ضو ورا', 'ستوب', 'feu arrière', 'stop', 'tail light', 'rear light'],
  },
  fog_lamp: {
    zone: 'lights',
    ar: 'ضو ضباب',
    en: 'Fog lamp',
    aliases: ['ضباب', 'شبورة', 'antibrouillard', 'fog light', 'anti brouillard'],
  },
  bulb: {
    zone: 'lights',
    ar: 'لمبة',
    en: 'Bulb',
    aliases: ['لمبات', 'lamba', 'ampoule', 'h4', 'h7', 'led', 'xenon'],
  },
  shock_absorber: {
    zone: 'suspension',
    ar: 'أمورتيسور',
    en: 'Shock absorber',
    aliases: ['مساعد', 'امورتيسورات', 'amortisseur', 'shock', 'strut'],
  },
  coil_spring: {
    zone: 'suspension',
    ar: 'زنبرك',
    en: 'Coil spring',
    aliases: ['راصور', 'زنبركات', 'ريسور', 'سوست', 'ressort', 'spring'],
  },
  control_arm: {
    zone: 'suspension',
    ar: 'مقصّ',
    en: 'Control arm',
    aliases: ['مقصات', 'bras de suspension', 'triangle', 'wishbone'],
  },
  ball_joint: {
    zone: 'suspension',
    ar: 'طابة مقصّ',
    en: 'Ball joint',
    aliases: ['روتيل', 'طابه', 'طابات', 'rotule'],
  },
  control_arm_bushing: {
    zone: 'suspension',
    ar: 'جلدة مقصّ',
    en: 'Control arm bushing',
    aliases: ['جلده', 'جلد مقص', 'سيلانبلوك', 'silentbloc', 'silent bloc', 'bush'],
  },
  stabilizer_link: {
    zone: 'suspension',
    ar: 'عمود توازن',
    en: 'Stabiliser link',
    aliases: [
      'بيات',
      'بيات توازن',
      'ستابيليزاتور',
      'biellette',
      'barre stabilisatrice',
      'sway bar link',
      'Stabilizer link',
    ],
  },
  wheel_bearing: {
    zone: 'suspension',
    ar: 'رولمان دولاب',
    en: 'Wheel bearing',
    aliases: ['رولمان', 'رولمانات', 'بيليه', 'roulement', 'bearing'],
  },
  tie_rod_end: {
    zone: 'steering',
    ar: 'راس بيال',
    en: 'Tie rod end',
    aliases: ['بيال', 'راس بيل', 'بيالات', 'rotule de direction', 'rotule'],
  },
  steering_rack: {
    zone: 'steering',
    ar: 'علبة ستيرنغ',
    en: 'Steering rack',
    aliases: ['علبه', 'كريمايير', 'دركسيون', 'crémaillère', 'cremaillere', 'rack'],
  },
  steering_pump: {
    zone: 'steering',
    ar: 'طرمبة ستيرنغ',
    en: 'Power steering pump',
    aliases: ['طرمبه', 'طلمبة ستيرنغ', 'هيدروليك', 'دركسيون', 'pompe de direction', 'pompe'],
  },
  clutch_kit: {
    zone: 'gearbox',
    ar: 'دبرياج',
    en: 'Clutch kit',
    aliases: ['كلتش', 'كلاتش', 'ديسك دبرياج', 'embrayage', 'clutch'],
  },
  gearbox_oil: {
    zone: 'gearbox',
    ar: 'زيت علبة سرعة',
    en: 'Gearbox oil',
    aliases: ['زيت فيتاس', 'زيت جير', 'زيت', 'huile de boîte', 'atf', 'cvt', 'Transmission fluid'],
  },
  cv_axle: {
    zone: 'gearbox',
    ar: 'كاردان',
    en: 'Drive shaft',
    aliases: ['عكس', 'عكوسه', 'أكس', 'أكسات', 'كاردانات', 'cardan', 'driveshaft', 'CV axle'],
  },
  cv_boot: {
    zone: 'gearbox',
    ar: 'جلدة كاردان',
    en: 'Drive shaft boot',
    aliases: ['جلده', 'سوفليه', 'جلد كاردان', 'soufflet', 'soufflet cardan', 'CV boot'],
  },
  muffler: {
    zone: 'exhaust',
    ar: 'إشكمان',
    en: 'Exhaust muffler',
    aliases: ['أشبمان', 'عادم', 'silencieux', 'echappement', 'silencer', 'exhaust', 'Muffler'],
  },
  catalytic_converter: {
    zone: 'exhaust',
    ar: 'كاتاليزور',
    en: 'Catalytic converter',
    aliases: ['دبّة تلوّث', 'كاتاليزاتور', 'دبه', 'دبة كتاليزور', 'catalyseur', 'catalyst', 'cat'],
  },
  ac_compressor: {
    zone: 'ac',
    ar: 'كومبرسور مكيّف',
    en: 'A/C compressor',
    aliases: ['كومبريسور', 'كومبرسور', 'كباس مكيف', 'compresseur', 'ac'],
  },
  ac_condenser: {
    zone: 'ac',
    ar: 'ردياتير مكيّف',
    en: 'A/C condenser',
    aliases: ['كوندنسر', 'كوندنسور', 'condenseur', 'ac'],
  },
  blower_motor: {
    zone: 'ac',
    ar: 'موتور دفش هوا',
    en: 'Blower motor',
    aliases: ['مروحة مكيف', 'بلاور', 'دفاش', 'شوفاج', 'souffleur', 'fan'],
  },
  tyre: {
    zone: 'tyres',
    ar: 'دولاب',
    en: 'Tyre',
    aliases: ['كاوتشوك', 'دواليب', 'اطار', 'اطارات', 'كوشوك', 'pneu', 'tire', 'tyres', 'tires'],
  },
  wheel_rim: {
    zone: 'tyres',
    ar: 'جنط',
    en: 'Wheel rim',
    aliases: ['جنوط', 'جنط الومنيوم', 'jante', 'rim', 'rims', 'alloy'],
  },
  side_mirror: {
    zone: 'body',
    ar: 'مراية',
    en: 'Side mirror',
    aliases: ['مرايات', 'rétroviseur', 'retro', 'mirror'],
  },
  bumper: {
    zone: 'body',
    ar: 'طمبون',
    en: 'Bumper',
    aliases: ['باراشوك', 'طمبونات', 'بامبر', 'صدام', 'pare-chocs', 'pare choc'],
  },
  fender: { zone: 'body', ar: 'رفراف', en: 'Fender', aliases: ['جناح', 'رفارف', 'aile', 'wing'] },
  bonnet: { zone: 'body', ar: 'كبّوت', en: 'Bonnet', aliases: ['غطا موتور', 'هود', 'capot', 'hood'] },
  windscreen: {
    zone: 'body',
    ar: 'قزاز أمامي',
    en: 'Windscreen',
    aliases: ['قزاز', 'قزاز قدام', 'بربريز', 'pare-brise', 'pare brise', 'parebrise', 'windshield'],
  },
  wiper_blades: {
    zone: 'body',
    ar: 'مسّاحات',
    en: 'Wiper blades',
    aliases: ['مساحه', 'فراشات', 'essuie-glaces', 'essuie glace', 'wipers'],
  },
});
// A word for a whole section lists everything in it.
const sectionWords = {
  brakes: [
    'بريك',
    'بريكات',
    'فرام',
    'فرامات',
    'فرامل',
    'فران',
    'فرانات',
    'brakes',
    'brake',
    'frein',
    'freins',
  ],
  service: ['سرفيس', 'صيانة', 'service', 'vidange'],
  engine: ['موتور', 'محرك', 'motor', 'moteur', 'engine'],
  cooling: ['تبريد', 'cooling', 'refroidissement'],
  electrics: ['كهربا', 'كهرباء', 'electric', 'electrics', 'electrical', 'electricite'],
  lights: ['ضو', 'أضوية', 'ضواو', 'لايت', 'daw', 'lights', 'lamp'],
  suspension: ['تعليق', 'دوزان', 'suspension'],
  steering: ['ستيرنغ', 'دركسيون', 'مقود', 'steering', 'direction'],
  gearbox: ['علبة سرعة', 'فيتاس', 'جير', 'gearbox', 'transmission', 'boite'],
  exhaust: ['exhaust'],
  ac: [
    'مكيّف',
    'مكيف',
    'تكييف',
    'تبريد السيارة',
    'ac',
    'a/c',
    'clim',
    'clima',
    'climatisation',
    'air conditioning',
  ],
  tyres: ['wheels'],
  body: ['هيكل', 'بودي', 'حدادة', 'body', 'carrosserie'],
};
// These shortcuts open a next step rather than assuming that a part has failed.
export const symptoms = Object.freeze([
  { id: 'squeal', zone: 'brakes', ar: 'بتصفّر لما إكبس بريك', en: 'It squeals when I brake' },
  { id: 'no_start', zone: 'electrics', ar: 'ما عم تدوّر الصبح', en: 'It won’t start in the morning' },
  { id: 'hot', zone: 'cooling', ar: 'الحرارة عم تطلع', en: 'It’s running hot' },
  { id: 'bumps', zone: 'suspension', ar: 'بتخبّط عالمطبّات', en: 'It knocks over bumps' },
  { id: 'no_cold', zone: 'ac', ar: 'المكيّف ما عم يبرّد', en: 'The air conditioning isn’t cold' },
  { id: 'heavy', zone: 'steering', ar: 'الستيرنغ تقيل أو فيه لعب', en: 'The steering is heavy or loose' },
  { id: 'dim', zone: 'lights', ar: 'ضوّها ضعيف بالليل', en: 'The lights are weak at night' },
  { id: 'loud', zone: 'exhaust', ar: 'صوتها صار عالي', en: 'It got loud' },
  { id: 'service', zone: 'service', ar: 'صار وقت تغيير الزيت', en: 'It’s due an oil change' },
]);
/** @param {string} text */
export function normalizeTerm(text) {
  return text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\p{Script=Latin}/gu, c => c.normalize('NFD').replace(/\p{M}/gu, ''))
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}
// Recognise reported problems before fuzzy matching. These are routing rules only.
// No observed symptom establishes which component (if any) a driver should buy.
/** @type {Record<string,string>} */
const shortcutRoutes = {
  squeal: 'critical',
  no_start: 'no-start',
  hot: 'critical',
  bumps: 'inspection',
  no_cold: 'inspection',
  heavy: 'critical',
  dim: 'inspection',
  loud: 'inspection',
  service: 'oil-change',
};
/** @param {string} text */
const phrases = text =>
  normalizeTerm(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const shortcuts = new Map(symptoms.flatMap(s => [s.ar, s.en].map(x => [phrases(x), shortcutRoutes[s.id]])));
/** @param {string} input */
export function searchIntent(input) {
  const q = phrases(input);
  if (shortcuts.has(q)) return shortcuts.get(q);
  const fuel = /بنزين|مازوت|وقود|\b(?:gas|gasoline|fuel|diesel|petrol|essence|benzine?)\b/u.test(q);
  if (
    /دخان|دخنه|حريق|عم تحترق|ولعانه|\b(?:smoke|smoking|fire|flames?|fumee|incendie|dokhan|dekhan)\b/u.test(
      q,
    ) ||
    (fuel && /ريح[هت]|تسرب|تسريب|ينقط|يسرب|smell|leak|odeur|fuite|ri7a/u.test(q))
  )
    return 'hazard';
  if (/حراره .*(?:تطلع|عاليه|ارتفع|طالعه)|عم تسخن|عم تغلي|سخنت|overheat|running hot|surchauff/u.test(q))
    return 'critical';
  if (/عم ترج(?: |$)|عم تهز|رجه|\b(?:shakes?|shaking|vibrat\w*|tremble\w*|terej|trej)\b/u.test(q))
    return 'critical';
  const control =
    /(?:فرام|فرامل|بريك|ستيرنغ|دركسيون|مقود|\b(?:brak\w*|steering|frein\w*|direction|frem|fren|brek)\b)/u.test(
      q,
    );
  const sound =
    /(?:صوت|صفير|تصفر|بتخبط|طقطقه|صرير|\b(?:noise\w*|squeal\w*|squeak\w*|grind\w*|sound\w*|bruit\w*|sot|sawt)\b)/u.test(
      q,
    );
  if (
    control &&
    (sound ||
      /(?:تقيل|ضعيف|ما عم|ما في|ما ب|عطل|خرب|فلت|لعب|مش عم|بكبس|fail|no |not |don t|doesn t|lost|stiff|hard|heavy|loose|weak|soft|broken|ne .*pas|panne|ma 3am)/u.test(
        q,
      ))
  )
    return 'critical';
  if (
    /ضو التابلو|ضويت|ضوا عالتابلو|لمبه .*(?:تابلو|ضوت|ضويت|ولعت|زيت|بطاريه|حراره|بريك)|voyant|warning light|dashboard light|check engine/u.test(
      q,
    )
  )
    return 'warning';
  if (
    /(?:ما (?:عم )?(?:ب?تدور|بتشتغل|تشتغل)|ma (?:3am )?t[ei]?d(?:ou|o|u)r|(?:won t|wont|doesn t|doesnt|not|no) start|demarre pas)/u.test(
      q,
    )
  )
    return 'no-start';
  if (
    sound ||
    /(?:ما عم يبرد|ما عم تبرد|no cooling|isn t cold|stopped cooling|not cooling|ne refroidit pas)/u.test(q)
  )
    return 'inspection';
  if (
    /(?:غير (?:ال)?زيت|تغيير (?:ال)?زيت|غيار (?:ال)?زيت|oil change|change (?:the |my )?oil|vidange)/u.test(
      q,
    ) &&
    !/(?:فرام|بريك|فيتاس|جير|علبه|gear|transmission|boite|brake|frein|فلتر|filtr|filter)/u.test(q)
  )
    return 'oil-change';
  return null;
}

/** Search hints for descriptions only. Both sides mentioned means no unilateral filter.
 * @param {string} input */
export function searchSide(input) {
  const words = phrases(input).split(' ');
  const left = words.some(w =>
    /^(?:left|lh|gauche|chmel|shmel|shemel|chamal|(?:عال|ال)?(?:شمال|يسار))$/.test(w),
  );
  const right = words.some(w => /^(?:right|rh|droite?|yamin|yaminne|yameen|ymin|(?:عال|ال)?يمين)$/.test(w));
  return left === right ? '' : left ? 'left' : 'right';
}
// The first two words of each row are the kind's own names.
/** @type {[keyof typeof kinds,string[]][]} */
const index = Object.entries(kinds).map(([kind, k]) => [
  /** @type {keyof typeof kinds} */ (kind),
  [k.ar, k.en, ...k.aliases].map(normalizeTerm),
]);
/** @type {[string,string[]][]} */
const sections = Object.entries(sectionWords).map(([zone, words]) => [zone, words.map(normalizeTerm)]);
/** @param {string} zone */
export function kindsInZone(zone) {
  return index.filter(([k]) => kinds[k].zone === zone).map(([k]) => k);
}
/** @param {string} word @param {string} name */
const typed = (word, name) => name === word || (word.length >= 3 && name.startsWith(word));
/** @param {string[]} words @param {string} term */
const says = (words, term) => words.some(w => w.split(' ').some(x => typed(term, x)));

// Cars, makers and small talk that sound like a part. A test reads every name in the car list.
const notParts = new Set(
  [
    'accent أكسنت الميرا and آند baleno bmw byd caliber cla cls clio كليو colt كولت corsa كورسا cross كروس',
    'fiat فيات gla galant غالانت hiace إمبالا كوليوس mkx opel patriot باتريوت بيجو pilot polo بولو ram رام راش',
    'فور sienna سيينا سيل سبارك تيريوس tipo تيبو توروس tundra تندرا volvo فولفو يونغ',
    'bosch depo fag gates hella trw wix كوري',
    'بدي بدنا بدو badde baddi bade bede عندك عندكم',
  ].flatMap(names => normalizeTerm(names).split(' ')),
);
const notPartNames = new Set(['إكس تريل'].map(normalizeTerm));

// How a word sounds, in one alphabet for all three languages, so that "fren", "frein" and "فران" can be compared.
// 3 is ع, S is ش and x is خ. The digits are the ones people chat with: 2atta3, 7assas, 6abloun.
const letters = Object.fromEntries(
  Object.entries({
    a: 'اaà',
    i: 'يiy',
    u: 'وuw',
    e: 'eéèê',
    o: 'oô',
    b: 'بپbp',
    t: 'تطثt6',
    d: 'دضd',
    j: 'جj',
    h: 'حهh7',
    x: 'خ5',
    r: 'رr',
    z: 'زذظz',
    s: 'سصsç9',
    S: 'شچ',
    3: 'ع3',
    g: 'غگg8',
    f: 'فڤfv',
    q: 'قq2',
    k: 'كkc',
    l: 'لl',
    m: 'مm',
    n: 'نn',
    W: 'W',
  }).flatMap(([sound, written]) => [...written].map(c => [c, sound])),
);
/** @param {string} word */
const sound = word =>
  word
    .replace(/^[wو](?=.)/, 'W') // wheel is not hello
    .replace(/sch|sh|ch/g, 'ش')
    .replace(/kh/g, 'خ')
    .replace(/gh/g, 'غ')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/ou|oo/g, 'u')
    .replace(/c(?=[eiyéèê])/g, 's')
    .replace(/g(?=[eiyéèê])/g, 'j')
    .replace(/x/g, 'ks')
    .replace(/./gu, c => letters[c] ?? '')
    .replace(/(.)\1+/g, '$1')
    .replace(/(..)h$/, '$1');
const vowels = 'aiueo';
const near = new Set(['kq', 'gj', 'gk', 'gq', 'gx', 'sS', 'Sj', 'hx', 'mn', 'dt', 'bf', 'sz', 'dz']);
for (const pair of [...near]) near.add(pair[1] + pair[0]);
// ق is a catch in the throat in Lebanon, so people leave it out or write a vowel: 2shat, eshat, قشاط.
/** @param {string} c */
const drop = c => (vowels.includes(c) ? 0.25 : c === 'q' ? 0.3 : '3h'.includes(c) ? 0.5 : 1);
/** @param {string} a @param {string} b */
const swap = (a, b) => {
  if (a === b) return 0;
  const vowel = Number(vowels.includes(a)) + Number(vowels.includes(b));
  if (vowel === 2) return 0.2;
  if (vowel === 1 && (a === 'q' || b === 'q')) return 0.3;
  return near.has(a + b) ? 0.5 : 1;
};
/** Edit distance over sounds. A vowel costs little: Arabic leaves most of them out and everyone spells them apart.
 * @param {string} a @param {string} b */
function distance(a, b) {
  const rows = [[0]];
  for (let j = 1; j <= b.length; j++) rows[0][j] = rows[0][j - 1] + drop(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [rows[i - 1][0] + drop(a[i - 1])];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + drop(a[i - 1]),
        rows[i][j - 1] + drop(b[j - 1]),
        rows[i - 1][j - 1] + swap(a[i - 1], b[j - 1]),
      );
      // Two sounds in the wrong order: filtre, filter.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 0.5);
    }
  }
  return rows[a.length][b.length];
}
/** @param {string} s */
const consonants = s => s.replace(/[aiueo]/g, '');
/** Words with how they sound, for `heard` to look through.
 * @param {string[]} words */
export function vocabulary(words) {
  return [...new Set(words)]
    .map(word => ({ word, sound: sound(word.replaceAll(' ', '')) }))
    .map(w => ({ ...w, bones: consonants(w.sound) }))
    .filter(w => w.bones.length >= 2);
}
/** What a misspelling may be read as: our own names word by word, and every whole name as people run it together. */
const spoken = vocabulary([
  ...sections.flatMap(([, words]) => words),
  ...index.flatMap(([, [ar, en, ...aliases]]) => [...ar.split(' '), ...en.split(' '), ar, en, ...aliases]),
]);
/** The word we know that sounds most like this one, or null. The shorter a word, the closer it must be.
 * @param {string} term */
export function heard(term, among = spoken) {
  // Different digits side by side are a part number. In chat a digit is a letter, alone or doubled: ba55a5.
  if (term.length < 3 || term.length > 24 || /[^\p{L}\d]|(\d)(?!\1)\d/u.test(term)) return null;
  let best = null,
    least = Infinity;
  // Once as typed and once without a Latin plural.
  for (const said of new Set([sound(term), sound(term.replace(/([a-z]{3})s$/, '$1'))])) {
    const bones = consonants(said);
    if (bones.length < 2) continue;
    const limit = bones.length === 2 ? 0.5 : bones.length === 3 ? 0.6 : 1;
    for (const w of among) {
      if (Math.abs(w.bones.length - bones.length) > 1) continue;
      const [a, b] = [bones[0], w.bones[0]];
      if (a !== b && !near.has(a + b) && !'q3h'.includes(a) && !'q3h'.includes(b)) continue;
      const d = distance(said, w.sound);
      if (d <= limit && d < least) [best, least] = [w.word, d];
    }
  }
  return best;
}
/**
 * The kinds a search means. A full name wins ("ردياتير" is the radiator, not its fan), then a word for a
 * whole section ("بريك"), then whichever kinds share the most words with what was typed. A word nobody listed is
 * read as the one it sounds like, and counts for less than a word that was typed as we know it.

 * @param {string} query */
export function matchKinds(query) {
  if (searchIntent(query)) return [];
  // The generic French suffix otherwise outscores the actual part noun.
  const asked = normalizeTerm(query).replace(/\b(plaquettes?|disques?)\s+de\s+freins?\b/g, '$1');
  if (notPartNames.has(asked)) return [];
  const terms = asked
    .split(/\s+/)
    .slice(0, 8)
    .flatMap(typedWord => {
      const word = typedWord.length > 4 ? typedWord.replace(/^ال/, '') : typedWord;
      if (word.length < 2 || notParts.has(typedWord)) return [];
      if ([...sections, ...index].some(([, words]) => says(words, word))) return { word, worth: 1 };
      return (heard(word)?.split(' ') ?? []).map(near => ({ word: near, worth: 0.75 }));
    });
  const whole = terms.map(t => t.word).join(' ');
  if (!whole) return [];
  const section = sections.find(([, words]) => words.includes(whole));
  if (section) return kindsInZone(section[0]);
  const named = index.filter(([, words]) => words.slice(0, 2).includes(whole)).map(([kind]) => kind);
  if (named.length) return named;
  const ofSection = Object.fromEntries(sections);
  /** @type {[keyof typeof kinds,number][]} */
  const scored = index.map(([kind, words]) => [
    kind,
    terms.reduce(
      (sum, { word, worth }) =>
        sum + worth * (says(words, word) ? 1 : ofSection[kinds[kind].zone].includes(word) ? 0.5 : 0),
      0,
    ),
  ]);
  const best = Math.max(0, ...scored.map(s => s[1]));
  return best ? scored.filter(s => s[1] === best).map(s => s[0]) : [];
}
const written = [
  ...new Set([...sections, ...index].flatMap(([, words]) => words.flatMap(w => [...w.split(' '), w]))),
];
/**
 * Words we know that the letters so far could become. Those that are written the same come first, and then only a
 * word that sounds exactly the same may join them: "bat" is battery and بطارية, and not boot.

 * @param {string} start */
function finish(start) {
  if (start.length < 2 || notParts.has(start) || /(\d)(?!\1)\d|[^\p{L}\d]/u.test(start)) return [];
  const same = written.filter(w => w.startsWith(start)).sort((a, b) => a.length - b.length),
    said = sound(start),
    bones = consonants(said);
  /** @param {{sound:string}} w */
  const far = w => Math.min(...[-1, 0, 1].map(n => distance(said, w.sound.slice(0, said.length + n))));
  const alike =
    start.length > 2 && said.length > 1 && bones
      ? spoken
          .filter(w => w.bones.startsWith(bones))
          .map(w => ({ word: w.word, far: far(w) }))
          .sort((a, b) => a.far - b.far || a.word.length - b.word.length)
      : [];
  const limit = same.length ? 0 : Math.min(bones.length > 1 ? 0.6 : 0.25, (alike[0]?.far ?? 0) + 0.15);
  return [...new Set([...same, ...alike.filter(w => w.far <= limit).map(w => w.word)])].slice(0, 8);
}
/**
 * What to offer while someone is still typing: {zone} for a word that means a whole section, or a {kind} of part.
 * A word that has only begun is finished first, "batar" as بطارية, and read as a misspelling only if none fits.

 * @param {string} query */
export function suggest(query, most = 6) {
  if (searchIntent(query)) return [];
  // A completed position is a filter, not the beginning of another part name.
  if (searchSide(query)) {
    const matches = matchKinds(query);
    if (matches.length === 1) return [{ kind: matches[0] }].slice(0, most);
  }
  const words = normalizeTerm(query).slice(0, 80).split(/\s+/),
    last = words.pop() ?? '',
    start = last.length > 4 ? last.replace(/^ال/, '') : last,
    found = finish(start).map(w => matchKinds([...words, w].join(' ')));
  /** @type {Map<string,{zone:string}|{kind:keyof typeof kinds}>} */
  const out = new Map();
  /** @type {(keyof typeof kinds)[]} */
  const later = [];
  for (const list of found.length ? found : [matchKinds(query)]) {
    const zone = list.length > 1 && zones.find(z => list.join() === kindsInZone(z).join());
    if (zone) {
      out.set(zone, { zone });
      later.push(...list);
    } else for (const kind of list) out.set('kind:' + kind, { kind });
  }
  for (const kind of later) if (!out.has('kind:' + kind)) out.set('kind:' + kind, { kind });
  // Words already finished decide what the last one may mean: "disk br" is a brake disc.
  const before = words.length ? matchKinds(words.join(' ')) : [],
    both = [...out.values()].filter(x => 'kind' in x && before.includes(x.kind));
  return (both.length ? both : [...out.values()]).slice(0, most);
}
