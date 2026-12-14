# My ESS Payslip — Current Integration

Updated: 14 December 2026. Frontend: `/my-ess/payslip`.

The screen now consumes the supplied ESS API contract instead of sample salaries. Authenticated production verification is pending; frontend tests use mocked responses. All paths below are relative to the shared `/api/v1` base and use the existing bearer client and X-Company-ID.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/people-hub/ess/payslips` | Own paid-visible history; optional year, literal search, page and per_page (1–100, default 15) |
| GET | `/people-hub/ess/payslips/{uuid}` | One item under data |
| GET | `/people-hub/ess/payslips/{uuid}/amounts` | Explicit financial reveal |
| GET | `/people-hub/ess/payslips/{uuid}/download` | Authenticated attachment |

Listing uses `{success,message,data:{employee,latest,summary,filters,items,meta}}`. Latest is independent of history filters. `filters.years` supplies year options. Meta contains current_page, per_page, last_page and total. Reference is the UUID. Preserve null payment_method and paid_at instead of inventing payment information.

Amounts return `{success,message,data:{uuid,currency,earnings,deductions,gross_pay,total_deductions,net_pay}}`. Components use returned labels; amounts are decimal strings or null. The screen fetches amounts only after Show amounts, for displayed history/latest/selected detail. Hide clears memory, aborts outstanding reads and restores masking. User/company changes remount the screen and discard prior data. Null amounts display a dash and zero remains numeric.

Download respects can_download, uses responseType:blob and honors Content-Disposition filename. It does not navigate directly to a bearer-protected URL or manufacture a sample file. Pending downloads are cancelled on scope teardown.

Query keys include user/company scope and filters or UUID. Reads use AbortSignal, real pagination and distinct loading/empty/error states. Errors stay inline or in the download modal; no sample fallback. Handle ESS_EMPLOYEE_NOT_LINKED, denied access, wrong UUIDs and filter errors through the shared API error parser.

Verify with authorized production accounts: populated/empty histories, page 2, year/search filtering, latest independent of search, null payment metadata, employee/company isolation, reveal/hide, dynamic components and PDF totals. Existing payroll paid visibility policy remains authoritative; this integration adds no role grants or owner selectors.
