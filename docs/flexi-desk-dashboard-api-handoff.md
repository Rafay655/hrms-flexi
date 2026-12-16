# FlexiDesk Dashboard — Backend API Handoff

Date: 16 December 2026. Frontend: `/flexi-desk`.

## Status

The dashboard now uses `flexiDeskService.getDashboard` with React Query. Sample fixtures are retained only for tests and are absent from the live data path. The prior API-connected admin overview remains at `/flexi-desk/admin`; its cards, poor_csat, recent_escalations, period and window fields remain in the service type. Authenticated production verification is pending.

The integration uses the extended GET `/api/v1/flexi-desk/reports/dashboard` instead of creating a duplicate route. Its current frontend consumer is `flexiDeskService.getDashboard`, expecting cards, poor_csat, recent_escalations and period. Preserve those legacy fields so the admin overview continues to work. The current backend handoff confirms the extended response contract; the illustration below is historical sample data, not a captured production response.

## Request

```http
GET {{base_url}}/flexi-desk/reports/dashboard
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

Shared base already ends in `/api/v1`. No body or dashboard filters are required. Dates/windows come from the server's company timezone. Use the existing `flexidesk.report.view` gate and existing additional CSAT/grievance policy checks. No new role grants are requested. Apply company isolation, resolve the authorized reporting scope, and exclude denied streams. Return private/no-store.

## Proposed response additions

Standard success/message/data envelope. This example contains illustrative data. Existing legacy fields are omitted here for brevity but must remain in the actual response.

```json
{
  "success": true,
  "message": "FlexiDesk dashboard retrieved successfully.",
  "data": {
    "generated_at": "2026-12-16T12:00:00+05:00",
    "reporting_date": "2026-12-16",
    "timezone": "Asia/Karachi",
    "kpi": {
      "open_tickets": 84,
      "unassigned": 12,
      "sla_at_risk": 9,
      "sla_breached": 4,
      "avg_resolution_hours": 6.4,
      "csat_average": 4.6,
      "csat_responses": 48
    },
    "trend": [
      {
        "date": "2026-12-10",
        "label": "Thu",
        "created": 18,
        "resolved": 14
      },
      {
        "date": "2026-12-11",
        "label": "Fri",
        "created": 24,
        "resolved": 19
      },
      {
        "date": "2026-12-12",
        "label": "Sat",
        "created": 12,
        "resolved": 15
      },
      {
        "date": "2026-12-13",
        "label": "Sun",
        "created": 8,
        "resolved": 10
      },
      {
        "date": "2026-12-14",
        "label": "Mon",
        "created": 32,
        "resolved": 26
      },
      {
        "date": "2026-12-15",
        "label": "Tue",
        "created": 27,
        "resolved": 30
      },
      {
        "date": "2026-12-16",
        "label": "Wed",
        "created": 21,
        "resolved": 18
      }
    ],
    "status_distribution": [
      {
        "key": "new",
        "label": "New",
        "count": 18
      },
      {
        "key": "assigned",
        "label": "Assigned",
        "count": 22
      },
      {
        "key": "in_progress",
        "label": "In progress",
        "count": 31
      },
      {
        "key": "awaiting_employee",
        "label": "Awaiting employee",
        "count": 13
      }
    ],
    "workload": [
      {
        "id": "it",
        "name": "IT Support",
        "open": 38,
        "at_risk": 4
      },
      {
        "id": "hr",
        "name": "HR Operations",
        "open": 24,
        "at_risk": 3
      },
      {
        "id": "finance",
        "name": "Finance",
        "open": 14,
        "at_risk": 1
      },
      {
        "id": "facilities",
        "name": "Facilities",
        "open": 8,
        "at_risk": 1
      }
    ],
    "sla": {
      "within_target": 71,
      "at_risk": 9,
      "breached": 4
    },
    "attention": [
      {
        "key": "unassigned",
        "label": "Tickets awaiting assignment",
        "count": 12,
        "note": "Assign an owner to keep requests moving.",
        "href": "/flexi-desk/tickets"
      },
      {
        "key": "breached",
        "label": "SLA breaches to review",
        "count": 4,
        "note": "Review overdue tickets with the resolving teams.",
        "href": "/flexi-desk/tickets"
      },
      {
        "key": "poor_csat",
        "label": "Low satisfaction feedback",
        "count": 3,
        "note": "Recent ratings requiring a service review.",
        "href": "/flexi-desk/csat"
      }
    ],
    "knowledge": {
      "published_articles": 36,
      "views_7d": 428,
      "helpful_votes_7d": 92
    },
    "recent_tickets": [
      {
        "id": "sample-0",
        "reference": "IT-2048",
        "subject": "Email access after password reset",
        "category": "IT Support",
        "requester": "Sara Khan",
        "priority": "High",
        "status": "In progress",
        "created_at": "2026-12-16T11:30:00+05:00"
      },
      {
        "id": "sample-1",
        "reference": "HR-0912",
        "subject": "Employment verification letter",
        "category": "HR Operations",
        "requester": "Ali Raza",
        "priority": "Normal",
        "status": "Assigned",
        "created_at": "2026-12-16T10:45:00+05:00"
      },
      {
        "id": "sample-2",
        "reference": "FN-0316",
        "subject": "Reimbursement payment follow-up",
        "category": "Finance",
        "requester": "Ayesha Malik",
        "priority": "Normal",
        "status": "Awaiting employee",
        "created_at": "2026-12-16T10:10:00+05:00"
      },
      {
        "id": "sample-3",
        "reference": "IT-2047",
        "subject": "Laptop connection drops during calls",
        "category": "IT Support",
        "requester": "Bilal Ahmed",
        "priority": "Urgent",
        "status": "New",
        "created_at": "2026-12-16T09:55:00+05:00"
      },
      {
        "id": "sample-4",
        "reference": "FC-0184",
        "subject": "Meeting room projector issue",
        "category": "Facilities",
        "requester": "Hamza Shah",
        "priority": "Low",
        "status": "Assigned",
        "created_at": "2026-12-16T09:20:00+05:00"
      }
    ]
  }
}
```

## Metric definitions

| Field | Definition and UI |
| --- | --- |
| generated_at/reporting_date/timezone | Timestamp with offset, company-local date and IANA timezone; replaces fixture banner date. |
| kpi.open_tickets | Current unresolved authorized tickets; backend must define the included status keys, excluding closed/resolved/cancelled as appropriate. |
| kpi.unassigned | Subset of open tickets without a responsible owner. |
| kpi.sla_at_risk/sla_breached | Distinct current SLA states among open tickets. Use existing SLA engine and paused/business-hours policy. |
| kpi.avg_resolution_hours | Mean authoritative resolution duration for tickets resolved on the last seven company-local dates including today. Null if no eligible resolved tickets. Clarify calendar/business-hour basis in metric_notes. |
| kpi.csat_average/csat_responses | Average and authorized response count on the same seven dates. Keep the existing minimum-five-response suppression; average is null below threshold or without permission. Do not expose employee free-text feedback. |
| trend[] | Exactly seven chronological company-local dates including today. Created uses creation date; resolved uses recorded resolution transition. State whether reopened/re-resolved tickets count once or per event. Labels are server dates for display; counts are complete aggregates. |
| status_distribution[] | Mutually exclusive current unresolved statuses. Sum equals kpi.open_tickets. Use actual status keys/labels. |
| workload[] | Open and at-risk counts by resolving team. Include an unassigned-team group if required so open counts reconcile. Ownership and team assignment are different; do not assume every unassigned owner lacks a team. |
| sla | Distinct within_target, at_risk, breached for SLA-covered open tickets. Add untracked/paused counts when relevant instead of forcing them into within_target; document reconciliation coverage. |
| attention[] | Complete authorized counts with stable key/label/note/href. Examples: unassigned, breached, poor CSAT. Returned links must point to existing authorized pages. Poor-CSAT count is null/unavailable without its existing permission. |
| knowledge | published_articles current authorized count, views_7d and helpful_votes_7d from persisted events on the last seven local dates. Return null if tracking does not exist. |
| recent_tickets[] | Up to 10 newest authorized tickets ordered created_at DESC then ID DESC. Provide real uuid, reference, subject, category, requester display name, priority/status keys and labels, created_at and optional authorized detail href. The preview id values in the example must be replaced by stable real identifiers. |

Add `availability` keyed by each restricted panel and `metric_notes` for unavailable metrics. Each availability value has available:boolean and reason:string|null. Measured empty counts are 0; unavailable values are null. Never manufacture placeholder totals to fill cards. Arrays are empty when genuinely empty. Sensitive grievance contents and identities are outside this dashboard; any aggregate requires independent permission and suppression rules.

## Frontend integration after backend verification

1. Extend existing service/types for the new fields while retaining the legacy response contract.
2. Replace the fixture import with a scoped React Query read keyed by session user, selected company and authorized scope. Pass AbortSignal and discard previous-company data immediately.
3. Use the shared AppLoader, inline retryable error state and honest zero/empty/unavailable states. Do not restore fixtures on API failure.
4. Keep six equal-height cards at lg, Poppins/global theme colors, existing chart panels and reduced-motion-aware transitions. Use server timestamps and chart rows rather than hardcoded labels/totals.
5. The recent-ticket search currently filters the displayed sample only. Keep that label for a limited API preview, or agree a separate paginated search contract; use the existing ticket listing for full search.
6. Activate real ticket detail links only when actual UUIDs and access-appropriate hrefs are available. Dummy ticket rows deliberately have no detail links. Reports/queue/knowledge-base buttons already point to existing pages.

## Errors and verification

401 uses shared session-expiry handling; 403 is denied report/company scope; 422 is an invalid company header or malformed supported parameter; transient failures show Retry. Never accept a caller-supplied employee selector to widen access.

Verify an authorized resolver/report viewer and a restricted account, two companies, empty queues, zero and null metrics, minimum CSAT threshold, seven local trend dates, status/workload reconciliation, SLA-untracked/paused coverage, latest-event ordering, no sensitive grievance/feedback leakage and unchanged `/flexi-desk/admin` compatibility. Confirm queue detail links exist before enabling them. No migrations or deployment commands are assumed until the backend implementation is supplied.

## Current frontend alignment

The new page sends no dashboard filters. Query scope includes tenant/user/selected company plus roles and permissions; company/authorization changes remount the page and discard old data. The service forwards AbortSignal. Loading uses AppLoader and API errors show inline Retry; a 404 explains that FlexiDesk may be disabled. No sample fallback occurs.

The seven-day snapshot uses returned dates/timezone and current status keys. Resolution trend counts transitions, including re-resolution. Legacy admin averages retain their separate 30-day policy. Workload is currently unavailable because resolving-team assignments are absent; the supplied reason is displayed.

SLA now includes paused and untracked in addition to within_target, at_risk and breached. Knowledge views are nullable/unavailable; helpful votes count current helpful ratings last saved in the reporting window. CSAT and low-score metrics remain suppressed by backend below five responses; no browser reconstruction occurs. Availability keys csat, csat_average, knowledge, workload and recent_tickets are honored. Metric notes accompany the relevant panels.

Recent tickets exclude grievance sources. The page uses actual UUID keys and optional authorized internal hrefs. Search applies only to the returned recent sample; Tickets remains the full listing. Null category/requester use a dash. Null attention hrefs render plain items. Zero counts remain numeric.

Verify admin, restricted resolver, no-report-access, company switch, seven local dates around midnight, CSAT threshold, disabled-module 404, authorized ticket links and the legacy overview before release. Automated frontend checks do not establish production deployment.
