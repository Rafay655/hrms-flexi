# AMS Dashboard — Backend Developer Handoff

Date: 14 December 2026

Backend integration notes received: existing three envelopes retained; frontend aligned. Live production verification remains pending.  
Frontend: `/ams/dashboard` (`/ams` redirects here)

## Status

The dashboard has been restyled to match the other Flexi dashboards. **The existing live AMS endpoints remain connected.** It is not a sample-data replacement. This handoff documents their current frontend contracts and items to verify server-side; it does not assert that production data has been tested.

Reuse the shared authenticated client. API paths below are relative to `{{base_url}}`, which already ends in `/api/v1`.

```http
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

Backend authorization and company scoping must apply independently to each endpoint. Resolve the account/company from the session; never trust a client-selected owner to broaden access. Keep existing AMS permissions and role grants. No new dashboard write permissions are needed.

## Existing endpoints

| Method | Path | Dashboard section |
|---|---|---|
| GET | `/ams/dashboard/summary` | Six KPI cards, asset values, category breakdown, register status |
| GET | `/ams/dashboard/alerts` | Warranty/lifecycle/custody/licence attention panels |
| GET | `/ams/dashboard/activity` | Recent activity sample and local search |

The current dashboard takes no month/date filters. It shows **current register snapshots**, not historical charts or invented trends. Do not add a month selector until the backend supplies explicitly dated metrics. The frontend runs the three reads independently and uses AbortSignal with user/company-scoped query keys. A company switch clears the old view. Refresh reloads all three.

## 1. Summary response

```json
{
  "success": true,
  "message": "Asset dashboard summary retrieved successfully.",
  "data": {
    "total_assets": 240,
    "assigned": 162,
    "available": 48,
    "in_repair": 12,
    "disposed": 10,
    "total_asset_value": 28500000,
    "total_book_value": 21250000,
    "assets_excluded_from_book_value": 4,
    "by_category": [
      {"uuid":"877f0a7c-001a-4000-a000-000000000001","name":"Laptops","count":110},
      {"uuid":"877f0a7c-001a-4000-a000-000000000002","name":"Office equipment","count":65},
      {"uuid":"877f0a7c-001a-4000-a000-000000000003","name":"Furniture","count":45},
      {"uuid":"877f0a7c-001a-4000-a000-000000000004","name":"Other equipment","count":20}
    ]
  }
}
```

All values above are illustrative. Return measured integers/counts and numeric monetary amounts. Current UI labels money as **PKR**, following the existing AMS contract. If companies support other currencies, add an explicit `currency` field and coordinate the frontend update; never label mixed-currency totals as PKR.

### Mapping and semantics to verify

- Cards: Total Assets, Assigned, Available, In Repair, Disposed, Current Book Value (PKR).
- Asset value panel retains Total Value (PKR) and Current Book Value; it shows the excluded-book-value count.
- Category names/counts are supplied by the backend, not hardcoded. `uuid` enables `/ams/assets?cat={uuid}&onreg=1`; without UUID, render plain text instead of a broken link.
- Status cards open the existing register filters (`status=assigned`, `available`, `in_repair`, `disposed`). Value links open `/ams/reports/depreciation-by-category`.
- The status bar uses the same `total_assets` denominator. Any positive remainder after the four supplied status counts is shown as Other statuses. Do not silently merge lost/other states into Available.
- Summary total_assets and purchase value retain the historical all-status population. by_category uses on-register assets, excluding disposed and lost; category counts are not expected to sum to total_assets. Category links retain onreg=1. The UI labels these populations separately.
- Book value is the existing AMS carrying-value calculation, not a frontend subtraction or new depreciation formula. Preserve excluded/incomplete-data rules and coverage. A null book value means all valuations were excluded; an empty register has a measured zero. Do not treat null/unavailable value as zero.
- Empty measured counts are 0; a missing/unavailable metric is null or omitted and renders a dash. A summary failure must not become a zero register.

## 2. Alerts response

```json
{
  "success": true,
  "message": "Asset dashboard alerts retrieved successfully.",
  "data": {
    "warranty_expiring": {
      "count": 1,
      "items": [{"asset_uuid":"877f0a7c-001a-4000-a000-000000000010","asset_tag":"LPT-0041","name":"Example laptop","category_name":"Laptops","metric":"Warranty expires in 12 days"}]
    },
    "aging_outliers": {"count":0,"items":[]},
    "near_end_of_life": {"count":0,"items":[]},
    "overdue_returns": {
      "count": 1,
      "items": [{"asset_uuid":"877f0a7c-001a-4000-a000-000000000011","asset_tag":"MON-0093","name":"Example monitor","category_name":"Office equipment","metric":"Return overdue by 5 days"}]
    },
    "handover_unacknowledged": {
      "count": 1,
      "items": [{"note_uuid":"877f0a7c-001a-4000-a000-000000000012","note_type":"issue","employee_name":"Example Employee","metric":"Unsigned for 5 working days"}]
    },
    "license_expiring": {
      "count": 1,
      "items": [{"license_uuid":"877f0a7c-001a-4000-a000-000000000013","name":"Example software licence","metric":"Expires in 18 days"}]
    }
  }
}
```

`count` is the full matching total, not only `items.length`. The confirmed cap is 10 items per alert block; the full count may be larger. The UI shows the preview length and total when truncated. Preserve these existing shapes.

| Alert | Existing full-list link / meaning |
|---|---|
| Warranty expiring | `/ams/assets?warranty=expiring`; backend's existing warranty window |
| Aging outliers | `/ams/reports/aging`; existing aging policy |
| Near end of life | `/ams/reports/aging`; existing lifecycle policy |
| Overdue returns | `/ams/assignments?tab=overdue`; unreturned assignments past return date |
| Unsigned handovers | `/ams/handover-notes?status=pending`; existing 3+ working-day rule |
| Licences expiring | `/ams/licenses`; next 30 days, existing licence visibility |

Asset items link to `/ams/assets/{asset_uuid}`, handovers to `/ams/handover-notes/{note_uuid}`, licences to `/ams/licenses/{license_uuid}`. Validate ownership/permissions at those destination endpoints too.

Confirmed backend rules: warranty and licence expiry windows are 30 days; aging uses 90% of useful life; near end of life uses 95% depreciation under existing report logic. Unsigned handovers use three working days; the current helper counts weekdays and does not integrate company holidays. The frontend renders supplied metric strings and does not recompute deadlines.

`license_expiring` is optional when the caller lacks `ams.license.view`; the UI hides that panel if omitted. Other missing alert blocks display Unavailable, not zero. For an accessible measured-empty block, return `{"count":0,"items":[]}`. Do not turn denied streams into fake empty collections.

## 3. Activity response

```json
{
  "success": true,
  "message": "Recent asset activity retrieved successfully.",
  "data": [
    {"id":102,"label":"Asset assigned: LPT-0041","by":"Example Operator","at":"2026-12-14T10:30:00+05:00"},
    {"id":101,"label":"Asset registered: MON-0093","by":null,"at":"2026-12-14T09:15:00+05:00"}
  ]
}
```

Return at most 10 activity items with stable unique IDs, persisted label, nullable actor and timestamp. Order by timestamp descending then ID descending. Resolve actors only within the permitted company. Do not expose secrets or raw arbitrary audit metadata.

Current frontend search is **local to this returned activity sample**, matching label and actor, and is labelled accordingly. There is no server-search or export claim. Return `data:[]` when genuinely empty, not when access failed. Times are formatted in the selected company timezone. Prefer ISO timestamps with an offset.

## Frontend behaviour

- Shared AppLoader; no skeletons.
- Equal-height KPI cards using global Poppins/font sizes and purple/peach/coral theme tokens.
- Independent Retry states for summary, alerts and activity. Measured zero is preserved; errors do not create fallback dummy data.
- Category and status breakdowns are current snapshots; no fabricated time-series chart. Added an asset-allocation donut and category-comparison horizontal bar chart using the same summary fields. No additional endpoint is needed. Unknown/inconsistent status totals are not plotted as zero; categories come from by_category.
- Manage shortcuts follow existing effective grants, including wildcard grants: `ams.asset.manage`, `ams.assignment.manage`, `ams.maintenance.manage`, `ams.license.manage`.
- Existing routes/modules remain: asset register, assignments, maintenance, handover notes, disposals, licences, categories, reports and bundles. This redesign does not add an unsupported process or mutation.

Files: `app/(system)/ams/dashboard/page.tsx`, `services/ams.service.ts`, `types/ams.types.ts`.

## Optional future response extension (not consumed yet)

For better reporting provenance, consider adding `generated_at`, `reporting_date`, `timezone`, `currency`, and explicit availability/reason flags in a coordinated contract update. A new consolidated overview endpoint or historical trend is **not required for the current UI**. Do not remove existing endpoint fields without coordinating other callers.

## Backend verification

1. Compare register totals with each linked status/category list and verify other statuses are not misclassified.
2. Compare purchase/book values with the depreciation report and excluded-data count; test empty register, zero and missing values.
3. Compare alert full counts with list results, working-day thresholds, expired vs expiring records and ownership.
4. Verify limited alert samples retain full counts and licence panel omission respects permission.
5. Confirm recent activity order, nullable actors/timestamps and company scoping.
6. Test authorised and restricted users, wildcard grants, denied cross-company headers, 401, 403 and malformed company context.
7. Capture redacted responses for all three endpoints after deployment. No migration or new route is needed solely for this frontend redesign; any backend fixes use the existing deployment process.
