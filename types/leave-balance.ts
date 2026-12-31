export interface BalanceRow {id:string;uuid:string;company_id?:number;employee_id:number|string;employee?:{id?:string;uuid?:string;name?:string;employee_code?:string}|null;leave_type:{id:string;uuid?:string;name:string;code:string;is_paid?:boolean}|null;year:number;opening_balance:number|null;earned_balance:number|null;carried_forward:number|null;used_balance:number|null;encashed_balance:number|null;total_entitlement:number|null;available_balance:number|null;pending_deduction:number|null;projected_balance:number|null;locked:boolean;locked_at?:string|null;}
export interface BalanceFilters {year:number;page?:number;per_page?:number;employee_id?:string;leave_type_id?:string;locked?:0|1;search?:string;}
export interface BalancePage {rows:BalanceRow[];meta:{current_page:number;last_page:number;per_page:number;total:number};}
export interface BalanceAdjustment {employee_id:string;leave_type_id:string;year:number;adjustment:number;reason:string;}
export interface OpeningEntry {employee_id:string;leave_type_id:string;opening_balance:number;carried_forward?:number|null;}

export const groupedBalanceMetricKeys=['opening_balance','earned_balance','carried_forward','total_entitlement','used_balance','encashed_balance','available_balance','pending_deduction','projected_balance'] as const;
export type GroupedBalanceMetric=typeof groupedBalanceMetricKeys[number];
export type GroupedBalanceTotals=Record<GroupedBalanceMetric,string|null>;
export type EmployeeBalanceSummary={employee:{uuid:string;employee_code:string;name:string;department:string|null};year:number;unit:string|null;leave_type_count:number;totals:GroupedBalanceTotals;lock_status:'locked'|'unlocked'|'mixed';locked_leave_type_count:number;unlocked_leave_type_count:number;totals_complete:boolean;coverage:{day_leave_type_count:number;excluded_leave_type_count:number};capabilities:{can_view_breakdown?:boolean;can_adjust?:boolean}};
export type EmployeeTypeBalance=GroupedBalanceTotals&{uuid:string;leave_type:{uuid:string;name:string;code:string};unit:string|null;locked:boolean;can_adjust:boolean};
export type EmployeeBalanceDetail=EmployeeBalanceSummary&{balances:EmployeeTypeBalance[]};
export type EmployeeBalanceSummaryPage={success:boolean;message:string;data:EmployeeBalanceSummary[];meta:{current_page:number;last_page:number;per_page:number;total:number;from:number|null;to:number|null;year:number;unit:string|null}};
export type EmployeeBalanceSummaryFilters={year:number;page:number;per_page:number;search?:string;employee_uuid?:string;lock_status?:'locked'|'unlocked'|'mixed'};
