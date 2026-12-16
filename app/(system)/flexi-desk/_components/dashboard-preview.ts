/** Explicit sample fixtures; replace with the verified dashboard API before production integration. */
export const flexiDeskPreview = {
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
} as const;
