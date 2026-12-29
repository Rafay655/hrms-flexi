'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { History, ListFilter, MapPin, Search } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { ListingTable, ListingPagination, listingButton } from '@/components/shared/listing-ui';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SearchableSelect from '@/components/ui/searchable-select';
import { attendanceTime, geofenceLabel } from '@/lib/attendance-timeline';
import { PUNCH_LABELS, punchLabel } from '@/lib/web-punch';
import type { PunchListFilters, PunchListResponse, RawPunch } from '@/types/web-punch';

type Props = {
  query: UseQueryResult<PunchListResponse, Error>;
  filters: PunchListFilters;
  onFilters: (filters: PunchListFilters) => void;
  timeZone: string;
  today: string;
};

function Coordinates({ punch }: { punch: RawPunch }) {
  const lat = punch.lat == null ? NaN : Number(punch.lat), lng = punch.lng == null ? NaN : Number(punch.lng);
  const available = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return <div className="text-[11px] text-muted-foreground"><p className="flex items-center gap-1"><MapPin className="h-3 w-3 shrink-0" />{geofenceLabel(punch.is_geofence_valid)}</p>{available ? <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-brand-700 underline underline-offset-2">{lat.toFixed(5)}, {lng.toFixed(5)}<span className="sr-only"> · Open recorded location in a new tab</span></a> : <p className="mt-1">No coordinates recorded</p>}{punch.accuracy_meters != null && Number.isFinite(Number(punch.accuracy_meters)) && <p className="mt-1">Accuracy ±{Math.round(Number(punch.accuracy_meters))} m</p>}</div>;
}

export function PunchHistory({ query, filters, onFilters, timeZone, today }: Props) {

  const [search, setSearch] = useState(filters.search ?? '');
  const meta = query.data?.meta;
  const rows = query.data?.data ?? [];
  const devices = [...new Map(rows.filter(row => row.device_id || row.device?.id).map(row => [row.device_id ?? row.device!.id!, { value: row.device_id ?? row.device!.id!, label: row.device?.friendly_name || row.device?.device_name || 'Attendance device' }])).values()];
  if (filters.device_id && !devices.some(device => device.value === filters.device_id)) devices.push({ value: filters.device_id, label: 'Selected device' });
  function changeRange(field: 'date_from' | 'date_to', value: string) {
    const next = { ...filters, [field]: value || undefined, date: '', page: 1 };
    if (next.date_from && next.date_to && next.date_from > next.date_to) { toast.error('The start date must be on or before the end date.'); return; }
    onFilters(next);
  }
  const page = meta?.current_page ?? filters.page, pages = Math.max(1, meta?.last_page ?? 1);
  return <section aria-label="Punch history" className="overflow-hidden border border-border bg-background font-sidebar">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-100 p-4">
      <div><h2 className="flex items-center gap-2 text-sm font-semibold text-brand-900"><History className="h-4 w-4 text-brand-600" />Punch history</h2><p className="mt-1 text-[11px] text-muted-foreground">Recorded punches across attendance methods.</p></div>
      <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
        <div className="space-y-1"><Label htmlFor="punch-history-date" className="text-[10px]">Date</Label><Input id="punch-history-date" type="date" className="h-9 w-40" value={filters.date} max={today} onChange={event => { const date = event.target.value; if (!date || (/^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today)) { onFilters({ ...filters, date, date_from: undefined, date_to: undefined, page: 1 }); } }} /></div>
        <div className="space-y-1"><Label htmlFor="punch-history-type" className="text-[10px]">Punch type</Label><SearchableSelect id="punch-history-type" aria-label="Filter punch type" value={filters.punch_type ?? ''} options={Object.entries(PUNCH_LABELS).map(([value, label]) => ({ value, label }))} allLabel="All punches" widthClass="w-36" onChange={punch_type => onFilters({ ...filters, punch_type: punch_type || undefined, page: 1 })} /></div>
        <Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton + " bg-brand-500/30"}><ListFilter className="size-3.5"/>Filter</Button></PopoverTrigger><PopoverContent align="end" className="w-[min(540px,calc(100vw-2rem))] space-y-4 rounded-none font-sidebar [&_input]:rounded-none [&_button]:rounded-none"><h3 className="text-sm font-semibold text-primary">Filter punch history</h3>
      <div className="grid gap-3 sm:grid-cols-2 ">
        <div className="space-y-1"><Label htmlFor="punch-source" className="text-xs">Source</Label><SearchableSelect id="punch-source" widthClass="w-full" value={filters.source ?? ''} allLabel="All sources" options={['web', 'mobile', 'device', 'manual'].map(value => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))} onChange={source => onFilters({ ...filters, source: source || undefined, page: 1 })} /></div>
        <div className="space-y-1"><Label htmlFor="punch-device" className="text-xs">Device in returned punches</Label><SearchableSelect id="punch-device" widthClass="w-full" value={filters.device_id ?? ''} allLabel="All devices" options={devices} onChange={device_id => onFilters({ ...filters, device_id: device_id || undefined, page: 1 })} /></div>
        <div className="space-y-1"><Label htmlFor="punch-processed" className="text-xs">Processing</Label><SearchableSelect id="punch-processed" widthClass="w-full" value={filters.is_processed ?? ''} allLabel="All statuses" options={[{ value: '1', label: 'Processed' }, { value: '0', label: 'Pending' }]} onChange={value => onFilters({ ...filters, is_processed: value as '0' | '1' | '', page: 1 })} /></div>
        <div className="space-y-1"><Label htmlFor="punch-from" className="text-xs">From</Label><Input id="punch-from" type="date" max={filters.date_to || today} value={filters.date_from ?? ''} onChange={event => changeRange('date_from', event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="punch-to" className="text-xs">To</Label><Input id="punch-to" type="date" min={filters.date_from} max={today} value={filters.date_to ?? ''} onChange={event => changeRange('date_to', event.target.value)} /></div>
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); onFilters({ ...filters, search: search.trim() || undefined, page: 1 }); }}>
        <Input aria-label="Search punch records" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search punch records…" className="min-w-40 flex-1 bg-background" />
        <Button variant="outline" type="submit" className="text-xs"><Search className="mr-1.5 h-3.5 w-3.5" />Search</Button>
        <Button variant="ghost" type="button" className="text-xs" onClick={() => { setSearch(''); onFilters({ date: today, page: 1, per_page: filters.per_page }); }}>Reset filters</Button>
      </form>
      <p className="text-xs text-muted-foreground">Choose a single date or a date range. These filters do not change today’s Clock In lock.</p>
        </PopoverContent></Popover>
      </div>
    </div>
    {query.isError ? <div className="p-4"><ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={punch=>punch.id} loading={query.isPending?<AppLoader label="Loading punches…"/>:undefined} empty="No punches match the selected date and filters." columns={[
      {key:'sr',label:'Sr.',className:'w-14',render:(_punch,index)=>(page-1)*filters.per_page+index+1},
      {key:'employee',label:'Employee',render:punch=><div><p className="font-medium">{punch.employee?.name||'Employee unavailable'}</p><p className="text-xs text-muted-foreground">{punch.employee?.employee_code||'—'}</p></div>},
      {key:'time',label:'Date / time',className:'whitespace-nowrap tabular-nums',render:punch=><div><p>{attendanceTime(punch.punched_at,timeZone)}</p><p className="text-xs text-muted-foreground">{punch.punched_at?.slice(0,10)??'Date not recorded'}</p></div>},
      {key:'type',label:'Punch',render:punch=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+(punch.punch_type==='out'?'border-brand-500/40 bg-brand-500/15 text-primary':'border-primary/15 bg-primary/5 text-primary')}>{punchLabel(punch.punch_type)}</span>},
      {key:'source',label:'Source',render:punch=><div><p className="capitalize">{punch.source.replaceAll('_',' ')}</p>{punch.device&&<p className="text-xs text-muted-foreground">{punch.device.friendly_name||punch.device.device_name}</p>}</div>},
      {key:'location',label:'Recorded location',render:punch=><Coordinates punch={punch}/>},
      {key:'processed',label:'Processing',render:punch=><div><span className={'inline-block border px-2 py-1 text-xs '+(punch.is_processed?'border-primary/15 bg-primary/5 text-primary':'border-brand-500/40 bg-brand-500/15 text-primary')}>{punch.is_processed?'Processed':'Pending'}</span>{punch.mock_location_flag&&<p className="mt-1 text-xs text-destructive">Mock location flagged</p>}</div>}
    ]}/>}
    <ListingPagination page={page} pages={pages} count={rows.length} total={meta?.total??0} size={filters.per_page} onPage={page=>onFilters({...filters,page})} onSize={per_page=>onFilters({...filters,per_page,page:1})} disabled={!meta||query.isFetching}/>
  </section>;
}
