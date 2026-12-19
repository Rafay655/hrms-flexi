"use client";

import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {usePermissions} from "@/hooks/use-permissions";
import {useQuery} from "@tanstack/react-query";
import {ArrowRight,ChevronDown,ListFilter,RefreshCw,SlidersHorizontal} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import {AppLoader} from "@/components/ui/app-loader";
import {ListingPage,ListingToolbar,ListingTable,ListingActions,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Modal} from "../../connect-central/access/permissions/permission-dialog";
import {useModuleScope} from "@/hooks/use-module-visibility";
import {parseApiError} from "@/lib/api-error";
import {loanHubService} from "@/services/loan-hub";
import {loanStatusMeta,INTEREST_TYPE_LABELS} from "@/lib/loan-hub";
import {applicationMoney as money,applicationDate as date} from "@/lib/loan-application-list";
import {loanEmployeeLabel,filterLoanPage,sortLoanPage,installmentProgress,type LoanRegisterSort} from "@/lib/loan-register";
import type {Loan,LoanStatus} from "@/types/loan-hub";

type Filters={status:LoanStatus|"all";category:"all"|"loan"|"advance";sort:LoanRegisterSort};
const defaults:Filters={status:"all",category:"all",sort:"original"};
const statuses:LoanStatus[]=["approved","disbursed","active","on_hold","closed","closed_via_ff","written_off","cancelled"];
const pageSize=25;
export default function ActiveLoansList(){const {scope}=useModuleScope();return <LoanRegister key={scope} scope={scope}/>;}
function LoanRegister({scope}:{scope:string}){
 const router=useRouter();const {can}=usePermissions();const team=can("loanhub.loan.view-team")||can("loanhub.loan.view-all");
 const [selectedScope,setLoanScope]=useState<"mine"|"team">(()=>team&&!can("loanhub.loan.view-own")?"team":"mine");
 const loanScope=team?selectedScope:"mine";const [page,setPage]=useState(1);const [search,setSearch]=useState("");
 const [filters,setFilters]=useState<Filters>(defaults);const [draft,setDraft]=useState<Filters>(defaults);const [filterOpen,setFilterOpen]=useState(false);const [selected,setSelected]=useState<Loan|null>(null);
 const query=useQuery({queryKey:["loan-hub","loans",scope,loanScope,{page,status:filters.status,category:filters.category}],queryFn:({signal})=>loanHubService.getLoanPage({scope:loanScope,page,...(filters.status!=="all"?{status:filters.status}:{}),...(filters.category!=="all"?{category:filters.category}:{})},signal),retry:false,gcTime:0});
 const loaded=query.data?.items??[];const rows=sortLoanPage(filterLoanPage(loaded,search),filters.sort);
 const meta=query.data?.meta,current=meta?.current_page??page,perPage=meta?.per_page??pageSize;
 const hasNext=query.data?.hasNext??loaded.length>=pageSize;const pages=meta?.last_page??current+(hasNext?1:0);
 const activeFilters=[filters.status!=="all",filters.category!=="all",filters.sort!=="original"].filter(Boolean).length;
 const error=query.isError?parseApiError(query.error):null;
 return <ListingPage title="Loans" search={search} onSearch={setSearch} searchPlaceholder="Search this page…">
 {team&&<nav aria-label="Loan scope" className="flex gap-1 border-b border-border">{(["mine","team"] as const).map(value=><button key={value} type="button" aria-pressed={loanScope===value} className="border-b-2 border-transparent px-4 py-2 text-sm aria-pressed:border-primary aria-pressed:bg-primary/5" onClick={()=>{setLoanScope(value);setPage(1);setSearch("");}}>{value==="mine"?"My loans":"Team loans"}</button>)}</nav>}
 <p className="text-sm leading-6 text-muted-foreground">Track loan balances, monthly installments and repayment progress across approved, active and historical accounts.</p>
 <section className="border border-border bg-background">
 <ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={open=>{setFilterOpen(open);if(open)setDraft(filters);}}><PopoverTrigger asChild><Button variant="outline" className={listingButton+" border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5"/>Filter{activeFilters>0&&` (${activeFilters})`}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 rounded-none font-sidebar"><form className="space-y-4" onSubmit={event=>{event.preventDefault();setFilters(draft);setPage(1);setFilterOpen(false);}}><h2 className="text-sm font-semibold text-primary">Filter loans</h2>
 <div className="space-y-1.5"><label htmlFor="loan-register-status" className="text-sm font-medium">Status</label><SearchableSelect id="loan-register-status" value={draft.status} onChange={value=>setDraft(previous=>({...previous,status:value as Filters["status"]}))} options={[{value:"all",label:"All statuses"},...statuses.map(status=>({value:status,label:loanStatusMeta(status).label}))]} allowAll={false} icon={ListFilter} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar"/></div>
 <div className="space-y-1.5"><label htmlFor="loan-register-category" className="text-sm font-medium">Category</label><SearchableSelect id="loan-register-category" value={draft.category} onChange={value=>setDraft(previous=>({...previous,category:value as Filters["category"]}))} options={[{value:"all",label:"All categories"},{value:"loan",label:"Loan"},{value:"advance",label:"Advance"}]} allowAll={false} icon={ListFilter} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar"/></div>
 <div className="space-y-1.5"><label htmlFor="loan-register-sort" className="text-sm font-medium">Sort current page</label><SearchableSelect id="loan-register-sort" value={draft.sort} onChange={value=>setDraft(previous=>({...previous,sort:value as LoanRegisterSort}))} options={[{value:"original",label:"Server order (newest first)"},{value:"reference",label:"Loan number"},{value:"principal",label:"Principal: highest first"},{value:"outstanding",label:"Outstanding: highest first"},{value:"installment",label:"Installment: highest first"},{value:"type",label:"Loan type"},{value:"status",label:"Status"}]} allowAll={false} icon={ListFilter} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar"/></div>
 <div className="flex gap-2"><Button type="submit" className={listingButton}>Apply filters</Button><Button type="button" variant="outline" className={listingButton} onClick={()=>{setFilters(defaults);setDraft(defaults);setPage(1);setFilterOpen(false);}}>Clear filters</Button></div></form></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh loans" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button asChild variant="outline" className={listingButton}><Link href="/loan-hub/applications">Applications<ArrowRight className="size-3.5"/></Link></Button>}/>
 <p className="border-b border-border bg-muted/15 px-4 py-2 text-xs leading-5 text-muted-foreground">Status and category filter the loan register. Search and sorting check the loaded page.</p>
 {error?<div role="alert" className="space-y-3 p-6 text-sm"><p className="text-destructive">{error.status===403?"You do not have access to the loan register for this company.":error.message}</p>{error.status!==403&&<Button variant="outline" className={listingButton} onClick={()=>void query.refetch()}>Retry</Button>}</div>:<><ListingTable rows={rows} rowKey={row=>row.uuid} loading={query.isPending?<AppLoader label="Loading loans…"/>:undefined} empty={search||activeFilters?"No loans match the current search or filters.":page>1?"No more loans on this page. Use Previous page to return.":"No loan accounts found. Approved loan records appear here when available."} columns={[
 {key:"sr",label:"Sr.",className:"w-16",render:row=>(current-1)*perPage+loaded.indexOf(row)+1},
 {key:"number",label:"Loan",className:"whitespace-nowrap",render:row=><Link href={`/loan-hub/${row.uuid}`} className="font-medium text-primary underline-offset-4 hover:underline">{row.loan_number||"Loan record"}</Link>},
 {key:"employee",label:"Employee",className:"max-w-52",render:row=><div className="max-w-48"><p title={loanEmployeeLabel(row)} className="truncate font-medium">{loanEmployeeLabel(row)}</p>{row.employee?.name&&row.employee.code&&<p className="mt-1 text-xs text-muted-foreground">{row.employee.code}</p>}</div>},
 {key:"type",label:"Type",className:"max-w-44",render:row=><div className="max-w-40"><p title={row.loan_type?.name} className="truncate text-muted-foreground">{row.loan_type?.name||"—"}</p>{row.category&&<p className="mt-1 text-[11px] capitalize text-muted-foreground">{row.category}</p>}</div>},
 {key:"principal",label:"Principal",className:"whitespace-nowrap text-right",render:row=><span className="tabular-nums">{money(row.principal_amount)}</span>},
 {key:"balance",label:"Outstanding",className:"whitespace-nowrap text-right",render:row=><span className="font-medium tabular-nums text-primary">{money(row.outstanding_balance)}</span>},
 {key:"installment",label:"Monthly installment",className:"whitespace-nowrap text-right",render:row=><span className="tabular-nums text-muted-foreground">{money(row.emi_amount)}</span>},
 {key:"progress",label:"Installments paid",className:"min-w-36",render:row=><InstallmentProgress loan={row}/>},
 {key:"status",label:"Status",className:"w-36",render:row=><LoanState status={row.status}/>},
 {key:"actions",label:"Actions",className:"w-20 text-center",render:row=><ListingActions label={row.loan_number||"loan record"} actions={[{label:"Quick view",onSelect:()=>setSelected(row)},{label:"Open loan record",onSelect:()=>router.push(`/loan-hub/${row.uuid}`)}]}/>}
 ]}/>{!query.isPending&&<><ListingPagination page={current} pages={Math.max(current,pages)} lastPageKnown={!!meta} total={meta?.total} count={loaded.length} size={perPage} onPage={setPage} onSize={()=>{}} sizeDisabled disabled={query.isFetching}/><p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">{meta?"Page size is controlled by the current API.":"The API did not return pagination totals. Previous/next uses the returned page; a full page may have more results."}</p></>}</>}
 </section>
 {selected&&<Modal title={selected.loan_number||"Loan record"} description="Loan summary. Open the full record for transactions, schedules and available actions." onClose={()=>setSelected(null)} footer={<><Button variant="outline" onClick={()=>setSelected(null)}>Close</Button><Button asChild><Link href={`/loan-hub/${selected.uuid}`}>Open loan record<ArrowRight className="size-3.5"/></Link></Button></>}>
 <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/20 p-4"><div><p className="text-xs text-muted-foreground">Outstanding balance</p><p className="mt-1 text-2xl font-semibold tabular-nums text-primary">{money(selected.outstanding_balance)}</p></div><LoanState status={selected.status}/></div>
 <div className="grid grid-cols-2 gap-3"><div className="border border-border p-3"><p className="text-xs text-muted-foreground">Original principal</p><p className="mt-1 text-base font-semibold tabular-nums">{money(selected.principal_amount)}</p></div><div className="border border-border p-3"><p className="text-xs text-muted-foreground">Monthly installment</p><p className="mt-1 text-base font-semibold tabular-nums">{money(selected.emi_amount)}</p></div></div>
 <div className="space-y-3 border border-border p-4"><h3 className="text-sm font-semibold">Installment completion</h3><InstallmentProgress loan={selected}/><p className="text-xs leading-5 text-muted-foreground">Based on completed installments, not the percentage of money recovered.</p></div>
 <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2">{[["Employee",loanEmployeeLabel(selected)],["Loan type",selected.loan_type?.name||"—"],["Amount paid",money(selected.amount_paid)],["Total repayable",money(selected.total_repayable)],["Tenure",selected.tenure_months!=null?`${selected.tenure_months} months`:"—"],["Interest",INTEREST_TYPE_LABELS[selected.interest_type]??selected.interest_type??"—"],["Disbursed",date(selected.disbursement_date)],["Recovery starts",date(selected.recovery_start_date)],["Expected closure",date(selected.expected_closure_date)],["Actual closure",date(selected.actual_closure_date)]].map(([label,value])=><div key={label} className="min-w-0 border-b border-border pb-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}</dl>
 </Modal>}
 </ListingPage>;
}
function LoanState({status}:{status:LoanStatus}){const label=loanStatusMeta(status).label;const tone=status==="written_off"?"border-destructive/20 bg-destructive/5 text-destructive":status==="active"||status==="disbursed"?"border-emerald-200 bg-emerald-50 text-emerald-800":status==="on_hold"||status==="approved"?"border-brand-500/40 bg-brand-500/15 text-primary":"border-border bg-muted/40 text-muted-foreground";return <span title={label} className={`block max-w-32 truncate border px-2 py-1 text-xs font-medium ${tone}`}>{label}</span>;}
function InstallmentProgress({loan}:{loan:Loan}){const progress=installmentProgress(loan);return <div className="min-w-28 space-y-2">{progress===null?<p className="text-xs text-muted-foreground">—</p>:<><div className="flex justify-between gap-3 text-xs tabular-nums"><span>{loan.emis_paid} / {loan.total_emis}</span><span className="text-muted-foreground">{progress}%</span></div><div role="progressbar" aria-label="Installments completed" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden bg-primary/10"><div style={{width:`${progress}%`}} className="h-full bg-primary"/></div></>}</div>;}
