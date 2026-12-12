import {api} from '@/lib/api';
import type {MyAttendanceResponse} from '@/types/ess-attendance';
export type EssAttendanceHistoryParams={date_from:string;date_to:string;page:number;per_page:number;status?:string;search?:string};
export type AttendancePeriodSummary={date_from:string;date_to:string;timezone:string;recorded_days:number;days_attended:number;days_absent:number;late_arrivals:number;early_departures:number;work_minutes:number|null;overtime_minutes:number|null;on_leave_days:number;half_days:number;missing_clock_out_days:number;work_minutes_recorded_days:number;work_minutes_missing_days:number;overtime_minutes_recorded_days:number;overtime_minutes_missing_days:number};
export const essAttendanceService={
 async history(params:EssAttendanceHistoryParams,signal?:AbortSignal):Promise<MyAttendanceResponse>{
  const clean=Object.fromEntries(Object.entries(params).filter(([,value])=>value!==undefined&&value!==''));
  const response=await api.get<MyAttendanceResponse>('/time-sync/attendance/my',{params:clean,signal});
  if(!Array.isArray(response.data.data)||!response.data.meta)throw new Error('Attendance history returned an unexpected response.');return response.data;
 },
 async summary(from:string,to:string,signal?:AbortSignal):Promise<AttendancePeriodSummary>{
  const response=await api.get<{success:boolean;message?:string;data:AttendancePeriodSummary}>('/time-sync/attendance/my/period-summary',{params:{date_from:from,date_to:to},signal});
  if(response.data.success===false||!response.data.data||typeof response.data.data!=='object')throw new Error(response.data.message||'Attendance summary returned an unexpected response.');return response.data.data;
 }
};
