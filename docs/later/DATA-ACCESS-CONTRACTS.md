# Data architecture and access contracts — proposed v1

## Relational model
All identifiers UUID; timestamps UTC; foreign keys enforced; destructive deletion restricted for financial and audit records.
- accounts(id); organizations(id); memberships(account_id, organization_id, role), unique account/organization/role.
- vehicle_variants(id, make, model, year, engine_code); vehicles(id, owner_id, variant_id); maintenance_events(id, vehicle_id, service_order_id).
- parts(id, manufacturer_id, manufacturer_part_number), unique manufacturer/number; fitment_evidence(id, part_id, variant_id, status, source, revision), unique part/variant/source/revision. Conflicting evidence requires review, never automatic verified status.
- offers(id, supplier_id, part_id, condition, currency, unit_minor, version); inventory(offer_id, on_hand, reserved), check 0 <= reserved <= on_hand; reservations(id, offer_id, quantity, expires_at, state).
- orders(id, buyer_id, currency, state, version); order_lines(id, order_id, offer_id, quantity, unit_minor_snapshot); fulfillment(id, order_id, state).
- providers(id, organization_id, verification_state); provider_capabilities(provider_id, trade); service_requests(id, customer_id, vehicle_id, state, version); assignments(id, request_id, provider_id, state); quotes(id, request_id, revision, currency, total_minor, state); work_evidence(id, request_id, media_id).
- payment_intents(id, order_id or request_id, currency, amount_minor, state); provider_events(provider, external_id), unique pair; journal_entries(id, currency, reference); journal_lines(entry_id, account_id, signed_minor); balanced posting enforced transactionally.
- media(id, owner_id, object_key, retention_until); audit_events(id, actor_id, action, target_id, correlation_id); outbox(id, event_type, payload, published_at).
Use partial unique index for one active assignment per request. Reservation release and stock consumption must be atomic. Ledger is append-only with reversals.

## Access matrix
Customer: own garage, orders, requests and quotes; public verified offers; approve own quote.
Supplier: own organization offers, inventory and allocated fulfillment; minimum buyer information needed to fulfill.
Mechanic/tow operator: assigned jobs only, time-limited location access, submit quotes and evidence; cannot approve own quote.
Dispatcher: assigned operational region, matching and escalation; cannot post financial adjustments.
Finance: reconciliation and authorized refunds; no unrestricted vehicle location access.
Support: case-scoped access with reason; administrator: explicit elevated permissions and audited changes.
Default deny; derive actor and organization from authenticated session, never client-supplied ownership. Enforce on every object lookup and mutation.

## API contracts
/v1/vehicles; /v1/parts?vehicleId=; /v1/offers; /v1/reservations; /v1/orders; /v1/service-requests; /v1/service-requests/{id}/assignments; /v1/quotes/{id}/accept; /v1/payment-intents; /v1/webhooks/{provider}.
Mutations require authorization, schema validation, idempotency where retryable, expected version for competing transitions. Return 409 for stale versions or unavailable stock; 422 for invalid business transitions; 404 for inaccessible object where enumeration risk exists. Never trust client totals.

## Failure scenarios and acceptance
Concurrent reservation: only available stock reserved. Duplicate payment callback: exactly one ledger effect. Provider cancels: reassign with customer notification, no invented ETA. Offline retry: same idempotency key returns same outcome. Expired location: provider cannot retrieve. Cross-tenant identifier: denied. Worker crash after publish: consumer deduplicates event. Restore test: verify database, media references and ledger balance.
