# App Parts — Engineering foundation

Status: proposed architecture; implementation and validation pending.

## Product boundaries
Vehicle garage and service history; parts catalog and fitment; supplier offers; service bookings; roadside dispatch; remote assistance; payments and administration.

## Architecture
TypeScript monorepo, Next.js web, React Native mobile, NestJS API, PostgreSQL, Redis queues, S3-compatible object storage. Begin as a modular monolith with explicit domain boundaries. Extract services only when justified by measured load or operational isolation.

## Invariants
Fitment must be verified or explicitly unknown. Money uses integer minor units and currency codes. Orders and dispatch transitions are authorized server-side and audited. Payment callbacks require signature verification and idempotency. Location sharing requires consent and expires. Emergency guidance must prioritize personal safety and qualified assistance.

## Release gates
Lint, type checks, unit and integration tests, migration validation, dependency review, authorization tests, accessibility and recovery checks. No production readiness claim without evidence.
