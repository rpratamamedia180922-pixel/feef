# FEEF business workspace redesign

## Brief

Reshape FEEF's existing restaurant-management interface into a cohesive, Windows-first desktop workspace for multi-outlet fast-food operations. The work is a presentation and navigation redesign; preserve existing modules, workflows, data, and backend behavior.

## Audience and assumptions

The assumed audience includes an owner or HQ operator, outlet managers, and operational staff working across sales, kitchen, inventory, people, finance, planning, and governance. This is a working product assumption, not a finding from user research.

The owner can review all modules and configure grants in Settings. Other role previews display modules with `can_read` grants in the existing RBAC matrix. The role picker is explicitly a UI simulation, not authentication or a security boundary: the local API currently trusts the caller-supplied `x-actor-role` header.

## Design intent

- Make the current work area and outlet/model context visible in a persistent desktop shell.
- Organize the existing modules by restaurant business domain and filter navigation, shortcuts, and route rendering by the selected preview role.
- Keep operational data compact and scannable while preserving clear headings, accessible focus, keyboard use, and reduced-motion behavior.
- Use the FEEF design system as canonical; apply SAP Fiori patterns only as general enterprise-software inspiration, not SAP branding.

## Success target and limits

Target a 20% reduction in median completion time across five representative restaurant tasks, with no regression in existing business workflows or the configured role-permission matrix. No baseline, task timing, or user-test result is currently available; this is a target to evaluate, not an achieved outcome.

## Evidence

- FEEF visual and interaction constraints: [`design-system/nusaqsr-intelligence/MASTER.md`](../design-system/nusaqsr-intelligence/MASTER.md) and [`tokens.json`](../design-system/nusaqsr-intelligence/tokens.json).
- Microsoft Learn, [Navigation basics](https://learn.microsoft.com/en-us/windows/apps/design/basics/navigation-basics), updated 2026-12-09; [Accessibility overview](https://learn.microsoft.com/en-us/windows/apps/design/accessibility/accessibility-overview), updated 2026-12-14.
- SAP Fiori Design System, [Shell Bar](https://www.sap.com/design-system/fiori-design-web/v1-154/ui-elements/shell-bar), [Launchpad Spaces](https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/integration-and-services/sap-fiori-launchpad/sap-fiori-launchpad-spaces), [Cozy and compact density](https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/visual/cozy-compact), [Table overview](https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/best-practices/ui-elements/tables/table-overview), and [Overview Page](https://www.sap.com/design-system/fiori-design-web/v1-154/page-types/floorplans/overview-page), accessed 2026-12-15.

No direct user research, validated task baseline, or measured task-time improvement is claimed.
