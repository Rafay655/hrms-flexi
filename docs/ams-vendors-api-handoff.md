# AMS Vendors — API handoff

Frontend: `/ams/vendors`. This document describes the existing frontend contract; examples are illustrative and are not captured production responses.

## Authentication

Base URL: `{{base_url}}` ending in `/api/v1`. Use the shared bearer client with `Accept: application/json`, `Content-Type: application/json` for JSON writes, and the selected company in `X-Company-ID`. Do not send `company_id` in the payload. Backend authorization and company isolation must apply to every request.

The current frontend preserves its existing `ams.category.manage` / `super_admin` write check for vendors. Confirm the corresponding backend permission before changing that policy.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/ams/vendors` | Search, sort and paginate vendors |
| POST | `/ams/vendors` | Create a vendor |
| PUT | `/ams/vendors/{vendor_uuid}` | Update a vendor |
| DELETE | `/ams/vendors/{vendor_uuid}` | Delete a vendor |

View details uses the selected listing record; no separate detail endpoint is required by the current page.

## Listing request

`GET {{base_url}}/ams/vendors?page=1&per_page=20&search=Acme&sort=name`

| Parameter | Frontend usage |
| --- | --- |
| `page` | One-based page; reset to 1 after search, sort or page-size changes |
| `per_page` | Requested page size; return authoritative pagination metadata |
| `search` | Vendor name, contact person or NTN; omit when empty |
| `sort` | `name`, `-name`, `contact`, `-contact`; omit for default order |

Search coverage and these sort keys are the existing frontend expectations and should be verified on the deployed backend. No active-status or vendor-type filtering parameter is currently connected. If those filters are added, document their accepted values first. The service's `all` flag is a client-side pagination helper, not an API parameter.

Expected listing response:

```json
{
  "success": true,
  "message": "Vendors retrieved successfully.",
  "data": [
    {
      "uuid": "877f0a7c-001a-4000-a000-000000000001",
      "name": "Acme Supplies",
      "contact_person": "Ali Ahmed",
      "phone": "+923001234567",
      "email": "sales@example.com",
      "address": "Lahore, Pakistan",
      "ntn_number": "1234567-8",
      "vendor_type": "Hardware",
      "is_active": true
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 1,
    "from": 1,
    "to": 1
  }
}
```

Return `data: []`, `total: 0`, and null `from`/`to` for an empty result. Pagination must cover the filtered total and use a stable tie-breaker.

## Create / update request

POST and PUT currently send the same editable fields. UUID is supplied in the update URL only.

```json
{
  "name": "Acme Supplies",
  "contact_person": "Ali Ahmed",
  "phone": "+923001234567",
  "email": "sales@example.com",
  "address": "Lahore, Pakistan",
  "ntn_number": "1234567-8",
  "vendor_type": "Hardware",
  "is_active": true
}
```

Optional blank strings are trimmed and sent as null. Keep phone and NTN as strings. Vendor type currently uses free text, not a numeric lookup ID.

Current frontend validation (backend rules remain authoritative): name is required, maximum 200 characters; contact person 100; phone 20; email 150 with email syntax; NTN 50; vendor type 50. Address is optional and has no frontend maximum. The backend should publish any additional length, uniqueness or format requirements.

Successful create: HTTP 201; update: HTTP 200. Both return the saved vendor under `data`:

```json
{
  "success": true,
  "message": "Vendor saved successfully.",
  "data": {
    "uuid": "877f0a7c-001a-4000-a000-000000000001",
    "name": "Acme Supplies",
    "contact_person": null,
    "phone": null,
    "email": "sales@example.com",
    "address": null,
    "ntn_number": null,
    "vendor_type": "Hardware",
    "is_active": true
  }
}
```

## Delete

`DELETE {{base_url}}/ams/vendors/{vendor_uuid}` — no body.

```json
{
  "success": true,
  "message": "Vendor deleted successfully."
}
```

A successful 204 with no response body is also compatible with the existing delete client. If references prevent deletion, return a clear non-success response and leave the vendor unchanged.

## Errors and UI behaviour

Example HTTP 422:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The email is not accepted.",
    "field_errors": {
      "email": ["The email is not accepted."]
    }
  },
  "errors": {
    "email": ["The email is not accepted."]
  }
}
```

Use 401 for expired authentication, 403 for denied access/company scope, 404 for an unavailable vendor, and an appropriate conflict/validation status when deletion is blocked. These status recommendations require backend confirmation. Show field errors within the open editor and preserve entered values. Delete failures remain in the confirmation modal. Successful writes refresh the directory and show the success modal.

Queries include signed-in user and company; cancel obsolete listing requests and clear old-company UI on scope changes. Use the shared loader, retry state, measured totals and an explicit empty state.

## Verification

Check initial load, search with and without matches, both sort directions, page 2 and page-size changes. Confirm null optional fields, invalid email, create/edit persistence, backend field errors, protected deletion, duplicate-click prevention, read-only access and cross-company denial. Do not replace a failed response with sample vendors.
