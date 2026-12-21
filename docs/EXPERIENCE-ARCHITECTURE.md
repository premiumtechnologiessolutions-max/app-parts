# Experience architecture — customer and provider journeys
Proposed specification, not validated with users.

## Navigation and screen contracts
Each screen defines actor, entry point, query, mutation, permissions, loading/empty/error/offline states, analytics and acceptance tests.
Customer tabs: Explore, Garage, Services, Orders, Account. Persistent accessible roadside help; emergency flow never requires browsing the catalog.
| Screen | Primary action | Data / contract | Failure handling |
|---|---|---|---|
| Explore | Search parts | GET parts, active vehicle context | Preserve query; distinguish no results from network failure |
| Vehicle setup | Save variant | POST vehicles | Unknown engine prompts clarification, no guessed fitment |
| Garage | Review history | GET own vehicle/events | Empty history invites adding receipt; private by default |
| Vehicle explorer | Select component | GET component taxonomy | Accessible list alternative; decorative 3D not evidence |
| Search results | Filter offers | GET offers by part/variant | Unknown fitment labeled, stale prices timestamped |
| Offer detail | Reserve | POST reservations | Stock conflict refreshes offers; show full price and condition |
| Checkout | Confirm order | POST orders, payment intents | Preserve draft, idempotent retry, no fake success |
| Order detail | Track or request return | GET order; POST return request | Show confirmed fulfillment only |
| Roadside triage | Request assistance | POST service requests | Immediate danger directs to emergency services; location consent optional with manual alternative |
| Dispatch tracking | Review provider quote | GET request; POST quote acceptance | No provider: escalate or cancel; ETA only when confirmed |
| Workshop | Book approved quote | POST booking | Explain changed price and require renewed approval |
| Account | Manage privacy | GET/PATCH account | Export/deletion request with legal retention explanation |

## Provider and operations
Supplier desktop: inventory, offers, orders, returns, settlement. Mechanic mobile: availability, assigned jobs, assessment, quotes, evidence, completion. Dispatcher desktop: queue, qualification filters, assignment conflicts, escalations, event timeline. Finance: reconciliation, exceptions, dual approval for sensitive adjustments. Support: case-scoped access and audit.
## Interaction contracts
Never use optimistic success for payment, stock reservation, or dispatch acceptance. Disable duplicate submit while pending but allow safe retry with stable idempotency key. Preserve drafts without storing precise location or sensitive payment details unnecessarily. Explicitly show stale data. Arabic RTL and English; local currency and units; keyboard navigation, focus restoration, reduced motion, accessible live status.
## Design production
Create original asset brief only after screen inventory and content hierarchy review. Each asset has ID, source/provenance, license, version, format, size budget, alt text and fallback. SVG icons; WebP/AVIF illustrations; GLB models with LOD and accessible list fallback. No decorative 3D used as verified fitment evidence.
## Validation
Test first-time vehicle setup, wrong fitment, last-stock race, failed payment, offline retry, no available provider, quote revision, cancellation, Arabic layout and assistive technology. Measure completion rate, time to task, error recovery and accessibility; targets to be set after baseline pilot.
