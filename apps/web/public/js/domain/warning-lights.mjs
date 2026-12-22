// What the usual lights on a dashboard mean and what to do next: general knowledge, written in our own words from the
// sources below. It is never a diagnosis, and the car's handbook wins. `reviewedBy` stays null until a mechanic has
// read the entries, and while it is null the screen says so.
export const lightsSource = Object.freeze({
  writtenOn: '2026-12-22',
  sources: [
    ['RAC', 'https://www.rac.co.uk/drive/advice/know-how/dashboard-warning-lights'],
    [
      'AAA',
      'https://cluballiance.aaa.com/the-extra-mile/series/the-extra-mile-magazine/a-warning-light-road-map',
    ],
  ],
  reviewedBy: null,
});
/**
 * `act` is how long it can wait: stop now, get help before driving on, or have it seen soon. `service` is who to look
 * for. Each has a name, what it says and what to do, in Arabic and English.
 */
export const lights = Object.freeze({
  oil: {
    act: 'stop',
    colour: 'red',
    service: 'tow',
    kind: 'engine_oil',
    ar: [
      'ضغط الزيت',
      'الزيت ناقص أو ضغطه واطي، والموتور ممكن يخرب بسرعة.',
      'وقّف بمكان آمن وطفّي الموتور. شوف إذا في تسريب وقيس الزيت. إذا الزيت كافي واللمبة ضاوية، ما تكمّل.',
    ],
    en: [
      'Oil pressure',
      'Oil is low or its pressure is, and the engine can be damaged quickly.',
      'Stop somewhere safe and switch off. Look for a leak and check the level. If there is enough oil and the light stays on, do not drive on.',
    ],
  },
  temperature: {
    act: 'stop',
    colour: 'red',
    service: 'tow',
    kind: 'coolant',
    ar: [
      'حرارة الموتور',
      'الموتور حامي زيادة، كتير مرات لأن مي الردياتير ناقصة أو عم تسرّب.',
      'وقّف بمكان آمن، طفّي الموتور ونطرو يبرد. ما تفتح غطا الردياتير وهو سخن.',
    ],
    en: [
      'Engine temperature',
      'The engine is too hot, often because coolant is low or leaking.',
      'Stop somewhere safe, switch off and let it cool. Never open the radiator cap while it is hot.',
    ],
  },
  brake: {
    act: 'stop',
    colour: 'red',
    service: 'mechanic',
    kind: 'brake_fluid',
    ar: [
      'البريك',
      'الهاندبريك مشدود، أو في مشكلة بالبريك متل زيت ناقص.',
      'تأكّد إنو الهاندبريك مفكوك. إذا ضلّت ضاوية، خفّف شوي شوي، وقّف بأمان، وما تسوق قبل ما ينشاف.',
    ],
    en: [
      'Brakes',
      'The handbrake is on, or something is wrong with the brakes, such as low fluid.',
      'Check that the handbrake is off. If it stays on, slow down gently, stop somewhere safe, and do not drive until it has been seen.',
    ],
  },
  battery: {
    act: 'help',
    colour: 'red',
    service: 'electrician',
    kind: 'alternator',
    ar: [
      'الشحن',
      'البطارية مش عم تنشحن. السيارة بتمشي لتفضى البطارية، وبعدها بتوقف.',
      'طفّي يلي مش لازم، وروح دغري عند أقرب كهربجي. إذا طفّيتها ممكن ما ترجع تدور.',
    ],
    en: [
      'Charging',
      'The battery is not being charged. The car runs until it is empty, then stops.',
      'Switch off what you do not need and go straight to the nearest electrician. If you stop the engine it may not start again.',
    ],
  },
  airbag: {
    act: 'help',
    colour: 'red',
    service: 'electrician',
    ar: ['الإيرباغ', 'في عطل، والإيرباغ ممكن ما يفتح بحادث.', 'خلّي حدا يفحصها بأقرب وقت، وما تفكّ شي بإيدك.'],
    en: [
      'Airbag',
      'There is a fault, and an airbag may not open in a crash.',
      'Have it looked at as soon as you can, and do not take anything apart yourself.',
    ],
  },
  steering: {
    act: 'help',
    colour: 'red',
    service: 'mechanic',
    kind: 'steering_pump',
    ar: [
      'الستيرنغ',
      'عطل بمساعد الستيرنغ، فبيصير تقيل بإيدك.',
      'وقّف بأمان. طفّيها، نطور نص دقيقة وشغّلها. إذا رجعت ضوّت، ما تسوق قبل ما تنفحص.',
    ],
    en: [
      'Power steering',
      'The steering has lost its help, so it feels heavy.',
      'Stop somewhere safe. Switch off, wait half a minute and start again. If it comes back, do not drive before it is checked.',
    ],
  },
  engine: {
    act: 'soon',
    colour: 'amber',
    service: 'mechanic',
    kind: 'oxygen_sensor',
    ar: [
      'الموتور',
      'الموتور أو نظام العادم سجّل عطل. ممكن يكون حسّاس صغير، وممكن أكبر.',
      'سوق عالهدا وخلّي حدا يقرا العطل عالكمبيوتر قريباً. إذا لونها أحمر أو عم تغمز أو السيارة عم ترجّ، وقّف بأمان.',
    ],
    en: [
      'Check engine',
      'The engine or its exhaust system has recorded a fault. It can be a small sensor or something bigger.',
      'Drive gently and have the fault read soon. If it is red or flashing, or the car is shaking, stop somewhere safe.',
    ],
  },
  abs: {
    act: 'soon',
    colour: 'amber',
    service: 'mechanic',
    kind: 'abs_sensor',
    ar: [
      'ABS',
      'نظام منع التزحلق مش شغّال. البريك العادي بيضل يشتغل.',
      'سوق بحذر، خصوصي بالشتي، وافحصها قريباً. إذا ضوّت مع لمبة البريك الحمرا، وقّف.',
    ],
    en: [
      'ABS',
      'Anti-lock braking is off. Ordinary braking should still work.',
      'Drive carefully, above all in the rain, and have it checked soon. If the red brake light is on with it, stop.',
    ],
  },
  tyre: {
    act: 'soon',
    colour: 'amber',
    service: 'tyres',
    kind: 'tyre',
    ar: [
      'هوا الدواليب',
      'في دولاب أو أكتر هواه ناقص، ويمكن مبنشر.',
      'خفّف سرعتك وبلا بريكات قوية. وقّف أول ما فيك بأمان، شوف الدواليب وعبّي هوا.',
    ],
    en: [
      'Tyre pressure',
      'One or more tyres are low on air, perhaps from a puncture.',
      'Slow down and avoid hard braking. Stop when it is safe, look at the tyres and add air.',
    ],
  },
  stability: {
    act: 'soon',
    colour: 'amber',
    service: 'mechanic',
    ar: [
      'الثبات',
      'إذا غمزت عالكوع أو عالمي، يعني عم تساعدك. إذا ضلّت ضاوية، النظام مطفي أو فيه عطل.',
      'شوف إذا انكبس زر OFF بالغلط. إذا لأ، سوق عالهدا وافحصها قريباً.',
    ],
    en: [
      'Stability control',
      'Flashing in a bend or on a wet road means it is helping you. If it stays on, it is off or has a fault.',
      'See whether its OFF button was pressed. If not, drive gently and have it checked soon.',
    ],
  },
});
export const acts = Object.freeze(['stop', 'help', 'soon']);
