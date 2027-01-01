import { randomBytes } from 'node:crypto';
import { ServiceError } from './service-error.mjs';
import { isUuid } from './shop.mjs';
import { checkEntry, checkReminder, parseKm, today } from '../../../packages/domain/src/car-book.mjs';
import { expenseMethods } from './expenses.mjs';
import { calendar } from './car-calendar.mjs';

const lebanon = `AT TIME ZONE 'Asia/Beirut'`;
const day = column => `to_char(${column},'YYYY-MM-DD')`;
/** What the home screen needs to know about a car, as columns beside `v`, a row of `vehicles`. */
export const carNow = `(SELECT jsonb_build_object('km',o.km,'readOn',o.read_on,'perDay',o.per_day) FROM car_odometer(v.id) o) AS odometer,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'topic',r.topic,'label',r.label,'dueOn',r.due_on,'dueKm',r.due_km,'everyKm',r.every_km,'everyMonths',r.every_months) ORDER BY r.created_at,r.id),'[]') FROM car_reminders r WHERE r.vehicle_id=v.id) AS reminders`;
const carNames = `x.make,x.make_ar AS "makeAr",x.model,x.model_ar AS "modelAr",x.model_year AS year,coalesce(nullif(x.engine_code,''),v.engine_said) AS engine,x.body`;
const ENTRIES = 300;

const refuse = e => {
  // The reading in the way is named, so the driver can see which of the two is the slip.
  if (e.code === 'AP009')
    throw new ServiceError('KM_BACKWARDS', 422, { km: 'KM_BACKWARDS', ...near(e.detail) });
  const known = {
    P0002: ['NOT_FOUND', 404],
    AP010: ['INSTALLATION_RECORDED', 409],
    22023: ['INVALID_DAY', 422],
    22008: ['INVALID_DAY', 422],
    54000: ['BOOK_FULL', 409],
  }[e.code];
  if (known) throw ServiceError.fromTuple(known);
  throw e;
};
const near = detail => {
  const { km, on } = JSON.parse(detail);
  return { nearKm: String(km), nearOn: on };
};
const first = errors => {
  const [code] = Object.values(errors);
  if (code) throw new ServiceError(code, 422, errors);
};

/** The driver's book about one car. Only its owner reads or writes it, except through a link they made themselves. */
export function createCarBook(client) {
  const ask = async (sql, args) => {
    try {
      return (await client.query(sql, args)).rows;
    } catch (e) {
      return refuse(e);
    }
  };
  const mustBe = id => {
    if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
    return id;
  };
  const car = async (ctx, id) => {
    const [row] = await ask(
      `SELECT ${carNames},${carNow} FROM vehicles v JOIN vehicle_variants x ON x.id=v.variant_id WHERE v.id=$1 AND v.owner_id=$2 AND v.archived_at IS NULL`,
      [mustBe(id), ctx.accountId],
    );
    if (!row) throw new ServiceError('NOT_FOUND', 404);
    return row;
  };
  return {
    ...expenseMethods(ask, mustBe),
    async book(ctx, id) {
      const { odometer, reminders } = await car(ctx, id);
      const [entries, spent, [shared]] = await Promise.all([
        ask(
          `SELECT id,topic,CASE WHEN topic='other' THEN category ELSE '' END AS label,coalesce(nullif(description,category),'') AS note,
            ${day(`performed_at ${lebanon}`)} AS on,odometer_km AS km,cost_minor AS cost
           FROM maintenance_records WHERE vehicle_id=$1 ORDER BY performed_at DESC,created_at DESC,id LIMIT ${ENTRIES}`,
          [id],
        ),
        ask(
          `SELECT extract(year FROM performed_at ${lebanon})::int AS year,topic,sum(cost_minor)::bigint AS cost
           FROM maintenance_records WHERE vehicle_id=$1 AND cost_minor>0 GROUP BY 1,2 ORDER BY 1 DESC,3 DESC`,
          [id],
        ),
        ask('SELECT token FROM car_shares WHERE vehicle_id=$1', [id]),
      ]);
      return {
        odometer,
        reminders,
        entries,
        spent: spent.map(x => ({
          ...x,
          cost: Number.isSafeInteger(Number(x.cost)) ? Number(x.cost) : x.cost,
        })),
        share: shared?.token ?? null,
      };
    },
    async addEntry(ctx, id, input) {
      const { value: v, errors } = checkEntry(input ?? {}, today());
      first(errors);
      const args = [
        ctx.accountId,
        mustBe(id),
        v.topic,
        v.label,
        v.note,
        v.on,
        v.km,
        v.cost,
        v.everyKm,
        v.everyMonths,
      ];
      const [row] =
        input.orderId === undefined
          ? await ask('SELECT add_car_entry($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS id', args)
          : await ask('SELECT add_order_installation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS id', [
              ...args,
              mustBe(input.orderId),
            ]);
      return row;
    },
    async removeEntry(ctx, id, entry) {
      await ask('SELECT remove_car_entry($1,$2,$3)', [ctx.accountId, mustBe(id), mustBe(entry)]);
      return { removed: true };
    },
    async setReminder(ctx, id, input) {
      const { value: v, errors } = checkReminder(input ?? {}, today());
      first(errors);
      await ask('SELECT set_car_reminder($1,$2,$3,$4,$5,$6,$7,$8)', [
        ctx.accountId,
        mustBe(id),
        v.topic,
        v.label,
        v.dueOn,
        v.dueKm,
        v.everyMonths,
        v.cost,
      ]);
      return { saved: true };
    },
    async removeReminder(ctx, id, reminder) {
      const rows = await ask(
        'DELETE FROM car_reminders r USING vehicles v WHERE r.id=$3 AND v.id=r.vehicle_id AND v.id=$2 AND v.owner_id=$1 RETURNING r.id',
        [ctx.accountId, mustBe(id), mustBe(reminder)],
      );
      if (!rows.length) throw new ServiceError('NOT_FOUND', 404);
      return { removed: true };
    },
    async setOdometer(ctx, id, input) {
      const km = parseKm(input?.km);
      if (km === null) throw new ServiceError('INVALID_KM', 422, { km: 'INVALID_KM' });
      await ask('SELECT set_odometer($1,$2,$3)', [ctx.accountId, mustBe(id), km]);
      return { km };
    },
    async share(ctx, id) {
      await car(ctx, id);
      const token = randomBytes(16).toString('base64url');
      const [row] = await ask(
        `INSERT INTO car_shares(vehicle_id,token) VALUES($1,$2) ON CONFLICT(vehicle_id) DO UPDATE SET vehicle_id=excluded.vehicle_id RETURNING token`,
        [id, token],
      );
      return row;
    },
    async unshare(ctx, id) {
      await ask(
        'DELETE FROM car_shares s USING vehicles v WHERE v.id=s.vehicle_id AND v.id=$2 AND v.owner_id=$1',
        [ctx.accountId, mustBe(id)],
      );
      return { shared: false };
    },
    /** What a buyer sees. Papers, fuel and washing say nothing about the car's health, so they stay at home. */
    async shared(token) {
      if (!/^[A-Za-z0-9_-]{22}$/.test(token)) throw new ServiceError('NOT_FOUND', 404);
      const [row] = await ask(
        `SELECT v.id,${carNames},(SELECT jsonb_build_object('km',o.km,'readOn',o.read_on) FROM car_odometer(v.id) o) AS odometer
         FROM car_shares s JOIN vehicles v ON v.id=s.vehicle_id JOIN vehicle_variants x ON x.id=v.variant_id WHERE s.token=$1 AND v.archived_at IS NULL`,
        [token],
      );
      if (!row) throw new ServiceError('NOT_FOUND', 404);
      const { id, odometer, ...shown } = row;
      const entries = await ask(
        `SELECT topic,CASE WHEN topic='other' THEN category ELSE '' END AS label,${day(`performed_at ${lebanon}`)} AS on,odometer_km AS km,
          (created_at ${lebanon})::date-(performed_at ${lebanon})::date>31 AS later
         FROM maintenance_records WHERE vehicle_id=$1 AND topic<>ALL($2) ORDER BY performed_at DESC,created_at DESC,id LIMIT ${ENTRIES}`,
        [id, ['fuel', 'wash', 'registration', 'inspection', 'insurance']],
      );
      return { car: shown, odometer, entries };
    },
    async calendar(ctx, id, lang) {
      const { odometer, reminders, ...names } = await car(ctx, id);
      return calendar({ car: names, odometer, reminders, lang, day: today() });
    },
  };
}
