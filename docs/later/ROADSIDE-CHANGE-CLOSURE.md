# Change-order closure

A pending sealed scope proposal blocks resumption; a merely elapsed deadline
does not implicitly grant approval or unblock work. Migration 0044 introduces
immutable withdrawal (by the active author/assigned technician) and expiry
(by an internal system command after the server-clock deadline). Neither is a
customer decision or a price authorization.

The command locks the request, assignment and change proposal, writes a
terminal record and event, and advances the request revision. Closure and
decision inserts serialize on the same proposal row; the database rejects
both terminal records for one proposal. Existing approved prices are unaffected.
Customer release and technician resume exclude explicitly closed proposals,
while retaining all ownership, safety, version and pending-scope checks.

The integration fixture covers actual creation, sealed approval, withdrawal,
expiry, authorization, direct terminal-record conflicts and safe resumption.
An internal bounded expiry-batch adapter and withdrawal adapter are implemented; no scheduler or public route is enabled yet. Expired records require
explicit closure; legacy unsealed proposals require operations review.
