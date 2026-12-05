# Notify Pro dashboard — backend handoff

## Status and endpoint

The new frontend dashboard is `/notify-pro`. Local dummy data has been removed; the live dashboard is now connected to the existing endpoint (5 December 2026). Inbox remains at `/notify-pro/inbox`.

Extend the **existing** endpoint below rather than introducing another dashboard endpoint:

```http
GET /api/v1/notify-pro/delivery-log/dashboard
Authorization: Bearer <session_token>
Accept: application/json
X-Company-ID: <selected_company_uuid>
```

The shared frontend API base already includes `/api/v1`. No filters or request body are needed. Reuse `notifyProService.getDashboard` in `services/notify-pro.service.ts`, extending its response type. Preserve the current flat response fields for the existing admin screen.

Everything below the existing fields is a **proposed response extension**, not confirmation of deployed backend support. Use existing notification dashboard authorization; do not grant access based on frontend navigation alone. Derive company scope on the server and reject unauthorized cross-company access.

## Metric definitions

Capture one `generated_at` instant for the entire response. Use the company timezone for calendar dates.

| Dashboard item | Proposed field | Definition |
| --- | --- | --- |
| Messages sent | `kpi.sent_24h` | Unique delivery-log records successfully dispatched in the rolling 24 hours ending at the snapshot. Include sent/delivered outcomes without counting the same record twice. |
| Delivery rate | `kpi.delivery_rate_7d` | Percentage, 0–100, of successful terminal outcomes among successful plus failed terminal outcomes in the last seven rolling days. Exclude queued/pending records. Return null when the denominator is zero. Document any existing differing legacy definition before changing it. |
| Failed deliveries | `kpi.failed_24h` | Unique records whose final failure occurred in the same rolling 24-hour window. Count records, not retry attempts. |
| Pending messages | `kpi.pending` | Current queued/pending records awaiting delivery. Exclude processing records unless explicitly included in the documented queue definition. |
| Unread notifications | `kpi.unread` | Current company-scoped unread in-app recipient notifications, matching the existing company unread metric. This is not the signed-in user's personal unread badge. |
| Active campaigns | `kpi.active_campaigns` | Current active/running campaigns. Exclude drafts, scheduled and completed campaigns. |

Use canonical backend statuses to calculate these metrics; the display names in this document are not new database status requirements. Where dispatch and final delivery are separate events, keep those semantics explicit. A retried message may appear in separate historical success/failure event windows; daily trend buckets and rolling windows are different periods and need not match.

## Response contract

Return the standard `{ success, message, data }` envelope. Counts are non-negative JSON integers. Unknown/unavailable metrics are null, not fabricated zeros. Arrays are empty when a measured dataset is empty.

| Field in `data` | UI mapping |
| --- | --- |
| `generated_at`, `timezone`, `reporting_date` | ISO timestamp with offset, IANA timezone, company-local `YYYY-MM-DD` date. Replace the sample notice with snapshot information. |
| `kpi` | Six KPI values defined above. |
| `trend[]` | Seven company-local dates, six previous days plus today's partial day, ascending. Each row: `date`, `day`, `sent`, `failed`. Fill measured days with zero. |
| `channels[]` | Sent records in the same rolling 24-hour window as `sent_24h`. Each row: stable `key`, display `name`, `count`. Include an Other bucket if necessary; counts must sum to `sent_24h`. |
| `attention[]` | Stable `key`, `label`, nullable `count`, `note`, frontend `href`, `available`. Failed, pending and unread values use the matching KPI scope/window. |
| `failures[]` | Up to five templates by failed-record count in the same rolling 24-hour window, descending count with stable tie-breaking. Each row: `key`, `name`, `count`. Include an Other bucket when additional failures exist so displayed totals reconcile. Group missing templates as Unknown template. |
| `campaigns[]` | Three most recently updated campaigns, descending update time with ID tie-breaker. Each: `id`, `name`, `channel`, `status`, `total`, `delivered`. Counts use the same unit: recipient-channel deliveries, not a mix of recipients and attempts. Delivered cannot exceed total. |
| `announcements[]` | Three recent published/scheduled/draft announcements visible to the authorized operator. Each: `id`, `title`, `audience`, nullable `scheduled_at`, `status`. Use an ISO timestamp, not a preformatted date string. |
| `deliveries[]` | Up to ten latest delivery records, descending `created_at` with ID tie-breaker. Each: `id`, `template`, masked/permitted `recipient`, `channel`, `created_at`, `status`. |
| `availability` | Per-section `{ available, note }` for `trend`, `channels`, `attention`, `failures`, `campaigns`, `announcements`, `deliveries`. Explain unsupported or unauthorized sections without inventing data. |

For unavailable KPIs return null and add an explanation in `metric_notes`, keyed by the KPI property. Existing legacy fields retain their current contract. Return only allowed recipient identity; exclude message bodies, secrets, provider credentials and raw phone numbers where masking is required.

### Example payload

Numbers below are illustrative. Abbreviated lists intentionally contain fewer than the maximum number of rows.

```json
{
  "success": true,
  "message": "Notify Pro dashboard retrieved successfully.",
  "data": {
    "sent_24h": 2400,
    "failed_24h": 36,
    "in_app_unread_company": 124,
    "delivery_rate_7d": 98.4,
    "top_failed_templates": [
      { "template_key": "attendance_reminder", "failure_count": 14 }
    ],
    "generated_at": "2026-12-04T12:00:00+05:00",
    "timezone": "Asia/Karachi",
    "reporting_date": "2026-12-04",
    "kpi": {
      "sent_24h": 2400,
      "failed_24h": 36,
      "pending": 82,
      "unread": 124,
      "delivery_rate_7d": 98.4,
      "active_campaigns": 4
    },
    "metric_notes": {},
    "trend": [
      { "date": "2026-11-28", "day": "28 Nov", "sent": 1820, "failed": 21 },
      { "date": "2026-11-29", "day": "29 Nov", "sent": 1640, "failed": 16 },
      { "date": "2026-11-30", "day": "30 Nov", "sent": 2100, "failed": 24 },
      { "date": "2026-12-01", "day": "1 Dec", "sent": 2240, "failed": 18 },
      { "date": "2026-12-02", "day": "2 Dec", "sent": 2380, "failed": 26 },
      { "date": "2026-12-03", "day": "3 Dec", "sent": 2540, "failed": 31 },
      { "date": "2026-12-04", "day": "4 Dec", "sent": 1200, "failed": 18 }
    ],
    "channels": [
      { "key": "email", "name": "Email", "count": 1440 },
      { "key": "whatsapp", "name": "WhatsApp", "count": 576 },
      { "key": "in_app", "name": "In-app", "count": 264 },
      { "key": "push", "name": "Push", "count": 96 },
      { "key": "sms", "name": "SMS", "count": 24 }
    ],
    "attention": [
      { "key": "failed", "label": "Failed deliveries", "count": 36, "note": "Review delivery errors from the last 24 hours.", "href": "/notify-pro/log", "available": true },
      { "key": "pending", "label": "Pending messages", "count": 82, "note": "Messages waiting in the delivery queue.", "href": "/notify-pro/log", "available": true },
      { "key": "unread", "label": "Unread notifications", "count": 124, "note": "Company in-app notifications awaiting a read.", "href": "/notify-pro/inbox", "available": true }
    ],
    "failures": [
      { "key": "attendance_reminder", "name": "Attendance reminder", "count": 14 },
      { "key": "leave_decision", "name": "Leave decision", "count": 9 },
      { "key": "payslip_ready", "name": "Payslip ready", "count": 7 },
      { "key": "welcome_employee", "name": "Employee welcome", "count": 6 }
    ],
    "campaigns": [
      { "id": "campaign-uuid", "name": "December policy update", "channel": "Email", "status": "Active", "total": 320, "delivered": 246 }
    ],
    "announcements": [
      { "id": "announcement-uuid", "title": "December payroll schedule", "audience": "All employees", "scheduled_at": "2026-12-04T09:00:00+05:00", "status": "Published" }
    ],
    "deliveries": [
      { "id": "delivery-uuid", "template": "Attendance reminder", "recipient": "a***@example.com", "channel": "Email", "created_at": "2026-12-04T10:42:00+05:00", "status": "Delivered" }
    ],
    "availability": {
      "trend": { "available": true, "note": null },
      "channels": { "available": true, "note": null },
      "attention": { "available": true, "note": null },
      "failures": { "available": true, "note": null },
      "campaigns": { "available": true, "note": null },
      "announcements": { "available": true, "note": null },
      "deliveries": { "available": true, "note": null }
    }
  }
}
```

## Frontend integration

- Replace the fixture import in `app/(system)/notify-pro/dashboard.tsx` with the existing dashboard service and a company/user-scoped React Query hook. Add AbortSignal support to the service.
- Include signed-in user and selected company in the query key. Clear the previous company's data during a company switch and cancel obsolete requests. Do not persist recipient data in browser storage.
- Use the shared AppLoader, existing session-expiry handling, and a retryable error state. HTTP 403 means denied permission/company scope; 422 means invalid input/company context. Do not replace errors with dummy data.
- Render zero numerically, null as a dash, unavailable sections using the returned note, and genuinely empty datasets with an empty state. Guard missing blocks during backend rollout.
- Format `created_at` and `scheduled_at` in the returned timezone. A draft with null scheduled time displays Not scheduled. Preserve unknown backend statuses as readable labels; do not classify them as successful automatically.
- Search filters only the returned recent-delivery sample. Full search/pagination remains in Delivery log; the dashboard needs no export or send endpoint.
- Allow only known internal destinations for attention links. Company unread is a company aggregate; opening Inbox still shows the authenticated user's own inbox.
- Clamp progress bars to 0–100 and handle total zero without division errors.

## Backend verification

1. Preserve the legacy dashboard fields and existing consumer behavior. If legacy rate semantics differ, retain those and explicitly version/document the new calculation.
2. Confirm company isolation for every aggregate, join, campaign and delivery row; cache keys must include company and any permission-dependent scope. The existing client describes a 60-second dashboard cache; verify its actual backend policy.
3. Confirm channel totals equal sent_24h and failure groups, including Other, equal failed_24h. Attention counts match their KPIs.
4. Verify midnight/timezone boundaries, retries, pending-only datasets, zero terminal outcomes, missing templates and unsupported channels.
5. Verify recipient masking, unauthorized section availability, no message bodies/secrets, deterministic ordering and at most ten recent deliveries.
6. Verify valid zero counts, unavailable null values, empty arrays and company switching in the frontend before removing the fixture file.

## Connected backend semantics

The new snapshot uses company-local trend days and rolling KPI windows. Successful records use sent_at; failed records use updated_at as the failure-time proxy. These are current outcomes per record. Legacy flat metrics keep their 60-second cache and creation-date semantics. Campaign delivery totals are nullable and the UI omits progress when unavailable. Email recipient labels are masked; null recipient labels for other channels display a dash. Campaigns and announcements respect section availability. Requests are scoped by user/company, cancellable, and show retry/loader states. No backend deployment was performed by this frontend change.
