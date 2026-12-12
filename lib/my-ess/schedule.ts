import type {ScheduleLeave} from '@/services/my-schedule.service';
export function scheduleLeavePortion(leave:Pick<ScheduleLeave,'portion'|'duration_minutes'>){
 if(leave.portion==='short_leave')return leave.duration_minutes==null?'Short leave':`Short leave · ${leave.duration_minutes} min`;
 return ({full_day:'Full day',first_half:'Morning half day',second_half:'Afternoon half day',hours:'Hourly leave'} as Record<string,string>)[leave.portion]??leave.portion.replaceAll('_',' ');
}
