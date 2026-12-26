import { market } from '../../../packages/domain/src/market.mjs';
import { ServiceError } from './service-error.mjs';
export function insurance(db) {
  return {
    async ratings(ctx) {
      const { rows } = await db.query(
        'SELECT insurer,count(*)::int AS votes,round(avg(stars),1)::float AS score,max(stars) FILTER(WHERE account_id=$2) AS mine FROM insurer_scores WHERE market=$1 GROUP BY insurer',
        [market.code, ctx?.accountId ?? null],
      );
      return rows;
    },
    async rate(ctx, input) {
      const { insurer, stars } = input ?? {};
      if (!market.insurers.includes(insurer) || !Number.isInteger(stars) || stars < 0 || stars > 5)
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
   SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM vehicles WHERE owner_id=$1 AND archived_at IS NULL)
   ON CONFLICT(account_id,market,insurer) DO UPDATE SET stars=excluded.stars,updated_at=now()`,
          [ctx.accountId, market.code, insurer, stars],
        );
        if (!result.rowCount) throw new ServiceError('CAR_REQUIRED', 422);
      }
      return this.ratings(ctx);
    },
  };
}
