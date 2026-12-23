'use client';
import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, LayoutList, ListFilter, RefreshCw } from 'lucide-react';
import { AppLoader } from '@/components/ui/app-loader';
import { ListingPagination, listingButton } from '@/components/shared/listing-ui';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SearchableSelect from '@/components/ui/searchable-select';
import { useAppSelector } from '@/store/hooks';
import { useAttendanceTimeline } from '@/hooks/use-attendance-timeline';
import { ATTENDANCE_STATUSES, attendanceTime, currentAttendanceMonth, monthEnd, monthLabel, shiftMonth } from '@/lib/attendance-timeline';
import type { TimelineAttendanceDay, TimelineFilters } from '@/types/attendance-timeline';
import { MonthSummary, RegularizationLink, TimelineError, TodayPanel } from './components/today-panel';
import { AttendanceDayModal, AttendanceTimeline } from './components/attendance-history';
import { AttendanceCalendar } from './components/attendance-calendar';
export default function MyTimelinePage() {
  const company = useAppSelector(state => state.auth.company);
  const user = useAppSelector(state => state.auth.user?.id);
  const timeZone = company?.timezone || 'Asia/Karachi';
  return <MyTimeline key={`${company?.id}-${user}-${timeZone}`} timeZone={timeZone} />;
}
function MyTimeline({ timeZone }: { timeZone: string }) {
  const reduced = useReducedMotion();
  const currentMonth = currentAttendanceMonth(timeZone);
  const [filters, setFilters] = useState<TimelineFilters>({ month: currentMonth, page: 1, per_page: 10 });
  const [view, setView] = useState<'timeline' | 'calendar'>('timeline');
  const [range, setRange] = useState({ from: '', to: '' });
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TimelineAttendanceDay | null>(null);
  const queries = useAttendanceTimeline(filters, view === 'calendar');
  const today = queries.today.data?.data;
  const summary = queries.summary.data?.data;
  const records = queries.history.data?.data ?? [];
  const meta = queries.history.data?.meta;
  const page = meta?.current_page ?? filters.page, pages = Math.max(1, meta?.last_page ?? 1), total = meta?.total ?? 0;
  const fetching = queries.today.isFetching || queries.history.isFetching || queries.summary.isFetching;
  const historyBusy = queries.history.isFetching || !meta;
  const activeFilters = Number(Boolean(filters.status)) + Number(Boolean(filters.date_from || filters.date_to));
  const employee = today?.employee ?? queries.history.data?.employee ?? queries.summary.data?.employee;
  if (meta && meta.current_page > pages && filters.page !== pages) setFilters({ ...filters, page: pages });
  function selectMonth(month: string) {
    if (!/^\d{4}-\d{2}$/.test(month) || month > currentMonth) return;
    setFilters(previous => ({ ...previous, month, page: 1, date_from: undefined, date_to: undefined })); setRange({ from: '', to: '' }); setRangeError(null); setSelected(null);
  }
  function applyRange() {
    if ((range.from && !range.from.startsWith(filters.month + '-')) || (range.to && !range.to.startsWith(filters.month + '-'))) { setRangeError('Choose dates within the selected month.'); return; }
    if (range.from && range.to && range.from > range.to) { setRangeError('The start date must be on or before the end date.'); return; }
    setRangeError(null); setFilters(previous => ({ ...previous, date_from: range.from || undefined, date_to: range.to || undefined, page: 1 }));
  }
  function clearFilters() { setFilters(previous => ({ ...previous, status: undefined, date_from: undefined, date_to: undefined, page: 1 })); setRange({ from: '', to: '' }); setRangeError(null); }
  function paginate(next: number) { setFilters(previous => ({ ...previous, page: next })); }
  return <div className="min-w-0 space-y-4 py-2 pb-6 font-sidebar [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight text-brand-900">My Timelines</h1><p className="mt-1 text-sm text-muted-foreground">Your attendance, shift details and monthly history.</p></div><Button variant="outline" className={listingButton} disabled={fetching} onClick={() => { void Promise.allSettled([queries.today.refetch(), queries.summary.refetch(), queries.history.refetch()]); }}><RefreshCw className="size-3.5" />Refresh</Button></header>
    {employee && <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2.5"><div aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{employee.name.split(' ').filter(Boolean).slice(0, 2).map(part => part[0]).join('')}</div><div><p className="text-sm font-medium text-brand-900">{employee.name}</p><p className="text-[11px] text-muted-foreground">{employee.employee_code}</p></div></div><RegularizationLink count={today?.pending_regularizations} /></div>}
    <motion.div initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.35 }}>{queries.today.isPending ? <AppLoader label="Loading today’s attendance…" /> : queries.today.isError ? <TimelineError error={queries.today.error} retry={() => void queries.today.refetch()} /> : today ? <><TodayPanel today={today} timeZone={timeZone} />{today.last_punch && <p className="mt-1 text-right text-[10px] text-muted-foreground">Last punch: {today.last_punch.punch_type.replaceAll('_', ' ')} at {attendanceTime(today.last_punch.punched_at, timeZone)}</p>}</> : <section className="rounded-none border border-border bg-brand-100/50 p-8 text-center"><Clock3 className="mx-auto h-7 w-7 text-brand-600" /><h2 className="mt-3 text-base font-semibold text-brand-900">No attendance available for today</h2><p className="mt-1 text-sm text-muted-foreground">Your attendance will appear when it is recorded.</p></section>}</motion.div>
    <section aria-label="Attendance history" className="min-w-0 border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton + " bg-brand-500/30"}><ListFilter className="size-3.5" />Filter{activeFilters > 0 ? ` (${activeFilters})` : ''}</Button></PopoverTrigger>
            <PopoverContent align="start" className="w-[min(340px,calc(100vw-2rem))] space-y-4 rounded-none font-sidebar [&_input]:rounded-none [&_button]:rounded-none">
              <h2 className="text-sm font-semibold text-primary">Filter attendance</h2>
              <div className="space-y-2"><Label htmlFor="timeline-status">Attendance status</Label><SearchableSelect id="timeline-status" aria-label="Attendance status" icon={ListFilter} widthClass="w-full" allLabel="All statuses" options={ATTENDANCE_STATUSES} value={filters.status ?? ''} onChange={value => setFilters(previous => ({ ...previous, status: value || undefined, page: 1 }))} /></div>
              <div className="grid grid-cols-2 gap-3">{(['from','to'] as const).map(key => <div key={key} className="space-y-2"><Label htmlFor={`timeline-${key}`}>{key === 'from' ? 'From date' : 'To date'}</Label><Input id={`timeline-${key}`} type="date" min={`${filters.month}-01`} max={monthEnd(filters.month)} value={range[key]} onChange={event => setRange(previous => ({ ...previous, [key]: event.target.value }))} /></div>)}</div>
              {rangeError && <p role="alert" className="text-xs text-destructive">{rangeError}</p>}
              <p className="text-xs text-muted-foreground">Filters apply to history. Summary totals cover the full selected month.</p>
              <div className="flex gap-2"><Button className={listingButton} onClick={applyRange}>Apply dates</Button><Button variant="outline" className={listingButton} onClick={clearFilters}>Clear filters</Button></div>
            </PopoverContent>
          </Popover>
          <div className="flex h-8 items-center border border-border"><Button variant="ghost" size="icon" className="size-7" aria-label="Previous month" onClick={() => selectMonth(shiftMonth(filters.month, -1))}><ChevronLeft className="size-3.5" /></Button><input type="month" aria-label="Attendance month" className="h-7 w-40 min-w-0 bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" value={filters.month} max={currentMonth} onChange={event => selectMonth(event.target.value)} /><Button variant="ghost" size="icon" className="size-7" aria-label="Next month" disabled={filters.month >= currentMonth} onClick={() => selectMonth(shiftMonth(filters.month, 1))}><ChevronRight className="size-3.5" /></Button></div>
        </div>
        <div className="flex gap-1 border-b border-border" role="group" aria-label="History view">{[{value:'timeline' as const,label:'Timeline',icon:LayoutList},{value:'calendar' as const,label:'Calendar',icon:CalendarDays}].map(item => <Button key={item.value} variant="ghost" aria-pressed={view === item.value} className={listingButton + ` gap-2 border-b-2 ${view === item.value ? 'border-primary bg-primary/5 text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => setView(item.value)}><item.icon className="size-3.5" />{item.label}</Button>)}</div>
      </div>
      <div className="space-y-5 p-4">
      <div className="mb-6">{queries.summary.isPending ? <AppLoader label="Loading monthly summary…" /> : queries.summary.isError ? <TimelineError error={queries.summary.error} retry={() => void queries.summary.refetch()} /> : summary ? <MonthSummary key={filters.month} data={summary} monthLabel={monthLabel(filters.month)} /> : <p className="rounded-none border border-border bg-white p-4 text-sm text-muted-foreground">No monthly summary is available.</p>}</div>
      {queries.history.isPending ? <AppLoader label="Loading attendance history…" /> : queries.history.isError ? <TimelineError error={queries.history.error} retry={() => void queries.history.refetch()} /> : view === 'calendar' ? <AttendanceCalendar month={filters.month} rows={records} timeZone={timeZone} filtered={activeFilters > 0} onSelect={setSelected} /> : !records.length ? <div className="rounded-none border border-dashed border-brand-600/20 bg-white py-14 text-center"><CalendarDays className="mx-auto h-8 w-8 text-brand-600/60" /><h3 className="mt-3 text-sm font-semibold text-brand-900">No attendance records</h3><p className="mt-1 px-4 text-xs text-muted-foreground">{activeFilters ? 'Try another status or date range.' : `There are no records for ${monthLabel(filters.month)}.`}</p>{activeFilters > 0 && <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>Clear filters</Button>}</div> : <div aria-busy={queries.history.isFetching}><AttendanceTimeline key={`${filters.month}-${page}-${filters.status}-${filters.date_from}-${filters.date_to}`} rows={records} timeZone={timeZone} onSelect={setSelected} /></div>}
      </div>
      {view === 'timeline' && <ListingPagination page={page} pages={pages} total={total} count={records.length} size={meta?.per_page ?? filters.per_page} onPage={paginate} onSize={value => setFilters(previous => ({ ...previous, per_page:value, page:1 }))} disabled={historyBusy} />}
    </section>
    <p className="px-1 text-[11px] text-muted-foreground">Today refreshes every minute. Times are shown in {timeZone}.</p>
    {selected && <AttendanceDayModal day={selected} timeZone={timeZone} onClose={() => setSelected(null)} />}
  </div>;
}
