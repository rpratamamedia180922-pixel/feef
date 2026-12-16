# Measurement plan

## Goal

Evaluate the target of reducing median completion time by at least 20% across five representative restaurant tasks, while preserving workflow completion and role-matrix behavior.

## Tasks to benchmark

1. Open a sale or locate an order.
2. Check a kitchen ticket or production status.
3. Review stock and identify an inventory issue.
4. Find a shift/workforce task.
5. Review a finance or approval task.

These are proposed representative tasks, not validated user priorities. Map each task to an existing module and confirm its target role before timing.

## Baseline and comparison

- Recruit representative owners/HQ users, outlet managers, and staff; record role and relevant experience.
- Test the current interface first, then the redesigned interface with equivalent seeded data and task conditions. Counterbalance order where practical to reduce learning effects.
- Record task completion time, completion/failure, wrong turns, help requests, and observed permission confusion. Report median time and sample size per task/role; do not combine unlike tasks or roles without an explicit aggregation rule.
- Calculate relative change as `(new median - baseline median) / baseline median`. The 20% target is met only if the combined, predeclared median falls by at least 20%; report each task and role separately as guardrails.
- Run the same role/module matrix checks before and after: navigation visibility, shortcut visibility, denied-route rendering, and immediate refresh after owner changes a `can_read` grant.

## Accessibility and resilience checks

Keyboard-only navigation, visible focus, screen-reader names and state, zoom/reflow, contrast and non-color status cues, reduced motion, narrow-window behavior, loading, empty, API-error, and no-grant states.

## Current evidence status

No baseline study, participant observations, quantitative outcome, or accessibility audit has yet been recorded. The target is an evaluation hypothesis, not a claim that the redesign is 20% faster.

## Desktop performance baseline

The pre-optimization production-renderer trace on the Windows development host recorded LCP 2,234 ms, TTFB 14 ms, render delay 2,220 ms, CLS 0.35, and 3,455,364 bytes of JavaScript transfer. These are one instrumented run, not a user study or a stable percentile. The baseline eagerly loaded 57 page views through the app shell.

After route-level lazy loading, repeat the same cold production-renderer trace with the same viewport, data directory, route, cache state, and machine. Record initial JavaScript transfer, LCP, render delay, and CLS; also inspect a representative route chunk to ensure deferred code remains available. Do not claim a performance improvement unless the comparable post-change trace demonstrates it.
