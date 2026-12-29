import { api } from '@/lib/api';
import type { AttendanceCalendarFilters, AttendanceCalendarResponse,CalendarEmployeeLookupResponse } from '@/types/attendance-calendar';

export const attendanceCalendarService = {
  async employees(params:{search?:string;page:number;per_page:number},signal?:AbortSignal):Promise<CalendarEmployeeLookupResponse>{
    const {data}=await api.get<CalendarEmployeeLookupResponse>('/time-sync/attendance/calendar/employees',{params,signal});
    if(!data.success)throw new Error(data.message||'Employee lookup is unavailable.');
    if(!Array.isArray(data.data)||!data.meta)throw new Error('Unexpected calendar employee lookup response.');
    return data;
  },
  async get(filters: AttendanceCalendarFilters, signal?: AbortSignal): Promise<AttendanceCalendarResponse> {
    const { data } = await api.get<AttendanceCalendarResponse>('/time-sync/attendance/calendar', { params: filters, signal });
    if (!data.success) throw new Error(data.message || 'Attendance calendar is unavailable.');
    if (!data.data || !Array.isArray(data.data.employees) || !Array.isArray(data.data.shift_legend) || !data.meta) throw new Error('Unexpected attendance calendar response.');
    return data;
  },
};
