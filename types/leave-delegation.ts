export type DelegationStatus='scheduled'|'active'|'ended'|'revoked';
export interface DelegationEmployee {uuid:string;name:string;employee_code:string}
export interface ManualLeaveDelegation {
 uuid:string;delegator:DelegationEmployee;delegate:DelegationEmployee;from_date:string;to_date:string;status:DelegationStatus;status_label:string;module:string;origin:string;reason:string;revision:number;timezone:string;created_at:string;updated_at:string;revoked_at:string|null;revocation_reason:string|null;
 capabilities:{can_view:boolean;can_edit:boolean;can_revoke:boolean};
}
export interface DelegationMeta {current_page:number;last_page:number;per_page:number;total:number;from:number|null;to:number|null;timezone?:string;today?:string}
export interface DelegationList {success:boolean;message:string;data:ManualLeaveDelegation[];meta:DelegationMeta;filters:{statuses:{value:DelegationStatus;label:string}[]};capabilities:{can_create:boolean}}
export interface DelegationPicker {success:boolean;message:string;data:DelegationEmployee[];meta:DelegationMeta}
export interface DelegationFilters {page:number;per_page:number;search?:string;status?:string;date_from?:string;date_to?:string}
export interface DelegationCreate {delegate_employee_uuid:string;from_date:string;to_date:string;reason:string}
export type DelegationEdit=Partial<Omit<DelegationCreate,'reason'>>&{expected_revision:number;reason:string};
