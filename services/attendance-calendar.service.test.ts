import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { attendanceCalendarService } from './attendance-calendar.service';
vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());
it('sends documented dates and employee pagination through the authenticated API', async () => {
  const response = { success: true, message: 'OK', data: { from: '2026-09-01', to: '2026-09-30', employees: [], shift_legend: [] }, meta: { total: 0, current_page: 2, per_page: 10, last_page: 2 } };
  vi.mocked(api.get).mockResolvedValue({ data: response });
  const params = { date_from: '2026-09-01', date_to: '2026-09-30', page: 2, per_page: 10 };
  const signal = new AbortController().signal;
  expect(await attendanceCalendarService.get(params, signal)).toEqual(response);
  expect(api.get).toHaveBeenCalledWith('/time-sync/attendance/calendar', { params, signal });
});
it('rejects unsuccessful responses instead of showing an empty calendar', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { success: false, message: 'Unavailable' } });
  await expect(attendanceCalendarService.get({ date_from: '2026-09-01', date_to: '2026-09-30', page: 1, per_page: 10 })).rejects.toThrow('Unavailable');
});

it('loads one lookup page with literal search and forwards cancellation',async()=>{
 const signal=new AbortController().signal;const response={success:true,message:'OK',data:[{uuid:'employee',name:'Ali',employee_code:'E01',department:null}],meta:{current_page:2,last_page:2,per_page:20,total:21,from:21,to:21}};
 vi.mocked(api.get).mockResolvedValue({data:response});const params={page:2,per_page:20,search:'50%_ali'};
 expect(await attendanceCalendarService.employees(params,signal)).toEqual(response);expect(api.get).toHaveBeenCalledWith('/time-sync/attendance/calendar/employees',{params,signal});
});
it('preserves selected UUID and team search parameters without creating conflicting aliases',async()=>{
 const response={success:true,message:'OK',data:{employees:[],shift_legend:[]},meta:{total:0,current_page:1,per_page:1,last_page:1}};vi.mocked(api.get).mockResolvedValue({data:response});
 const params={date_from:'2026-12-01',date_to:'2026-12-31',employee_uuid:'selected-uuid'};await attendanceCalendarService.get(params);expect(api.get).toHaveBeenLastCalledWith('/time-sync/attendance/calendar',{params,signal:undefined});
 await attendanceCalendarService.get({month:'2026-12',search:'operations',page:2,per_page:20});expect(api.get).toHaveBeenLastCalledWith('/time-sync/attendance/calendar',{params:{month:'2026-12',search:'operations',page:2,per_page:20},signal:undefined});
});
