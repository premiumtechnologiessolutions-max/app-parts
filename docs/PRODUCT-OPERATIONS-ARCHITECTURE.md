# Product and operational architecture v1
Proposed baseline; not implemented or validated.

## Actors and boundaries
Vehicle owner, fleet manager, supplier, mechanic, tow operator, dispatcher, support, finance and platform administrator. Organizations have scoped memberships; staff permissions are least privilege. Provider onboarding verifies identity, trade capability, service coverage and documents before activation.

## Product modules
Identity and consent; vehicle garage and maintenance history; vehicle taxonomy and fitment evidence; parts catalog and supplier offers; inventory reservations; checkout and fulfillment; workshop bookings and quotes; roadside dispatch; payments and reconciliation; disputes and support; notifications; reporting and audit.

## Critical workflows
Parts: identify vehicle -> search -> evaluate fitment evidence -> compare offers -> reserve stock with expiry -> quote total -> payment or approved cash method -> fulfillment -> delivery -> return/dispute.
Roadside: safety triage -> consent/location -> request -> qualified provider matching -> provider acceptance -> confirmed quote/ETA -> arrival evidence -> authorized work -> completion -> settlement. No provider available: escalate to human dispatch, offer cancellation; never fabricate ETA.
Workshop: symptoms -> assessment -> itemized quote -> customer approval -> booking -> work evidence -> additional approval if scope changes -> completion -> vehicle history.
Payments: create intent with idempotency key -> verified callback -> ledger posting -> reconciliation -> payout/refund. Never infer payment from client redirect.

## Data and consistency
PostgreSQL authoritative; UUID identifiers; organization/owner scoped access; unique provider event IDs; immutable order price snapshots; optimistic versions for transitions; transactional outbox. Redis for ephemeral cache and queues only. Object storage for private media with signed expiring access, content validation and retention policy. Search index is derived and rebuildable.
Fitment status: verified, incompatible, unknown; evidence source and revision mandatory for verified claims. Inventory quantities nonnegative; reservations atomic; all financial entries balanced per currency.

## Interfaces and resilience
Versioned OpenAPI; structured errors; pagination; request correlation; rate limits; idempotency on mutations; retry with bounded backoff and dead-letter handling. Provider location expires; notification delivery failure does not roll back accepted transactions. Backups and restore drills before launch.

## UX and creative system
Mobile-first customer experience, desktop-first operations; Arabic RTL and English; accessible controls, slow network recovery, clear price and availability provenance. Original SVG icons, illustrations and optimized GLB models after visual direction approval; no technical fitment claims from decorative models. Maintain asset provenance, license, version, alt text and size budget.

## Delivery gates
1. Domain contracts and threat model.
2. Database migrations and authorization tests.
3. Vertical slice: vehicle -> fitment -> offer -> reservation.
4. Vertical slice: roadside request -> dispatch -> completion.
5. Payments sandbox and reconciliation.
6. Usability, accessibility, performance, security and recovery validation.
7. Controlled pilot with real verified providers before public launch.
