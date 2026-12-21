// Inject a PostgreSQL-compatible query client. No SQL interpolation.
export function createVehicleRepository(client) {
  return {
    async findOwned(id, ownerId) {
      const result = await client.query(
        'SELECT id, owner_id AS "ownerId", variant_id AS "variantId", nickname FROM vehicles WHERE id = $1 AND owner_id = $2',
        [id, ownerId],
      );
      return result.rows[0] ?? null;
    },
  };
}
