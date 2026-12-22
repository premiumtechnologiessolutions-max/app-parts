// Usage: node scripts/invite-admin.mjs "Your name" [https://your-site]
// Prints a single-use link, valid for one hour, that makes the device it is opened on an admin for thirty days.
// There is no other way in, so whoever can run this decides who runs the site.
import pg from 'pg';
import { hashToken, newToken } from '../apps/api/src/session.mjs';
const [name, origin = 'http://127.0.0.1:3000'] = process.argv.slice(2);
if (!(name?.trim().length >= 2 && name.trim().length <= 60)) {
  console.error('Usage: node scripts/invite-admin.mjs "Your name" [origin]');
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  const token = newToken();
  await db.query(
    "INSERT INTO admin_invites(token_hash,name,expires_at) VALUES($1,$2,now()+interval '1 hour')",
    [hashToken(token), name.trim()],
  );
  // The token sits in the fragment, so it never reaches server or proxy logs.
  console.log(`${origin}/admin#invite=${token}`);
} finally {
  await db.end();
}
