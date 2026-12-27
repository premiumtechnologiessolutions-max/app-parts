# Installation, safety and recovery

Updated 27 December 2026. This is a review build. Keep live deployment, communications and commerce disabled until the [country gates](COUNTRY-READINESS.md) and operational acceptance are signed. The defaults support the existing Lebanon deployment. The public preview explicitly serves no application API.

## Map and ownership

| Boundary | Implementation | Responsibility |
| --- | --- | --- |
| Public shell | apps/web/public, js/app.js, locales, views, service worker | Native ES modules, responsive controls, focus, offline public resources, in-tab drafts and device-local user choices |
| Server | apps/api/src/bootstrap.mjs, application.mjs, country-site.mjs, app-routes.mjs | Deployment identity first, static site, sessions, schema validation, write header, throttling and typed service errors |
| Business rules | packages/domain/src, browser copies via npm run share | Terminology, source validation, fitment, maintenance, exact money and immutable public market configuration |
| Data | packages/catalog, scripts/import-cars.mjs, database/migrations | Model references, installation binding, constraints, identity, stock, evidence and history |
| Presentation assets | packages/design-tokens, packages/assets, apps/web/public/img | Tokens, original photographic references and credits. Generated assets and archived prototypes remain separated from transactional code |
| Operations | scripts/table-rights.mjs, deploy, .github/workflows | Role grants, runtime, migrations, CI, backup and restore. No production dependency on packages/later |

New code keeps the modular monolith. Files follow existing design tokens, Arabic and English resources, logical direction, native buttons, keyboard activation, visible status text, reduced motion and responsive grids. The country document never boots the SPA. The browser carries the Lebanese market in X-Market and checks returned configuration. The selector does not change the ownership of an account or copy any record. The header is a consistency check. The database, credentials and origin enforce isolation.

## Country onboarding

1. Obtain a verified ISO identity, language and script coverage, dial plan, currency register, zone, units and independent public name. Add the immutable pack to packages/domain/src/market.mjs. Use a distinct brand even for shared numbering plans. Never use a calling prefix as a tenant key.
2. Supply reviewed local address, regional data, vehicle provenance, terminology, registration, emergency, tax, onboarding, delivery, communication, policy, consent, support and retention settings. Null or empty means unavailable. No fallback to Lebanese facts. Keep private agreements, service keys, references and raw evidence outside the public pack. Run npm run share and the country tests.
3. Create an empty dedicated PostgreSQL 16 database on a dedicated instance, with its own backup policy and network. Set MARKET_CODE to the ISO value and MARKET_MODE to preview for preparation and runtime. Use a secret manager to supply owner DATABASE_URL and a dedicated APP_DB_PASSWORD of at least 24 URL-safe characters for preparation. Run npm run migrate twice and node scripts/grant-app.mjs. Never import the LB catalogue, issue invitations or seed a preview. A partially migrated new preview refuses a relabel. Investigate the failed migration and recreate only the verified empty preview if needed.
4. Discard owner credentials from the runtime. For Jordan, for example, use the preview_jo login on that database with MARKET_CODE=JO, MARKET_MODE=preview and NODE_ENV=production. Run node apps/api/src/bootstrap.mjs directly behind an isolated HTTPS origin. Turn off DEMO_DATA, PHONE_CODES, VAPID and all message integrations. The existing Lebanon Docker entrypoint and compose preparation import Lebanese cars. Override the command for preview installations. Never reuse an existing app origin, cookies, service workers, backups or database cluster logins across installations. In particular the role names are cluster-wide.
5. Verify /health/live, /health/ready, /health/version, /?lang=ar and /?lang=en. Check that /v1/shop/config, /v1/session, /sw.js and /roadside are refused. Verify a mismatched X-Market returns 409 and the wrong database fails to start. Preview is informational only.
6. Record a verified and current approval for each of the 18 requirements. The blockers function requires dates, an HTTPS source, responsible owner, verified confidence and approval. It is a readiness report, not a permission to launch. Non-LB active mode is independently denied in code. Before allowing another release, review and implement the local application adapters, contracts, account and recovery journeys, regional data, support, monitoring and country-specific tests. The current transaction implementation is LB-only. Require a reviewed release change as well as valid evidence. Never route a country to the LB backend by changing a flag.

## Schema and API changes

| Migration | Behaviour and boundaries |
| --- | --- |
| 0057 | Single immutable installation_market. Existing installs bind to LB. Non-LB initialisation requires an empty database. Vehicle variants and insurer scores reference the binding. A pool connection checks identity before use. |
| 0058 | Private vehicle_expenses with an owner check, date index and per-vehicle UUID idempotency. USD cents and whole LBP for user-entered expenses, separate sums and annual export. No exchange rate. Maintenance payments are counted once from the book. Sharing omits the private ledger. |
| 0059 | Unique case per order and kind. Buyer can file a complaint. Returns and warranty requests require delivery. Review must precede closure. Case steps are append-only with actor, time, outcome and an admin log in the same transaction. One column update grant enables the PostgreSQL row lock, while the keep_cases trigger rejects all actual updates. No funds, stock, eligibility or order status are changed. |
| 0060 | Curator-only catalogue_sources, variant_specs, documented_fitment and part_references, plus current_catalogue_sources. Record version, publisher, HTTPS provenance, reviewer, timestamp and review deadline. Source withdrawal or expiry makes the material ineligible. These tables ship empty. Link independent evidence to an active reviewed record only after validating source, variant and document locator. No licensed VIN or trim data is implied. |
| 0061 | An operator records a service_mandate after validating control, scope and consent, referencing the exact listing check, verified organisation, independent approving account, private evidence reference and expiry. Listing edits, suspension, hiding, expiry or revocation prevent new bookings. Owner-only mandate writes. Visits have unique active times per mandate and per driver, state checks and history. No dispatch or transmission of coordinates. |

All write endpoints use the existing session, content type, application write header and rate controls. Keep the existing success and error envelope. New fields are additive. Public versioned assets remain immutable and the old LB client may omit X-Market. The deliberate safety change for unsupported dispatch is described below.

| Route | Contract |
| --- | --- |
| GET /markets or /markets/{ISO}?lang=ar or en | Standalone public selector. Unknown country returns 404. Preview market requests never read a customer session. |
| GET /v1/shop/config | Adds market. X-Market or market query mismatch returns 409. Disabled preview APIs return 403. |
| GET /v1/shop/vehicles/years | Adds source, market and up to 50 sourced specifications per variant. Curated model years can be broad candidates. A driver's engine selection is separate from confirmed data. |
| GET /v1/shop/parts and /v1/shop/parts/{id} | Keeps v1 fit. Adds fitBasis for documented, reviewer, supplier, unverified and incompatible. Part number search includes current OEM and manufacturer references. Side is an optional textual filter. An incompatible decision suppresses listing and blocks vehicle-bound checkout. A disagreement is never a guarantee. Browser list cache may lag admin changes from another process by up to the memo TTL. |
| GET or POST /v1/me/cars/{id}/expenses, DELETE .../expenses/{expense} | Owner-only. Input fields id, category, currency, amount string, on. Read by month YYYY-MM and zero-based page. Write retry with identical UUID and payload is idempotent. |
| GET or POST /v1/me/orders/{id}/cases | Body contains kind only. Repeat opens return the same case. Read is owner scoped. A queue failure leaves order tracking usable. |
| GET /v1/admin/cases?page=1, POST /v1/admin/cases/{id} | 25 open cases per page. Excludes buyer and seller conflicts. Review action first, followed by contact_supplier, outside_terms or resolved. No customer address, contact or payment credentials. |
| GET /v1/supplier/performance | Active membership only. Rolling 30-day placed, delivered, cancelled and awaiting counts by shop. No sales revenue, estimated profit or inferred settlement. |
| GET /v1/shop/places | Returns at most eight upcoming available slots per listing in the selected category. A contact check does not authorise scheduling. |
| GET /v1/me/visits, POST /v1/me/visits/{id} | Own appointments, requested or cancelled. Acceptance requires an authorised provider action. No phone number or personal vehicle details disclosed to the provider. |
| GET /v1/supplier/visits, POST /v1/supplier/places/{mandateId}/slots, POST /v1/supplier/visits/{id} | Mandated member publishes a kind, Beirut day and integer hour within the next 90 days. No towing slots. Available can be removed. Requests can be accepted or declined. Accepted visits can be cancelled or marked completed once due. Concurrent and stale writes return 409. Refresh for status. |
| POST /v1/me/roadside | Authenticated callers receive 503 DISPATCH_UNAVAILABLE before the body is read. Old request history and cancellation remain. No automatic dispatch, WhatsApp or provider messages. |

Personal quote storage has no network endpoint. Values are integer USD cents, keyed by country, car or guest, coverage and company. Valid old dollar entries are interpreted on read and upgraded on the next save. Missing deductibles and limits remain unknown. Zero is meaningful for a deductible. A request or receipt is recorded by the user. The provider has not confirmed it. The quote message is copied only at the driver's request.

## Security review and operations

| Area | Controls checked | Residual requirement |
| --- | --- | --- |
| Identity and sessions | Device session digest, active-account check, expiry, revocation, secure production cookie, one-time invitation flow and admin expiry. Cross-origin writes require app headers and same-origin handling. | Step-up authentication, privileged account recovery, re-verification and fraud monitoring before production. |
| Access and tenancy | API masks unauthorised admin and owner access. Membership gates orders, metrics and service slots. Queue omits delivery PII. SQL grants separate owner, web and preview. | Shared LB role still depends on server predicates. No claim of database row-level security. Review access changes and segregate privileged duties. |
| Injection and rendering | Parameterised values, fixed filters, escaped HTML templates, CSP and request validation. No arbitrary inbound URL fetching for country sources. | Manual security review remains required for integrations. Use a network allowlist and verified webhook destinations. |
| Uploads and storage | Owner photograph is decoded and kept locally, with a removal action. No server photo upload. Saved quotes and contacts can persist on the device. Shared book omits expenses. | Explain shared-device risk, review browser backups, implement approved retention and account erasure across backups. Never enter sensitive medical or payment information in quote notes. |
| Abuse and data minimisation | Address and account limits, idempotent checkout, row locks, named transitions, conflict checks, structured case codes. No new roadside location collection. | Existing historical coordinates require controlled review. Define removal windows with counsel, account for holds and backups. Add no-show limits, evidence of customer contact, moderation and dispute appeal before public appointments. |
| Secrets and telemetry | Runtime environment, redacted scanner, no tokens in screenshots or test reports published to the repository. Server logs use request IDs and SQLSTATE. | Rotate credentials, centralise secrets, review access to CI artifacts, monitor anomalous failed codes, denied roles, error spikes and delayed jobs. |
| Recovery | Additive migrations, checksums, separate preparation, backup/restore procedure and logged version. | Encrypt off-site, verify key recovery, test regional failover and set RPO/RTO with real owners. No production drill was performed. |

Before launch, run private health probes each minute. Page on two failed readiness probes, unexpected market or release, overdue backups beyond 26 hours, reconciliation anomalies or any duplicate charge. Triage sustained 5xx above 1% or p99 above one second over five minutes, pending order queues, expired provider mandates and notification retries. These are proposed initial thresholds. They are not measurements of a deployed monitoring service.

## Release and rollback

1. Use a dedicated staging origin and database. Record git SHA and schema level. Review the diff and grants, create a protected dump, restore to an isolated instance and verify market, counts, sessions and test orders. See [HOSTING.md](HOSTING.md) and deploy/test.sh. The latter is destructive and only runs on clean CI hosts.
2. Use the existing LB preparation sequence. Install the lockfile with npm ci --ignore-scripts. Run npm run migrate twice as owner. Run npm run cars for LB only, then node scripts/grant-app.mjs. Drop all owner credentials from the app. Start as app_web with NODE_ENV=production, the canonical SITE_URL and actual secrets only in the secret store. Disable demo/test codes and push test origins. The CI demo is an isolated service.
3. Stop on any wrong-market result. Check readiness, version, cookie flags, fresh browser launch, service worker update, role restrictions and key journeys. Never enable an external integration as part of this procedure.
4. On regression freeze writes and workers, capture the release, request IDs and reconciliation positions. Use the recovery path in deploy/update.sh. On failed health checks it retags the previous image as current and recreates the app without running older preparation against the expanded schema. For a manual rollback use the same recorded image and health checks. Reapply rights deliberately. Preserve the dispatch block at the reverse proxy if reverting to the earlier roadside UI. Preserve new case and visit queues for manual follow-up. Reconcile pending reservations, open support and messages before resuming.
5. Restore only for verified corruption. Test the backup with deploy/restore.sh on a separate isolated clone, verify ISO identity and migration checksums, audit totals and recover post-backup writes with an operator before cutover. Never blindly replace current order or financial history. Document incident ownership and customer communications. No automatic downgrade or destructive down migration.

## Merge gates

Checks runs on pull requests and pushes to main. Everything passed depends on Code, Database, all browser groups and both deployment machines. Code includes a pinned, checksum-verified Gitleaks scan of tracked source, ESLint, Prettier, TypeScript, production dependency audit, ShellCheck and tests. Security runs separate CodeQL jobs for JavaScript/TypeScript and Actions. Source scanning does not prove all historical commits are free of secrets.

For a protected target, use GitHub Settings → Rules → Rulesets → New branch ruleset. Target the exact ref and require status check “Everything passed” from GitHub Actions (integration 15368). Require up-to-date branches. Check the effective rules through the API. For main, review the default branch policy separately with the repository owner, including external CodeQL requirements. Avoid path filters or draft skips on required workflows.

On 27 December 2026, [ruleset 30611066](https://github.com/premiumtechnologiessolutions-max/app-parts/rules/30611066) was enabled and verified through the effective branch rules endpoint. It targets only refs/heads/codex/961-driver and requires the strict GitHub Actions check above. No rules were changed for main or for the working branch. The aggregate is a CI gate and does not grant permission to deploy.
