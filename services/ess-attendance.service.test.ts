import {it,expect,vi,afterEach} from 'vitest';
import {api} from '@/lib/api';
import {essAttendanceService} from './ess-attendance.service';
vi.mock('@/lib/api',()=>({api:{get:vi.fn()}}));
afterEach(()=>vi.resetAllMocks());
it('loads one history page with canonical filters and no implicit month',async()=>{vi.mocked(api.get).mockResolvedValue({data:{data:[],employee:null,meta:{current_page:2,per_page:50,last_page:3,total:120}}});const signal=new AbortController().signal;await essAttendanceService.history({date_from:'2025-12-01',date_to:'2026-01-31',page:2,per_page:50,search:'GEN',status:'late_in'},signal);expect(api.get).toHaveBeenCalledTimes(1);expect(api.get).toHaveBeenCalledWith('/time-sync/attendance/my',{params:{date_from:'2025-12-01',date_to:'2026-01-31',page:2,per_page:50,search:'GEN',status:'late_in'},signal});});
it('sends only the date range to period summary and preserves null/zero',async()=>{vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{work_minutes:null,overtime_minutes:0}}});const signal=new AbortController().signal;expect(await essAttendanceService.summary('2025-12-01','2026-01-31',signal)).toEqual({work_minutes:null,overtime_minutes:0});expect(api.get).toHaveBeenCalledWith('/time-sync/attendance/my/period-summary',{params:{date_from:'2025-12-01',date_to:'2026-01-31'},signal});});
