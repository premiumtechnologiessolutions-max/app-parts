export function createGarageRepository(client) {
  return {
    async listOwned(ownerId) {
      const r = await client.query(
        'SELECT id,variant_id AS "variantId",nickname FROM vehicles WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',
        [ownerId],
      );
      return r.rows;
    },
    async insertOwned({ id, ownerId, variantId, nickname }) {
      const r = await client.query(
        'INSERT INTO vehicles(id,owner_id,variant_id,nickname) SELECT $1,$2,id,$4 FROM vehicle_variants WHERE id=$3 RETURNING id,variant_id AS "variantId",nickname',
        [id, ownerId, variantId, nickname],
      );
      return r.rows[0] ?? null;
    },
  };
}
