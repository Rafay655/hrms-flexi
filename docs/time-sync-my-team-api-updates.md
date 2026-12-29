# TimeSync My Team — integrated API contract

Frontend: `/time-sync/my-team`. API root: `/api/v1/time-sync/attendance/team`. Uses the existing authenticated client and company header. Backend deployment and authenticated production verification are still required; no backend files were changed here.

## Connected endpoints

| GET | Parameters | UI |
|---|---|---|
| root | date, recursive (0/1), employee_uuid, page, per_page, search, optional status | Server-paginated Attendance table |
| /summary | date, recursive (0/1), employee_uuid | Counts for the selected manager/date, independent of search/status/page |
| /locations | date, recursive (0/1), employee_uuid, page, per_page, search | On-demand server-paginated recorded locations |
| /managers | page, per_page, search | Remote manager search with Load more managers |
| /{employee_uuid} | date | Authorized member details and punch history |

Search is debounced 350 ms and sent unchanged after trimming; no client substring filtering or second pagination is applied. Uses meta current_page, last_page, per_page and total. Scope/date/search/view changes reset page. Manager selection applies equally to Attendance, Summary and Locations. The old scope warning and legacy available_managers dependency have been removed.

Manager options load when filters open. Search matches backend name/code rules, with 20 options per request and load-more pagination. A selected manager remains visible when its option is outside the current lookup results.

Attendance and summary load initially; Locations and member detail load on demand. User/company/manager/date/filters are included in cache keys. AbortSignal is forwarded on reads. Query data stays in memory, is fresh for 30 seconds, and has gcTime 0; do not add these queries to persistent caches. Previous-company data is discarded by the keyed page and scoped query keys.

## Display semantics

- Present includes present, present_holiday and present_off_day; excludes late_in.
- The checked_in field is labelled Marked present / late. It counts recorded attendance statuses for that date; it is not a current punch state.
- Not marked means no stored status; missing attendance does not imply absence or leave.
- Summary ignores list search/status filters; these counts may overlap.
- Keep null minutes/geofence/coordinates unknown. Preserve numeric zero, including latitude/longitude zero. Employees without punches remain visible with last_punch null.
- Use returned timezone for punch times, and recorded locations rather than live-tracking language.
- Attendance status filtering is available in Attendance only; it is not sent to Locations or Summary.

## Errors and verification

Use the shared error display/session handling. Denied company: 403; inaccessible manager/member: 404; malformed parameters: 422. No automatic retries of these requests. No invented empty results after a failure.

Local regression checks cover paginated requests, server search including percent/underscore strings, identical selected-manager scope across endpoints, independent summaries, on-demand locations, manager endpoint requests, page 2 and no client double-slicing. Production checks remain: >100-member team, same-name ordering, manager lookup page 2/search, direct/recursive parity, foreign company denial, latest-punch ties, null vs zero and actual database response bytes/query count/p95.

The backend batches attendance/punch retrieval for the selected page and filters configurable display fields in memory. Do not claim the entire backend hierarchy resolution is database-paginated; measure the deployed implementation with real data before adding indexes.
