import {api} from "@/lib/api";
export interface PeopleDashboardData {
 month:string;month_label:string;timezone:string;is_current_month:boolean;
 kpi:{total_employees:number;active_employees:number;new_joiners:number;on_probation:number;pending_profile_changes:number|null;exits_in_progress:number};
 trend:{month:string;period:string;joined:number;exited:number}[];
 employment_types:{name:string;count:number}[];departments:{name:string;count:number}[];
 attention:{key:string;label:string;count:number|null;note:string;href:string;available:boolean}[];
 recent_employees:{uuid:string;employee_code:string;name:string;department:string|null;designation:string|null;joining_date:string;status:string}[];
}
export async function getPeopleDashboard(month?:string,signal?:AbortSignal):Promise<PeopleDashboardData>{
 const {data}=await api.get("/people-hub/dashboard",{params:month?{month}:undefined,signal});
 if(data.success===false)throw data;
 if(!data.data?.kpi||!Array.isArray(data.data.recent_employees))throw new Error("People Hub dashboard data is unavailable.");
 return data.data;
}
