# NusaQSR Intelligence — Master Design System (IBOFIP-QSR-001)

## 1. Product Intelligence & Direction
- **Category**: Enterprise Financial Operating System, QSR Multi-Outlet ERP & FP&A Cockpit
- **Users**: Business Owners, CFO / Finance Controllers, Operations Directors, Outlet Managers, Cashiers, Risk & Expansion Analysts
- **Design Dials**: Visual Variance `3/10` (Restrained Swiss Institutional) · Motion Intensity `2/10` (Crisp 150ms settlements) · Information Density `8/10` (High-clarity tabular analytics)
- **Visual Style**: Swiss Enterprise Grid + Fintech Tabular Precision (`60%` clean cool-neutral canvas, `30%` crisp `1px`-bordered surfaces, `10%` deep cobalt-blue `#1D4ED8` action focus)

## 2. Typography System (2+1 Rule)
- **Display / Headings**: `Plus Jakarta Sans` (Weights `600`, `700`, `text-wrap: balance`)
- **UI Body & Tables**: `DM Sans` (Weights `400`, `500`, `600`, `12px–15px` operational density)
- **Financial & Telemetry Numerals**: `JetBrains Mono` with strict `font-variant-numeric: tabular-nums` and right-aligned numeric columns

## 3. Three-Layer Token Architecture
- **Layer 1 (Primitives)**: Cool slate neutral ramp (`#f8fafc`..`#020617`), cobalt primary (`#1d4ed8`), emerald (`#15803d`), amber (`#b45309`), crimson (`#dc2626`)
- **Layer 2 (Semantic)**: `--bg-canvas`, `--surface`, `--surface-subtle`, `--text-primary`, `--text-muted`, `--border`, `--accent`, `--ring`, `--status-success`, `--status-warning`, `--status-danger`
- **Layer 3 (Components)**: `--sidebar-width: 260px`, `--header-height: 56px`, `--card-radius: 8px`, `--control-radius: 6px`, `--table-row-height: 40px`

## 4. Non-Negotiable UX & Anti-Slop Contracts
- **Zero-Pill Metadata**: No pill enclosures around static tags, dates, or statuses; use unboxed inline typography with `·` separators.
- **Single-Elevation Surfaces**: `1px` hairline borders (`var(--border)`), zero nested cards-within-cards, zero `border-l-4` callout stripes.
- **No Hue-Only States**: Every semantic status pairs color with explicit text or icon (`PASS`, `FAIL`, `WARN`, `COMPLETED`, `POSTED`).
- **Accessible by Default**: WCAG AA contrast (`>= 4.5:1`), visible `:focus-visible` outlines, keyboard `Ctrl+K` / `Cmd+K` command palette, `aria-current="page"`, and `@media (prefers-reduced-motion: reduce)`.
