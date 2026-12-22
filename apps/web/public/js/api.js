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
    known = c.session;
    return c;
  },
  vehicles: () =>
    (vehicles ??= call('GET', '/v1/shop/vehicles').catch(e => {
      vehicles = undefined;
      throw e;
    })),
  parts: f => call('GET', '/v1/shop/parts' + query(f)),
  part: (id, variant) => call('GET', `/v1/shop/parts/${id}` + query({ variant })),
  me: () => mine('/v1/me', { garage: [], suppliers: [] }),
  addCar: (variantId, nickname) => owned('/v1/vehicles', { variantId, ...(nickname && { nickname }) }),
  removeCar: id => call('DELETE', `/v1/me/vehicles/${id}`),
  history: id => call('GET', `/v1/vehicles/${id}/maintenance`),
  addHistory: (id, r) => call('POST', `/v1/vehicles/${id}/maintenance`, r),
  orders: () => mine('/v1/me/orders', []),
  order: id => call('GET', `/v1/me/orders/${id}`),
  placeOrder: o => owned('/v1/me/orders', o),
  cancelOrder: id => call('POST', `/v1/me/orders/${id}/cancel`),
  roadside: () => mine('/v1/me/roadside', []),
  askRoadside: r => owned('/v1/me/roadside', r),
  cancelRoadside: id => call('POST', `/v1/me/roadside/${id}/cancel`),
  redeemInvite: token => owned('/v1/supplier/invites/redeem', { token }),
  supplierOrders: () => call('GET', '/v1/supplier/orders'),
  advance: (id, step, version) => call('POST', `/v1/supplier/orders/${id}/advance`, { step, version }),
};
