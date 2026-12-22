// Per-device conveniences only. Anything that matters lives on the server.
const read = (k, d) => {
  try {
    return localStorage.getItem('ap.' + k) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    v == null ? localStorage.removeItem('ap.' + k) : localStorage.setItem('ap.' + k, v);
  } catch {
    /* private mode */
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
  get contact() {
    try {
      return JSON.parse(read('contact', '{}'));
    } catch {
      return {};
    }
  },
  set contact(v) {
    write('contact', JSON.stringify(v));
  },
};
