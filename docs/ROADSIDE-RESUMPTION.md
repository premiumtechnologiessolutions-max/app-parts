# Controlled resumption
The internal transaction permits the assigned verified technician to resume
stopped work only after a fresh latest safe assessment, current version and
resolution of all change proposals. Prior stop details are preserved in
immutable resumption history. Migration 0043 adds a separate customer release
for customer stops, tied to the exact stop and assessment at the resulting
revision; the customer release itself never restarts work. A newer evaluation,
intervening revision or reasserted customer stop invalidates the old consent.
Expired undecided changes still block resumption until explicit closure.
This does not authorize new scope or certify physical safety. Operations
review, runtime grants, public routes and real dispatch remain release gates.
