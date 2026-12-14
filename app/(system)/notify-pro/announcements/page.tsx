"use client";
import {AnnouncementContent} from "@/components/announcement-content";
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
import {getAnnouncementStatus} from '@/lib/announcement-utils';
import {fetchAnnouncements} from '@/services/announcements';
import {usePublishAnnouncement,useDeleteAnnouncement} from '@/hooks/useAnnouncements';
import type {Announcement} from '@/types/announcements';
import {AnnouncementModal} from './components/AnnouncementModal';
function timestamp(value:string|null|undefined,timezone:string){if(!value)return '—';const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';try{return new Intl.DateTimeFormat('en-GB',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'}).format(date);}catch{return '—';}}
const label=(value:string)=>value.replaceAll('_',' ').replace(/\b\w/g,char=>char.toUpperCase());
export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Announcements key={`${user}-${company}`} user={user} company={company}/>;}
function Announcements({user,company}:{user?:string;company?:string}){
 const grants=useAppSelector(s=>s.auth.permissions);const allowed=hasPermission(grants,'manage-announcements');const timezone=useAppSelector(s=>s.auth.company?.timezone)||'Asia/Karachi';
 const [search,setSearch]=useState('');const [debounced,setDebounced]=useState('');const [page,setPage]=useState(1);const [size,setSize]=useState(20);const [status,setStatus]=useState('');const [importance,setImportance]=useState('');const [filtersOpen,setFiltersOpen]=useState(false);const [editor,setEditor]=useState<Announcement|'new'|null>(null);const [view,setView]=useState<Announcement|null>(null);const [target,setTarget]=useState<{row:Announcement;action:'publish'|'archive'}|null>(null);const [actionError,setActionError]=useState<string|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search]);
 const query=useQuery({queryKey:['announcements',user,company,page,size,debounced],queryFn:({signal})=>fetchAnnouncements(page,debounced,size,signal),enabled:allowed&&!!user&&!!company,retry:false,gcTime:0});
 const publish=usePublishAnnouncement();const archive=useDeleteAnnouncement();const busy=publish.isPending||archive.isPending;const rows=query.data?.data??[];const meta=query.data?.meta;const visible=rows.filter(row=>(!status||getAnnouncementStatus(row)===status)&&(!importance||row.importance===importance));
 async function confirm(){if(!target||busy)return;setActionError(null);try{if(target.action==='publish')await publish.mutateAsync(target.row.uuid);else await archive.mutateAsync(target.row.uuid);setTarget(null);setView(null);}catch(error){setActionError(parseApiError(error).message);}}
 function openAction(row:Announcement,action:'publish'|'archive'){setActionError(null);setTarget({row,action});}
 if(!allowed)return <p role="alert" className="p-6 font-sidebar text-sm">You do not have permission to manage announcements.</p>;
 return <ListingPage title="Announcements" search={search} onSearch={setSearch} searchPlaceholder="Search announcements…">
 <p className="text-[13px] text-muted-foreground">Create and manage company announcements. Search uses the API; status and importance filters apply to this page.</p>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filtersOpen} onOpenChange={setFiltersOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter{status||importance?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter announcements</h2><div className="space-y-2"><Label>Status (this page)</Label><SearchableSelect aria-label="Announcement status" widthClass="w-full" value={status} allValue="" allLabel="All statuses" options={['draft','scheduled','published','expired'].map(value=>({value,label:label(value)}))} onChange={setStatus}/></div><div className="space-y-2"><Label>Importance (this page)</Label><SearchableSelect aria-label="Announcement importance" widthClass="w-full" value={importance} allValue="" allLabel="All importance levels" options={['normal','important','urgent'].map(value=>({value,label:label(value)}))} onChange={setImportance}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('');setImportance('');}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" aria-label="Refresh announcements" className="size-8 rounded-none" disabled={query.isFetching||busy} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button>{query.isFetching&&!query.isPending&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<Button className={listingButton} disabled={busy} onClick={()=>setEditor('new')}><Plus className="size-3.5"/>Create announcement</Button>}/>
 {query.error?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:<ListingTable rows={visible} rowKey={row=>row.uuid} empty="No announcements match your search or this page’s filters." loading={query.isPending?<AppLoader label="Loading announcements…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:row=>((meta?.current_page??page)-1)*(meta?.per_page??size)+rows.findIndex(item=>item.uuid===row.uuid)+1},
 {key:'title',label:'Announcement',render:row=><div className="max-w-80"><button className="block max-w-full truncate text-left font-medium hover:underline" title={row.title} onClick={()=>setView(row)}>{row.title}</button><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.body}</p></div>},
 {key:'audience',label:'Audience',render:row=>row.target_roles?.length?row.target_roles.map(label).join(', '):'All users'},
 {key:'channels',label:'Channels',render:row=><span className="text-[13px]">{row.channels?.map(channel=>channel==='in_app'?'In-App':label(channel)).join(', ')||'—'}</span>},
 {key:'importance',label:'Importance',render:row=><span className={row.importance==='urgent'?'text-destructive':'text-foreground'}>{label(row.importance)}</span>},
 {key:'status',label:'Status',render:row=><span className={`inline-block whitespace-nowrap border px-2 py-1 text-xs ${getAnnouncementStatus(row)==='published'?'border-primary/20 bg-primary/5 text-primary':'border-border bg-muted/50 text-muted-foreground'}`}>{label(getAnnouncementStatus(row))}</span>},
 {key:'published',label:'Publish time',className:'whitespace-nowrap text-[13px]',render:row=>timestamp(row.published_at??row.publish_at,timezone)},
 {key:'reads',label:'Reads / targets',render:row=>row.is_published?`${row.reads_count??0} / ${row.total_target_count??0}`:'—'},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={row.title} actions={[{label:'View details',onSelect:()=>setView(row)},...(row.is_draft||!!row.publish_at?[{label:'Edit announcement',disabled:busy,onSelect:()=>setEditor(row)}]:[]),...(row.is_draft&&!row.is_published?[{label:'Publish announcement',disabled:busy,onSelect:()=>openAction(row,'publish')}]:[]),...(row.is_published?[{label:'Archive announcement',disabled:busy,onSelect:()=>openAction(row,'archive')}]:[])]}/>}
 ]}/>}
 <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={query.isPending||query.isError||busy}/></div>
 <p className="text-xs text-muted-foreground">{visible.length} visible on this page · Times shown in {timezone}.</p>
 {editor&&<AnnouncementModal open editTarget={editor==='new'?null:editor} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);void query.refetch();}}/>}
 {view&&!target&&<Modal title="Announcement details" description={view.title} onClose={()=>setView(null)} footer={<Button variant="outline" onClick={()=>setView(null)}>Close</Button>}><dl className="grid gap-4 sm:grid-cols-2">{[['Status',label(getAnnouncementStatus(view))],['Importance',label(view.importance)],['Audience',view.target_roles?.length?view.target_roles.map(label).join(', '):'All users'],['Channels',view.channels?.map(label).join(', ')||'—'],['Publish time',timestamp(view.published_at??view.publish_at,timezone)],['Expires',timestamp(view.expires_at,timezone)],['Reads',String(view.reads_count??0)],['Target users',String(view.total_target_count??0)]].map(([key,value])=><div key={key}><dt className="text-xs text-muted-foreground">{key}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl><AnnouncementContent body={view.body}/>{view.image_url&&<a href={view.image_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">View attachment</a>}</Modal>}
 {target&&<Modal title={target.action==='publish'?'Publish announcement?':'Archive announcement?'} description={target.row.title} busy={busy} onClose={()=>setTarget(null)} footer={<><Button variant="outline" disabled={busy} onClick={()=>setTarget(null)}>Cancel</Button><Button variant={target.action==='archive'?'destructive':'default'} disabled={busy} onClick={()=>void confirm()}>{busy?<AppLoader variant="inline" label="Updating…" className="text-inherit"/>:target.action==='publish'?'Confirm publish':'Confirm archive'}</Button></>}><p className="text-sm leading-6 text-muted-foreground">{target.action==='publish'?'Publish this announcement for its configured audience and channels?':'Archive this published announcement using the existing announcement removal action?'}</p>{actionError&&<p role="alert" className="text-sm text-destructive">{actionError}</p>}</Modal>}
 </ListingPage>;
}
