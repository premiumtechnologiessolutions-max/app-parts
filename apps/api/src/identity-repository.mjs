export function createAccountLookup(client, issuer) {
  return async subject => {
    const result = await client.query(
      'SELECT a.id,a.status FROM identity_subjects s JOIN accounts a ON a.id=s.account_id WHERE s.issuer=$1 AND s.subject=$2',
      [issuer, subject],
    );
    return result.rows[0] ?? null;
  };
}
