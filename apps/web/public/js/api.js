import { market } from './domain/market.mjs';
import { store } from './store.js';

export class ApiError extends Error {
  constructor(code, status, fields) {
    super(code);
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}
async function call(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: {
        'X-Market': market.code,
        ...(method !== 'GET' && { 'X-App-Parts': '1' }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError('OFFLINE', 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(json?.error?.code ?? 'UNKNOWN', res.status, json?.error?.fields);
  if (!json || !Object.hasOwn(json, 'data')) throw new ApiError('INVALID_RESPONSE', res.status);
  return json.data;
}
const query = o => {
  const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
  return s ? '?' + s : '';
};

const nobody = { garage: [], suppliers: [], admin: null };
let ordering = false; // an order is under way
let known = false; // known: this device already has a session, so personal reads are worth sending
const mine = (path, none) =>
  known
    ? call('GET', path).catch(e => {
        if (e.status === 401) return none;
        throw e;
      })
    : Promise.resolve(none);
// A session starts with the first thing worth remembering. If this one has ended, start another and ask again.
let starting;
const start = () =>
  (starting ??= call('POST', '/v1/session')
    .then(() => {
      known = true;
    })
    .finally(() => {
      starting = null;
    }));
async function owned(path, body) {
  if (!known) await start();
  try {
    return await call('POST', path, body);
  } catch (e) {
    if (e.status !== 401) throw e;
    await start();
    return call('POST', path, body);
  }
}
export const api = {
  ratings: () => call('GET', '/v1/shop/ratings'),
  rate: (insurer, stars) => owned('/v1/me/ratings', { insurer, stars }),
  async config() {
    const c = await call('GET', '/v1/shop/config');
    if (
      !c ||
      (c.market && c.market !== market.code) ||
      typeof c.demo !== 'boolean' ||
      (c.me !== null && (!Array.isArray(c.me?.garage) || !Array.isArray(c.me?.suppliers)))
    )
      throw new ApiError('INVALID_RESPONSE', 200);
    known = !!c.me;
    ordering = !!c.me?.ordering;
    return { ...c, me: c.me ?? nobody };
  },
  vehicles: () => call('GET', '/v1/shop/vehicles'),
  years: (make, model) => call('GET', '/v1/shop/vehicles/years' + query({ make, model })),
  requests: (shop, page) =>
    call('GET', (shop ? '/v1/supplier/requests' : '/v1/me/requests') + query({ page })),
  requestPart: entry => call('POST', '/v1/me/requests', entry),
  reply: (id, offer, version) => call('POST', '/v1/supplier/requests/' + id, { offer, version }),
  closeRequest: id => call('DELETE', '/v1/me/requests/' + id),
  insurers: () => call('GET', '/v1/shop/insurers'),
  terms: () => call('GET', '/v1/shop/terms'),
  operations: (section, filters = {}) => call('GET', '/v1/admin/operations/' + section + query(filters)),
  publishEntry: (section, body) => call('POST', '/v1/admin/operations/' + section, body),
  stock: variant => call('GET', '/v1/shop/stock' + query({ variant })),
  parts: f => call('GET', '/v1/shop/parts' + query(f)),
  part: (id, variant, { condition = undefined, offer = undefined, page = undefined } = {}) =>
    call('GET', `/v1/shop/parts/${encodeURIComponent(id)}` + query({ variant, condition, offer, page })),
  me: () => mine('/v1/me', nobody),
  /** The buyer feed ranks decisions first, before its page limit. Skip it on visits with no open order. */
  openOrder: async () =>
    ordering ? (await api.orders()).find(o => ['processing', 'shipped'].includes(o.state)) : undefined,
  addCar: (variantId, { nickname, engine }) =>
    owned('/v1/me/vehicles', { variantId, ...(nickname && { nickname }), ...(engine && { engine }) }),
  makeCode: () => call('POST', '/v1/me/devices'),
  join: code => call('POST', '/v1/session/join', { code }),
  removeCar: id => call('DELETE', `/v1/me/vehicles/${id}`),
  expenses: (id, month, page) => call('GET', `/v1/me/cars/${id}/expenses` + query({ month, page })),
  addExpense: (id, body) => call('POST', `/v1/me/cars/${id}/expenses`, body),
  removeExpense: (id, expense) => call('DELETE', `/v1/me/cars/${id}/expenses/${expense}`),
  book: id => call('GET', `/v1/me/cars/${id}`),
  addEntry: (id, e) => call('POST', `/v1/me/cars/${id}/entries`, e),
  removeEntry: (id, entry) => call('DELETE', `/v1/me/cars/${id}/entries/${entry}`),
  setReminder: (id, r) => call('PUT', `/v1/me/cars/${id}/reminders`, r),
  removeReminder: (id, reminder) => call('DELETE', `/v1/me/cars/${id}/reminders/${reminder}`),
  setOdometer: (id, km) => call('PUT', `/v1/me/cars/${id}/odometer`, { km }),
  shareCar: id => call('POST', `/v1/me/cars/${id}/share`),
  unshareCar: id => call('DELETE', `/v1/me/cars/${id}/share`),
  sharedCar: token => call('GET', '/v1/shop/history/' + encodeURIComponent(token)),
  places: f => call('GET', '/v1/shop/places' + query(f)),
  placeSlots: (id, f) => call('GET', `/v1/shop/places/${id}/slots` + query(f)),
  visits: () => mine('/v1/me/visits', []),
  serviceDesk: () => call('GET', '/v1/supplier/visits'),
  slot: (id, body) => call('POST', `/v1/supplier/places/${id}/slots`, body),
  visit: (id, state, staff) =>
    staff ? call('POST', `/v1/supplier/visits/${id}`, { state }) : owned(`/v1/me/visits/${id}`, { state }),
  suggestPlace: p => owned('/v1/me/places', p),
  reportPlace: (id, reason) => owned(`/v1/me/places/${id}/report`, { reason }),
  /** The driver's own people. Without a signal, the ones this phone remembers. */
  async people() {
    if (!known) return store.people;
    try {
      return (store.people = await mine('/v1/me/people', []));
    } catch (e) {
      if (e.code === 'OFFLINE') return store.people;
      throw e;
    }
  },
  keepPerson: p => owned('/v1/me/people', p),
  dropPerson: id => call('DELETE', `/v1/me/people/${id}`),
  cases: id => call('GET', `/v1/me/orders/${id}/cases`),
  openCase: (id, kind) => call('POST', `/v1/me/orders/${id}/cases`, { kind }),
  caseQueue: page => call('GET', '/v1/admin/cases' + query({ page })),
  decideCase: (id, action) => call('POST', `/v1/admin/cases/${id}`, { action }),
  performance: () => call('GET', '/v1/supplier/performance'),
  orders: () => mine('/v1/me/orders', []),
  order: id => call('GET', `/v1/me/orders/${id}`),
  placeOrder(o) {
    ordering = true;
    return owned('/v1/me/orders', o);
  },
  agree: (id, version) => call('POST', `/v1/me/orders/${id}/agree`, { version }),
  askCode: (id, lang) => call('POST', `/v1/me/orders/${id}/code`, { lang }),
  checkCode: (id, code) => call('POST', `/v1/me/orders/${id}/code/check`, { code }),
  changePhone: (id, phone, version) => call('PUT', `/v1/me/orders/${id}/phone`, { phone, version }),
  pushOn: s => owned('/v1/me/push', s),
  pushOff: endpoint => call('POST', '/v1/me/push/off', { endpoint }),
  cancelOrder: id => call('POST', `/v1/me/orders/${id}/cancel`),
  roadside: () => mine('/v1/me/roadside', []),
  askRoadside: r => owned('/v1/me/roadside', r),
  cancelRoadside: id => call('POST', `/v1/me/roadside/${id}/cancel`),
  redeemInvite: token => owned('/v1/supplier/invites/redeem', { token }),
  supplierOrders: () => call('GET', '/v1/supplier/orders'),
  waiting: () => call('GET', '/v1/supplier/waiting'),
  confirm: (id, delivery, version) =>
    call('POST', `/v1/supplier/orders/${id}/confirm`, { delivery, version }),
  shopPhone: (id, phone) => call('PUT', `/v1/supplier/shops/${id}`, { phone }),
  newDevice: id => call('POST', `/v1/supplier/shops/${id}/devices`),
  offers: () => call('GET', '/v1/supplier/offers'),
  offer: id => call('GET', `/v1/supplier/offers/${id}`),
  publish: o => call('POST', '/v1/supplier/offers', o),
  saveOffer: (id, o) => call('PUT', `/v1/supplier/offers/${id}`, o),
  offerStatus: (id, status, version) => call('POST', `/v1/supplier/offers/${id}/status`, { status, version }),
  adminIn: token => owned('/v1/admin/redeem', { token }),
  staffSession: () => call('GET', '/v1/admin/staff-session'),
  staffVerify: code => call('POST', '/v1/admin/staff-session', { code }),
  admin: () => call('GET', '/v1/admin'),
  adminOrders: show => call('GET', '/v1/admin/orders' + query({ show })),
  closeOrder: (id, version) => call('POST', `/v1/admin/orders/${id}/close`, { version }),
  adminParts: f => call('GET', '/v1/admin/parts' + query(f)),
  adminPart: id => call('GET', `/v1/admin/parts/${id}`),
  reviewFit: (id, r) => call('POST', `/v1/admin/parts/${id}/fitment`, r),
  retractFit: (id, cars) => call('POST', `/v1/admin/parts/${id}/retract`, { cars }),
  savePart: (id, p) => call('PUT', `/v1/admin/parts/${id}`, p),
  hidePart: (id, hidden) => call('POST', `/v1/admin/parts/${id}/hidden`, { hidden }),
  adminSuppliers: () => call('GET', '/v1/admin/suppliers'),
  adminSupplier: id => call('GET', `/v1/admin/suppliers/${id}`),
  addSupplier: s => call('POST', '/v1/admin/suppliers', s),
  inviteSupplier: id => call('POST', `/v1/admin/suppliers/${id}/invite`),
  supplierStatus: (id, status) => call('POST', `/v1/admin/suppliers/${id}/status`, { status }),
  removeDevice: (id, device) => call('DELETE', `/v1/admin/suppliers/${id}/devices/${device}`),
  adminPlaces: () => call('GET', '/v1/admin/places'),
  adminPlace: id => call('GET', `/v1/admin/places/${id}`),
  savePlace: (id, p) => (id ? call('PUT', `/v1/admin/places/${id}`, p) : call('POST', '/v1/admin/places', p)),
  hidePlace: id => call('DELETE', `/v1/admin/places/${id}`),
  missedSearches: () => call('GET', '/v1/admin/searches'),
  forgetSearch: term => call('POST', '/v1/admin/searches/forget', { term }),
  phoneErrors: () => call('GET', '/v1/admin/errors'),
  settleError: id => call('POST', '/v1/admin/errors/settle', { id }),
  adminLog: () => call('GET', '/v1/admin/log'),
  adminAccess: () => call('GET', '/v1/admin/access'),
  adminOut: id => call('DELETE', `/v1/admin/access/${id}`),
  advance: (id, step, version) => call('POST', `/v1/supplier/orders/${id}/advance`, { step, version }),
};
