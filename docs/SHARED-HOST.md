# Private origin on a shared host

Use this option for a new production installation when an existing HTTPS proxy runs directly on the host. The deployment starts a Lebanon application and PostgreSQL under the separate Compose project `961-private`. It publishes one HTTP socket on IPv4 loopback. The included Caddy proxy stays disabled. This option makes no DNS, firewall or existing proxy changes.

## Check capacity and isolation first

Use Docker Engine 28 or later and a current Compose plugin with support for `!reset`. Older Docker releases could expose loopback-published ports to the local network. Keep port 19610 closed at the cloud and host firewalls. Use a dedicated machine instead if other local users or processes are untrusted. A local process can reach the origin, including its trusted forwarding headers. A proxy in a separate container has a different loopback interface.

Confirm the project name and local port are unused. Check actual CPU, memory and disk headroom through a representative peak before proceeding. Limits for the database, app, preparation and backup containers are respectively 1 GiB, 512 MiB, 512 MiB and 256 MiB, with CPU ceilings of 1, 1, 1 and 0.5 cores. Allow additional capacity for builds, the host, other services, backups and a second copy of the database for recovery. These limits do not reserve capacity or limit the image builder. Monitor disk usage and clean up only verified obsolete project images.

## Start the private service

Use a separate checkout of the approved revision. Replace the sample name with the intended HTTPS hostname.

```sh
deploy/setup.sh live parts.example.org --private
curl --fail --noproxy '*' http://127.0.0.1:19610/health/ready
curl --fail --noproxy '*' http://127.0.0.1:19610/health/version
```

Keep the generated `deploy/.env.live` protected and its project name unchanged. Repeat setup with the same arguments. Use the normal `deploy/update.sh`, `deploy/stop.sh`, `deploy/admin-link.sh` and `deploy/restore.sh` scripts. They read the listener choice from the saved project name. Use `deploy/backups/961-private` for this installation. Never run a bare Compose startup or change the project name to switch listeners. See [archive recovery](HOSTING.md#restoring-a-verified-archive) and [encrypted off-site backups](OFFSITE-BACKUP.md).

## Verify HTTPS before releasing traffic

Use a separate HTTPS virtual host for the exact name with an independently verified certificate. Keep that host restricted to authorized reviewers throughout acceptance. Preserve the path and query for all requests. The app trusts the last address in `X-Forwarded-For` for request limits. The existing proxy must overwrite that header with the verified client IP. If another edge is present, trust only explicitly authenticated upstreams when determining that IP.

An example Nginx location inside that virtual host follows.

```nginx
location / {
    proxy_pass http://127.0.0.1:19610;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_cache off;
}
```

Validate the existing proxy configuration before any approved reload. Check HTTPS redirection, HSTS, the release commit, database readiness and an unchanged response from the other virtual hosts. Enroll [staff](STAFF-ACCESS.md), verify private owner and separate driver access, and rehearse recovery before enabling public traffic. Roll back routing by removing only the new virtual host using the proxy owner's normal process.
