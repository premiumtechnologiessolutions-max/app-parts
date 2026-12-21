# Product design production contract v1
Status: proposed. Brand identity and usability validation pending.

## Visual system
Use a restrained automotive editorial identity: graphite, warm neutral, cobalt action, semantic red only for danger. Typography must support Arabic and Latin with equivalent hierarchy. Use an 8-point spacing rhythm with 4-point exceptions; 44px minimum touch targets; WCAG AA contrast. Avoid decorative dashboards, gratuitous gradients and generic AI imagery. Define semantic tokens (surface, text, action, focus, status) separately from raw palette; component variants consume semantic tokens only.

## Component inventory and contracts
App shell, vehicle selector, search field, filter sheet, fitment status, offer card, price breakdown, inventory freshness, quote review, timeline, upload control, location consent, confirmation dialog, notification, empty/error/offline states. Each component has typed props, keyboard and screen-reader semantics, disabled/pending/error states, RTL behavior, visual regression fixtures. Price and fitment components accept authoritative server data only. Never show success for pending transactions.

## Navigation hierarchy
Explore: vehicle context > search > results > offer > reservation > checkout.
Garage: vehicle profile > history > component explorer > maintenance > service.
Services: category > provider/assessment > quote > booking > completion.
Roadside: safety triage > consent/location > issue > request > confirmed provider > quote > tracking > completion.
Orders: active/history > detail > receipt/return/dispute.
Account: profile > privacy > notifications > support.
Provider and operations shells use role-scoped navigation, task queues and auditable actions.

## Asset production manifest
AP-BRAND: mark, wordmark, monochrome and app icon; SVG source and export.
AP-ICON: custom consistent 24px grid; stroke/filled variants, semantic naming.
AP-VEHICLE: original generic vehicle silhouettes and studio renders; avoid implying OEM endorsement.
AP-PART: mechanical category illustrations; technical reviewer validates labels, not fitment.
AP-3D: editable source plus GLB, LODs, material atlas, component IDs mapped to taxonomy, accessible 2D fallback.
AP-SERVICE: roadside, workshop, delivery and onboarding illustrations.
AP-MOTION: reduced-motion alternatives, no animation blocking task completion.
Every asset records author/source, rights, version, dimensions, bytes, intended use and alt text. Initial budgets: icons <=10KB SVG, thumbnails <=80KB, hero <=250KB, mobile 3D initial payload <=2MB compressed; validate on representative low-end devices before finalizing. The initial real GLB candidate and its rendered fallback are tracked in packages/assets/manifest.json; interactive viewer, technical review and LOD validation remain pending.

## Release gates
Review first-click navigation, vehicle identification, unknown fitment, stock conflict, payment retry, emergency escalation, quote changes, Arabic RTL and assistive technology. Set quantitative targets after pilot baseline. No release with unresolved critical security, accessibility or transaction integrity defects.

