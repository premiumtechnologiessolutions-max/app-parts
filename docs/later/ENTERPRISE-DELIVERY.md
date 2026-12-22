# Enterprise delivery and creative asset governance
Status: proposed baseline. No production certification implied.
## Architecture decisions
Modular monolith first; domain ownership and transaction boundaries enforced by dependency rules. Extract services only with measured scaling or isolation need. PostgreSQL source of truth, outbox with at-least-once delivery and idempotent consumers. No distributed transaction assumption.
## Engineering gates
Require protected main, review, reproducible lockfile, lint/typecheck, migration checks, integration tests with PostgreSQL, authorization matrix tests, dependency and secret scans, SBOM, immutable build artifacts, staging smoke tests and rollback rehearsal. Public CI uses synthetic fixtures only. Repository protection and deployment settings remain to be configured.
## Threat model
Protect identity, precise location, payment records, vehicle identifiers and provider documents. Threats: cross-tenant access, forged webhooks, stock races, provider impersonation, malicious uploads, location stalking, insider abuse. Controls: server authorization, signed callbacks, atomic reservation, provider verification, quarantined uploads, expiring location grants, scoped support and audit.
## Reliability objectives (initial proposals)
99.9% monthly availability for core API; p95 read latency under 500ms excluding external providers; RPO 15 minutes and RTO 4 hours subject to infrastructure budget and restore drills. Roadside assistance has human escalation; never promise coverage or ETA without confirmation. Monitor request errors, queue age, payment reconciliation, assignment acceptance and stale inventory.
## Creative production
Original visual family: graphite metallic surfaces, warm neutral studio background, cobalt accents, consistent three-quarter isometric perspective, realistic automotive geometry, no OEM marks. First batch: generic vehicle, brake rotor/caliper, engine, transmission, suspension, battery, filter and wheel. Separate category illustration from technical reference. Generated raster assets are not CAD or interactive 3D meshes. Actual GLB requires mesh creation, topology, UVs, material review, LOD and mobile performance validation.
Asset registry records ID, generation/source, rights review, revision, format, dimensions, size, alt text, intended screen and approval state. No claim of exclusive intellectual property without review.
## Execution protocol
Each continuation delivers a coherent increment, saves source/specification, verifies available results and records unresolved work. Prefer complete vertical slices over disconnected mockups. Do not mark features done until acceptance tests pass.
