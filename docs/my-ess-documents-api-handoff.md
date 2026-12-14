# My ESS Documents — Current Integration

Updated: 14 December 2026. Frontend: `/my-ess/documents`.

The screen now consumes the supplied employee document API rather than local sample records. Authenticated production verification remains pending. Paths are relative to the shared `/api/v1` base; use bearer auth and X-Company-ID.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/people-hub/ess/profile/documents` | Own visible documents plus missing requirements |
| GET | `/people-hub/ess/profile/documents/{uuid}` | Owned metadata under data |
| GET | `/people-hub/ess/profile/documents/{uuid}/download` | Protected file attachment |

Listing parameters: page, per_page, search, category and status. Retain flat `{success,message,data:[],meta,summary,filters,capabilities}`. Meta contains current_page, per_page, last_page and total. Frontend uses returned category/status option values without rewriting them. The available filter selects downloadable documents; item statuses retain uploaded, verified, under_review, rejected or missing. Summary covers all accessible records, not just the displayed page. Unsupported/missing summary values render as a dash rather than zero.

Use actual document names, category labels, dates, statuses and requires_signature. Missing requirements have uuid:null and requirement_key; they have no detail/download action. Download requires can_view and respects explicit can_download:false. When that additional flag is absent, preserve the existing can_view download contract.

Detail displays safe metadata. No public iframe, storage-path guess, sample file or unauthenticated link is created. Downloads use an authenticated binary request, server attachment filename and temporary blob URL; pending downloads abort when user/company scope changes.

Acknowledgment and HR document request workflows are not implemented by this backend handoff. The screen offers neither action and does not create local fake requests. Signature-required documents show their state; downloading does not sign or acknowledge them. Existing DMS signing remains a separate verified flow.

Queries use selected-company/user scope, AbortSignal and server pagination. Switching scope discards previous data. Search/filter changes reset page 1. Show the project loader, real empty states, inline API errors and retry controls; no dummy fallback. Handle unauthorized/forbidden, missing employee link, wrong UUID and 422 filters separately.

Verify authorized employee isolation, wrong/foreign UUIDs, HR-only exclusions, missing requirements, all backend filter values, available versus item statuses, page 2, zero/null summaries, signature indicators and attachment filenames. No new role grants, uploads or backend deployment commands are introduced by this frontend integration.
