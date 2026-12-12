"use client";
import {useState,useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import {motion,useReducedMotion} from 'framer-motion';
import {Shield,Globe,AlertTriangle,Lock,LogOut,RefreshCw,Download,SlidersHorizontal,ChevronDown,Clock} from 'lucide-react';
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
import {useSecurityExport,useAuditExportStatus} from '@/hooks/useAuditTrail';
type RiskLevel = "critical" | "high" | "medium" | "low";

type SecurityLog = {
  id: number;
  batch_uuid: string | null;
  action: string;
  description: string | null;
  risk_level: RiskLevel;
  ip_address: string | null;
  user_agent: string | null;
  device_type: string | null;
  session_uuid: string | null;
  // AT-D5: role_changed / permission_changed carry their diff inline here.
  old_value: string | null;
  new_value: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  user: { id: number; name: string; email: string } | null;
  email_attempted: string | null;
};

type SecuritySummary = {
  failed_logins: number|null;
  unique_ips: number|null;
  high_risk_events: number|null;
  locked_accounts: number|null;
  sessions_revoked: number|null;
};

const ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "",                   label: "All Actions" },
  { value: "login_failed",       label: "Login Failed" },
  { value: "login",              label: "Login Success" },
  { value: "logout",             label: "Logout" },
  { value: "role_changed",       label: "Role Changed" },
  { value: "permission_changed", label: "Permission Changed" },
  { value: "password_changed",   label: "Password Changed" },
  { value: "password_reset",     label: "Password Reset" },
  { value: "2fa_enabled",        label: "2FA Enabled" },
  { value: "2fa_disabled",       label: "2FA Disabled" },
  { value: "2fa_failed",         label: "2FA Failed" },
  { value: "session_revoked",    label: "Session Revoked" },
  { value: "session_expired",    label: "Session Expired" },
  { value: "account_locked",     label: "Account Locked" },
  { value: "account_unlocked",   label: "Account Unlocked" },
  { value: "oauth_login",        label: "OAuth Login" },
  { value: "oauth_failed",       label: "OAuth Failed" },
  { value: "ip_blocked",         label: "IP Blocked" },
];

function parseRoleArray(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* fall through */
  }
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}


const humanize=(value:string)=>value==='login'?'Login success':value.replaceAll('_',' ').replace(/\b\w/g,char=>char.toUpperCase());
function timestamp(value:string,timezone:string){const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';try{return new Intl.DateTimeFormat('en-GB',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'}).format(date);}catch{return '—';}}
function Risk({value}:{value:RiskLevel|null}){return value?<span className={`inline-block whitespace-nowrap rounded-sm border px-2 py-1 text-xs capitalize ${['high','critical'].includes(value)?'border-destructive/25 bg-destructive/5 text-destructive':value==='medium'?'border-accent/40 bg-accent/20 text-accent-foreground':'border-border bg-muted/50 text-muted-foreground'}`}>{value}</span>:<span>—</span>;}
export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <SecurityAudit key={`${user}-${company}`} user={user} company={company}/>;}
function SecurityAudit({user,company}:{user?:string;company?:string}){
 const timezone=useAppSelector(s=>s.auth.company?.timezone)||'Asia/Karachi';const reduced=useReducedMotion();
 const [search,setSearch]=useState('');const [debounced,setDebounced]=useState('');const [action,setAction]=useState('');const [risk,setRisk]=useState<string[]>([]);const [ip,setIp]=useState('');const [from,setFrom]=useState('');const [to,setTo]=useState('');const [page,setPage]=useState(1);const [size,setSize]=useState(20);const [days,setDays]=useState('7');const [filtersOpen,setFiltersOpen]=useState(false);const [view,setView]=useState<SecurityLog|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search]);
 const filters={...(action?{action}:{}),...(risk.length?{risk_level:risk.join(',')}:{}),...(ip?{ip_address:ip}:{}),...(debounced?{search:debounced}:{}),...(from?{date_from:from}:{}),...(to?{date_to:to}:{})};
 const query=useQuery({queryKey:['audit-security-logs',user,company,filters,page,size],queryFn:async({signal})=>{const {data}=await api.get<{data:SecurityLog[];meta:{current_page:number;last_page:number;per_page:number;total:number}}>('/audit-trail/security',{params:{...filters,page,per_page:size},signal});return data;},enabled:!!user&&!!company,retry:false,gcTime:0});
 const summary=useQuery({queryKey:['audit-security-summary',user,company,days],queryFn:async({signal})=>{const {data}=await api.get<{data:Record<string,number|null>}>('/audit-trail/security/summary',{params:{days},signal});const d=data.data??{};return {failed_logins:d.failed_logins_count??null,unique_ips:d.unique_ips_count??null,high_risk_events:d.high_risk_events??null,locked_accounts:d.locked_accounts_today??null,sessions_revoked:d.sessions_revoked_today??null} satisfies SecuritySummary;},enabled:!!user&&!!company,retry:false,gcTime:0,staleTime:60000});
 const rows=query.data?.data??[];const meta=query.data?.meta;
 const [exportJob,setExportJob]=useState<string|null>(null);const exporter=useSecurityExport();const status=useAuditExportStatus(exportJob);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- End polling on a terminal export response from the server.
 useEffect(()=>{if(status.data?.status==='complete'&&status.data.download_url){const anchor=document.createElement('a');anchor.href=status.data.download_url;document.body.appendChild(anchor);anchor.click();anchor.remove();setExportJob(null);toast.success('Export ready.');}else if(status.data?.status==='failed'){setExportJob(null);toast.error(status.data.error_message??'Export failed.');}},[status.data]);
 const busy=!!exportJob||exporter.isPending;
 const stats=[{title:'Failed logins',value:summary.data?.failed_logins,note:`Last ${days} days`,Icon:Shield,tone:'from-brand-800 to-brand-700',light:false},{title:'Unique IPs',value:summary.data?.unique_ips,note:`Last ${days} days`,Icon:Globe,tone:'from-brand-700 to-brand-600',light:false},{title:'High-risk events',value:summary.data?.high_risk_events,note:`Last ${days} days`,Icon:AlertTriangle,tone:'from-brand-500 to-brand-300',light:true},{title:'Account lock events',value:summary.data?.locked_accounts,note:'Today',Icon:Lock,tone:'from-brand-400 to-brand-300',light:true},{title:'Session revocation events',value:summary.data?.sessions_revoked,note:'Today',Icon:LogOut,tone:'from-brand-800 to-brand-600',light:false}];
 const changed=()=>setPage(1);const oldValues=parseRoleArray(view?.old_value??null);const newValues=parseRoleArray(view?.new_value??null);
 return <ListingPage title="Security audit" search={search} onSearch={setSearch} searchPlaceholder="Search email or IP address…">
 <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-muted-foreground">Review authentication, account security and access changes across your company.</p><SearchableSelect aria-label="Summary period" icon={Clock} widthClass="w-44" allowAll={false} value={days} onChange={setDays} options={['7','14','30'].map(value=>({value,label:`Last ${value} days`}))}/></div>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{stats.map((stat,index)=><motion.div key={stat.title} className="flex min-w-0" initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.22,delay:reduced?0:index*.025}}><Card className={`h-48 w-full min-w-0 gap-0 border-0 bg-gradient-to-br ${stat.tone} py-0 shadow-md`}><div className={`flex h-full flex-col p-5 ${stat.light?'text-brand-900':'text-brand-contrast'}`}><stat.Icon className="mb-3 size-5 opacity-90"/><p className="text-3xl font-semibold tabular-nums">{typeof stat.value==='number'?stat.value.toLocaleString():'—'}</p><p className="mt-1 min-h-10 text-[13px] font-medium leading-5">{stat.title}</p><p className="mt-auto pt-2 text-[11px] leading-4 opacity-80">{stat.note}</p></div></Card></motion.div>)}</div>
 {summary.isPending&&<AppLoader variant="inline" label="Loading security summary…"/>}{summary.error&&<p role="alert" className="text-xs text-destructive">Summary unavailable. <button className="underline" onClick={()=>void summary.refetch()}>Retry summary</button></p>}
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filtersOpen} onOpenChange={setFiltersOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter{action||risk.length||ip||from||to?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="max-h-[min(620px,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-24px)] overflow-y-auto space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter security events</h2><div className="space-y-2"><Label>Action</Label><SearchableSelect aria-label="Security action" widthClass="w-full" value={action} allValue="" allLabel="All actions" options={ACTION_OPTIONS.filter(option=>option.value)} onChange={value=>{setAction(value);changed();}}/></div><div className="space-y-2"><Label>Risk levels</Label><SearchableSelect multiple aria-label="Security risk levels" widthClass="w-full" value={risk} allLabel="All risk levels" options={['critical','high','medium','low'].map(value=>({value,label:humanize(value)}))} onChange={value=>{setRisk(value);changed();}}/></div><div className="space-y-2"><Label htmlFor="security-ip">IP address</Label><Input id="security-ip" value={ip} className="rounded-none" onChange={event=>{setIp(event.target.value);changed();}}/></div><div className="space-y-2"><Label htmlFor="security-from">From date</Label><Input id="security-from" type="date" max={to||undefined} value={from} className="rounded-none" onChange={event=>{setFrom(event.target.value);changed();}}/></div><div className="space-y-2"><Label htmlFor="security-to">To date</Label><Input id="security-to" type="date" min={from||undefined} value={to} className="rounded-none" onChange={event=>{setTo(event.target.value);changed();}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setAction('');setRisk([]);setIp('');setFrom('');setTo('');changed();}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8 rounded-none" aria-label="Refresh security audit" disabled={query.isFetching} onClick={()=>{void query.refetch();void summary.refetch();}}><RefreshCw className="size-3.5"/></Button>{query.isFetching&&!query.isPending&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<Button variant="outline" className={listingButton} disabled={busy} onClick={()=>{exporter.mutate(filters,{onSuccess:setExportJob});}}>{busy?<AppLoader variant="inline" label="Preparing export…"/>:<><Download className="size-3.5"/>Export CSV</>}</Button>}/>
 {query.error?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:<ListingTable rows={rows} rowKey={row=>String(row.id)} empty="No security events match your search and filters." loading={query.isPending?<AppLoader label="Loading security events…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>((meta?.current_page??page)-1)*(meta?.per_page??size)+index+1},
 {key:'time',label:'Timestamp',className:'whitespace-nowrap text-[13px]',render:row=>timestamp(row.created_at,timezone)},
 {key:'action',label:'Event',render:row=><div className="max-w-64"><p className="truncate font-medium" title={humanize(row.action)}>{humanize(row.action)}</p>{row.description&&<p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.description}</p>}</div>},
 {key:'user',label:'User',render:row=><div className="max-w-60"><p className="truncate font-medium">{row.user?.name??'Unknown user'}</p><p className="mt-1 truncate text-xs text-muted-foreground" title={row.user?.email??row.email_attempted??undefined}>{row.user?.email??row.email_attempted??(typeof row.metadata?.email==='string'?row.metadata.email:'—')}</p></div>},
 {key:'ip',label:'IP address',render:row=>row.ip_address??'—'},
 {key:'device',label:'Device',render:row=>row.device_type?humanize(row.device_type):'—'},
 {key:'risk',label:'Risk',render:row=><Risk value={row.risk_level}/>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={`event ${row.id}`} actions={[{label:'View details',onSelect:()=>setView(row)}]}/>}
 ]}/>}
 <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);changed();}} disabled={query.isPending||query.isError}/></div>
 <p className="text-xs text-muted-foreground">Times shown in {timezone}. The first three cards include today and the preceding days in the selected window. Lock and revocation cards count today’s events; an all-sessions revocation counts as one event.</p>
 {view&&<Modal title="Security event details" description={humanize(view.action)} onClose={()=>setView(null)} footer={<Button variant="outline" onClick={()=>setView(null)}>Close</Button>}><dl className="grid gap-4 sm:grid-cols-2">{[['User',view.user?.name??'Unknown user'],['Email',view.user?.email??view.email_attempted??'—'],['Timestamp',timestamp(view.created_at,timezone)],['Risk',view.risk_level??'—'],['IP address',view.ip_address??'—'],['Device',view.device_type??'—'],['Session',view.session_uuid??'—'],['User agent',view.user_agent??'—']].map(([key,value])=><div key={key}><dt className="text-xs text-muted-foreground">{key}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl>{view.description&&<p className="text-sm">{view.description}</p>}{['role_changed','permission_changed'].includes(view.action)?<div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">{[{title:'Added',values:newValues.filter(value=>!oldValues.includes(value))},{title:'Removed',values:oldValues.filter(value=>!newValues.includes(value))}].map(group=><div key={group.title} className="border border-border p-3"><h3 className="mb-2 text-sm font-medium">{group.title}</h3><ul className="max-h-48 overflow-y-auto space-y-2 text-xs">{group.values.length?group.values.map(value=><li className="break-all" key={value}>{value}</li>):<li className="text-muted-foreground">None recorded</li>}</ul></div>)}</div>:null}<div className="grid gap-4 sm:grid-cols-2">{[['Previous value',view.old_value],['New value',view.new_value]].map(([key,value])=><div key={key}><p className="mb-2 text-xs text-muted-foreground">{key}</p><pre className="max-h-48 overflow-auto border border-border bg-muted/30 p-3 text-xs">{value??'—'}</pre></div>)}</div><div><p className="text-xs text-muted-foreground">Event details are redacted by the server. Arbitrary metadata is withheld.</p></div></Modal>}
 </ListingPage>;
}
