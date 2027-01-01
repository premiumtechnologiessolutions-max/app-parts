import { market } from '../../../packages/domain/src/market.mjs';
import { ServiceError } from './service-error.mjs';
/** @param {Pick<import('pg').Pool,'query'>} db */
export function insurance(db) {
  return {
    /** @param {{accountId:string}|null} ctx */
    async ratings(ctx) {
      const { rows } = await db.query(
        'SELECT insurer,count(*)::int AS votes,round(avg(stars),1)::float AS score,max(stars) FILTER(WHERE account_id=$2) AS mine FROM insurer_scores WHERE market=$1 AND EXISTS(SELECT 1 FROM listed_insurers p WHERE p.code=insurer) GROUP BY insurer',
        [market.code, ctx?.accountId ?? null],
      );
      return rows;
    },
    /** @param {{accountId:string}} ctx @param {{insurer?:unknown,stars?:unknown}|null} input */
    async rate(ctx, input) {
      const { insurer, stars } = input ?? {};
      if (
        typeof insurer !== 'string' ||
        !/^[a-z][a-z0-9_]{1,39}$/.test(insurer) ||
        typeof stars !== 'number' ||
        !Number.isInteger(stars) ||
        stars < 0 ||
        stars > 5
      )
        throw new ServiceError('INVALID_SCORE', 422);
      if (stars && !(await db.query('SELECT 1 FROM listed_insurers WHERE code=$1', [insurer])).rowCount)
        throw new ServiceError('INVALID_SCORE', 422);
      if (!stars)
        await db.query('DELETE FROM insurer_scores WHERE account_id=$1 AND market=$2 AND insurer=$3', [
          ctx.accountId,
          market.code,
          insurer,
        ]);
      else {
        const result = await db.query(
          `INSERT INTO insurer_scores(account_id,market,insurer,stars)
   SELECT $1,$2,$3,$4 FROM listed_insurers WHERE code=$3 AND EXISTS(SELECT 1 FROM vehicles WHERE owner_id=$1 AND archived_at IS NULL)
   ON CONFLICT(account_id,market,insurer) DO UPDATE SET stars=excluded.stars,updated_at=now()`,
          [ctx.accountId, market.code, insurer, stars],
        );
        if (!result.rowCount) throw new ServiceError('CAR_REQUIRED', 422);
      }
      return this.ratings(ctx);
    },
  };
}
