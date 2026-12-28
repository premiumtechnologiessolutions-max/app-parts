// node-postgres's way of asking, answered by a PostgreSQL inside this process or this browser tab.
import { PGlite } from '@electric-sql/pglite';

const asIs = v => v;
// node-postgres hands large whole numbers and money over as text, so that nothing is rounded.
const parsers = { 20: asIs, 1700: asIs };
export const clientOf = db => ({
  async query(text, values = []) {
    // Several statements at once, as in a migration, go another way than one with values.
    const r =
      !values.length && /;\s*\S/.test(text)
        ? ((await db.exec(text, { parsers })).at(-1) ?? { rows: [] })
        : await db.query(text, values, { parsers });
    return { rows: r.rows, fields: r.fields, rowCount: r.affectedRows || r.rows.length };
  },
});

/** For the scripts that prepare a database, run with `--import ./apps/demo/stand-ins/embedded.mjs`. */
export class Client {
  async connect() {
    const { pg_trgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
    this.db = await PGlite.create(process.env.DEMO_DATABASE, { extensions: { pg_trgm } });
  }
  query = (text, values) => clientOf(this.db).query(text, values);
  end = () => this.db.close();
}
export default { Client };
