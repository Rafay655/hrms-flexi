'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, CalendarDays, ChevronRight, RefreshCw, Search, Users, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { AppLoader } from '@/components/ui/app-loader';
import {ListingTable,ListingPagination,ListingToolbar,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SearchableSelect from '@/components/ui/searchable-select';
import { Switch } from '@/components/ui/switch';
import { useAppSelector } from '@/store/hooks';
import { useTeamAttendance,useTeamManagers } from '@/hooks/use-team-attendance';
import {useDebouncedValue} from '@/lib/use-expense-list';
import { attendanceDate, attendanceTime, geofenceLabel, minutesDisplay,ATTENDANCE_STATUSES } from '@/lib/attendance-timeline';
import type { TeamFilters, TeamPerson,TeamManager } from '@/types/team-attendance';
import { AttendanceBadge, TimelineError } from '../my-timelines/components/today-panel';
import { PunchLocation, TeamMemberModal } from './components/team-details';

function localDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export default function MyTeamPage() {
  const company = useAppSelector(state => state.auth.company);
  const user = useAppSelector(state => state.auth.user?.id);
  const timeZone = company?.timezone || 'Asia/Karachi';
  return <MyTeam key={`${company?.id}-${user}-${timeZone}`} timeZone={timeZone} />;
}

function MyTeam({ timeZone }: { timeZone: string }) {
  const reduced = useReducedMotion();
  const today = localDate(timeZone);
  const [filters, setFilters] = useState<TeamFilters>({ date: today, recursive: false });
  const [view, setView] = useState<'attendance' | 'locations'>('attendance');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<{ person: TeamPerson; date: string } | null>(null);
  const [page,setPage]=useState(1),[perPage,setPerPage]=useState(20);
  const term=useDebouncedValue(search.trim(),350);
  const [managerOpen,setManagerOpen]=useState(false),[managerSearch,setManagerSearch]=useState('');
  const [selectedManager,setSelectedManager]=useState<TeamManager|null>(null);
  const managerTerm=useDebouncedValue(managerSearch.trim(),350);
  const managerQuery=useTeamManagers(managerTerm,managerOpen);
  const queries = useTeamAttendance({...filters,page,per_page:perPage,search:term||undefined},view);
  const response = queries.attendance.data;
  const summary = queries.summary.data?.data;
  const locations = queries.locations.data;
  const managers = [...new Map((managerQuery.data?.pages.flatMap(page=>page.data)??[]).map(manager=>[manager.uuid,manager])).values()];
  const fetching = queries.summary.isFetching || (view === 'attendance' ? queries.attendance.isFetching : queries.locations.isFetching);
  const query = view === 'attendance' ? queries.attendance : queries.locations;
  const rows=response?.data??[];
  const pins=locations?.data??[];
  const meta=query.data?.meta;
  const count=meta?.total??0;
  const pages=Math.max(1,meta?.last_page??1);
  const currentPage=meta?.current_page??page;
  const visibleRows=rows;
  const visiblePins=pins;
  const displayTimeZone=meta?.timezone||timeZone;
  const returnedDate = view === 'attendance' ? response?.meta.date : locations?.meta.date;
  const summaryMetrics = summary ? [
    { label: 'Team size', value: summary.team_size, tone: 'text-brand-900' },
    { label: 'Present', value: summary.present, tone: 'text-emerald-700' },
    { label: 'Late', value: summary.late, tone: 'text-amber-800' },
    { label: 'Absent', value: summary.absent, tone: 'text-rose-700' },
    { label: 'On leave', value: summary.on_leave, tone: 'text-brand-700' },
    { label: 'Not marked', value: summary.not_marked, tone: 'text-muted-foreground' },
    { label: 'Marked present / late', value: summary.checked_in, tone: 'text-brand-900' },
  ] : [];

  return (
    <div className="min-w-0 space-y-4 py-2 pb-6 font-sidebar [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight text-primary">My Team</h1><p className="mt-1 text-sm text-muted-foreground">Review your team’s attendance and recorded punch locations.</p></div>
        <div className="flex items-center gap-3"><span className="hidden text-xs text-muted-foreground sm:block">{timeZone}</span><Button variant="outline" size="sm" disabled={fetching} aria-label="Refresh team attendance" className="border-brand-600/15 bg-background text-brand-800" onClick={() => { void Promise.allSettled([queries.summary.refetch(),view === 'attendance' ? queries.attendance.refetch() : queries.locations.refetch()]); }}><RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${fetching ? 'animate-spin motion-reduce:animate-none' : ''}`} />Refresh</Button></div>
      </header>

      <section aria-label="My team summary" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xs font-semibold text-brand-900">My team at a glance</h2><span className="text-xs text-muted-foreground">{attendanceDate(summary?.date ?? filters.date, 'short')} · {filters.recursive ? 'Direct & indirect reports' : 'Direct reports'}</span></div>
        {queries.summary.isPending ? <AppLoader label="Loading team summary…"/> : queries.summary.isError ? <TimelineError error={queries.summary.error} retry={() => void queries.summary.refetch()} /> : summary ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{summaryMetrics.map((metric, index) => <motion.div key={metric.label} initial={reduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.2, delay: reduced ? 0 : index * 0.025 }} className={`rounded-none border p-3 ${index === 0 ? 'border-primary bg-primary' : 'border-border bg-background'}`}><p className={`text-2xl font-semibold tabular-nums ${index === 0 ? 'text-brand-500' : metric.tone}`}>{metric.value??'—'}</p><p className={`mt-1 text-xs ${index === 0 ? 'text-white/75' : 'text-muted-foreground'}`}>{metric.label}</p></motion.div>)}</div> : <p className="text-sm text-muted-foreground">No summary is available.</p>}
        <p className="text-xs text-muted-foreground">Summary covers the selected team and date, independent of search and status filters. Marked present / late is a recorded attendance count, not a live check-in state.</p>
      </section>

      <section aria-label="Team records" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover onOpenChange={setManagerOpen}><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-[min(380px,calc(100vw-2rem))] space-y-4 rounded-none font-sidebar [&_input]:rounded-none"><h2 className="text-sm font-semibold text-primary">Filter team attendance</h2>
        <div className="space-y-1.5"><Label htmlFor="team-date" className="text-xs">Attendance date</Label><Input id="team-date" type="date" value={filters.date} max={today} onChange={event => { const date = event.target.value; if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today) { setFilters(previous => ({ ...previous, date })); setSelected(null);setPage(1); } }} /></div>
        <div className="space-y-1.5"><Label htmlFor="team-manager" className="text-xs">View attendance for</Label><SearchableSelect id="team-manager" icon={Users} aria-label="Team manager" widthClass="w-full" allLabel="My team" value={filters.employee_uuid ?? ''} isLoading={managerQuery.isFetching && !managerQuery.data} onSearchChange={setManagerSearch} searchPlaceholder="Search managers by name or code…" footer={managerQuery.hasNextPage?<Button variant="ghost" size="sm" className="w-full rounded-none" disabled={managerQuery.isFetchingNextPage} onClick={()=>void managerQuery.fetchNextPage()}>{managerQuery.isFetchingNextPage?'Loading…':'Load more managers'}</Button>:undefined} options={[...managers.map(manager => ({ value: manager.uuid, label: `${manager.name}${manager.is_self ? ' (you)' : ''} · ${manager.subordinate_count} direct reports` })), ...(filters.employee_uuid && !managers.some(manager => manager.uuid === filters.employee_uuid) ? [{ value: filters.employee_uuid, label: selectedManager?.uuid===filters.employee_uuid?selectedManager.name:(query.data?.meta.viewing_team_of?.uuid===filters.employee_uuid?query.data.meta.viewing_team_of.name:'Selected manager') }] : [])]} onChange={value => { setSelectedManager(managers.find(manager=>manager.uuid===value)??null);setFilters(previous => ({ ...previous, employee_uuid: value || undefined })); setSelected(null);setPage(1); }} /></div>
        <div className="flex min-h-9 items-center justify-between gap-4 rounded-none bg-brand-100/60 px-3 py-2"><Label htmlFor="team-recursive" className="cursor-pointer"><span className="block text-xs font-medium text-brand-900">Include indirect reports</span><span className="mt-0.5 block text-xs font-normal text-muted-foreground">People reporting through your managers</span></Label><Switch id="team-recursive" checked={filters.recursive} onCheckedChange={recursive => { setFilters(previous => ({ ...previous, recursive })); setSelected(null);setPage(1); }} /></div>

          {managerQuery.isError&&<TimelineError error={managerQuery.error} retry={()=>void managerQuery.refetch()}/>}
          {view==='attendance'&&<div className="space-y-2"><Label htmlFor="team-status">Attendance status</Label><SearchableSelect id="team-status" aria-label="Attendance status" widthClass="w-full" value={filters.status??''} allLabel="All statuses" options={ATTENDANCE_STATUSES} onChange={status=>{setFilters(previous=>({...previous,status:status||undefined}));setPage(1);}}/></div>}
          <Button variant="outline" className={listingButton} onClick={()=>{setFilters({date:today,recursive:false});setSelectedManager(null);setSearch('');setManagerSearch('');setPage(1);setSelected(null);}}>Clear filters</Button>
        </PopoverContent></Popover></>} actions={<div className="relative w-full sm:w-64"><Search aria-hidden="true" className="absolute left-3 top-2 size-3.5 text-muted-foreground"/><Input aria-label="Search team members" placeholder="Search team members…" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} className="h-8 bg-background pl-9 text-sm"/></div>}/>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3"><div className="flex border-b border-border" role="group" aria-label="Team view">{[{value:'attendance' as const,label:'Attendance'},{value:'locations' as const,label:'Locations'}].map(tab=><Button key={tab.value} variant="ghost" aria-pressed={view===tab.value} className={listingButton+` border-b-2 ${view===tab.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground'}`} onClick={()=>{setView(tab.value);setPage(1);setSelected(null);}}>{tab.label}</Button>)}</div><span className="text-xs text-muted-foreground">{attendanceDate(filters.date,'short')} · {filters.recursive?'Direct & indirect reports':'Direct reports'}</span></div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted-foreground">
          <p>{view === 'attendance' ? query.data?.meta.viewing_team_of ? `Team of ${query.data.meta.viewing_team_of.name}` : 'My team attendance' : query.data?.meta.viewing_team_of ? `Team of ${query.data.meta.viewing_team_of.name} · Last recorded punch locations` : 'My team · Last recorded punch locations'}{returnedDate && ` · ${attendanceDate(returnedDate, 'short')}`}</p>
          <span>{query.isPending ? 'Loading…' : query.isError ? 'Unavailable' : `${count} ${search.trim() ? 'matching ' : ''}members`}</span>
        </div>
        {returnedDate && returnedDate !== filters.date && <p role="status" className="mx-4 mb-3 rounded-none bg-amber-50 px-3 py-2 text-xs text-amber-800">The API returned {attendanceDate(returnedDate)} for the selected date {attendanceDate(filters.date)}.</p>}
        {Boolean(query.data?.meta.drill_path?.length) && <nav aria-label="Manager path" className="mb-3 flex flex-wrap items-center gap-1 px-4 text-xs text-brand-700"><button type="button" onClick={() => {setFilters(previous => ({ ...previous, employee_uuid: undefined }));setPage(1);setSelected(null);setSelectedManager(null);}} className="underline underline-offset-2">My team</button>{(query.data?.meta.drill_path??[]).map(person => <span key={person.uuid} className="flex items-center gap-1"><ChevronRight className="h-3 w-3" /><button type="button" className="underline underline-offset-2" onClick={() => {setFilters(previous => ({ ...previous, employee_uuid: person.uuid }));setPage(1);setSelected(null);}}>{person.name}</button></span>)}</nav>}

        {query.isError?<div className="p-4"><TimelineError error={query.error} retry={()=>void query.refetch()}/></div>:view==='attendance'?<ListingTable rows={visibleRows} rowKey={row=>row.employee.uuid} loading={query.isPending?<AppLoader label="Loading team attendance…"/>:undefined} empty={search.trim()?'No matching team members':'No attendance records for the selected team and date.'} columns={[
          {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(currentPage-1)*perPage+index+1},
          {key:'employee',label:'Team member',render:row=><button type="button" className="text-left hover:underline" aria-label={`View attendance for ${row.employee.name}`} onClick={()=>setSelected({person:row.employee,date:row.attendance_date})}><p className="font-medium text-primary">{row.employee.name}</p><p className="text-xs text-muted-foreground">{row.employee.employee_code} · {row.employee.designation||'Designation not provided'}</p></button>},
          {key:'department',label:'Department',render:row=><div><p>{row.employee.department||'Not provided'}</p><p className="text-xs capitalize text-muted-foreground">{row.employee.reporting_level??'Team member'}</p></div>},
          {key:'status',label:'Attendance',render:row=><div><AttendanceBadge status={row.status}/>{row.is_regularized&&<p className="mt-1 text-xs text-muted-foreground">Regularized</p>}</div>},
          {key:'times',label:'In / out',className:'whitespace-nowrap tabular-nums',render:row=><div><p>{attendanceTime(row.first_in,displayTimeZone)}</p><p className="text-xs text-muted-foreground">{attendanceTime(row.last_out,displayTimeZone)}</p></div>},
          {key:'work',label:'Worked / overtime',className:'whitespace-nowrap tabular-nums',render:row=><div><p>{minutesDisplay(row.work_minutes)}</p><p className="text-xs text-muted-foreground">{minutesDisplay(row.overtime_minutes)} overtime</p>{(row.late_minutes??0)>0&&<p className="text-xs text-destructive">{row.late_minutes} min late</p>}</div>},
          {key:'location',label:'Location check',render:row=><span className="text-xs text-muted-foreground">{geofenceLabel(row.is_geofence_valid)}</span>}
        ]}/>:<div className="p-4">{query.isPending?<AppLoader label="Loading recorded locations…"/>:<><p className="mb-3 text-xs text-muted-foreground">These are recorded punch locations, not live tracking. Missing coordinates are shown explicitly.</p>{!pins.length?<p className="py-12 text-center text-sm text-muted-foreground">{search.trim()?'No matching team members':'No recorded locations for the selected team and date.'}</p>:<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visiblePins.map(({employee,last_punch})=><motion.article key={employee.uuid} initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}} className="border border-border p-4"><h3 className="text-sm font-medium text-primary">{employee.name}</h3><p className="mt-1 text-xs text-muted-foreground">{employee.employee_code} · {employee.reporting_level??'Team member'}</p><div className="my-3 flex justify-between gap-2 border-y border-border py-2 text-xs"><span className="capitalize">{last_punch?.punch_type.replaceAll('_',' ')??'No punch'}</span><span>{attendanceTime(last_punch?.punched_at,displayTimeZone)}</span></div><PunchLocation punch={last_punch}/><Button variant="ghost" className={listingButton+' mt-3 px-0'} onClick={()=>setSelected({person:employee,date:locations?.meta.date??filters.date})}>View details<ArrowUpRight className="size-3.5"/></Button></motion.article>)}</div>}</>}</div>}
        <ListingPagination page={currentPage} pages={pages} count={view==='attendance'?visibleRows.length:visiblePins.length} total={count} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={query.isFetching||query.isPending||query.isError||search.trim()!==term}/>
      </section>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="h-3 w-3" />Times are shown in {displayTimeZone}. Refresh to retrieve the latest attendance.</p>
      {selected && <TeamMemberModal key={`${selected.person.uuid}-${selected.date}`} person={selected.person} date={selected.date} timeZone={displayTimeZone} onClose={() => setSelected(null)} />}
    </div>
  );
}

