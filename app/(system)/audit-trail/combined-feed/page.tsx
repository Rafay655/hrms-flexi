"use client";
import {useState,useEffect,Suspense} from 'react';
import Link from 'next/link';
import {motion,useReducedMotion} from 'framer-motion';
import {Card} from '@/components/ui/card';
import {useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {RefreshCw,SlidersHorizontal,ChevronDown,Download,Layers,ClipboardList,Shield,Activity,AlertTriangle} from 'lucide-react';
import {toast} from 'react-hot-toast';
import {api} from '@/lib/api';
import {useAppSelector} from '@/store/hooks';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import SearchableSelect from '@/components/ui/searchable-select';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem} from '@/components/ui/dropdown-menu';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from '@/components/shared/listing-ui';
import {Modal} from '../../connect-central/access/permissions/permission-dialog';
import {useSecurityExport,useActivityExport,useBusinessExport,useAuditExportStatus} from '@/hooks/useAuditTrail';
type RiskLevel = "critical" | "high" | "medium" | "low";

type TimelineItem = {
  // AT-D1: composite "{stream}-{rawId}" — raw ids collide across the three streams.
  id: string;
  stream: "business" | "security" | "activity";
  event_type: string;
  description: string | null;
  causer_name: string | null;
  causer_id: number | null;
  ip_address: string | null;
  module: string | null;
  risk_level: RiskLevel | null;
  created_at: string;
  subject_type: string | null;
  subject_id: number | null;
  properties: Record<string, unknown>;
};

type CombinedFeedResponse = {
  security?: Array<{
    id: number;
    action: string;
    risk_level: RiskLevel | null;
    user_id: number | null;
    ip_address: string | null;
    created_at: string;
  }>;
  activity?: Array<{
    id: number;
    module: string | null;
    action: string;
    user_id: number | null;
    created_at: string;
  }>;
  business?: Array<{
    id: number;
    description: string | null;
    event: string | null;
    subject_type: string | null;
    subject_id: number | null;
    causer_id: number | null;
    properties: Record<string, unknown> | null;
    created_at: string;
  }>;
};



function mapCombinedFeed(grouped: CombinedFeedResponse): TimelineItem[] {
  const security = (grouped.security ?? []).map(
    (r): TimelineItem => ({
      id: `security-${r.id}`,
      stream: "security",
      event_type: r.action,
      description: null,
      causer_name: null,
      causer_id: r.user_id ?? null,
      ip_address: r.ip_address ?? null,
      module: "connect-central",
      risk_level: r.risk_level ?? null,
      created_at: r.created_at,
      subject_type: null,
      subject_id: null,
      properties: {},
    })
  );

  const activity = (grouped.activity ?? []).map(
    (r): TimelineItem => ({
      id: `activity-${r.id}`,
      stream: "activity",
      event_type: r.action,
      description: null,
      causer_name: null,
      causer_id: r.user_id ?? null,
      ip_address: null,
      module: r.module ?? null,
      risk_level: null,
      created_at: r.created_at,
      subject_type: null,
      subject_id: null,
      properties: {},
    })
  );

  const business = (grouped.business ?? []).map((r): TimelineItem => {
    const props = r.properties ?? {};
    return {
      id: `business-${r.id}`,
      stream: "business",
      event_type: r.event ?? r.description ?? "updated",
      description: r.description ?? null,
      causer_name: null,
      causer_id: r.causer_id ?? null,
      ip_address: typeof props.ip_address === "string" ? props.ip_address : null,
      module: typeof props.module === "string" ? props.module : null,
      risk_level: null,
      created_at: r.created_at,
      subject_type: r.subject_type ?? null,
      subject_id: r.subject_id ?? null,
      properties: props,
    };
  });

  return [...security, ...activity, ...business];
}


type Stream='all'|'business'|'security'|'activity';
const label=(value:string)=>value.replaceAll('_',' ').replaceAll('-',' ');
function timestamp(value:string,timezone:string){const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';try{return new Intl.DateTimeFormat('en-GB',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'}).format(date);}catch{return '—';}}
export default function Page(){return <Suspense fallback={<AppLoader variant="page" label="Loading audit trail…"/>}><ScopedFeed/></Suspense>;}
function ScopedFeed(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <AuditFeed key={`${user}-${company}`} user={user} company={company}/>;}
function AuditFeed({user,company}:{user?:string;company?:string}){
 const reduced=useReducedMotion();
 const params=useSearchParams();const timezone=useAppSelector(s=>s.auth.company?.timezone)||'Asia/Karachi';
 const [search,setSearch]=useState('');const [stream,setStream]=useState<Stream>('all');const [module,setModule]=useState(params.get('module')||'');const [from,setFrom]=useState('');const [to,setTo]=useState('');const [actor,setActor]=useState('');const [filters,setFilters]=useState(false);const [page,setPage]=useState(1);const [size,setSize]=useState(20);const [view,setView]=useState<TimelineItem|null>(null);
 const query=useQuery({queryKey:['audit-combined-feed',user,company],queryFn:async({signal})=>{const {data}=await api.get<{success:boolean;data:CombinedFeedResponse}>('/audit-trail',{signal});return mapCombinedFeed(data.data??{});},enabled:!!user&&!!company,retry:false,gcTime:0});
 const summary=useQuery({queryKey:['audit-feed-summary',user,company],queryFn:async({signal})=>{const {data}=await api.get<{data:{kpi?:Record<string,number|null>;business_events_today?:number|null;security_events_today?:number|null;activity_actions_today?:number|null;high_risk_events_last_7_days?:number|null}}>('/audit-trail/dashboard',{signal});return data.data;},enabled:!!user&&!!company,retry:false,gcTime:0,staleTime:60000});
 function metric(key:string,legacy:'business_events_today'|'security_events_today'|'activity_actions_today'|'high_risk_events_last_7_days'){const data=summary.data;return data?.kpi&&Object.hasOwn(data.kpi,key)?data.kpi[key]:data?.[legacy];}
 const stats=[{title:'Business events',value:metric('business_today','business_events_today'),note:'Today',Icon:ClipboardList,tone:'from-brand-800 to-brand-700',light:false},{title:'Security events',value:metric('security_today','security_events_today'),note:'Today',Icon:Shield,tone:'from-brand-700 to-brand-600',light:false},{title:'Activity actions',value:metric('activity_today','activity_actions_today'),note:'Today',Icon:Activity,tone:'from-brand-500 to-brand-300',light:true},{title:'High-risk events',value:metric('high_risk_7d','high_risk_events_last_7_days'),note:'Last 7 days',Icon:AlertTriangle,tone:'from-brand-400 to-brand-300',light:true}];
 const items=query.data??[];const modules=Array.from(new Set(items.map(item=>item.module).filter((value):value is string=>!!value))).sort();
 const filtered=items.filter(item=>(stream==='all'||item.stream===stream)&&(!module||item.module===module)&&(!actor||String(item.causer_id)===actor)&&(!from||item.created_at.slice(0,10)>=from)&&(!to||item.created_at.slice(0,10)<=to)&&[item.event_type,item.description,item.causer_name,item.causer_id,item.module,item.ip_address].join(' ').toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
 const pages=Math.max(1,Math.ceil(filtered.length/size));const currentPage=Math.min(page,pages);const rows=filtered.slice((currentPage-1)*size,currentPage*size);
 const [exportJob,setExportJob]=useState<string|null>(null);const securityExport=useSecurityExport();const activityExport=useActivityExport();const businessExport=useBusinessExport();const status=useAuditExportStatus(exportJob);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- A terminal server export response ends polling after download or failure.
 useEffect(()=>{if(status.data?.status==='complete'&&status.data.download_url){const anchor=document.createElement('a');anchor.href=status.data.download_url;document.body.appendChild(anchor);anchor.click();anchor.remove();setExportJob(null);toast.success('Export ready.');}else if(status.data?.status==='failed'){setExportJob(null);toast.error(status.data.error_message??'Export failed.');}},[status.data]);
 const exporting=!!exportJob||securityExport.isPending||activityExport.isPending||businessExport.isPending;
 const exportParams={...(from?{date_from:from}:{}),...(to?{date_to:to}:{}),...(actor?{user:actor}:{})};
 function reset(){setPage(1);}
 return <ListingPage title="Combined audit feed" search={search} onSearch={value=>{setSearch(value);reset();}} searchPlaceholder="Search recent audit events…">
 <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-3xl text-[13px] text-muted-foreground">Recent business, security and activity events. Search, filters and pagination apply to the returned sample; open a stream for its full history.</p></div>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat,index)=><motion.div key={stat.title} className="flex min-w-0" initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.22,delay:reduced?0:index*.025}}><Card className={`h-48 w-full min-w-0 gap-0 border-0 bg-gradient-to-br ${stat.tone} py-0 shadow-md`}><div className={`flex h-full flex-col p-5 ${stat.light?'text-brand-900':'text-brand-contrast'}`}><stat.Icon className="mb-3 size-5 opacity-90"/><p className="text-3xl font-semibold tabular-nums">{typeof stat.value==='number'?stat.value.toLocaleString():'—'}</p><p className="mt-1 min-h-10 text-[13px] font-medium leading-5">{stat.title}</p><p className="mt-auto pt-2 text-[11px] leading-4 opacity-80">{stat.note}</p></div></Card></motion.div>)}</div>
 {summary.isPending&&<AppLoader variant="inline" label="Loading audit summary…"/>}{summary.error&&<p role="alert" className="text-xs text-destructive">Audit summary unavailable. <button className="underline" onClick={()=>void summary.refetch()}>Retry summary</button></p>}
 <div className="flex flex-wrap gap-2">{(['all','business','security','activity'] as Stream[]).map(value=><Button key={value} aria-pressed={stream===value} variant={stream===value?'default':'outline'} className={`${listingButton} capitalize`} onClick={()=>{setStream(value);reset();}}>{value==='all'?'All events':value}</Button>)}</div>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filters} onOpenChange={setFilters}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter{module||from||to||actor?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter audit events</h2><div className="space-y-2"><Label>Module</Label><SearchableSelect aria-label="Audit module" icon={Layers} widthClass="w-full" value={module} allValue="" allLabel="All modules" options={Array.from(new Set([...modules,...(module?[module]:[])])).map(value=>({value,label:value}))} onChange={value=>{setModule(value);reset();}}/></div><div className="space-y-2"><Label htmlFor="audit-actor">User ID</Label><Input id="audit-actor" type="number" min={1} value={actor} className="rounded-none" onChange={event=>{setActor(event.target.value);reset();}}/></div><div className="space-y-2"><Label htmlFor="audit-from">From date</Label><Input id="audit-from" type="date" max={to||undefined} className="rounded-none" value={from} onChange={event=>{setFrom(event.target.value);reset();}}/></div><div className="space-y-2"><Label htmlFor="audit-to">To date</Label><Input id="audit-to" type="date" min={from||undefined} className="rounded-none" value={to} onChange={event=>{setTo(event.target.value);reset();}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setModule('');setFrom('');setTo('');setActor('');reset();}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" aria-label="Refresh audit feed" className="size-8 rounded-none" disabled={query.isFetching} onClick={()=>{void query.refetch();void summary.refetch();}}><RefreshCw className="size-3.5"/></Button>{query.isFetching&&!query.isPending&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" className={listingButton} disabled={exporting}>{exporting?<AppLoader variant="inline" label="Preparing export…"/>:<><Download className="size-3.5"/>Export stream<ChevronDown className="size-3.5"/></>}</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar"><DropdownMenuItem onSelect={()=>businessExport.mutate(exportParams,{onSuccess:setExportJob})}>Business events CSV</DropdownMenuItem><DropdownMenuItem onSelect={()=>securityExport.mutate(exportParams,{onSuccess:setExportJob})}>Security events CSV</DropdownMenuItem><DropdownMenuItem onSelect={()=>activityExport.mutate({...exportParams,...(module?{module}:{})},{onSuccess:setExportJob})}>Activity events CSV</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}/>
 {query.error?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:<ListingTable rows={rows} rowKey={row=>row.id} empty="No audit events match your search and filters." loading={query.isPending?<AppLoader label="Loading audit events…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(currentPage-1)*size+index+1},
 {key:'time',label:'Timestamp',className:'whitespace-nowrap text-[13px]',render:row=>timestamp(row.created_at,timezone)},
 {key:'stream',label:'Stream',render:row=><span className="capitalize">{row.stream}</span>},
 {key:'event',label:'Event',render:row=><div className="max-w-72"><p className="truncate font-medium" title={row.event_type}>{label(row.event_type)}</p>{row.description&&row.description!==row.event_type&&<p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.description}</p>}</div>},
 {key:'actor',label:'Actor',render:row=>row.causer_name??(row.causer_id!=null?`User #${row.causer_id}`:'System')},
 {key:'module',label:'Module',render:row=>row.module??'—'},
 {key:'ip',label:'IP address',render:row=>row.ip_address??'—'},
 {key:'risk',label:'Risk',render:row=>row.risk_level?<span className={`inline-block border px-2 py-1 text-xs capitalize ${['high','critical'].includes(row.risk_level)?'border-destructive/25 bg-destructive/5 text-destructive':'border-border bg-muted/50 text-muted-foreground'}`}>{row.risk_level}</span>:'—'},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={row.id} actions={[{label:'View details',onSelect:()=>setView(row)}]}/>}
 ]}/>}
 <ListingPagination page={currentPage} pages={pages} total={filtered.length} count={rows.length} size={size} onPage={setPage} onSize={value=>{setSize(value);reset();}} disabled={query.isPending||query.isError}/></div>
 <p className="text-xs text-muted-foreground">Times shown in {timezone}. Exports use the chosen stream’s full export endpoint with date and user filters; module filtering applies to Activity exports. Search applies to this preview only.</p>
 <div className="flex flex-wrap gap-3">{['business','security','activity'].map(value=><Link key={value} href={`/audit-trail/${value}`} className="text-[13px] text-primary underline underline-offset-4">Open {value} history</Link>)}</div>
 {view&&<Modal title="Audit event details" description={label(view.event_type)} onClose={()=>setView(null)} footer={<Button variant="outline" onClick={()=>setView(null)}>Close</Button>}><dl className="grid gap-4 sm:grid-cols-2">{[['Stream',view.stream],['Timestamp',timestamp(view.created_at,timezone)],['Actor',view.causer_name??(view.causer_id!=null?`User #${view.causer_id}`:'System')],['Module',view.module??'—'],['Risk',view.risk_level??'—'],['IP address',view.ip_address??'—'],['Subject',view.subject_type??'—'],['Subject ID',view.subject_id==null?'—':String(view.subject_id)]].map(([key,value])=><div key={key}><dt className="text-xs text-muted-foreground">{key}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl>{view.description&&<p className="whitespace-pre-wrap text-sm">{view.description}</p>}<div className="border-t border-border pt-4"><h3 className="mb-2 text-sm font-medium">Recorded properties</h3><pre className="max-h-72 overflow-auto border border-border bg-muted/30 p-3 text-xs">{JSON.stringify(view.properties,null,2)}</pre></div></Modal>}
 </ListingPage>;
}
