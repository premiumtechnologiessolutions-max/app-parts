# Customer-controlled roadside resumption

A customer's stop is a hold, not a canceled order or a refund. A technician
cannot clear one by recording a safe assessment. Migration 0043 introduces a
separate, immutable customer authorization tied to the exact assignment, stop
timestamp, newest safe assessment and resulting request revision. No work is
resumed by granting consent. A subsequent explicit technician resume must
still pass provider verification, current version, fresh safety assessment,
and unresolved-change checks. It links to that exact consent in immutable
resumption history. Any intervening request revision invalidates the grant.

An active customer may reassert a stop even when work is already paused;
previous stop facts are preserved in immutable escalation history, a new stop
marker is set and the revision is advanced. This invalidates outstanding
consent and enables a customer to reinforce a technician's safety stop.
The technician cannot reassert an existing stop or release it as the customer.

Internal API adapters bind identity from authenticated context, validate the
request shape and send parameterized SQL. No public route, notification
delivery, physical-safety certification or real dispatch has been enabled.
Expired unresolved changes remain blocking until explicitly closed by the
0044 expiry/withdrawal commands. Scheduling, operational access controls and
production user experience are separate gates.
