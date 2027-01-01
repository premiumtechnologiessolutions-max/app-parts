import { generateRequestDetails } from 'web-push';
import { ServiceError } from './service-error.mjs';
import { writeNotice } from './push-notices.mjs';

// The address of a push subscription comes from the browser and the server posts to it, so only the push
// services browsers really use are accepted. Anything else could aim the server at a private network.
const services = [
  /^fcm\.googleapis\.com$/,
  /^jmt17\.google\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
];
export function isPushEndpoint(endpoint, testOrigin) {
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !URL.canParse(endpoint)) return false;
  const u = new URL(endpoint);
  if (testOrigin && u.origin === testOrigin) return true;
  return (
    u.protocol === 'https:' && !u.port && !u.username && !u.password && services.some(s => s.test(u.hostname))
  );
}

/** Remembers which devices asked to be told. */
export function createPushSubscriptions(client, { testOrigin = undefined } = {}) {
  return {
    async save(ctx, input) {
      const { endpoint, p256dh, auth, lang } = input ?? {};
      if (
        !isPushEndpoint(endpoint, testOrigin) ||
        !/^[A-Za-z0-9_-]{87}$/.test(p256dh) ||
        !/^[A-Za-z0-9_-]{22}$/.test(auth) ||
        !['ar', 'en'].includes(lang)
      )
        throw new ServiceError('INVALID_SUBSCRIPTION', 422);
      // A new device gets a first notice at once: proof that the whole road works. Ten devices are plenty.
      await client.query(
        `WITH kept AS (INSERT INTO push_subscriptions(account_id,endpoint,p256dh,auth,lang) VALUES($1,$2,$3,$4,$5)
           ON CONFLICT(endpoint) DO UPDATE SET account_id=$1,p256dh=$3,auth=$4,lang=$5 RETURNING id,xmax=0 AS fresh),
          extra AS (DELETE FROM push_subscriptions WHERE id IN (SELECT id FROM push_subscriptions WHERE account_id=$1 AND endpoint<>$2 ORDER BY created_at DESC OFFSET 9))
         INSERT INTO push_deliveries(subscription_id,notice) SELECT id,'hello' FROM kept WHERE fresh`,
        [ctx.accountId, endpoint, p256dh, auth, lang],
      );
      return { saved: true };
    },
    async remove(ctx, input) {
      if (typeof input?.endpoint !== 'string') throw new ServiceError('INVALID_SUBSCRIPTION', 422);
      await client.query('DELETE FROM push_subscriptions WHERE account_id=$1 AND endpoint=$2', [
        ctx.accountId,
        input.endpoint,
      ]);
      return { saved: false };
    },
  };
}

/** Encrypts and posts one notice. Resolves to the push service's status code. */
export function createPushSender({ vapid, testOrigin = undefined, post = fetch }) {
  return async ({ endpoint, p256dh, auth }, notice) => {
    if (!isPushEndpoint(endpoint, testOrigin)) return 410;
    const r = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, JSON.stringify(notice), {
      vapidDetails: vapid,
      TTL: 86400,
      urgency: 'high',
      // A newer notice about one order replaces an older one the phone has not seen yet.
      topic: notice.tag.replaceAll('-', ''),
    });
    delete r.headers['Content-Length']; // fetch counts for itself
    const res = await post(endpoint, {
      method: 'POST',
      headers: r.headers,
      body: r.body ? new Uint8Array(r.body) : null,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    await res.body?.cancel();
    return res.status;
  };
}

const BATCH = 50;
/** One round: turn new order events into deliveries, send what is due. Returns how many were tried. */
export function createPushWorker({ client, send, logger = console }) {
  return async () => {
    await client.query('SELECT queue_push($1)', [200]);
    const due = await client.query(
      `SELECT d.id,d.notice,d.attempts,d.subscription_id AS "subscriptionId",s.endpoint,s.p256dh,s.auth,s.lang,
        d.order_id AS "orderId",o.state,c.confirmed_at IS NOT NULL AS confirmed,c.agreed_at IS NOT NULL AS agreed,
        c.delivery_minor::text AS "deliveryMinor",l.quantity::int AS quantity,l.unit_minor::text AS "unitMinor",
        p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",g.name AS supplier,
        EXISTS(SELECT 1 FROM memberships m WHERE m.account_id=s.account_id AND m.role='supplier') AS sells,
        d.vehicle_id AS "vehicleId",d.detail,
        (SELECT jsonb_build_object('make',x.make,'makeAr',x.make_ar,'model',x.model,'modelAr',x.model_ar) FROM vehicles v JOIN vehicle_variants x ON x.id=v.variant_id WHERE v.id=d.vehicle_id AND v.archived_at IS NULL) AS car
       FROM take_push($1) d JOIN push_subscriptions s ON s.id=d.subscription_id
       LEFT JOIN cod_orders c ON c.order_id=d.order_id LEFT JOIN orders o ON o.id=c.order_id LEFT JOIN order_lines l ON l.order_id=o.id
       LEFT JOIN inventory_reservations r ON r.id=l.reservation_id LEFT JOIN supplier_offers so ON so.id=r.offer_id
       LEFT JOIN parts p ON p.id=so.part_id LEFT JOIN organizations g ON g.id=c.organization_id`,
      [BATCH],
    );
    const settle = (row, column) =>
      client.query(`UPDATE push_deliveries SET ${column}=now() WHERE id=$1`, [row.id]);
    await Promise.all(
      due.rows.map(async row => {
        // A retry can arrive after someone already dealt with the order. Nobody needs that notice any more.
        const late =
          (row.notice === 'placed' && (row.confirmed || row.state !== 'processing')) ||
          (['agreed', 'confirmed'].includes(row.notice) && row.state !== 'processing') ||
          (row.notice === 'shipped' && row.state !== 'shipped') ||
          (row.notice === 'due' && !row.car);
        if (late) return settle(row, 'sent_at');
        try {
          const status = await send(row, writeNotice(row));
          if (status >= 200 && status < 300) return await settle(row, 'sent_at');
          // The browser took the permission back or was uninstalled.
          if (status === 404 || status === 410)
            return await client.query('DELETE FROM push_subscriptions WHERE id=$1', [row.subscriptionId]);
          logger.error({ code: 'PUSH_REFUSED', status, attempt: row.attempts });
        } catch (e) {
          logger.error({ code: 'PUSH_FAILED', error: e?.name, attempt: row.attempts });
        }
      }),
    );
    return due.rows.length;
  };
}

/** Runs a worker until stopped, again at once after a round that was `full`. `stop` waits for the round in progress. */
export function runPush(work, { every = 3000, full = BATCH, logger = console } = {}) {
  let timer,
    stopped = false,
    round;
  const next = async () => {
    let tried = 0;
    try {
      tried = await work();
    } catch (e) {
      logger.error({ code: 'PUSH_ROUND_FAILED', error: e?.name, sqlState: e?.code });
    }
    if (!stopped) timer = setTimeout(start, tried === full ? 0 : every);
  };
  const start = () => (round = next());
  start();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await round;
  };
}
