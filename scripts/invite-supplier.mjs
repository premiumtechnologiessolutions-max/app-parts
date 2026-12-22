// Usage: node scripts/invite-supplier.mjs "Supplier name" [https://your-site]
// Creates (or reuses) an active supplier and prints a single-use link valid for 7 days.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashToken, newToken } from '../apps/api/src/session.mjs';
const [name, origin = 'http://127.0.0.1:3000'] = process.argv.slice(2);
if (!name?.trim()) {
  console.error('Usage: node scripts/invite-supplier.mjs "Supplier name" [origin]');
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  const found = await db.query("SELECT id FROM organizations WHERE name=$1 AND status='active'", [
    name.trim(),
  ]);
  const id =
    found.rows[0]?.id ??
    (
      await db.query("INSERT INTO organizations(id,name,status) VALUES($1,$2,'active') RETURNING id", [
        randomUUID(),
        name.trim(),
      ])
    ).rows[0].id;
  const token = newToken();
  await db.query(
    "INSERT INTO supplier_invites(token_hash,organization_id,expires_at) VALUES($1,$2,now()+interval '7 days')",
    [hashToken(token), id],
  );
  // The token sits in the fragment, so it never reaches server or proxy logs.
  console.log(`${origin}/supplier#invite=${token}`);
} finally {
  await db.end();
}
