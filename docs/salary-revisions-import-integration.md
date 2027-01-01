# Salary Revisions importer — frontend integration

PayEdge entry is on `/pay-edge/salary-assignments` (the existing salary assignment/revision listing). Button: **Import salary revisions**.

The button requires `bulk-import` and `payedge.salary.manage`, plus a successful company-scoped `/flexi-import/import-types` response advertising salary_structures with create_only. It opens `/flexi-import/new?import_type=salary_structures&operation=create_only`. The direct route performs the same permission and discovery checks. Missing/denied discovery never falls back to employee import.

The shared uploader loads `/flexi-import/schemas/salary_structures?operation=create_only`, downloads `/flexi-import/templates/salary_structures/download`, and uploads the original CSV/XLSX without transforming employee codes or salary cells. Files must be nonempty and at most 10 MB. Salary revisions retain all fields; the employee-specific required-only template selection and onboarding notices are hidden.

Multipart controls are import_type=salary_structures, auto_process=0, review_before_approval=1. Existing optional column_mapping or saved template UUID/version remain supported. A salary saved version must have operation=create_only. Use returned data.uuid to navigate to shared Batch Details. Duplicate 409 responses can link the existing batch when errors.existing_batch_uuid or data existing_batch_uuid/batch_uuid/uuid is supplied.

Workbook fields: Employee Code (exact company code as text), Salary Structure (unique active company name), Effective From (YYYY-MM-DD), Basic Salary, Gross Salary and Revision Reason. Amounts must be nonnegative with at least one positive basic/gross value. Reasons are new_hire, promotion, annual_revision, correction or transfer. Backend schema and row validation remain authoritative.

Shared batch review retains status polling, summary/rows, row numbers and validation messages, error-report download, corrected-file replacement, capability-gated processing and import approval/workflow controls. Salary rollback stays unavailable. History retains existing import-history access. No permissions or approval endpoints have been replaced.

Completed salary batches display **Salary revisions created — pending PayEdge approval**. Batch UUID is shown as the inspection reference, with a link to salary assignments. Import approval and PayEdge salary approval are separate; existing current assignments remain effective until the independent PayEdge decision. The frontend never calls salary approve as part of upload/process/import approval. Salary approval continues to use its existing payedge.salary.approve authorization and `/pay-edge/employees/{employee_uuid}/salary/{assignment_uuid}/approve` workflow.

Local regression checks cover backend-advertised availability, both required permissions, explicit wizard entry, saved-template routing and review-first multipart upload. Authenticated backend deployment and a disposable QA salary import remain unverified. Test a valid QA workbook and invalid rows, pending assignments with batch references, company isolation and independent PayEdge approval. Do not use real employee salary changes for QA.
