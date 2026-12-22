import { dueState, today } from '../../../packages/domain/src/car-book.mjs';

export const CARS = 200;
/** Nobody wants to hear about an oil change at three in the morning. */
export const awake = now => {
  const hour = Number(
    now.toLocaleString('en-US', { timeZone: 'Asia/Beirut', hour: '2-digit', hourCycle: 'h23' }),
  );
  return hour >= 9 && hour < 20;
};
/**
 * One round: looks once a day at each car whose owner takes notifications, with the same rule the screens use, and
 * queues one notice for each car where something has come near or run late. Returns how many cars were looked at.
 */
export function createDueReminders({ client, clock = () => new Date() }) {
  return async () => {
    const now = clock(),
      day = today(now);
    if (!awake(now)) return 0;
    const { rows } = await client.query(
      `WITH cars AS (SELECT DISTINCT r.vehicle_id AS id FROM car_reminders r JOIN vehicles v ON v.id=r.vehicle_id AND v.archived_at IS NULL
         WHERE r.told<>'late' AND (r.checked_on IS NULL OR r.checked_on<$1) AND EXISTS(SELECT 1 FROM push_subscriptions s WHERE s.account_id=v.owner_id) LIMIT ${CARS}),
        looked AS (UPDATE car_reminders r SET checked_on=$1 FROM cars WHERE r.vehicle_id=cars.id AND r.told<>'late'
         RETURNING r.vehicle_id,r.id,r.due_on,r.due_km,r.every_km,r.every_months,r.told)
       SELECT l.vehicle_id AS car,jsonb_agg(jsonb_build_object('id',l.id,'dueOn',l.due_on,'dueKm',l.due_km,'everyKm',l.every_km,'everyMonths',l.every_months,'told',l.told)) AS reminders,
        (SELECT jsonb_build_object('km',o.km,'readOn',o.read_on,'perDay',o.per_day) FROM car_odometer(l.vehicle_id) o) AS odometer
       FROM looked l GROUP BY l.vehicle_id`,
      [day],
    );
    const due = rows
      .flatMap(({ reminders, odometer }) =>
        reminders.map(r => ({ id: r.id, told: r.told, state: dueState(r, odometer, day).state })),
      )
      .filter(r => r.state !== 'fine' && r.state !== r.told);
    if (due.length)
      await client.query('SELECT queue_due($1,$2)', [due.map(r => r.id), due.map(r => r.state)]);
    return rows.length;
  };
}
