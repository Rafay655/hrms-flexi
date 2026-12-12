"use client";
import {useState,useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import {motion,useReducedMotion} from 'framer-motion';
import {Download as DownloadIcon,Eye,Upload,Activity,RefreshCw,Download,SlidersHorizontal,ChevronDown} from 'lucide-react';
import {toast} from 'react-hot-toast';
import {api} from '@/lib/api';
import {useAppSelector} from '@/store/hooks';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import SearchableSelect from '@/components/ui/searchable-select';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from '@/components/shared/listing-ui';
import {Modal} from '../../connect-central/access/permissions/permission-dialog';
import {useActivityExport,useAuditExportStatus} from '@/hooks/useAuditTrail';
type ActivityLog = {
  id: number;
  user_id: number | null;
  user: { id: number; name: string; email: string } | null;
  module: string;
  action: string;
  record_count: number | null;
  file_name: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

const ACTION_LABELS: Record<string, string> = {
  export_payroll:          "Exported Payroll",
  export_employees:        "Exported Employee List",
  export_leave_data:       "Exported Leave Data",
  export_attendance:       "Exported Attendance",
  download_payslip:        "Downloaded Payslip",
  download_document:       "Downloaded Document",
  download_audit_report:   "Downloaded Audit Report",
  view_salary_data:        "Viewed Salary Data",
  view_cnic_data:          "Viewed CNIC Data",
  view_bank_details:       "Viewed Bank Details",
  view_medical_data:       "Viewed Medical Data",
  bulk_import_employees:   "Bulk Imported Employees",
  bulk_import_leave:       "Bulk Imported Leave",
  bulk_update_salaries:    "Bulk Updated Salaries",
  run_payroll:             "Ran Payroll",
  generate_report:         "Generated Report",
  print_report:            "Printed Report",
};

/** Humanize any unknown action enum that isn't in the label map */
function getActionLabel(action: string): string {
  return (
    ACTION_LABELS[action] ??
    action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

const MODULE_OPTIONS = [
  { value: "",               label: "All Modules" },
  { value: "leave-ease",    label: "LeaveEase" },
  { value: "pay-edge",      label: "PayEdge" },
  { value: "time-sync",     label: "TimeSync" },
  { value: "people-hub",    label: "PeopleHub" },
  { value: "flexi-hq",      label: "FlexiHQ" },
  { value: "connect-central", label: "ConnectCentral" },
  { value: "flexi-meta",    label: "FlexiMeta" },
];


function timestamp(value:string,timezone:string){const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';try{return new Intl.DateTimeFormat('en-GB',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'}).format(date);}catch{return '—';}}
export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <ActivityAudit key={`${user}-${company}`} user={user} company={company}/>;}
function ActivityAudit({user,company}:{user?:string;company?:string}){
 const timezone=useAppSelector(s=>s.auth.company?.timezone)||'Asia/Karachi';const reduced=useReducedMotion();const [search,setSearch]=useState('');const [actor,setActor]=useState('');const [debounced,setDebounced]=useState('');const [module,setModule]=useState('');const [action,setAction]=useState('');const [from,setFrom]=useState('');const [to,setTo]=useState('');const [page,setPage]=useState(1);const [size,setSize]=useState(20);const [filtersOpen,setFiltersOpen]=useState(false);const [view,setView]=useState<ActivityLog|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search]);
 const invalidActor=!!actor&&!/^[1-9]\d*$/.test(actor);
 const filters={...(module?{module}:{}),...(action?{action}:{}),...(debounced?{search:debounced}:{}),...(actor?{user_id:actor}:{}),...(from?{date_from:from}:{}),...(to?{date_to:to}:{})};
 const query=useQuery({queryKey:['audit-activity-logs',user,company,filters,page,size],queryFn:async({signal})=>{const {data}=await api.get<{data:ActivityLog[];meta:{current_page:number;last_page:number;per_page:number;total:number}}>('/audit-trail/activity',{params:{...filters,page,per_page:size},signal});return data;},enabled:!!user&&!!company&&!invalidActor,retry:false,gcTime:0});
 const rows=query.data?.data??[];const meta=query.data?.meta;const ready=!!query.data&&!query.isError&&!invalidActor;
 const [exportJob,setExportJob]=useState<string|null>(null);const exporter=useActivityExport();const status=useAuditExportStatus(exportJob);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- Terminal server export responses end polling after download or failure.
 useEffect(()=>{if(status.data?.status==='complete'&&status.data.download_url){const anchor=document.createElement('a');anchor.href=status.data.download_url;document.body.appendChild(anchor);anchor.click();anchor.remove();setExportJob(null);toast.success('Export ready.');}else if(status.data?.status==='failed'){setExportJob(null);toast.error(status.data.error_message??'Export failed.');}},[status.data]);
 const busy=!!exportJob||exporter.isPending;
 const stats=[{title:'Exports',value:rows.filter(row=>row.action.startsWith('export_')).length,Icon:DownloadIcon,tone:'from-brand-800 to-brand-700',light:false},{title:'Downloads',value:rows.filter(row=>row.action.startsWith('download_')).length,Icon:Download,tone:'from-brand-700 to-brand-600',light:false},{title:'Sensitive-data views',value:rows.filter(row=>row.action.startsWith('view_')).length,Icon:Eye,tone:'from-brand-500 to-brand-300',light:true},{title:'Bulk & processing actions',value:rows.filter(row=>row.action.startsWith('bulk_')||['run_payroll','generate_report','print_report'].includes(row.action)).length,Icon:Upload,tone:'from-brand-400 to-brand-300',light:true}];
 const moduleOptions=[...MODULE_OPTIONS.filter(option=>option.value),...Array.from(new Set(rows.map(row=>row.module).filter(Boolean))).filter(value=>!MODULE_OPTIONS.some(option=>option.value===value)).map(value=>({value,label:value}))];
 return <ListingPage title="Activity audit" search={search} onSearch={setSearch} searchPlaceholder="Search user, event, file or IP…">
 <p className="text-[13px] text-muted-foreground">Review exports, downloads and sensitive-data access. Cards reflect this page only. Search user names, emails, event keys, modules, files or IPs. Use Filter for exact User ID, action and module matching.</p>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat,index)=><motion.div key={stat.title} className="flex min-w-0" initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.22,delay:reduced?0:index*.025}}><Card className={`h-48 w-full min-w-0 gap-0 border-0 bg-gradient-to-br ${stat.tone} py-0 shadow-md`}><div className={`flex h-full flex-col p-5 ${stat.light?'text-brand-900':'text-brand-contrast'}`}><stat.Icon className="mb-3 size-5 opacity-90"/><p className="text-3xl font-semibold tabular-nums">{ready?stat.value.toLocaleString():'—'}</p><p className="mt-1 min-h-10 text-[13px] font-medium leading-5">{stat.title}</p><p className="mt-auto pt-2 text-[11px] leading-4 opacity-80">On this page</p></div></Card></motion.div>)}</div>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filtersOpen} onOpenChange={setFiltersOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter{actor||module||action||from||to?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="max-h-[var(--radix-popover-content-available-height)] w-80 overflow-y-auto space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter activity events</h2><div className="space-y-2"><Label htmlFor="activity-user-id">User ID (exact)</Label><Input id="activity-user-id" type="number" min={1} step={1} value={actor} className="rounded-none" onChange={event=>{setActor(event.target.value);setPage(1);}}/></div><div className="space-y-2"><Label>Module</Label><SearchableSelect aria-label="Activity module" widthClass="w-full" value={module} allValue="" allLabel="All modules" options={moduleOptions} onChange={value=>{setModule(value);setPage(1);}}/></div><div className="space-y-2"><Label>Action</Label><SearchableSelect aria-label="Activity action" icon={Activity} widthClass="w-full" value={action} allValue="" allLabel="All actions" options={Object.entries(ACTION_LABELS).map(([value,label])=>({value,label}))} onChange={value=>{setAction(value);setPage(1);}}/></div><div className="space-y-2"><Label htmlFor="activity-from">From date</Label><Input id="activity-from" type="date" max={to||undefined} value={from} className="rounded-none" onChange={event=>{setFrom(event.target.value);setPage(1);}}/></div><div className="space-y-2"><Label htmlFor="activity-to">To date</Label><Input id="activity-to" type="date" min={from||undefined} value={to} className="rounded-none" onChange={event=>{setTo(event.target.value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setActor('');setModule('');setAction('');setFrom('');setTo('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8 rounded-none" aria-label="Refresh activity audit" disabled={query.isFetching||invalidActor} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button>{query.isFetching&&!query.isPending&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<Button variant="outline" className={listingButton} disabled={busy||invalidActor||search.trim()!==debounced} onClick={()=>exporter.mutate(filters,{onSuccess:setExportJob})}>{busy?<AppLoader variant="inline" label="Preparing export…"/>:<><Download className="size-3.5"/>Export CSV</>}</Button>}/>
 {invalidActor?<p role="alert" className="p-6 text-sm text-destructive">Enter a positive numeric User ID in Filter, or clear that filter to search all users.</p>:query.error?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:<ListingTable rows={rows} rowKey={row=>String(row.id)} empty="No activity events match these filters." loading={query.isPending?<AppLoader label="Loading activity events…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>((meta?.current_page??page)-1)*(meta?.per_page??size)+index+1},
 {key:'time',label:'Timestamp',className:'whitespace-nowrap text-[13px]',render:row=>timestamp(row.created_at,timezone)},
 {key:'user',label:'User',render:row=><div className="max-w-60"><p className="truncate font-medium">{row.user?.name??(row.user_id!=null?`User #${row.user_id}`:'System')}</p><p className="mt-1 truncate text-xs text-muted-foreground">{row.user?.email??'—'}</p></div>},
 {key:'module',label:'Module',render:row=>row.module||'—'},
 {key:'action',label:'Action',render:row=><p title={getActionLabel(row.action)} className="max-w-64 truncate font-medium">{getActionLabel(row.action)}</p>},
 {key:'count',label:'Records',render:row=>row.record_count??'—'},
 {key:'file',label:'File',render:row=><span title={row.file_name??undefined} className="block max-w-52 truncate">{row.file_name||'—'}</span>},
 {key:'ip',label:'IP address',render:row=>row.ip_address??'—'},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={`event ${row.id}`} actions={[{label:'View details',onSelect:()=>setView(row)}]}/>}
 ]}/>}
 <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={query.isPending||query.isError||invalidActor}/></div>
 <p className="text-xs text-muted-foreground">Times shown in {timezone}. CSV export includes all matching records, across every page.</p>
 {view&&<Modal title="Activity event details" description={getActionLabel(view.action)} onClose={()=>setView(null)} footer={<Button variant="outline" onClick={()=>setView(null)}>Close</Button>}><dl className="grid gap-4 sm:grid-cols-2">{[['User',view.user?.name??'Unknown user'],['User ID',view.user_id==null?'—':String(view.user_id)],['Email',view.user?.email??'—'],['Timestamp',timestamp(view.created_at,timezone)],['Module',view.module||'—'],['Records',view.record_count==null?'—':String(view.record_count)],['File',view.file_name??'—'],['IP address',view.ip_address??'—']].map(([key,value])=><div key={key}><dt className="text-xs text-muted-foreground">{key}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl><div><p className="text-xs text-muted-foreground">Arbitrary event metadata is withheld by the server to protect sensitive information.</p></div></Modal>}
 </ListingPage>;
}
