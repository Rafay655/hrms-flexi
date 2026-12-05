# Flexi dashboards — frontend integration status

5 December 2026. The five preview dashboards now render their authenticated API data. No backend deployment was performed and no real tenant response was available during implementation; endpoint wiring was verified using mocked contracts. Confirm the packaged endpoint on the target tenant during deployment.

| UI | API (relative to /api/v1) |
| --- | --- |
| Expense Hub | `/expense-hub/dashboard` |
| LeaveEase | `/leave-ease/dashboard` |
| Loan Hub | `/loans/dashboard` |
| Pakistan Compliance | `/compliance/dashboard/summary` |
| PayEdge | `/pay-edge/dashboard` |

Shared controls send optional month. PayEdge sends the selected period UUID as period_id and resets a stale/mismatched selection before reloading options. User, company, month and period are in the query key. Obsolete requests are cancellable, previous-scope results are not retained, and no dashboard state is persisted in browser storage.

Shared presentation preserves six gradient KPI cards, Poppins, reduced-motion-aware transitions, AppLoader and shared listing tables. A section is rendered only when explicitly available. Unavailable notes and metric_notes are shown; zero stays numeric and null stays a dash. Missing rollout blocks never produce dummy values. Sample search/filtering stays local; full pagination and writes remain in module pages.

## Backend semantics used

- Expense amounts follow retained first submission/current PKR requested lines and confirmed net payouts. Receipt issue count may be unavailable; travel estimates use row currency. Legacy employee/operations/management blocks are preserved by the service but not mixed into the main dashboard.
- Leave queues follow company/team/self scope. Day allocations can be null; balances, configuration, calendar and year-end sections respect availability. Year-end displays actual returned status/trial values.
- Loan recoveries use posted deductions, not schedules. Portfolio grouping is backend-owned. Unknown reversal classes can leave amounts null. The legacy monthly recovery block is untouched.
- Compliance trends use ledger periods. Province amounts are employer PKR contributions; wage, overdue and deadline metrics remain unavailable when the schema cannot support them. Recorded statuses are displayed without inventing overdue states.
- PayEdge uses stored current calculations and returned period_options. No client payroll calculation is performed. Unavailable coverage, department costs and exception/adjustment metrics display their notes. Net payable is not paid; generated bank files await submission.

## Acceptance and deployment checks

Run the frontend service/hook/UI tests and TypeScript/lint checks. Then verify actual authorized current/historical requests on the target tenant, cross-company denial, self/team restrictions where applicable, zero/null data, company-local dates, and PayEdge multiple periods/foreign UUID handling. Request or deploy the backend package if a route returns 404. Do not turn unavailable metrics into zero to hide a rollout issue.

Implementation files: `types/module-dashboard.ts`, `services/module-dashboards.service.ts`, existing Expense/Loan/Compliance services, `hooks/useModuleDashboard.ts`, `components/shared/module-dashboard-config.ts` and `components/shared/module-dashboard.tsx`. Each module's existing dashboard route/lazy shell remains in place.
