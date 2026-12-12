import type {AttendanceDay} from '@/types/ess-attendance';
export type AttendancePeriod='monthly'|'yearly'|'custom';
export function attendanceRange(mode:AttendancePeriod,month:string,year:string,from:string,to:string){
 if(mode==='custom'){if(!from||!to)return {error:'Choose both a start and end date.'};if(from>to)return {error:'The end date must be on or after the start date.'};return {from,to};}
 if(mode==='yearly'){if(!/^\d{4}$/.test(year)||Number(year)<2000||Number(year)>2100)return {error:'Choose a year between 2000 and 2100.'};return {from:`${year}-01-01`,to:`${year}-12-31`};}
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return {error:'Choose a valid month.'};const [y,m]=month.split('-').map(Number);return {from:`${month}-01`,to:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
}
export function attendanceStats(rows:AttendanceDay[]){
 const sum=(key:'work_minutes'|'overtime_minutes')=>{const values=rows.map(row=>row[key]).filter((value):value is number=>typeof value==='number'&&Number.isFinite(value));return values.length?values.reduce((a,b)=>a+b,0):rows.length?null:0;};
 return {present:rows.filter(row=>['present','late_in','early_out','half_day','out_missing','present_holiday','present_off_day'].includes(row.status)).length,absent:rows.filter(row=>row.status==='absent').length,late:rows.filter(row=>row.status==='late_in'||(row.late_minutes??0)>0).length,early:rows.filter(row=>row.status==='early_out'||(row.early_out_minutes??0)>0).length,worked:sum('work_minutes'),overtime:sum('overtime_minutes'),onLeave:rows.filter(row=>row.status==='on_leave').length,halfDays:rows.filter(row=>row.status==='half_day').length,missingOut:rows.filter(row=>row.status==='out_missing').length};
}
