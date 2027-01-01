// Per-device conveniences only. Anything that matters lives on the server.
const fallback = new Map();
const read = (k, d) => {
  if (fallback.has(k)) return fallback.get(k) ?? d;
  try {
    return localStorage.getItem('ap.' + k) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    fallback.delete(k);
    v == null ? localStorage.removeItem('ap.' + k) : localStorage.setItem('ap.' + k, v);
  } catch {
    fallback.set(k, v);
  }
};
const parsed = (k, d) => {
  try {
    return JSON.parse(read(k)) ?? d;
  } catch {
    return d;
  }
};
export const store = {
  garage: [],
  suppliers: [],
  admin: null, // the admin's name, on a device that runs the site
  demo: false,
  pushKey: null, // set when the site can send notifications
  waiting: 0, // orders this device's shop has not answered
  get sound() {
    return read('sound', 'on') === 'on';
  },
  set sound(on) {
    write('sound', on ? 'on' : 'off');
  },
  get large() {
    return read('large', '0') === '1';
  },
  set large(v) {
    write('large', v ? '1' : '0');
  },
  get lang() {
    return read('lang', 'ar') === 'en' ? 'en' : 'ar';
  },
  set lang(v) {
    write('lang', v);
  },
  get car() {
    const id = read('car');
    return this.garage.find(c => c.id === id) ?? this.garage[0] ?? null;
  },
  set car(id) {
    write('car', id);
  },
  /** The driver was asked to put the app on the home screen, and answered. */
  get installAsked() {
    return read('install', '') === 'asked';
  },
  set installAsked(yes) {
    write('install', yes ? 'asked' : null);
  },
  /** Where services are looked for, as the driver last chose. */
  get governorate() {
    return read('governorate', '');
  },
  set governorate(v) {
    write('governorate', v || null);
  },
  /** The driver's own people, kept on the phone too: their numbers are needed most where there is no signal. */
  get people() {
    const value = parsed('people', []);
    return Array.isArray(value) ? value : [];
  },
  set people(v) {
    write('people', JSON.stringify(v));
  },
  /** What was ticked on the round before a season, for one car and one season. */
  round(key) {
    const entries = parsed('rounds', {})[key];
    return Array.isArray(entries) ? entries : [];
  },
  setRound(key, done) {
    const rounds = Object.entries(parsed('rounds', {})).filter(([k]) => k !== key);
    write('rounds', JSON.stringify(Object.fromEntries([...rounds, [key, done]].slice(-10))));
  },
  get contact() {
    return parsed('contact', {});
  },
  set contact(v) {
    write('contact', JSON.stringify(v));
  },
};
