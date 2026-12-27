# Global platform • engineering record

Base 41d85cb, 26 December 2026. The development line is two commits ahead of main 54dc7ab. No merges. Inspection covers the checkout, route table, public modules, migrations, SQL invariants, generated assets, deploy scripts, checks and open PRs. Archived prototypes and proposed payment and dispatch engines remain isolated.

## Before changes

| Severity | Evidence | Acceptance |
| --- | --- | --- |
| Critical | The old country list controls labels only. No database identity prevents pointing an installation at the wrong store. | Immutable per-database binding, per-connection checks, origin and API boundaries, read-only country previews. |
| Critical | The roadside form collects coordinates although no local dispatcher can accept the request. | Immediate authoritative contacts, history and cancellation, refuse new submissions before collecting location. |
| High | No audited customer complaint path. Public service contact is not an appointment. | Scoped customer requests and attributable operations, no invented dispatch, appointments or refunds. |
| High | Insurance comparisons use floating point, sort only by price and have no quote lifecycle. | Exact minor units, product terms and explicit personal state. |
| High | Fitment conflates reviewer decisions and evidence. International vehicle presence cannot be inferred from name or photo. | Preserve v1 statuses, add explicit basis and provenance, retain transactional rejection. |
| High | No verified production suppliers, live quote authorization, device validation or country legal approvals. | Launch blocked pending evidence per market. |
| High | Both main and the driver branch reported protected=false. The final check excludes secret detection. | Review-only branch, reproducible required check and explicit repository configuration. |
| Medium | Additional search terms and exception states need localized testing. | Measured corpus, bilingual keyboard and viewport coverage. |
| Low | Older design documentation describes superseded assets. | Document actual catalogue and boundaries. |

PR #9 changes the database major version, #10 the Node major, #11 Actions pins and #12 workspace dependencies. Evaluate those independently. #13 adds an in-browser simulated backend. It cannot certify real server behavior. #14 targets main with search, orders and roadside changes. #15 targets #14 with a private expense ledger and language changes, with migration 0056_vehicle_expenses alongside our unrelated 0056_driver. Reconcile the migration names and generated copies before any future integration. No draft is a deployment prerequisite.

## Architecture decision

One release source. Each enabled country owns a dedicated origin, database, login, worker, secrets and backups. The database records the ISO code that identifies the installation. Dial prefixes are branding metadata. No request can select a database. A preview must not read the Lebanese account, catalogue, emergency numbers or price feed. Existing clients without a market header remain valid only within their original deployment. Retain the single-offer, single-currency COD transaction. No basket, conversion, commission, settlement or unapproved payment adapter. Safety and data isolation take priority over enabling another flag.

## Delivery and evidence

[Installation, API and security review](GLOBAL-OPERATIONS.md) · [Country-by-country decisions](COUNTRY-READINESS.md) · [Department assessment and measured tests](ENGINEERING-ACCEPTANCE.md)

The implementation adapts selected code and tests from the garage-first review at 5a3feab and its driver-first base. This is recorded in 49a72c7. The existing driver application remains the parent. Earlier descriptions of the roadside request form and price-ranked quotes are superseded by the safety and coverage flows described here. The old dispatch service is retained only for contract tests and historical cancellation. Its collection path is unreachable through the app and denied by the restricted database role.

### Review corrections

- The second market login could not resolve the other schema at all. Testing a schema-qualified table verifies the explicit permissions error independently of the search path.
- Case review needs a transaction row lock. An immutable table with append-only privileges could not take that lock. Granting a single column for locking and testing the always-reject-update trigger preserves the no-edit rule.
- The home shortcuts and maintenance form both used the same class. The four-column shortcut layout squeezed the maintenance input despite passing the initial rule checks. The form now has its own class and a width assertion.
- On a reused seeded database, four simultaneous layout reservations could consume the entire selected offer. The test now selects an offer with at least five available pieces for the correct vehicle, preserving four independent order states and a separate live checkout.
- Browser request tracing found the emergency prefetch indirectly loaded the maintenance module via appointment date handling. The appointment view now uses the configured market time zone directly. The guest test waits for the full prefetch before checking the request list.
- Shared service and roadside link descriptions now direct people to confirm arrangements themselves and explain that dispatch is unavailable. They no longer claim that a provider was contacted.
- Price rendering in driver screens, insurance records, notification copy and product metadata uses exact integer arithmetic. Large maintenance aggregates remain decimal strings when a JavaScript number could lose precision.

- Query plans for a twenty-thousand-part fixture showed that the original search read all offers and inventory for a single hit. The selective query resolves hit IDs before offer lookups. The benchmark also exercises a missing supplier number and active OEM references.
- A legacy positive could retain the verified status when its evidence was withdrawn, even though the newer UI warned about the missing basis. The listing, detail, buyer filters and receipt now distinguish an attributed review, active source, supplier-specific statement and an unsupported match. Any reviewed negative prevents a positive presentation, even for a direct detail link.
