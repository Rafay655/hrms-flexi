"use client";
import {useState,useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Plus,RefreshCw,SlidersHorizontal,ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import SearchableSelect from '@/components/ui/searchable-select';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from '@/components/shared/listing-ui';
import {Modal} from '../../connect-central/access/permissions/permission-dialog';
import {useAppSelector} from '@/store/hooks';
import {hasPermission} from '@/lib/access-control';
import {parseApiError} from '@/lib/api-error';
import {CAMPAIGN_TYPES} from '@/constants/campaigns';
import {fetchCampaigns} from '@/services/campaigns';
import {usePublishCampaign,useUnpublishCampaign,useDeleteCampaign,useDuplicateCampaign} from '@/hooks/useCampaigns';
import type {Campaign} from '@/types/campaigns';
import {CampaignModal,ViewCampaignDialog} from './components/CampaignModals';
function getCampaignStatus(row:Campaign){return row.is_draft?'draft':row.is_active?'active':'inactive';}
function timestamp(value:string|null|undefined,timezone:string){if(!value)return '—';const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';try{return new Intl.DateTimeFormat('en-GB',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'}).format(date);}catch{return '—';}}
const label=(value:string)=>value.replaceAll('_',' ').replace(/\b\w/g,char=>char.toUpperCase());
export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Campaigns key={`${user}-${company}`} user={user} company={company}/>;}
function Campaigns({user,company}:{user?:string;company?:string}){
 const grants=useAppSelector(s=>s.auth.permissions);const allowed=hasPermission(grants,'manage-campaigns');const timezone=useAppSelector(s=>s.auth.company?.timezone)||'Asia/Karachi';
 const [search,setSearch]=useState('');const [debounced,setDebounced]=useState('');const [page,setPage]=useState(1);const [size,setSize]=useState(20);const [status,setStatus]=useState('');const [type,setType]=useState('');const [filtersOpen,setFiltersOpen]=useState(false);const [editor,setEditor]=useState<Campaign|'new'|null>(null);const [view,setView]=useState<Campaign|null>(null);const [target,setTarget]=useState<{row:Campaign;action:'publish'|'unpublish'|'delete'|'duplicate'}|null>(null);const [actionError,setActionError]=useState<string|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search]);
 const query=useQuery({queryKey:['campaigns',user,company,page,size,debounced],queryFn:({signal})=>fetchCampaigns(page,debounced,size,signal),enabled:allowed&&!!user&&!!company,retry:false,gcTime:0});
 const publish=usePublishCampaign();const unpublish=useUnpublishCampaign();const remove=useDeleteCampaign();const duplicate=useDuplicateCampaign();const busy=publish.isPending||unpublish.isPending||remove.isPending||duplicate.isPending;const rows=query.data?.data??[];const meta=query.data?.meta;const visible=rows.filter(row=>(!status||getCampaignStatus(row)===status)&&(!type||row.type===type));
 async function confirm(){if(!target||busy)return;setActionError(null);try{if(target.action==='publish')await publish.mutateAsync(target.row.uuid);else if(target.action==='unpublish')await unpublish.mutateAsync(target.row.uuid);else if(target.action==='duplicate')await duplicate.mutateAsync(target.row.uuid);else await remove.mutateAsync(target.row.uuid);setTarget(null);setView(null);}catch(error){setActionError(parseApiError(error).message);}}
 function openAction(row:Campaign,action:'publish'|'unpublish'|'delete'|'duplicate'){setActionError(null);setTarget({row,action});}
 if(!allowed)return <p role="alert" className="p-6 font-sidebar text-sm">You do not have permission to manage campaigns.</p>;
 return <ListingPage title="Campaigns" search={search} onSearch={setSearch} searchPlaceholder="Search campaigns…">
 <p className="text-[13px] text-muted-foreground">Create and manage company campaigns. Search uses the API; status and type filters apply to this page.</p>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filtersOpen} onOpenChange={setFiltersOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter{status||type?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter campaigns</h2><div className="space-y-2"><Label>Status (this page)</Label><SearchableSelect aria-label="Campaign status" widthClass="w-full" value={status} allValue="" allLabel="All statuses" options={['draft','active','inactive'].map(value=>({value,label:label(value)}))} onChange={setStatus}/></div><div className="space-y-2"><Label>Campaign type (this page)</Label><SearchableSelect aria-label="Campaign type" widthClass="w-full" value={type} allValue="" allLabel="All types" options={CAMPAIGN_TYPES.map(item=>({value:item.value,label:item.label}))} onChange={setType}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('');setType('');}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" aria-label="Refresh campaigns" className="size-8 rounded-none" disabled={query.isFetching||busy} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button>{query.isFetching&&!query.isPending&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<Button className={listingButton} disabled={busy} onClick={()=>setEditor('new')}><Plus className="size-3.5"/>Create campaign</Button>}/>
 {query.error?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:<ListingTable rows={visible} rowKey={row=>row.uuid} empty="No campaigns match your search or this page’s filters." loading={query.isPending?<AppLoader label="Loading campaigns…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:row=>((meta?.current_page??page)-1)*(meta?.per_page??size)+rows.findIndex(item=>item.uuid===row.uuid)+1},
 {key:'title',label:'Campaign',render:row=><div className="max-w-72"><button className="block max-w-full truncate text-left font-medium hover:underline" title={row.title??row.type} onClick={()=>setView(row)}>{row.title||label(row.type)}</button>{row.description&&<p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.description}</p>}</div>},
 {key:'type',label:'Type',render:row=>CAMPAIGN_TYPES.find(item=>item.value===row.type)?.label??label(row.type)},
 {key:'audience',label:'Audience',render:row=><div className="max-w-60"><p className="text-[13px]">{row.target_roles?.length?row.target_roles.map(label).join(', '):'All roles'}</p><p className="mt-1 text-xs text-muted-foreground">{row.target_departments?.length?`${row.target_departments.length} departments`:'All departments'}</p></div>},
 {key:'schedule',label:'Schedule',render:row=><div className="whitespace-nowrap text-[13px]"><p>{timestamp(row.start_at,timezone)}</p><p className="mt-1 text-xs text-muted-foreground">Until {timestamp(row.end_at,timezone)}</p></div>},
 {key:'frequency',label:'Frequency',render:row=>label(row.frequency)},
 {key:'priority',label:'Priority',render:row=>row.priority},
 {key:'status',label:'Status',render:row=><span className={`inline-block whitespace-nowrap border px-2 py-1 text-xs ${getCampaignStatus(row)==='active'?'border-primary/20 bg-primary/5 text-primary':'border-border bg-muted/50 text-muted-foreground'}`}>{label(getCampaignStatus(row))}</span>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={row.title??row.uuid} actions={[{label:'View details',onSelect:()=>setView(row)},{label:'Edit campaign',disabled:busy,onSelect:()=>setEditor(row)},...(!row.is_active?[{label:'Publish campaign',disabled:busy,onSelect:()=>openAction(row,'publish')}]:[{label:'Unpublish campaign',disabled:busy,onSelect:()=>openAction(row,'unpublish')}]),{label:'Duplicate campaign',disabled:busy,onSelect:()=>openAction(row,'duplicate')},{label:'Delete campaign',disabled:busy,onSelect:()=>openAction(row,'delete')}]}/>}

 ]}/>}
 <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={query.isPending||query.isError||busy}/></div>
 <p className="text-xs text-muted-foreground">{visible.length} visible on this page · Times shown in {timezone}.</p>
 {editor&&<CampaignModal open editUuid={editor==='new'?null:editor.uuid} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);void query.refetch();}}/>}
 {view&&!target&&<ViewCampaignDialog uuid={view.uuid} onClose={()=>setView(null)}/>}
 {target&&<Modal title={`${label(target.action)} campaign?`} description={target.row.title||label(target.row.type)} busy={busy} onClose={()=>setTarget(null)} footer={<><Button variant="outline" disabled={busy} onClick={()=>setTarget(null)}>Cancel</Button><Button variant={target.action==='delete'?'destructive':'default'} disabled={busy} onClick={()=>void confirm()}>{busy?<AppLoader variant="inline" label="Updating…" className="text-inherit"/>:`Confirm ${target.action}`}</Button></>}><p className="text-sm leading-6 text-muted-foreground">{target.action==='publish'?'Publish this campaign for its configured audience and schedule?':target.action==='unpublish'?'Stop this campaign from being shown?':target.action==='duplicate'?'Create a copy using the existing campaign duplication endpoint?':'Permanently delete this campaign? This cannot be undone.'}</p>{actionError&&<p role="alert" className="text-sm text-destructive">{actionError}</p>}</Modal>}

 </ListingPage>;
}
