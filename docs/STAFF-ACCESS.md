# Live staff access

The live Node service requires both an active device grant and a time-based authenticator code. Authorization is enforced on the server for each administrative request. The public and offline demonstrations and development mode continue to use their isolated demo accounts. Never put real records into those demonstrations.

## Upgrade an existing installation

Before the first update to this release, arrange for a trusted deployment operator and each active staff member to enroll together. Allow for an interruption in administrative access. Keep the provisioning key in a separate protected secret store from the database and its backups. The application and the trusted preparation container need this key. The reverse proxy and the browser do not.

New live deployments generate a random key in the private environment file. On an older site, run the following once from the checkout root on the deployment host, in a private shell with tracing disabled. Check out the new deployment scripts before running the update. The script checks the key before replacing services. An existing empty or invalid setting requires manual correction in the protected file. Never put the setting in source control.

```sh
set +x
umask 077
test -f deploy/.env.live || exit 1
chmod 600 deploy/.env.live
if ! grep -q '^STAFF_AUTH_KEY=' deploy/.env.live; then
  key=$(openssl rand -hex 24) || exit 1
  printf '\nSTAFF_AUTH_KEY=%s\n' "$key" >> deploy/.env.live
  unset key
fi
MODE=live deploy/update.sh
```

For a separately hosted service run the migrations, reapply table grants and provide NODE_ENV=production and STAFF_AUTH_KEY through the platform's secret injection. Use 24–64 random bytes encoded in lowercase hexadecimal. A missing or malformed key leaves staff locked at setup. A health check alone does not validate staff enrollment.

## Enroll or replace a device

1. Redeem the one-time admin invitation on the intended staff browser. Verify the staff member independently and identify the exact account and grant time. The activation link alone cannot open protected pages.
2. Use the following commands in an interactive terminal on the trusted operator host. Choose the minimum scope needed. The enrollment command deliberately displays the new setup key only on a private terminal. Disable recording and clear scrollback. Do not send this secret with an invitation or include it in support tickets.
3. Have the staff member enter it directly in a separate authenticator using TOTP, six digits, SHA-1 and a 30-second interval. Retry setup on the admin page, enter the current code and confirm the expected sections. Ensure device clocks are synchronized.

```sh
export MODE=live
source deploy/lib.sh
dc run --rm --no-deps prepare node scripts/staff.mjs list
dc run --rm --no-deps prepare node scripts/staff.mjs enroll "$ACCOUNT_UUID" "$SCOPE"
```

| Scope | Permitted work |
| --- | --- |
| catalogue | Parts, fitment review and missed searches |
| orders | Order support and cases |
| network | Suppliers, invitations, supplier devices and service listings |
| full | Existing admin tools, including staff revocation. Operations, booking authority and finance still require a separate owner permit. |

One verified browser at a time may use the assigned scope for up to 30 minutes. An enrollment accepts five failed code submissions in a five-minute window. A code can only advance the accepted time step once. A new enrollment replaces the old one, removes elevated access and changes the setup key. Grant renewal also requires enrollment. The operator can replace a lost authenticator using the same command after identity verification. If a browser is lost, revoke its grant from another full administrator first and use a fresh invitation on a trusted device. Recheck any owner permits.

The provisioning root and enrollment identifiers derive the individual keys via HKDF. PostgreSQL stores identifiers, the scope, counters and a session binding. Key rotation invalidates sessions and requires new setup keys for all staff. Protect host access and enrollments. Review the activity log after changes. A restored database can roll back counters and sessions. Rotate the provisioning root and re-enroll staff before a restored installation accepts traffic. TOTP is susceptible to phishing. Rehearse revocation and recovery with the real operators before launch.
