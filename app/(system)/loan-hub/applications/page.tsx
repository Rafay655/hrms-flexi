"use client";

import {usePermissions} from "@/hooks/use-permissions";
import {useDebouncedValue} from "@/lib/use-expense-list";
import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useQuery} from "@tanstack/react-query";
import {RefreshCw,SlidersHorizontal,ChevronDown,ListFilter,ArrowRight} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import {AppLoader} from "@/components/ui/app-loader";
import {ListingPage,ListingToolbar,ListingTable,ListingActions,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Modal} from "../../connect-central/access/permissions/permission-dialog";
import {NewLoanApplicationButton} from "../_components/NewLoanApplication";
import {loanHubService} from "@/services/loan-hub";
import {applicationStatusMeta,INTEREST_TYPE_LABELS} from "@/lib/loan-hub";
import {applicationMoney,applicationDate,applicationEmployeeLabel,searchApplications,sortApplications,type ApplicationSort} from "@/lib/loan-application-list";
import {useModuleScope} from "@/hooks/use-module-visibility";
import {parseApiError} from "@/lib/api-error";
import type {ApplicationStatus,LoanApplication} from "@/types/loan-hub";

type Tab="mine"|"team"|"pending";
type Filters={status:ApplicationStatus|"all";from:string;to:string;sort:ApplicationSort};
const emptyFilters:Filters={status:"all",from:"",to:"",sort:"original"};
const statuses:ApplicationStatus[]=["draft","submitted","pending_l1","pending_l2","approved","revision_requested","rejected","cancelled"];
const SERVER_PAGE_SIZE=20;

export default function LoanApplicationsList(){const {scope}=useModuleScope();return <Applications key={scope} scope={scope}/>;}
function Applications({scope}:{scope:string}){
 const router=useRouter();
 const {can}=usePermissions();
 const team=can("loanhub.loan.view-team")||can("loanhub.loan.view-all");
 const approver=can("loanhub.approval.l1")||can("loanhub.approval.l2");
 const [selectedTab,setTab]=useState<Tab>(()=>can("loanhub.loan.view-own")||!team?"mine":"team");
 const tab=selectedTab==="team"&&!team||selectedTab==="pending"&&!approver?"mine":selectedTab;const [page,setPage]=useState(1);const [search,setSearch]=useState("");
 const [filters,setFilters]=useState<Filters>(emptyFilters);const [draft,setDraft]=useState<Filters>(emptyFilters);
 const [filterOpen,setFilterOpen]=useState(false);const [filterError,setFilterError]=useState<string|null>(null);
 const [viewItem,setViewItem]=useState<LoanApplication|null>(null);
 const term=useDebouncedValue(search.trim());
 const query=useQuery({queryKey:["loan-hub",tab!=="pending"?"applications":"approvals",scope,tab,{page,term:tab==="pending"?undefined:term,status:tab!=="pending"?filters.status:undefined,from:filters.from,to:filters.to}],queryFn:({signal})=>tab!=="pending"?loanHubService.getApplicationPage({scope:tab,page,per_page:SERVER_PAGE_SIZE,search:term||undefined,...(filters.status!=="all"?{status:filters.status}:{}),...(filters.from?{from:filters.from}:{}),...(filters.to?{to:filters.to}:{})},signal):loanHubService.getPendingApprovalPage(page,signal),retry:false,gcTime:0});
 const loaded=query.data?.items??[];
 const statusRows=tab==="pending"&&filters.status!=="all"?loaded.filter(row=>row.status===filters.status):loaded;
 const rows=sortApplications(tab==="pending"?searchApplications(statusRows,search):statusRows,filters.sort);
 const meta=query.data?.meta;const current=meta?.current_page??page;const perPage=meta?.per_page??SERVER_PAGE_SIZE;
 const hasNext=query.data?.hasNext??loaded.length>=SERVER_PAGE_SIZE;
 const pages=meta?.last_page??current+(hasNext?1:0);
 const error=query.isError?parseApiError(query.error):null;
 const activeFilters=(filters.status!=="all"?1:0)+(filters.from?1:0)+(filters.to?1:0)+(filters.sort!=="original"?1:0);
 function changeTab(value:Tab){setTab(value);setPage(1);setFilters(emptyFilters);setDraft(emptyFilters);setFilterError(null);setSearch("");setViewItem(null);}
 return <ListingPage title="Loan applications" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search applications…">
 <p className="text-sm leading-6 text-muted-foreground">Review employee loan and advance requests, track their progress and open applications for the next action.</p>
 <nav aria-label="Loan application views" className="flex gap-1 overflow-x-auto border-b border-border bg-background">{[{value:"mine" as const,label:"My requests",visible:true},{value:"team" as const,label:"Team requests",visible:team},{value:"pending" as const,label:"My approvals",visible:approver}].filter(item=>item.visible).map(item=><button key={item.value} type="button" aria-current={tab===item.value?"page":undefined} onClick={()=>changeTab(item.value)} className={`inline-flex h-11 shrink-0 items-center border-b-2 px-4 text-[length:var(--ui-control-size)] font-medium transition-colors ${tab===item.value?"border-primary bg-gradient-to-b from-primary/[0.035] to-accent/15 text-primary":"border-transparent text-muted-foreground hover:bg-muted/30 hover:text-primary"}`}>{item.label}</button>)}</nav>
 <section className="border border-border bg-background">
 <ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={open=>{setFilterOpen(open);if(open){setDraft(filters);setFilterError(null);}}}><PopoverTrigger asChild><Button variant="outline" className={listingButton+" border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5"/>Filter{activeFilters>0&&` (${activeFilters})`}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none font-sidebar"><form noValidate className="space-y-4" onSubmit={event=>{event.preventDefault();if(draft.from&&draft.to&&draft.from>draft.to){setFilterError("To date must be on or after From date.");return;}setFilters(draft);setPage(1);setFilterOpen(false);}}><h2 className="text-sm font-semibold text-primary">Filter applications</h2><div className="space-y-1.5"><label htmlFor="loan-status-filter" className="text-sm font-medium">Status</label><SearchableSelect id="loan-status-filter" value={draft.status} onChange={value=>setDraft(previous=>({...previous,status:value as Filters["status"]}))} options={[{value:"all",label:"All statuses"},...(tab==="pending"?statuses.filter(status=>status==="pending_l1"||status==="pending_l2"):statuses).map(status=>({value:status,label:status==="revision_requested"?"Revision requested":applicationStatusMeta(status).label}))]} allowAll={false} icon={ListFilter} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar"/></div>
 {tab!=="pending"?<div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><label htmlFor="loan-date-from" className="text-xs font-medium">From date</label><Input id="loan-date-from" type="date" value={draft.from} onChange={event=>{setDraft(previous=>({...previous,from:event.target.value}));setFilterError(null);}} className="h-9 rounded-none"/></div><div className="space-y-1.5"><label htmlFor="loan-date-to" className="text-xs font-medium">To date</label><Input id="loan-date-to" type="date" value={draft.to} aria-invalid={!!filterError} onChange={event=>{setDraft(previous=>({...previous,to:event.target.value}));setFilterError(null);}} className="h-9 rounded-none"/></div></div>:<p className="text-xs leading-5 text-muted-foreground">This is the legacy approval queue. Status filtering checks the returned page.</p>}
 <div className="space-y-1.5"><label htmlFor="loan-sort-filter" className="text-sm font-medium">Sort current page</label><SearchableSelect id="loan-sort-filter" value={draft.sort} onChange={value=>setDraft(previous=>({...previous,sort:value as ApplicationSort}))} options={[{value:"original",label:"Server order (newest first)"},{value:"reference",label:"Application number"},{value:"amount-asc",label:"Amount: low to high"},{value:"amount-desc",label:"Amount: high to low"},{value:"type",label:"Loan type"},{value:"status",label:"Status"}]} allowAll={false} icon={ListFilter} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar"/></div>
 {filterError&&<p role="alert" className="text-xs text-destructive">{filterError}</p>}<div className="flex gap-2"><Button type="submit" className={listingButton}>Apply filters</Button><Button type="button" variant="outline" className={listingButton} onClick={()=>{setFilters(emptyFilters);setDraft(emptyFilters);setPage(1);setFilterError(null);setFilterOpen(false);}}>Clear filters</Button></div></form></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh applications" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<NewLoanApplicationButton/>}/>
 <div className="border-b border-border bg-muted/15 px-4 py-2 text-xs leading-5 text-muted-foreground">{tab==="pending"?"Applications returned by your approval queue. Workflow-owned requests may be handled in a separate workflow inbox.":"Search and filters apply within the selected request scope."}</div>
 {error?<div role="alert" className="space-y-3 p-6 text-sm"><p className="text-destructive">{error.status===403?"You do not have access to this application list or approval queue.":error.message}</p>{error.status!==403&&<Button variant="outline" className={listingButton} onClick={()=>void query.refetch()}>Retry</Button>}</div>:<><ListingTable rows={rows} rowKey={row=>row.uuid} loading={query.isPending?<AppLoader label={tab==="pending"?"Loading approval queue…":"Loading loan applications…"}/>:undefined} empty={search||activeFilters?"No applications match the current search or filters.":page>1?"No more applications on this page. Use Previous page to return.":tab==="pending"?"No applications are waiting in your approval queue.":"No loan applications yet."} columns={[
 {key:"sr",label:"Sr.",className:"w-16",render:row=>(current-1)*perPage+loaded.indexOf(row)+1},
 {key:"reference",label:"Application",render:row=><Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/loan-hub/applications/${row.uuid}`}>{row.application_number||"Draft application"}</Link>},
 {key:"employee",label:"Employee",className:"max-w-56",render:row=><div className="max-w-52"><p title={applicationEmployeeLabel(row)} className="truncate font-medium">{applicationEmployeeLabel(row)}</p>{row.employee?.name&&row.employee.code&&<p className="mt-1 text-xs text-muted-foreground">{row.employee.code}</p>}</div>},
 {key:"type",label:"Loan type",className:"max-w-48",render:row=><span title={row.loan_type?.name} className="block max-w-44 truncate text-muted-foreground">{row.loan_type?.name||"—"}</span>},
 {key:"amount",label:"Requested amount",className:"whitespace-nowrap text-right",render:row=><span className="font-medium tabular-nums">{applicationMoney(row.requested_amount)}</span>},
 {key:"tenure",label:"Tenure",className:"whitespace-nowrap",render:row=><span className="tabular-nums text-muted-foreground">{row.requested_tenure_months} months</span>},
 {key:"created",label:"Created",className:"whitespace-nowrap",render:row=><span className="text-muted-foreground">{applicationDate(row.created_at)}</span>},
 {key:"status",label:"Status",className:"w-36",render:row=><Status status={row.status}/>},
 {key:"actions",label:"Actions",className:"w-20 text-center",render:row=><ListingActions label={row.application_number||"draft application"} actions={[{label:"Quick view",onSelect:()=>setViewItem(row)},{label:"Open application",onSelect:()=>router.push(`/loan-hub/applications/${row.uuid}`)}]}/>}
 ]}/>{!query.isPending&&<><ListingPagination page={current} pages={Math.max(current,pages)} lastPageKnown={!!meta} total={meta?.total} count={loaded.length} size={perPage} onPage={setPage} onSize={()=>{}} sizeDisabled disabled={query.isFetching}/><p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">{meta?"Page size is controlled by the current API.":"The API did not return pagination totals. Previous/next uses the returned page; a full page may have more results."}</p></>}</>}
 </section>
 {viewItem&&<Modal title={viewItem.application_number||"Draft application"} description="Application summary. Open the full record for the approval history and available actions." onClose={()=>setViewItem(null)} footer={<><Button variant="outline" onClick={()=>setViewItem(null)}>Close</Button><Button asChild><Link href={`/loan-hub/applications/${viewItem.uuid}`}>Open application<ArrowRight className="size-3.5"/></Link></Button></>}>
 <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/20 p-4"><div><p className="text-xs text-muted-foreground">Requested amount</p><p className="mt-1 text-2xl font-semibold tabular-nums text-primary">{applicationMoney(viewItem.requested_amount)}</p></div><Status status={viewItem.status}/></div>
 <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2">{[["Employee",applicationEmployeeLabel(viewItem)],["Loan type",viewItem.loan_type?.name||"—"],["Requested tenure",`${viewItem.requested_tenure_months} months`],["Approved amount",applicationMoney(viewItem.approved_amount)],["Approved tenure",viewItem.approved_tenure_months!=null?`${viewItem.approved_tenure_months} months`:"—"],["Interest",INTEREST_TYPE_LABELS[viewItem.interest_type]??viewItem.interest_type],["Created",applicationDate(viewItem.created_at)],["Submitted",applicationDate(viewItem.submitted_at)]].map(([label,value])=><div key={label} className="min-w-0 border-b border-border pb-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}</dl>
 <div className="space-y-2"><h3 className="text-sm font-semibold">Purpose</h3><p className="whitespace-pre-wrap break-words border border-border p-3 text-sm leading-6">{viewItem.purpose||"—"}{viewItem.purpose_detail?`
${viewItem.purpose_detail}`:""}</p></div>
 {viewItem.revision_notes&&<div className="border border-brand-500/40 bg-brand-500/10 p-3 text-sm"><p className="font-medium">Revision requested</p><p className="mt-1 whitespace-pre-wrap break-words">{viewItem.revision_notes}</p></div>}
 {viewItem.rejection_reason&&<div className="border border-destructive/20 bg-destructive/5 p-3 text-sm"><p className="font-medium text-destructive">Rejection reason</p><p className="mt-1 whitespace-pre-wrap break-words">{viewItem.rejection_reason}</p></div>}
 {viewItem.approval_owner==="system_flex"&&<p className="border border-border bg-muted/20 p-3 text-xs leading-5 text-muted-foreground">Approval is managed by the workflow engine. Legacy approval buttons may not apply to this request.</p>}
 </Modal>}
 </ListingPage>;
}
function Status({status}:{status:ApplicationStatus}){const meta=applicationStatusMeta(status);const label=status==="revision_requested"?"Revision requested":meta.label;return <span title={label} className={`block max-w-32 truncate border px-2 py-1 text-xs font-medium ${status==="rejected"?"border-destructive/20 bg-destructive/5 text-destructive":status==="approved"?"border-emerald-200 bg-emerald-50 text-emerald-800":status.startsWith("pending")||status==="revision_requested"?"border-brand-500/40 bg-brand-500/15 text-primary":"border-border bg-muted/40 text-muted-foreground"}`}>{label}</span>;}
