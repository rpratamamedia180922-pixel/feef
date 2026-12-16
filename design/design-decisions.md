# Design decisions

## Canonical design system

Use FEEF's NusaQSR Intelligence system as the source of truth for typography, spacing, density, semantic status, and interaction. The supplemental SAP Horizon base values (`#0070f2`, `#f5f6f7`, `#131e29`) inform enterprise context but do not replace FEEF cobalt or its tokens.

## Shell and navigation

- Keep global search, notifications, and outlet/model context outside page content so they remain predictable across modules.
- Group the existing large module set by restaurant work domains; use shallow groups, clear labels, and role-filtered items rather than inventing new workflows.
- Offer collapsed desktop navigation, a mobile drawer, pinned/recent destinations, and overview shortcuts. All routes and shortcuts use the same read-permission projection.
- Preserve existing module screens and business logic. Presentation changes should not imply that business/API permissions have changed.

## Role preview and honest security boundary

The role selector is a UI simulation. It consumes the existing RBAC matrix to filter navigation, shortcuts, and frontend route rendering. It does not authenticate a person, establish a trusted identity, or protect the local API. The current backend trusts `x-actor-role`; this redesign does not change that behavior or claim it is secure.

## Surfaces and accessibility

Use restrained neutral surfaces, compact enterprise density, and square-to-small radii. Prefer one clear hierarchy over nested decorative cards. Keep statuses understandable through text/icons as well as color, support keyboard navigation and visible focus, and respect reduced-motion preferences.

## Source patterns adapted

SAP Fiori Shell Bar separates global context from page content; Spaces provide role/domain organization; compact density supports desktop data work; table patterns should match the task; and Overview Pages support role-specific launch points. These are pattern references only, not a request to reproduce SAP's interface or branding.

## Known gaps

The assumed roles and five-task success target have not been validated with restaurant operators. There is no measured task baseline, task-time improvement, or independent usability/accessibility result in this decision record. Confirm those before treating the target as evidence.
