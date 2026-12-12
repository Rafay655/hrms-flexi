import type {EmployeeService} from './ess-services.service';
import type {TodayAttendance} from '@/types/attendance-timeline';
import {api} from '@/lib/api';
export type EssSnapshot={services?:EmployeeService[];employee?:{name?:string;uuid?:string};company?:{name?:string};reporting_date?:string;timezone?:string;availability?:Record<string,{available:boolean;reason?:string}>;attendance?:{status?:string;worked_minutes?:number|null;live_endpoint?:string;week?:{date:string;status:string}[]};leave?:{year?:number;balances?:{name?:string;leave_type_name?:string;code?:string;available_days?:number|null;available_balance?:number|null}[]};requests?:{total_pending?:number;items?:{id:string;title:string;status_label?:string;status?:string}[]};announcements?:{unread_count?:number;items?:{uuid:string;title:string;published_at?:string;is_pinned?:boolean;is_read?:boolean;href?:string}[]};payslip?:{uuid?:string;period_label?:string;status?:string;can_reveal?:boolean;can_download?:boolean}|null};
const path='/people-hub/ess/dashboard';
export const essDashboardService={
 async get(signal?:AbortSignal):Promise<EssSnapshot>{return (await api.get(path,{signal})).data.data;},
 async live(endpoint:string,signal?:AbortSignal):Promise<TodayAttendance>{if(!endpoint.startsWith('/time-sync/')&&!endpoint.startsWith('time-sync/'))throw new Error('Unexpected attendance endpoint.');return (await api.get(endpoint,{signal})).data.data;},
 async amounts(uuid:string,signal?:AbortSignal):Promise<{net_pay:number;currency?:string}>{return (await api.get(`${path}/payslips/${encodeURIComponent(uuid)}/amounts`,{signal})).data.data;},
 async download(uuid:string,signal?:AbortSignal){const response=await api.get(`${path}/payslips/${encodeURIComponent(uuid)}/download`,{responseType:'blob',signal});const header=String(response.headers['content-disposition']??'');const filename=header.match(/filename="?([^";]+)"?/)?.[1]??'payslip.pdf';return {blob:response.data as Blob,filename};},
};
