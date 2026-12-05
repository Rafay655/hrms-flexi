/** Shared additive dashboard extension. Row values remain unknown until rendered. */
export type DashboardRow = Record<string, unknown>;
export interface DashboardSnapshot {
 generated_at?:string; timezone?:string; reporting_date?:string; month?:string; month_label?:string;
 scope?:{type?:string;label?:string}; currency?:string;
 kpi?:Record<string,number|null>; metric_notes?:Record<string,string|null>;
 availability?:Record<string,{available:boolean;note:string|null}>;
 trend?:DashboardRow[]; statuses?:DashboardRow[]; coverage?:DashboardRow[]; portfolio?:DashboardRow[]; profiles?:DashboardRow[];
 attention?:DashboardRow[]; configuration?:DashboardRow[]; travel?:DashboardRow[]; recoveries?:DashboardRow[];
 deadlines?:DashboardRow[]; milestones?:DashboardRow[]; upcoming?:DashboardRow[];
 claims?:DashboardRow[]; applications?:DashboardRow[]; remittances?:DashboardRow[]; runs?:DashboardRow[]; requests?:DashboardRow[];
 categories?:DashboardRow[]; loan_types?:DashboardRow[]; province_costs?:DashboardRow[]; department_costs?:DashboardRow[]; leave_types?:DashboardRow[];
 balances?:DashboardRow|null; year_end?:DashboardRow|null; period?:DashboardRow|null; period_options?:DashboardRow[];
 legacy_scopes?:Record<string,unknown>;
}
export interface DashboardFilters {month?:string;period_id?:string}
export function unwrapDashboard<T>(body:{success?:boolean;data?:T}):T {
 if(body.success===false)throw body;
 if(!body.data)throw new Error("Dashboard data is unavailable.");
 return body.data;
}
