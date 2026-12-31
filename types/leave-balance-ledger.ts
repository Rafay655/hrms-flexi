export interface LeaveLedgerEntry {
 uuid:string;effective_date:string;recorded_at:string;leave_type:{uuid:string;name:string;code:string};balance_year:number;
 event_key:string;event_label:string;movement:'credit'|'debit';unit:string|null;change:string|null;balance_after:string|null;reference:string|null;can_view_details:boolean;
}
export interface LeaveLedgerDetail extends LeaveLedgerEntry {
 balance_before:string|null;reason:string|null;source:{type:string;uuid:string;can_view:boolean}|null;reverses_entry_uuid:string|null;
}
export interface LeaveLedgerFilters {page:number;per_page:number;search?:string;leave_type_uuid?:string;movement?:'credit'|'debit';date_from?:string;date_to?:string}
export interface LeaveLedgerPage {
 success:boolean;message:string;data:LeaveLedgerEntry[];
 meta:{current_page:number;last_page:number;per_page:number;total:number;from:number|null;to:number|null;timezone:string};
 filters:{leave_types:{value:string;label:string;unit?:string|null}[];movements:{value:'credit'|'debit';label:string}[]};
 coverage:{complete_history:boolean;available_from:string|null;note:string|null};
}
