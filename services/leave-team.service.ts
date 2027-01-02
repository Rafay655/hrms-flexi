import {api} from '@/lib/api';
import type {EmployeeBalanceSummary,EmployeeBalanceDetail} from '@/types/leave-balance';
export type TeamMeta={current_page:number;last_page:number;per_page:number;total:number;from:number|null;to:number|null};
export type TeamScope={kind:'direct_reports'|'company';includes_self:boolean;team_size?:number};
export type TeamOption={value:string;label:string};
export type TeamEvent={id:string;uuid:string|null;event_type:'leave'|'holiday';title:string;leave_type:{uuid:string;name:string;code:string}|null;status:string|null;status_label:string|null;start_date:string;end_date:string;visible_dates:string[];request_unit:string|null;quantity:string|null;is_half_day:boolean;half_day_session:string|null;start_time:string|null;end_time:string|null;can_view_request:boolean;href:string|null};
export type TeamCalendarEmployee={uuid:string;name:string;employee_code:string;department:string|null;events:TeamEvent[]};
export type TeamCalendarResponse={success:boolean;message:string;data:{month:string;from:string;to:string;today:string;timezone:string;generated_at:string;scope:TeamScope;summary:{employees:number;approved_requests:number;pending_requests:number;holiday_dates:number;scope:string;filters_applied:boolean};filters:{statuses:TeamOption[];event_types:TeamOption[]};employees:TeamCalendarEmployee[]};meta:TeamMeta};
export type TeamBalancesResponse={success:boolean;message:string;data:EmployeeBalanceSummary[];meta:TeamMeta;summary:{employees:number;available_balance:string|null;used_balance:string|null;pending_deduction:string|null;total_entitlement:string|null;unit:string|null;totals_complete:boolean;coverage:{day_leave_type_count:number;excluded_leave_type_count:number}};scope:TeamScope;filters:{lock_statuses:TeamOption[]};timezone:string;generated_at:string};
export type TeamCalendarParams={month:string;page:number;per_page:number;search?:string;status?:string;event_type?:string};
export type TeamBalancesParams={year:number;page:number;per_page:number;search?:string;lock_status?:string};
const base='/leave-ease/team/v2';
function checked<T extends {success:boolean;message:string}>(data:T){if(data.success===false)throw new Error(data.message||'Unable to load team data.');return data;}
export const leaveTeamService={
 calendar:async(params:TeamCalendarParams,signal?:AbortSignal)=>{const {data}=await api.get<TeamCalendarResponse>(base+'/calendar',{params,signal});checked(data);if(!Array.isArray(data.data?.employees)||!data.meta||data.data.month!==params.month)throw new Error('Invalid team calendar response.');return data;},
 balances:async(params:TeamBalancesParams,signal?:AbortSignal)=>{const {data}=await api.get<TeamBalancesResponse>(base+'/balances',{params,signal});checked(data);if(!Array.isArray(data.data)||!data.meta||!data.summary||data.data.some(row=>row.year!==params.year))throw new Error('Invalid team balances response.');return data;},
 breakdown:async(uuid:string,year:number,signal?:AbortSignal)=>{const {data}=await api.get<{success:boolean;message:string;data:EmployeeBalanceDetail}>(base+'/employees/'+encodeURIComponent(uuid)+'/balances/summary',{params:{year},signal});checked(data);if(data.data?.employee?.uuid!==uuid||data.data.year!==year||!Array.isArray(data.data.balances))throw new Error('The breakdown does not match the selected employee and year.');return data.data;}
};
