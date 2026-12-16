# Information architecture and core flows

## Workspace shell

1. **Global shell:** product mark, current page, command search, notifications, and compact/expanded navigation.
2. **Context controls:** organization, outlet, model version, scenario, and an explicitly labeled UI-only role preview.
3. **Role-specific navigation:** favorite/recent shortcuts and business-domain groups. A module is shown only when the selected role has read access in the loaded matrix.
4. **Workspace content:** existing module UI and business actions, unchanged in purpose.

## Business domains

| Domain | Example workspaces |
|---|---|
| Overview | Business overview, store operations, enterprise intelligence, system health |
| Sales & guest experience | Point of sale, orders, payments, sales channels, promotions, customer relationships |
| Menu & pricing | Product catalog, menu engineering, pricing and customer intelligence |
| Kitchen & food quality | Store operations, kitchen display, production planning, food quality, recipes, waste |
| Inventory & procurement | Inventory, warehouse, transfers, purchasing, maintenance |
| People & payroll | Workforce, productivity, labor insights |
| Finance & accounting | Cost, budget, expenses, ledger, statements, treasury, capital, tax |
| Planning & expansion | Strategy, assumptions, feasibility, expansion, new-store launch, industry simulation |
| Insights & risk | BI, forecasting, benchmarking, fraud, market, sustainability, copilot |
| Governance & reporting | Workflows, controls, approvals, access/settings, data workspace, reports |

The list is derived from existing modules, not a new business capability inventory.

## Core flows

### Find and open an assigned workspace

Select an authorized role preview → scan the filtered domain groups or shortcuts → open a workspace → complete its existing workflow. If a stale or direct navigation attempt targets an unavailable module, retain the current workspace and explain that the role preview lacks the module.

### Review role access

Owner preview → Access & system settings → RBAC matrix → change a module read grant → refresh the preview matrix → navigation and frontend route availability update. This is a demonstration of the stored permission matrix only; it does not verify identity or secure API requests.

### Start from overview

Business overview → choose a role-filtered shortcut such as sales/orders, kitchen, inventory, workforce, procurement, or finance → continue in the existing module.

## Edge states

- **Loading:** preserve the existing content skeleton; the role selector remains disabled until its matrix loads.
- **Empty, error, or partial data:** show the existing data/error feedback without blocking role-matrix loading.
- **No assigned modules:** show a plain-language access state and direction to the owner; do not render an unavailable module.
- **Unavailable shortcut:** hide it from the overview rather than presenting a dead-end action.
- **Keyboard and motion:** keep semantic buttons/labels, visible focus, Escape handling, and reduced-motion support.
