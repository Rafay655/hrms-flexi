import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Page from './page';
import { attendanceCalendarService } from '@/services/attendance-calendar.service';
import type { AttendanceCalendarResponse } from '@/types/attendance-calendar';
vi.mock('@/store/hooks', () => ({ useAppSelector: (selector:(state:unknown)=>unknown) => selector({auth:{company:{id:'company-1',timezone:'Asia/Karachi'},user:{id:'user-1'}}}) }));
vi.mock('@/services/attendance-calendar.service', () => ({ attendanceCalendarService: { get: vi.fn(),employees:vi.fn() } }));
vi.mock('@/components/ui/searchable-select',()=>({default:(props:{'aria-label'?:string;value:string;options:{value:string;label:string}[];onChange:(value:string)=>void;onSearchChange?:(value:string)=>void;footer?:React.ReactNode})=><div>{props.onSearchChange&&<input aria-label="Search calendar employees" onChange={event=>props.onSearchChange?.(event.target.value)}/>}<select aria-label={props['aria-label']} value={props.value} onChange={event=>props.onChange(event.target.value)}><option value="">Choose</option>{props.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>{props.footer}</div>}));
const day = { date: '2026-09-04', weekday: 'friday', shift_code: 'FS', display_code: 'FS', day_type: 'holiday', is_working_day: false, shift: { id: 'shift-1', name: 'Friday shift', code: 'FS', start_time: '09:30:00', end_time: '18:30:00', is_night_shift: false }, shift_source: 'roster', roster: { id: 'roster-1', status: 'published', is_weekly_off: false, is_holiday: false, notes: 'Saved note' }, holiday: { name: 'Sample holiday', is_optional: true }, leave: null, attendance: { id: 'att-1', status: 'late_in', first_in: '09:56:19', last_out: '18:33:31', work_minutes: 517, late_minutes: 11, early_out_minutes: 0, overtime_minutes: 37, break_minutes: 0, is_regularized: false, is_geofence_valid: null, is_locked: false }, status: 'late_in', anomalies: ['late_arrival', 'holiday_worked'] };
const response: AttendanceCalendarResponse = { success: true, message: 'OK', data: { from: '2026-09-01', to: '2026-09-30', shift_legend: [day.shift], employees: [{ employee: { id: 'emp-1', employee_code: 'E01', name: 'Alex Taylor', department: 'Engineering' }, days: [day], summary: { shift_code_counts: { FS: 1 }, working_days: 1, present_days: 1, absent_days: 0, leave_days: 0, holiday_days: 1, weekly_off_days: 0, half_days: 0, total_work_minutes: 517, anomaly_count: 2, status_counts: { late_in: 1 } } }] }, meta: { total: 11, current_page: 1, per_page: 10, last_page: 2 } };
let client: QueryClient;
function mount() { client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><Page /></QueryClientProvider>); fireEvent.change(screen.getByLabelText('Calendar month'), { target: { value: '2026-09' } }); }
beforeEach(() => { vi.clearAllMocks(); vi.mocked(attendanceCalendarService.get).mockResolvedValue(response);vi.mocked(attendanceCalendarService.employees).mockResolvedValue({success:true,message:'OK',data:[{uuid:'emp-1',name:'Alex Taylor',employee_code:'E01',department:'Engineering'}],meta:{current_page:1,last_page:1,per_page:20,total:1,from:1,to:1}}); });
async function chooseEmployee(){await screen.findByRole('option',{name:'Alex Taylor · E01'});fireEvent.change(screen.getByLabelText('Select calendar employee'),{target:{value:'emp-1'}});}
afterEach(() => { cleanup(); client.clear(); });
it('renders the real month and opens attendance plus holiday details', async () => {
  mount();await chooseEmployee();
  await screen.findByRole('button', { name: '2026-09-04: Late In' });
  expect(screen.getByRole('button', { name: '2026-09-01: No record' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: '2026-09-04: Late In' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Friday, 4 September 2026');
  expect(screen.getByRole('dialog')).toHaveTextContent('8h 37m');
  expect(screen.getByRole('dialog')).toHaveTextContent('Holiday Worked');
  expect(screen.getByRole('dialog')).toHaveTextContent('Sample holiday');
});
it('uses separate team pagination and monthly employee requests',async()=>{
 mount();await chooseEmployee();await screen.findByText('Alex Taylor');
 expect(attendanceCalendarService.get).toHaveBeenLastCalledWith({date_from:'2026-09-01',date_to:'2026-09-30',employee_uuid:'emp-1'},expect.any(AbortSignal));
 expect(screen.queryByRole('button',{name:'Next page'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Team overview'}));await screen.findByRole('button',{name:'Next page'});
 fireEvent.click(screen.getByRole('button',{name:'Next page'}));
 await waitFor(()=>expect(attendanceCalendarService.get).toHaveBeenLastCalledWith({month:'2026-09',page:2,per_page:20},expect.any(AbortSignal)));
 fireEvent.click(screen.getByRole('button',{name:'Next month'}));
 await waitFor(()=>expect(attendanceCalendarService.get).toHaveBeenLastCalledWith({month:'2026-10',page:1,per_page:20},expect.any(AbortSignal)));
 fireEvent.click(screen.getByRole('button',{name:'Monthly'}));
 await waitFor(()=>expect(attendanceCalendarService.get).toHaveBeenLastCalledWith({date_from:'2026-10-01',date_to:'2026-10-31',employee_uuid:'emp-1'},expect.any(AbortSignal)));
 expect(screen.getByLabelText('Select calendar employee')).toHaveValue('emp-1');
});
it('shows team overview with the same day details', async () => {
  mount();await chooseEmployee(); await screen.findByText('Alex Taylor');
  fireEvent.click(screen.getByRole('button', { name: 'Team overview' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Alex Taylor, 2026-09-04: Late In' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Saved note');
});
it('shows an empty state without invented shifts', async () => {
  vi.mocked(attendanceCalendarService.get).mockResolvedValue({ ...response, data: { ...response.data, employees: [] }, meta: { ...response.meta, total: 0, last_page: 1 } });
  mount();await chooseEmployee(); expect(await screen.findByText('No calendar records for this month')).toBeVisible();
});

it('does not fetch calendars until an employee is selected and never scans all employee pages',async()=>{
 mount();await screen.findByRole('option',{name:'Alex Taylor · E01'});
 expect(attendanceCalendarService.get).not.toHaveBeenCalled();expect(attendanceCalendarService.employees).toHaveBeenCalledTimes(1);
 await chooseEmployee();await screen.findByText('Alex Taylor');expect(attendanceCalendarService.get).toHaveBeenLastCalledWith({date_from:'2026-09-01',date_to:'2026-09-30',employee_uuid:'emp-1'},expect.any(AbortSignal));
});
it('loads more employees on demand and preserves selection during remote search',async()=>{
 vi.mocked(attendanceCalendarService.employees).mockImplementation(async(params)=>({success:true,message:'OK',data:params.search?[{uuid:'emp-3',name:'Other person',employee_code:'E03',department:null}]:params.page===2?[{uuid:'emp-2',name:'Sara Khan',employee_code:'E02',department:'Engineering'}]:[{uuid:'emp-1',name:'Alex Taylor',employee_code:'E01',department:'Engineering'}],meta:{current_page:params.page,last_page:params.search?1:2,per_page:20,total:2,from:1,to:1}}));
 mount();await chooseEmployee();await screen.findByText('Alex Taylor');expect(attendanceCalendarService.employees).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'Load more employees'}));await screen.findByRole('option',{name:'Sara Khan · E02'});
 expect(attendanceCalendarService.employees).toHaveBeenCalledWith({page:2,per_page:20},expect.any(AbortSignal));
 fireEvent.change(screen.getByLabelText('Search calendar employees'),{target:{value:'50%_Other'}});
 await waitFor(()=>expect(attendanceCalendarService.employees).toHaveBeenCalledWith({page:1,per_page:20,search:'50%_Other'},expect.any(AbortSignal)));
 expect(screen.getByLabelText('Select calendar employee')).toHaveValue('emp-1');expect(screen.getByRole('option',{name:'Alex Taylor · E01'})).toBeInTheDocument();
});
it('closes an open day dialog immediately when the month changes',async()=>{
 mount();await chooseEmployee();fireEvent.click(await screen.findByRole('button',{name:'2026-09-04: Late In'}));expect(screen.getByRole('dialog')).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Calendar month'),{target:{value:'2026-10'}});await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
it('does not replace unknown work totals with zero',async()=>{
 vi.mocked(attendanceCalendarService.get).mockResolvedValue({...response,data:{...response.data,employees:[{...response.data.employees[0],summary:{...response.data.employees[0].summary,total_work_minutes:null}}]}});
 mount();await chooseEmployee();await screen.findByText('Alex Taylor');expect(screen.getByText('Hours worked').closest('div')?.parentElement).toHaveTextContent('—');
});
