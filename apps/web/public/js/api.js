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
  return json?.data;
}
const query = o => {
  const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
  return s ? '?' + s : '';
};
const years = new Map();
const nobody = { garage: [], suppliers: [], admin: null };
let ordering = false; // an order is under way
let vehicles,
  known = false; // known: this device already has a session, so personal reads are worth sending
const mine = (path, none) =>
  known
    ? call('GET', path).catch(e => {
        if (e.status === 401) return none;
        throw e;
      })
    : Promise.resolve(none);
// A session starts with the first thing worth remembering. If this one has ended, start another and ask again.
async function owned(path, body) {
  const start = async () => {
    await call('POST', '/v1/session');
    known = true;
  };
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
  async config() {
    const c = await call('GET', '/v1/shop/config');
    known = !!c.me;
    ordering = !!c.me?.ordering;
    return { ...c, me: c.me ?? nobody };
  },
  vehicles: () =>
    (vehicles ??= call('GET', '/v1/shop/vehicles').catch(e => {
      vehicles = undefined;
      throw e;
    })),
  /** The years of one model, newest first, each with the id of that car. */
  years(make, model) {
    const path = '/v1/shop/vehicles/years' + query({ make, model });
    if (!years.has(path))
      years.set(
        path,
        call('GET', path).catch(e => {
          years.delete(path);
          throw e;
        }),
      );
    return years.get(path);
  },
  stock: variant => call('GET', '/v1/shop/stock' + query({ variant })),
  parts: f => call('GET', '/v1/shop/parts' + query(f)),
  part: (id, variant) => call('GET', `/v1/shop/parts/${id}` + query({ variant })),
  me: () => mine('/v1/me', nobody),
  /** The order to show on the home screen, if there is one. Most visits have none and ask nothing. */
  openOrder: async () =>
    ordering ? (await api.orders()).find(o => ['processing', 'shipped'].includes(o.state)) : undefined,
  addCar: (variantId, { nickname, engine }) =>
    owned('/v1/vehicles', { variantId, ...(nickname && { nickname }), ...(engine && { engine }) }),
  removeCar: id => call('DELETE', `/v1/me/vehicles/${id}`),
  history: id => call('GET', `/v1/vehicles/${id}/maintenance`),
  addHistory: (id, r) => call('POST', `/v1/vehicles/${id}/maintenance`, r),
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
  missedSearches: () => call('GET', '/v1/admin/searches'),
  forgetSearch: term => call('POST', '/v1/admin/searches/forget', { term }),
  adminLog: () => call('GET', '/v1/admin/log'),
  adminAccess: () => call('GET', '/v1/admin/access'),
  adminOut: id => call('DELETE', `/v1/admin/access/${id}`),
  advance: (id, step, version) => call('POST', `/v1/supplier/orders/${id}/advance`, { step, version }),
};
