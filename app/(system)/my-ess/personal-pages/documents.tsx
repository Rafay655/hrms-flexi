"use client";
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import type {ApiSession} from '@/lib/api';
import {RefreshCw} from 'lucide-react';
import {useModuleScope} from '@/hooks/use-module-visibility';
import {essPersonalService as service,type EmployeeDocument} from '@/services/ess-personal.service';
import {Button} from '@/components/ui/button';
import SearchableSelect from '@/components/ui/searchable-select';
import {AppLoader} from '@/components/ui/app-loader';
import {PersonalApiError as ApiErrorState,usePersonalDownload} from './live-state';
import {ListingTable,ListingToolbar,ListingPagination,ListingActions} from '@/components/shared/listing-ui';
import {Modal} from '../../connect-central/access/permissions/permission-dialog';
import {PersonalPage,MiniStats,Filter,Status} from './shared';
const name=(row:EmployeeDocument)=>row.title||row.name||'Document';
const canDownload=(row:EmployeeDocument)=>!!row.uuid&&row.can_view&&row.can_download===true;
export function EssDocumentsPage(){
 const {scope,company,token,user}=useModuleScope();
 if(!company)return <p className="p-6">Select a company to view your documents.</p>;
 if(!token||!user?.id)return <p className="p-6">Sign in to view your documents.</p>;
 return <Content key={scope} scope={scope} session={{token,companyId:company}}/>;
}
function Content({scope,session}:{scope:string;session:ApiSession}){
 const [search,setSearch]=useState('');const [category,setCategory]=useState('');const [status,setStatus]=useState('');const [page,setPage]=useState(1);const [size,setSize]=useState(15);const [selected,setSelected]=useState<string|null>(null);
 const query=useQuery({queryKey:['ess-documents',scope,search,category,status,page,size],queryFn:({signal})=>service.documents({search:search||undefined,category:category||undefined,status:status||undefined,page,per_page:size},session,signal),retry:false,gcTime:0});
 const detail=useQuery({queryKey:['ess-document',scope,selected],queryFn:({signal})=>service.document(selected!,session,signal),enabled:!!selected,retry:false,gcTime:0});
 const download=usePersonalDownload((uuid,signal)=>service.downloadDocument(uuid,session,signal));const data=query.isSuccess?query.data:undefined;const summary=data?.summary;
 return <PersonalPage sample={false} title="My documents" description="Your employment documents and outstanding file requirements." search={search} onSearch={value=>{setSearch(value);setPage(1);}}>
 {query.isError&&<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>}
 {summary&&<MiniStats items={[{label:'My documents',value:summary.documents??'—'},{label:'Available to download',value:summary.available??'—'},{label:'Verified',value:summary.verified??'—'},{label:'Missing requirements',value:summary.missing_requirements??'—'}]}/>}
 <div className="border border-border"><ListingToolbar actions={null} filters={<><Filter active={!!category||!!status}><h2 className="text-sm font-semibold">Filter documents</h2><label className="block text-xs">Category</label><SearchableSelect aria-label="Document category" widthClass="w-full" value={category} allValue="" allLabel="All categories" options={data?.filters?.categories??[]} onChange={value=>{setCategory(value);setPage(1);}}/><label className="block text-xs">Status</label><SearchableSelect aria-label="Document status" widthClass="w-full" value={status} allValue="" allLabel="All statuses" options={data?.filters?.statuses??[]} onChange={value=>{setStatus(value);setPage(1);}}/><Button variant="outline" onClick={()=>{setCategory('');setStatus('');setPage(1);}}>Clear filters</Button></Filter><Button aria-label="Refresh documents" variant="ghost" size="icon" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-4"/></Button></>}/>
 {query.isPending&&<AppLoader label="Loading documents…"/>}
 {data&&<ListingTable rows={data.data} rowKey={row=>row.uuid??`requirement:${row.requirement_key??name(row)}`} empty={search||category||status?"No documents match your filters.":"You have no documents."} columns={[{key:'name',label:'Document',render:row=><div><p className="font-medium">{name(row)}</p>{row.requires_signature&&<p className="mt-1 text-xs text-muted-foreground">{row.uuid&&row.can_view?<Link className="underline" href="/document-ms/pending-signatures">Open pending signatures</Link>:"Signature required"}</p>}</div>},{key:'category',label:'Category',render:row=>row.category_label??row.category},{key:'date',label:'Updated',render:row=>(row.updated_at??row.uploaded_at)?.slice(0,10)??'—'},{key:'status',label:'Status',render:row=><Status value={row.status_label??row.status}/>},{key:'actions',label:'Actions',render:row=>row.uuid?<ListingActions label={name(row)} actions={[{label:'View details',disabled:!row.can_view,onSelect:()=>setSelected(row.uuid)},{label:'Download',disabled:!canDownload(row)||download.isPending,onSelect:()=>download.mutate(row.uuid!)}]}/>:<span className="text-xs text-muted-foreground">Required file missing</span>} ]}/>}
 {data&&<ListingPagination page={data.meta.current_page} pages={Math.max(1,data.meta.last_page)} total={data.meta.total} count={data.data.length} size={data.meta.per_page} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={query.isFetching}/>}</div>
 {selected&&<Modal title={detail.data?name(detail.data):'Document details'} description="Employee-visible document information." onClose={()=>setSelected(null)} footer={<><Button variant="outline" onClick={()=>setSelected(null)}>Close</Button><Button disabled={!detail.data||!canDownload(detail.data)||download.isPending} onClick={()=>download.mutate(selected)}>Download</Button></>}>{detail.isPending?<AppLoader label="Loading document…"/>:detail.isError?<ApiErrorState error={detail.error} onRetry={()=>void detail.refetch()}/>:detail.data?<><Status value={detail.data.status_label??detail.data.status}/>{detail.data.requires_signature&&<p className="border border-brand-500/40 bg-brand-500/10 p-3 text-xs"><Link className="underline" href="/document-ms/pending-signatures">Open pending signatures</Link></p>}<dl className="grid gap-4 sm:grid-cols-2">{[['Category',detail.data.category_label??detail.data.category],['File',detail.data.file_name],['File type',detail.data.mime_type],['Version',detail.data.version],['Updated',detail.data.updated_at??detail.data.uploaded_at]].map(([label,value])=><div key={String(label)}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm">{value??'—'}</dd></div>)}</dl></>:null}</Modal>}
 {!!download.error&&<Modal title="Download unavailable" description="Your document could not be downloaded." onClose={()=>download.reset()} footer={<Button onClick={()=>download.reset()}>Close</Button>}><ApiErrorState error={download.error}/></Modal>}
 </PersonalPage>;
}
