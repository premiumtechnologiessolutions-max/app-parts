# Roadside safety interlock

Migration 0041 atomically records a technician's reassessment and pauses a
running execution on either `unsafe` or `unknown`. The request row and
assignment row are locked first, following the established aggregate lock
order. One request revision covers both actions; the outbox stop event links
the triggering assessment. Existing stops retain their actor, time and reason.

A subsequent safe assessment does not restart work. A separate explicit
resumption still requires the latest fresh safe assessment, verified provider,
current request version and resolution of pending change proposals. Customer
stops remain blocked without the separate version-bound customer release in
migration 0043. That grant does not weaken the safety checks.

The automated PostgreSQL fixture exercises rejected stale/unauthorized
assessments, unsafe pause and event, rejection of unsafe resumption, explicit
safe resumption and preservation of customer stops. This is software state,
not proof of physical safety or technician behavior. Production authorization,
event delivery and user-facing road safety flow remain separate release gates.
