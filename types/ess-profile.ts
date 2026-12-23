export type EssField={field_key:string;label:string;type:string;value:string|number|boolean|(string|number|boolean)[]|null;display_value:string|null;sensitive:boolean;can_request_change:boolean;required?:boolean;pending_request_uuid:string|null;validation?:{min_length?:number;max_length?:number;exact_length?:number}|null};
export type EssSection={id:string;title:string;description?:string;fields:EssField[]};
export type EssRequest={approval_history?:ProfileApprovalHistory|null;uuid:string;field_key:string;field_label:string;previous_display_value:string|null;requested_display_value:string|null;reason:string;status:string;submitted_at:string;decided_at:string|null;decision_note:string|null;can_cancel:boolean;employee?:{uuid:string;name:string;employee_code?:string}};
export type EssDocument={uuid:string|null;requirement_key?:string;name:string;category:string|null;status:string;uploaded_at:string|null;can_view:boolean;can_replace?:boolean;can_download?:boolean;requires_signature?:boolean;can_acknowledge?:boolean;title?:string;file_name?:string;mime_type?:string;size_bytes?:number;version?:number;updated_at?:string|null};
type Named={name:string}|null;
export type EssProfile={assets?:EssAssignedAsset[];updated_at?:string;employee:{uuid:string;employee_code:string;name:string;official_email:string|null;avatar_url:string|null;employment_status:string;joining_date:string|null;designation:Named;department:Named;branch:Named;reporting_manager:Named;employment_type:Named;division?:Named;grade_band?:Named;shift?:({name:string;uuid?:string;start_time?:string|null;end_time?:string|null})|null};sections:EssSection[];completion:{percentage:number;completed:number;total:number;missing_fields:{field_key:string;label:string;section_id:string;can_request_change:boolean}[]};documents_summary:{verified:number;under_review:number;missing:number};capabilities:{can_view_documents:boolean;can_request_change:boolean;can_upload_documents:boolean}};
export type EssMeta={current_page:number;last_page:number;per_page:number;total:number};
export type EssList<T>={rows:T[];meta:EssMeta};

export type ProfileApprovalHistory = {
  previous_value: string | null;
  applied_previous_value: string | null;
  applied_value: string | null;
  reconciled: boolean;
  decided_by: number;
  decided_at: string;
  decision_note: string | null;
};

export type ProfileReviewRequest = EssRequest & {
  current_display_value?: string | null;
  requires_reconciliation?: boolean;
  approval_history?: ProfileApprovalHistory | null;
};

export type ProfileDecision =
  | { decision: 'approved' | 'rejected'; decision_note?: string; reconcile?: never; expected_current_value?: never }
  | { decision: 'approved'; decision_note: string; reconcile: true; expected_current_value: string | null };

export type EssAssignedAsset={uuid:string;asset:{uuid:string;asset_tag:string|null;name:string|null;category?:string|null;asset_type?:string|null;make?:string|null;model?:string|null;serial_number?:string|null;condition?:string|null;status?:string|null};assigned_date:string|null;expected_return_date:string|null;returned_date?:string|null;assignment_type:string|null;condition_at_issue:string|null;is_overdue:boolean};
export type EssVault=EssList<EssDocument>&{requirements?:EssDocument[];summary?:Record<string,number|null>;filters?:{categories:unknown[];statuses:unknown[]};capabilities?:{can_request_document:boolean;can_upload:boolean}};
