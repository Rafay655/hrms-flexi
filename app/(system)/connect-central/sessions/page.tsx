"use client";
import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {RefreshCw,SlidersHorizontal,ChevronDown,ShieldOff} from "lucide-react";
import {Button} from "@/components/ui/button";
import {AppLoader} from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from "@/components/shared/listing-ui";
import {useAppSelector} from "@/store/hooks";
import {parseApiError} from "@/lib/api-error";
import SessionRevokeDialog from "../_components/SessionRevokeDialog";
import {getMyActiveSessions,revokeMySession,revokeAllMySessions,type OwnSession} from "@/lib/api/connect-central/sessions";
function deviceType(value:string){return value?value.charAt(0).toUpperCase()+value.slice(1):"Other";}
function location(row:OwnSession){return [row.location_city,row.location_country].filter(Boolean).join(", ")||"Unavailable";}
export function sessionTimestamp(value:string|null|undefined,timezone:string){if(!value)return "—";const date=new Date(value);if(Number.isNaN(date.getTime()))return "—";try{return new Intl.DateTimeFormat("en-GB",{timeZone:timezone,dateStyle:"medium",timeStyle:"short"}).format(date);}catch{return "—";}}
export default function MySessionsPage(){const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);return <Sessions key={`${user}-${company}`}/>;}
function Sessions(){
 const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);const timezone=useAppSelector(state=>state.auth.company?.timezone)||"Asia/Karachi";
 const client=useQueryClient();const [search,setSearch]=useState("");const [type,setType]=useState("all");const [scope,setScope]=useState("all");const [page,setPage]=useState(1);const [size,setSize]=useState(20);
 const [target,setTarget]=useState<OwnSession|null>(null);const [allOpen,setAllOpen]=useState(false);const [view,setView]=useState<OwnSession|null>(null);const [actionError,setActionError]=useState<string|null>(null);
 const query=useQuery({queryKey:["cc-my-sessions",user,company],queryFn:({signal})=>getMyActiveSessions(signal),enabled:Boolean(user&&company),refetchInterval:30000,staleTime:15000,gcTime:0,placeholderData:undefined,retry:false});
 const sessions=query.data??[];const other=sessions.filter(row=>!row.is_current);
 function refresh(){void query.refetch();}
 async function updated(){setTarget(null);setAllOpen(false);setActionError(null);await Promise.all([client.invalidateQueries({queryKey:["cc-my-sessions",user,company]}),client.invalidateQueries({queryKey:["connect-central","security-dashboard"]})]);}
 const single=useMutation({mutationFn:revokeMySession,onSuccess:updated,onError:error=>setActionError(parseApiError(error).message)});
 const bulk=useMutation({mutationFn:revokeAllMySessions,onSuccess:updated,onError:error=>setActionError(parseApiError(error).message)});
 const busy=single.isPending||bulk.isPending;
 const filtered=sessions.filter(row=>(type==="all"||row.device_type===type)&&(scope==="all"||(scope==="current"?row.is_current:!row.is_current))&&`${row.device_name??""} ${row.device_type} ${row.ip_address} ${location(row)}`.toLowerCase().includes(search.trim().toLowerCase()));
 const pages=Math.max(1,Math.ceil(filtered.length/size));const activePage=Math.min(page,pages);const visible=filtered.slice((activePage-1)*size,activePage*size);
 const types=Array.from(new Set(sessions.map(row=>row.device_type))).filter(Boolean);
 const displayTarget=target?sessions.find(row=>row.uuid===target.uuid):undefined;
 function openRevoke(row:OwnSession){if(row.is_current||!row.can_revoke)return;setActionError(null);setTarget(row);}
 async function confirmSingle(){if(!displayTarget||displayTarget.is_current||!displayTarget.can_revoke){setActionError("This session is no longer available for revocation. Refresh your sessions.");return;}try{await single.mutateAsync(displayTarget.uuid);}catch{/* Mutation error stays inside the confirmation. */}}
 if(!user||!company)return <p className="p-6 font-sidebar text-sm">Select your company to view your active sessions.</p>;
 return <ListingPage title="My active sessions" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search device, IP or location…">
 <p className="text-[13px] text-muted-foreground">Manage where your account is signed in. Your current session stays active when you revoke other sessions.</p>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none p-4 font-sidebar"><p className="text-[13px] font-semibold">Filter sessions</p><label className="block text-xs">Device type<div className="mt-2"><SearchableSelect aria-label="Filter device type" widthClass="w-full" allowAll={false} value={type} onChange={value=>{setType(value);setPage(1);}} options={[{value:"all",label:"All devices"},...types.map(value=>({value,label:deviceType(value)}))]}/></div></label><label className="block text-xs">Session<div className="mt-2"><SearchableSelect aria-label="Filter session" widthClass="w-full" allowAll={false} value={scope} onChange={value=>{setScope(value);setPage(1);}} options={[{value:"all",label:"All sessions"},{value:"current",label:"Current session"},{value:"other",label:"Other sessions"}]}/></div></label><Button variant="outline" className={listingButton} onClick={()=>{setType("all");setScope("all");setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8 rounded-none" aria-label="Refresh sessions" disabled={query.isFetching||busy} onClick={refresh}><RefreshCw className={`size-3.5 ${query.isFetching?"animate-spin":""}`}/></Button></>} actions={<Button variant="outline" className={`${listingButton} border-destructive/25 text-destructive hover:bg-destructive/5`} disabled={query.isPending||query.isError||!other.length||busy} onClick={()=>{setActionError(null);setAllOpen(true);}}><ShieldOff className="size-3.5"/>Revoke other sessions</Button>}/>
 {query.isError?<div role="alert" className="space-y-3 p-6 text-sm"><p>{parseApiError(query.error).message}</p><Button variant="outline" className={listingButton} onClick={refresh}>Try again</Button></div>:<ListingTable rows={visible} rowKey={row=>row.uuid} loading={query.isPending?<AppLoader label="Loading active sessions…"/>:undefined} empty={sessions.length?"No sessions match your search and filters.":"No active sessions were returned."} columns={[
 {key:"sr",label:"Sr.",className:"w-14 text-muted-foreground",render:(_,index)=>(activePage-1)*size+index+1},
 {key:"device",label:"Device",render:row=><span className="block max-w-56 truncate font-medium text-brand-900" title={row.device_name??"Unknown device"}>{row.device_name??"Unknown device"}</span>},
 {key:"type",label:"Type",render:row=>deviceType(row.device_type)},
 {key:"ip",label:"IP address",className:"whitespace-nowrap tabular-nums",render:row=>row.ip_address||"—"},
 {key:"location",label:"Location",render:row=>location(row)},
 {key:"last",label:"Last active",className:"whitespace-nowrap text-[13px]",render:row=>sessionTimestamp(row.last_activity_at,timezone)},
 {key:"created",label:"Signed in",className:"whitespace-nowrap text-[13px]",render:row=>sessionTimestamp(row.created_at,timezone)},
 {key:"session",label:"Session",render:row=><span className={`inline-block whitespace-nowrap rounded-sm border px-2 py-1 text-xs ${row.is_current?"border-brand-200 bg-brand-100 text-brand-800":"border-border bg-muted/50 text-muted-foreground"}`}>{row.is_current?"Current session":"Other session"}</span>},
 {key:"actions",label:"Actions",className:"w-20 text-right",render:row=><ListingActions label={row.device_name??"Unknown device"} actions={[{label:"View details",onSelect:()=>setView(row)},{label:row.is_current?"Current session cannot be revoked":"Revoke session",disabled:row.is_current||!row.can_revoke||busy,onSelect:()=>openRevoke(row)}]}/>}
 ]}/>}
 <ListingPagination page={activePage} pages={pages} total={filtered.length} count={visible.length} size={size} disabled={query.isPending||query.isError} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}}/>
 </div><p className="text-xs text-muted-foreground">{sessions.length} active session{sessions.length===1?"":"s"} · Auto-refreshes every 30 seconds{query.dataUpdatedAt?` · Updated ${sessionTimestamp(new Date(query.dataUpdatedAt).toISOString(),timezone)}`:""}. Search and pagination apply to your returned sessions.</p>
 <SessionRevokeDialog open={Boolean(target)} onOpenChange={open=>{if(!open&&!single.isPending){setTarget(null);setActionError(null);}}} sessionInfo={target?`${target.device_name??"Unknown device"} · ${target.ip_address}`:undefined} onConfirm={confirmSingle} loading={single.isPending} error={actionError??undefined}/>
 <SessionRevokeDialog open={allOpen} onOpenChange={open=>{if(!bulk.isPending){setAllOpen(open);setActionError(null);}}} sessionInfo={`all other active sessions (${other.length})`} onConfirm={async()=>{try{await bulk.mutateAsync();}catch{/* Error is shown in the dialog. */}}} loading={bulk.isPending} error={actionError??undefined}/>
 <Dialog open={Boolean(view)} onOpenChange={open=>{if(!open)setView(null);}}><DialogContent className="gap-0 overflow-hidden rounded-sm p-0 font-sidebar sm:max-w-lg [&[data-state]]:animate-none"><DialogHeader className="border-b border-border px-6 py-5"><DialogTitle className="text-base font-semibold text-brand-900">Session details</DialogTitle><DialogDescription className="text-xs">Device and sign-in information for this active session.</DialogDescription></DialogHeader>{view&&<dl className="divide-y divide-border/60 px-6 py-2">{[{label:"Device",value:view.device_name??"Unknown device"},{label:"Type",value:deviceType(view.device_type)},{label:"IP address",value:view.ip_address||"—"},{label:"Location",value:location(view)},{label:"Last active",value:sessionTimestamp(view.last_activity_at,timezone)},{label:"Signed in",value:sessionTimestamp(view.created_at,timezone)},{label:"Session",value:view.is_current?"Current session":"Other session"}].map(item=><div key={item.label} className="grid grid-cols-[110px_minmax(0,1fr)] gap-4 py-3 text-[13px]"><dt className="text-muted-foreground">{item.label}</dt><dd className="break-words text-brand-900">{item.value}</dd></div>)}</dl>}<DialogFooter className="border-t border-border px-6 py-4"><Button variant="outline" className={listingButton} onClick={()=>setView(null)}>Close</Button></DialogFooter></DialogContent></Dialog>
 </ListingPage>;
}
