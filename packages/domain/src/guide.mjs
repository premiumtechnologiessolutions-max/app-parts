import { kinds } from './taxonomy.mjs';

// What each part does, when to have it checked, and what must match before ordering: general knowledge about
// the part, never a diagnosis of one car. `reviewedBy` stays null until a mechanic has read the entries, and
// while it is null every screen says so.
export const guideSource = Object.freeze({
  writtenBy: '961 Auto Parts',
  writtenOn: '2026-12-21',
  reviewedBy: null,
});
/** @type {Record<keyof typeof kinds, [[string,string],[string,string],[string,string]]>} */
const entries = {
  brake_pads: [
    ['بتكبس عالديسك لتوقّف السيارة', 'Press on the disc to stop the car'],
    ['صفير أو حكّ وقت البريك، أو صارت رقيقة', 'Squealing or scraping when you brake, or worn thin'],
    ['أمامي أو خلفي، وشكل الكاليبر', 'Front or rear, and the shape of the caliper'],
  ],
  brake_disc: [
    ['بيدور مع الدولاب والكوليهات بتكبس عليه', 'Turns with the wheel while the pads press on it'],
    [
      'رجّة بالستيرنغ وقت البريك، أو حفر عالديسك',
      'The steering wheel shakes when you brake, or the disc is grooved',
    ],
    ['القطر والسماكة وعدد البراغي', 'Diameter, thickness and number of bolts'],
  ],
  brake_caliper: [
    ['بيضغط الكوليهات عالديسك', 'Squeezes the pads onto the disc'],
    ['السيارة بتشدّ لجهة، أو تسريب زيت بريك', 'The car pulls to one side, or brake fluid is leaking'],
    ['الجهة والمحور', 'Side and axle'],
  ],
  brake_shoes: [
    ['بتفتح جوّا الطبلة لتوقّف الدولاب الخلفي', 'Open inside the drum to stop the rear wheel'],
    ['البريك ضعيف أو الهاندبريك مش ماسك', 'Weak brakes, or a handbrake that does not hold'],
    ['قطر الطبلة وعرضها', 'Drum diameter and width'],
  ],
  brake_master_cylinder: [
    ['بيحوّل كبسة الدعسة لضغط زيت', 'Turns the push on the pedal into fluid pressure'],
    ['الدعسة بتنزل لتحت أو طرية', 'The pedal sinks or feels soft'],
    ['نظام البريك وحجم المكبس', 'Brake system and piston size'],
  ],
  abs_sensor: [
    ['بيقيس سرعة الدولاب', 'Reads how fast the wheel is turning'],
    ['لمبة ABS ضاوية', 'The ABS light is on'],
    ['الدولاب والفيش', 'Which wheel, and the plug'],
  ],
  brake_fluid: [
    ['بينقل الضغط من الدعسة للدواليب', 'Carries the pressure from the pedal to the wheels'],
    ['حسب كتيّب السيارة، أو إذا نقص', 'As the car’s handbook says, or when it is low'],
    ['النوع المكتوب بالكتيّب', 'The type written in the handbook'],
  ],
  oil_filter: [
    ['بينضّف زيت الموتور', 'Keeps the engine oil clean'],
    ['مع كل غيار زيت', 'With every oil change'],
    ['الموتور، القطر والسنّ', 'Engine, diameter and thread'],
  ],
  air_filter: [
    ['بينضّف الهوا الداخل عالموتور', 'Cleans the air going into the engine'],
    ['إذا موسّخ، أو حسب الكتيّب', 'When it is dirty, or as the handbook says'],
    ['القياس والموتور', 'Size and engine'],
  ],
  fuel_filter: [
    ['بينضّف البنزين قبل ما يوصل عالموتور', 'Cleans the fuel before it reaches the engine'],
    ['تقطيع أو ضعف بالسحب، أو حسب الكتيّب', 'Hesitation or weak pull, or as the handbook says'],
    ['نوع الوقود والوصلات', 'Fuel type and fittings'],
  ],
  cabin_filter: [
    ['بينضّف الهوا اللي بيفوت عليك جوّا', 'Cleans the air that comes into the cabin'],
    ['ريحة من المكيّف أو هوا ضعيف', 'A smell from the vents, or weak airflow'],
    ['القياس', 'Size'],
  ],
  engine_oil: [
    ['بيزيّت قطع الموتور وبيبرّدها', 'Lubricates and cools the engine’s moving parts'],
    ['حسب الكيلومترات والوقت بالكتيّب', 'By the distance and time in the handbook'],
    ['اللزوجة والمواصفة بالكتيّب', 'The grade and standard in the handbook'],
  ],
  spark_plug: [
    ['بيعطي الشرارة ليشتعل البنزين', 'Makes the spark that lights the fuel'],
    ['تقطيع، تدوير صعب، أو صرف زايد', 'Misfiring, hard starting or high fuel use'],
    ['رقم البوجي، السنّ والحرارة', 'Plug number, thread and heat range'],
  ],
  ignition_coil: [
    ['بيقوّي الكهربا للبوجي', 'Boosts the voltage for the spark plug'],
    ['رجّة ولمبة موتور', 'The engine shakes and its light is on'],
    ['الموتور والفيش', 'Engine and plug'],
  ],
  drive_belt: [
    ['بيدوّر الدينامو والمكيّف', 'Drives the alternator and the air conditioning'],
    ['صفير أو تشقّق', 'Squealing, or cracks in the belt'],
    ['الطول وعدد الخطوط', 'Length and number of ribs'],
  ],
  timing_belt: [
    ['بيزامن حركة الموتور', 'Keeps the engine’s parts moving in time'],
    ['بالموعد المكتوب بالكتيّب، ما تنطر ليقطع', 'On the date in the handbook. Do not wait for it to break'],
    ['الموتور، ومعو البكرات', 'Engine, and the pulleys that go with it'],
  ],
  timing_chain: [
    ['بيزامن حركة الموتور', 'Keeps the engine’s parts moving in time'],
    ['طقطقة عند التدوير البارد', 'Rattling on a cold start'],
    ['الموتور', 'Engine'],
  ],
  belt_tensioner: [
    ['بيخلّي القشاط مشدود', 'Keeps the belt tight'],
    ['صوت حكّ أو صفير من جهة القشاط', 'Rubbing or squealing from the belt side'],
    ['الموتور', 'Engine'],
  ],
  valve_cover_gasket: [
    ['بيسكّر غطا الموتور لما يهرّب زيت', 'Seals the top of the engine so oil stays in'],
    ['زيت على جنب الموتور أو ريحة حريق', 'Oil down the side of the engine, or a burning smell'],
    ['الموتور', 'Engine'],
  ],
  head_gasket: [
    ['بيفصل الزيت والمي عن الاحتراق', 'Keeps oil and water away from the combustion'],
    ['مي عم تنقص بلا سبب أو دخان أبيض كتير', 'Water disappearing for no reason, or a lot of white smoke'],
    ['الموتور والسماكة', 'Engine and thickness'],
  ],
  engine_mount: [
    ['بيمسك الموتور وبيخفّف الرجّة', 'Holds the engine and softens its shaking'],
    ['رجّة قوية عالواقف أو خبطة عند التعشيق', 'Strong shaking at a stop, or a knock when you change gear'],
    ['الجهة والموتور', 'Side and engine'],
  ],
  oxygen_sensor: [
    ['بيقيس غازات الإشكمان ليظبط الخليط', 'Reads the exhaust gas to set the fuel mix'],
    ['لمبة موتور أو صرف زايد', 'The engine light is on, or high fuel use'],
    ['قبل أو بعد الكاتاليزور، الفيش', 'Before or after the catalytic converter, and the plug'],
  ],
  crankshaft_sensor: [
    ['بيقول للكمبيوتر وين صار الموتور', 'Tells the computer where the engine is in its turn'],
    ['السيارة بتطفي فجأة أو ما بتدوّر', 'The car cuts out suddenly or will not start'],
    ['الموتور والفيش', 'Engine and plug'],
  ],
  air_flow_sensor: [
    ['بيقيس كمية الهوا الداخلة', 'Measures the air going in'],
    ['ضعف بالسحب ولمبة موتور', 'Weak pull with the engine light on'],
    ['رقم القطعة والموتور', 'Part number and engine'],
  ],
  fuel_pump: [
    ['بتضخّ البنزين للموتور', 'Pumps fuel to the engine'],
    ['تدوير طويل أو تقطيع عالسرعة', 'Long cranking, or hesitation at speed'],
    ['الموديل ونوع الوقود', 'Model and fuel type'],
  ],
  fuel_injector: [
    ['بيرشّ البنزين جوّا الموتور', 'Sprays fuel into the engine'],
    ['رجّة أو ريحة بنزين', 'Shaking, or a smell of petrol'],
    ['رقم القطعة والموتور', 'Part number and engine'],
  ],
  radiator: [
    ['بيبرّد مي الموتور', 'Cools the engine’s water'],
    ['حرارة عالية أو تسريب مي', 'High temperature, or a water leak'],
    ['القياس والموتور وعلبة السرعة', 'Size, engine and gearbox'],
  ],
  water_pump: [
    ['بتدوّر المي بالموتور', 'Moves water around the engine'],
    ['تسريب أو حرارة أو صوت', 'A leak, overheating or noise'],
    ['الموتور', 'Engine'],
  ],
  thermostat: [
    ['بيفتح للمي لما يحمى الموتور', 'Lets water through once the engine is warm'],
    ['الموتور بيحمى كتير أو ما بيحمى أبداً', 'The engine runs too hot, or never warms up'],
    ['الموتور وحرارة الفتح', 'Engine and opening temperature'],
  ],
  radiator_fan: [
    ['بتسحب هوا عالردياتير', 'Pulls air through the radiator'],
    ['بيحمى بالعجقة وبيرتاح عالأوتوستراد', 'It heats up in traffic and settles on the highway'],
    ['الموديل والفيش', 'Model and plug'],
  ],
  coolant_hose: [
    ['بينقل المي بين الموتور والردياتير', 'Carries water between the engine and the radiator'],
    ['تشقّق أو انتفاخ أو تنقيط', 'Cracks, swelling or dripping'],
    ['المكان والموتور', 'Position and engine'],
  ],
  coolant: [
    ['بتبرّد الموتور وبتمنع الصدأ', 'Cools the engine and prevents rust'],
    ['إذا نقصت أو حسب الكتيّب', 'When it is low, or as the handbook says'],
    ['النوع المكتوب بالكتيّب', 'The type written in the handbook'],
  ],
  battery: [
    ['بتعطي كهربا لتدوّر السيارة', 'Powers the starter'],
    ['تدوير بطيء، خاصة الصبح', 'Slow cranking, mostly in the morning'],
    ['القياس، الأمبير، وجهة القطب', 'Size, amps and which side the terminal is on'],
  ],
  alternator: [
    ['بيشحن البطارية والموتور داير', 'Charges the battery while the engine runs'],
    ['لمبة البطارية ضاوية والسيارة ماشية', 'The battery light is on while you drive'],
    ['الأمبير والموتور', 'Amps and engine'],
  ],
  starter: [
    ['بيدوّر الموتور عند التشغيل', 'Turns the engine when you start it'],
    ['طقّة وما بتدوّر والبطارية منيحة', 'A click and no start, with a good battery'],
    ['الموتور وعلبة السرعة', 'Engine and gearbox'],
  ],
  fuse: [
    ['بيحمي الكهربا من الحمل الزايد', 'Protects the wiring from overload'],
    ['شي وقف فجأة عن العمل', 'Something stopped working suddenly'],
    ['نفس الأمبير والنوع', 'The same amps and type'],
  ],
  window_motor: [
    ['بيطلّع وبينزّل القزاز', 'Moves the window up and down'],
    ['القزاز علق أو صار بطيء', 'The window sticks or has become slow'],
    ['الباب والجهة', 'Door and side'],
  ],
  headlamp: [
    ['بيضوّي الطريق قدّامك', 'Lights the road ahead'],
    ['قزاز مغبّش أو ضو ضعيف أو كسر', 'Cloudy glass, weak light or a crack'],
    ['الجهة ونوع اللمبة', 'Side and bulb type'],
  ],
  tail_lamp: [
    ['بيبيّن سيارتك من ورا', 'Lets others see you from behind'],
    ['كسر أو ما بيضوّي', 'Broken, or it does not light'],
    ['الجهة والموديل', 'Side and model'],
  ],
  fog_lamp: [
    ['بيضوّي واطي بالضباب', 'A low light for fog'],
    ['كسر أو ما بيضوّي', 'Broken, or it does not light'],
    ['الجهة والموديل', 'Side and model'],
  ],
  bulb: [
    ['مصدر الضو جوّا الفنار', 'The light source inside the lamp'],
    ['احترقت أو صارت ضعيفة', 'It burnt out or became dim'],
    ['النوع مثل H4 أو H7', 'The type, such as H4 or H7'],
  ],
  shock_absorber: [
    ['بيهدّي حركة السيارة عالمطبّات', 'Calms the car after a bump'],
    ['بتضلّ تنطّ بعد المطبّ أو تسريب زيت', 'It keeps bouncing after a bump, or leaks oil'],
    ['أمامي أو خلفي والجهة', 'Front or rear, and the side'],
  ],
  coil_spring: [
    ['بيحمل وزن السيارة', 'Carries the car’s weight'],
    ['جهة واطية أكتر أو صوت طقّة', 'One corner sits lower, or a clunk'],
    ['المحور والموتور', 'Axle and engine'],
  ],
  control_arm: [
    ['بيربط الدولاب بالشاصي', 'Joins the wheel to the chassis'],
    ['خبط أو أكل دواليب مش متساوي', 'Knocking, or tyres wearing unevenly'],
    ['الجهة وفوق أو تحت', 'Side, upper or lower'],
  ],
  ball_joint: [
    ['بتخلّي الدولاب يتحرّك ويلفّ', 'Lets the wheel move and turn'],
    ['خبط عالمطبّات أو لعب بالدولاب', 'Knocking over bumps, or play in the wheel'],
    ['الجهة والمقصّ', 'Side and control arm'],
  ],
  control_arm_bushing: [
    ['بتخفّف الخبط بين المقصّ والشاصي', 'Softens knocks between the arm and the chassis'],
    ['خبط خفيف أو ستيرنغ مش ثابت', 'Light knocking, or steering that wanders'],
    ['المقصّ والمكان', 'The arm and the position'],
  ],
  stabilizer_link: [
    ['بيخفّف ميلان السيارة عالكوع', 'Reduces lean in corners'],
    ['طقطقة عالمطبّات الصغيرة', 'Rattling over small bumps'],
    ['أمامي أو خلفي والجهة', 'Front or rear, and the side'],
  ],
  wheel_bearing: [
    ['بيخلّي الدولاب يدور بسهولة', 'Lets the wheel turn freely'],
    ['صوت هدير بيعلى مع السرعة', 'A hum that grows with speed'],
    ['المحور وABS', 'Axle, and whether it has ABS'],
  ],
  tie_rod_end: [
    ['بيوصل الستيرنغ بالدولاب', 'Connects the steering to the wheel'],
    ['لعب بالستيرنغ أو أكل دواليب', 'Play in the steering, or tyres wearing out'],
    ['الجهة، جوّا أو برّا', 'Side, inner or outer'],
  ],
  steering_rack: [
    ['بتحوّل لفّة الستيرنغ لحركة دواليب', 'Turns the steering wheel’s movement into the wheels’'],
    ['تسريب أو لعب أو تقل', 'A leak, play or heavy steering'],
    ['هيدروليك أو كهربا', 'Hydraulic or electric'],
  ],
  steering_pump: [
    ['بتخفّف وزن الستيرنغ', 'Makes the steering light'],
    ['صوت عند اللفّ أو ستيرنغ تقيل', 'Noise when turning, or heavy steering'],
    ['الموتور', 'Engine'],
  ],
  clutch_kit: [
    ['بيوصل وبيفصل الموتور عن السرعات', 'Connects and separates the engine and the gears'],
    ['الموتور بيعلى والسيارة ما بتسحب', 'The engine revs up and the car does not pull'],
    ['الموتور، القطر وعدد الأسنان', 'Engine, diameter and number of teeth'],
  ],
  gearbox_oil: [
    ['بيزيّت علبة السرعة', 'Lubricates the gearbox'],
    ['تعشيق خشن، أو حسب الكتيّب', 'Rough changes, or as the handbook says'],
    ['النوع المكتوب بالكتيّب', 'The type written in the handbook'],
  ],
  cv_axle: [
    ['بينقل الحركة من علبة السرعة للدولاب', 'Carries drive from the gearbox to the wheel'],
    ['طقطقة عند اللفّ الكامل', 'Clicking at full lock'],
    ['الجهة، علبة السرعة وABS', 'Side, gearbox and whether it has ABS'],
  ],
  cv_boot: [
    ['بتحمي مفصل الكاردان وبتحفظ الشحمة', 'Covers the axle joint and keeps its grease in'],
    ['شحمة عالدولاب من جوّا', 'Grease on the inside of the wheel'],
    ['جوّا أو برّا', 'Inner or outer'],
  ],
  muffler: [
    ['بيخفّف صوت الموتور', 'Quietens the engine'],
    ['صوت عالي أو صدأ وثقب', 'Loud noise, rust or a hole'],
    ['الموتور وطول القسطل', 'Engine and pipe length'],
  ],
  catalytic_converter: [
    ['بينضّف غازات الإشكمان', 'Cleans the exhaust gas'],
    ['لمبة موتور وضعف بالسحب', 'The engine light is on and the pull is weak'],
    ['الموتور ومعيار التلوّث', 'Engine and emission standard'],
  ],
  ac_compressor: [
    ['بيضغط غاز التبريد', 'Compresses the cooling gas'],
    ['المكيّف ما بيبرّد أو صوت عند تشغيلو', 'The air conditioning does not cool, or is noisy when switched on'],
    ['الموتور ونوع الغاز', 'Engine and gas type'],
  ],
  ac_condenser: [
    ['بيبرّد غاز المكيّف', 'Cools the air-conditioning gas'],
    ['تبريد ضعيف خاصة بالعجقة', 'Weak cooling, mostly in traffic'],
    ['الموديل والقياس', 'Model and size'],
  ],
  blower_motor: [
    ['بيدفش الهوا لجوّا السيارة', 'Blows air into the cabin'],
    ['ما في هوا أو صوت من جوّا', 'No air, or a noise from inside'],
    ['الموديل', 'Model'],
  ],
  tyre: [
    ['بيمسك السيارة عالطريق', 'Holds the car to the road'],
    ['نقش واطي أو تشقّق أو انتفاخ', 'Low tread, cracks or a bulge'],
    ['القياس المكتوب على جنب الدولاب', 'The size written on the tyre’s side'],
  ],
  wheel_rim: [
    ['بيحمل الدولاب', 'Carries the tyre'],
    ['رجّة أو طعجة أو تنفيس', 'Shaking, a bend, or losing air'],
    ['القطر، عدد البراغي والمسافة', 'Diameter, number of bolts and spacing'],
  ],
  side_mirror: [
    ['بتشوف فيها الجنب ووراك', 'Shows you the side and behind'],
    ['كسر أو ما عم تتحرّك', 'Broken, or it no longer moves'],
    ['الجهة، كهربا أو يدوي', 'Side, electric or manual'],
  ],
  bumper: [
    ['بيمتصّ الضربات الخفيفة', 'Absorbs light knocks'],
    ['كسر أو فلت من مكانو', 'Cracked, or loose'],
    ['أمامي أو خلفي، والحسّاسات', 'Front or rear, and the sensors'],
  ],
  fender: [
    ['بيغطّي الدولاب', 'Covers the wheel'],
    ['طعجة أو صدأ', 'A dent or rust'],
    ['الجهة', 'Side'],
  ],
  bonnet: [
    ['بيغطّي الموتور', 'Covers the engine'],
    ['طعجة أو ما بيسكّر منيح', 'A dent, or it does not close well'],
    ['الموديل', 'Model'],
  ],
  windscreen: [
    ['بيحميك وبيخلّيك تشوف', 'Protects you and lets you see'],
    ['شقّ أو ضربة حجر', 'A crack or a stone chip'],
    ['حسّاس الشتي والكاميرا', 'Rain sensor and camera'],
  ],
  wiper_blades: [
    ['بتمسح الشتي عن القزاز', 'Wipe rain off the glass'],
    ['بتترك خطوط أو بتصرّ', 'They leave lines or squeak'],
    ['الطول ونوع التعليقة', 'Length and type of hook'],
  ],
};
/** @param {[string,string]} pair */
const say = ([ar, en]) => ({ ar, en });
export const guide = Object.freeze(
  Object.fromEntries(
    Object.keys(kinds).map(kind => {
      const [does, check, match] = entries[/** @type {keyof typeof kinds} */ (kind)].map(say);
      return [kind, { does, check, match }];
    }),
  ),
);
