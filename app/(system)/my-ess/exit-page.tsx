"use client";

import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw } from "lucide-react";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AppLoader } from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import { ListingPage, ListingTable, ListingToolbar, ListingPagination, listingButton } from "@/components/shared/listing-ui";
import { ExitEvidence } from "@/components/exit-evidence";
import { parseApiError } from "@/lib/api-error";
import { applicationMoney } from "@/lib/loan-application-list";
import { essProfileService } from "@/services/ess-profile.service";
import { essExitService, exitLabel, exitDate, type ResignationPayload } from "@/services/ess-exit.service";
import { Modal } from "../connect-central/access/permissions/permission-dialog";

const reasons = ["better_opportunity","personal","health","performance","misconduct","restructuring","retirement","other"];
const today = () => new Date().toLocaleDateString("en-CA");

export function EssExitPage() {
  const { scope } = useModuleScope();
  return <MyExit key={scope} scope={scope} />;
}

function MyExit({ scope }: { scope: string }) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(15);
  const [search, setSearch] = useState("");
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<string>();
  const list = useQuery({
    queryKey: ["ess-exits", scope, page, size],
    queryFn: ({ signal }) => essExitService.list(page, size, signal),
    retry: false,
  });
  const rows = (list.data?.items ?? []).filter(row =>
    [row.exit_type,row.status,row.status_label,row.exit_reason].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const meta = list.data?.pagination;
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["ess-exits", scope] }),
      client.invalidateQueries({ queryKey: ["ess-request-tracker"] }),
      client.invalidateQueries({ queryKey: ["ess-approvals"] }),
    ]);
  };
  return <ListingPage title="My Exit / Resignation" search={search} onSearch={setSearch} searchPlaceholder="Search this page…">
    <p className="text-sm text-muted-foreground">Track your resignation, notice period, clearance and final settlement.</p>
    <section className="min-w-0 border border-border bg-background">
      <ListingToolbar filters={<Button variant="outline" size="icon" className={listingButton}
        aria-label="Refresh my exits" disabled={list.isFetching} onClick={() => void refresh()}><RefreshCw className="size-3.5" /></Button>}
        actions={<Button className={listingButton} onClick={() => setCreate(true)}><Plus className="size-4" />Submit resignation</Button>} />
      {list.error ? <div className="p-4"><ExitError error={list.error} retry={() => void list.refetch()} /></div> :
        <ListingTable rows={rows} rowKey={row => row.id} empty={search ? "No requests match your search on this page." : "You have no exit requests."}
          loading={list.isPending ? <AppLoader label="Loading your exit requests…" /> : undefined}
          columns={[
            { key:"sr",label:"Sr.",className:"w-14",render:(_,index)=>(page-1)*size+index+1 },
            { key:"type",label:"Request",render:row=><span className="font-medium">{exitLabel(row.exit_type)}</span> },
            { key:"submitted",label:"Initiation date",className:"whitespace-nowrap",render:row=>exitDate(row.resignation_date) },
            { key:"notice",label:"Notice period",render:row=>row.notice_period_waived?"Waived":row.notice_period_days+" days" },
            { key:"last",label:"Last working date",className:"whitespace-nowrap",render:row=>exitDate(row.last_working_date) },
            { key:"status",label:"Status",render:row=><span className="inline-block max-w-40 truncate border border-primary/15 bg-primary/5 px-2 py-1 text-xs" title={row.status_label||exitLabel(row.status)}>{row.status_label||exitLabel(row.status)}</span> },
            { key:"view",label:"Action",className:"w-24 text-center",render:row=><Button variant="outline" className={listingButton} onClick={()=>setSelected(row.id)}>View details</Button> },
          ]} />}
      {meta && !list.isError && <ListingPagination page={meta.current_page} pages={meta.last_page} size={meta.per_page}
        total={meta.total} count={list.data?.items.length??0} onPage={setPage}
        onSize={value=>{setSize(value);setPage(1);}} disabled={list.isFetching} />}
    </section>
    {create && <Resignation scope={scope} close={()=>setCreate(false)} saved={id=>{setCreate(false);setSelected(id);void refresh();}} />}
    {selected && <ExitDetail key={selected} id={selected} scope={scope} close={()=>setSelected(undefined)} refresh={refresh} />}
  </ListingPage>;
}

export function ExitError({ error, retry }: { error: unknown; retry?: () => void }) {
  const issue = parseApiError(error);
  return <div role="alert" className="space-y-2 text-sm">
    <p className="whitespace-pre-line text-destructive">{issue.message}</p>
    {issue.code==="ESS_EMPLOYEE_NOT_LINKED" && <p>Contact HR to link your employee profile.</p>}
    {Object.entries(issue.fieldErrors).map(([key,messages])=><p key={key} className="text-destructive">{key.replaceAll("_"," ")} · {messages.join(" ")}</p>)}
    {issue.requestId && <p className="text-xs text-muted-foreground">Request reference {issue.requestId}</p>}
    {retry && <Button variant="outline" className={listingButton} onClick={retry}>Retry</Button>}
  </div>;
}

function Resignation({scope,close,saved}:{scope:string;close:()=>void;saved:(id:string)=>void}) {
  const identity=useQuery({queryKey:["ess-exit-identity",scope],queryFn:({signal})=>essProfileService.profile(signal),retry:false,gcTime:0});
  const [form,setForm]=useState({resignation_date:today(),last_working_date:"",notice_period_days:"30",exit_reason:"personal",exit_reason_detail:""});
  const [confirm,setConfirm]=useState<ResignationPayload>();
  const [blocked,setBlocked]=useState(false);
  const lock=useRef(false);
  const save=useMutation({
    mutationFn:(payload:ResignationPayload)=>essExitService.create(payload),retry:false,
    onSuccess:record=>saved(record.id),
    onError:error=>{
      setConfirm(undefined);
      const issue=parseApiError(error);
      setBlocked(issue.status!==422||!Object.keys(issue.fieldErrors).length);
    },
    onSettled:()=>{lock.current=false;},
  });
  const valid=Boolean(identity.data?.employee.uuid && form.resignation_date && form.last_working_date &&
    form.last_working_date>=form.resignation_date && Number.isInteger(Number(form.notice_period_days)) &&
    Number(form.notice_period_days)>=0 && form.exit_reason_detail.trim().length>0 && form.exit_reason_detail.length<=1000);
  return <Modal title="Submit resignation" description="Your request will follow the company's configured approval process."
    busy={save.isPending} onClose={close} footer={<>
      <Button variant="outline" onClick={close} disabled={save.isPending}>Close</Button>
      {confirm ? <><Button variant="outline" disabled={save.isPending} onClick={()=>setConfirm(undefined)}>Back</Button>
        <Button disabled={save.isPending} onClick={()=>{if(lock.current)return;lock.current=true;save.mutate(confirm);}}>{save.isPending?"Submitting…":"Confirm resignation"}</Button></> :
        <Button type="submit" form="ess-resignation" disabled={!valid||blocked}>Review resignation</Button>}
    </>}>
    {identity.isPending ? <AppLoader label="Loading your employee identity…" /> : identity.error ? <ExitError error={identity.error} retry={()=>void identity.refetch()} /> : (
      <form id="ess-resignation" className="space-y-4" onSubmit={event=>{
        event.preventDefault();
        if(valid&&!blocked&&identity.data)setConfirm({employee_id:identity.data.employee.uuid,exit_type:"resignation",initiated_by:"employee",
          ...form,notice_period_days:Number(form.notice_period_days),exit_reason_detail:form.exit_reason_detail.trim()});
      }}>
        {confirm ? <div className="space-y-3 text-sm"><p>Confirm submission of your resignation for review.</p>
          <dl className="grid gap-3 sm:grid-cols-2">{[["Employee",identity.data?.employee.name],["Last working date",exitDate(confirm.last_working_date)],["Notice period",confirm.notice_period_days+" days"]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}</dl>
        </div> : <fieldset disabled={blocked} className="space-y-4">
          <p className="border border-border bg-muted/20 p-3 text-sm">{identity.data?.employee.name}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Resignation date" id="resignation-date"><Input id="resignation-date" type="date" required value={form.resignation_date} onChange={e=>setForm({...form,resignation_date:e.target.value})} /></Field>
            <Field label="Notice period (days)" id="notice-days"><Input id="notice-days" type="number" required min="0" step="1" value={form.notice_period_days} onChange={e=>setForm({...form,notice_period_days:e.target.value})} /></Field>
            <Field label="Last working date" id="resignation-last-day"><Input id="resignation-last-day" type="date" required min={form.resignation_date} value={form.last_working_date} onChange={e=>setForm({...form,last_working_date:e.target.value})} /></Field>
            <Field label="Primary reason" id="resignation-reason"><SearchableSelect id="resignation-reason" widthClass="w-full" allowAll={false} value={form.exit_reason} options={reasons.map(value=>({value,label:exitLabel(value)}))} onChange={value=>setForm({...form,exit_reason:value})} /></Field>
          </div>
          <Field label="Reason details" id="resignation-details"><Textarea id="resignation-details" required maxLength={1000} rows={3} value={form.exit_reason_detail} onChange={e=>setForm({...form,exit_reason_detail:e.target.value})} /></Field>
        </fieldset>}
      </form>
    )}
    {save.error&&<><ExitError error={save.error}/><p className="text-sm text-muted-foreground">Retain these details and ask HR to review the configuration or request state before submitting again.</p></>}
  </Modal>;
}

function ExitDetail({id,scope,close,refresh}:{id:string;scope:string;close:()=>void;refresh:()=>Promise<unknown>}) {
  const client=useQueryClient();
  const [cancelOpen,setCancelOpen]=useState(false);
  const [reason,setReason]=useState("");
  const [cancelBlocked,setCancelBlocked]=useState(false);
  const [openedAt] = useState(() => Date.now());
  const lock=useRef(false);
  const detail=useQuery({queryKey:["ess-exit",scope,id],queryFn:({signal})=>essExitService.detail(id,signal),retry:false,gcTime:0});
  const clearance=useQuery({queryKey:["ess-exit-clearance",scope,id],queryFn:({signal})=>essExitService.clearance(id,signal),enabled:detail.isSuccess,retry:false,gcTime:0});
  const settlements=useQuery({queryKey:["ess-exit-settlements",scope],queryFn:({signal})=>essExitService.settlements(signal),enabled:detail.isSuccess,retry:false,gcTime:0});
  const cancel=useMutation({mutationFn:()=>essExitService.cancel(id,reason),retry:false,
    onSuccess:async()=>{setCancelOpen(false);await Promise.all([refresh(),client.invalidateQueries({queryKey:["ess-exit",scope,id]})]);},
    onError:()=>{setCancelBlocked(true);void detail.refetch();},
    onSettled:()=>{lock.current=false;},
  });
  const record=detail.data;
  const hours=record?.created_at ? (openedAt-new Date(record.created_at).getTime())/3600000 : NaN;
  const canCancel=record?.status==="initiated"&&Number.isFinite(hours)&&hours>=0&&hours<=24;
  return <Modal title="My exit request" description={record?exitLabel(record.exit_type):"Exit details"} busy={cancel.isPending} onClose={close}
    footer={<><Button variant="outline" onClick={close} disabled={cancel.isPending}>Close</Button>
      {canCancel&&!cancelOpen&&<Button variant="outline" onClick={()=>setCancelOpen(true)}>Cancel request</Button>}
      {cancelOpen&&<Button variant="destructive" disabled={cancel.isPending||cancelBlocked} onClick={()=>{if(lock.current)return;lock.current=true;cancel.mutate();}}>Confirm cancellation</Button>}
    </>}>
    {detail.isPending?<AppLoader label="Loading exit details…"/>:detail.error?<ExitError error={detail.error} retry={()=>void detail.refetch()}/>:record&&<>
      {cancelOpen&&<div className="space-y-2 border border-border p-3"><p className="text-sm">Confirm cancellation of this resignation request.</p>
        <Label htmlFor="exit-cancel-reason">Reason (optional)</Label><Textarea id="exit-cancel-reason" value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)} disabled={cancel.isPending||cancelBlocked}/></div>}
      {cancel.error&&<ExitError error={cancel.error}/>}
      <dl className="grid gap-3 sm:grid-cols-3">{[["Notice period",record.notice_period_days+" days"],["Last working date",exitDate(record.last_working_date)],["Status",record.status_label||exitLabel(record.status)]].map(([label,value])=><div key={label} className="border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-medium">{value}</dd></div>)}</dl>
      <DetailSection title="Clearance checklist">
        {clearance.isPending?<AppLoader variant="inline" label="Loading clearance…"/>:clearance.error?<ExitError error={clearance.error} retry={()=>void clearance.refetch()}/>:clearance.data&&<>
          <AssetClearance value={clearance.data.asset_clearance} />
          <p className="mb-3 text-sm">Clearance {clearance.data.clearance_percentage??"—"}% · {clearance.data.all_blocking_resolved===true?"All blocking items resolved":"Blocking clearance remains unresolved"}</p>
          {clearance.data.items.length?<ul className="divide-y divide-border">{clearance.data.items.map(item=><li key={item.id} className="space-y-1 py-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-medium">{item.item?.name||"Clearance item"}{item.item?.is_blocking?" · Required":""}</p><span className="text-xs text-muted-foreground">{exitLabel(item.status)}</span></div>
            {item.remarks&&<p className="text-xs text-muted-foreground">{item.remarks}</p>}
            {item.waive_reason&&<p className="text-xs text-muted-foreground">{item.waive_reason}</p>}
          </li>)}</ul>:<p className="text-sm text-muted-foreground">No clearance items were returned.</p>}
        </>}
      </DetailSection>
      <DetailSection title="Your settlement records">
        {settlements.isPending?<AppLoader variant="inline" label="Loading settlement…"/>:settlements.error?<ExitError error={settlements.error} retry={()=>void settlements.refetch()}/>:<>
          {settlements.data?.length?<div className="space-y-4">{settlements.data.map(settlement=><div key={settlement.id} className="border border-border p-3">
            <p className="mb-3 text-sm font-medium">{exitLabel(settlement.status)} · Last working date {exitDate(settlement.last_working_date)}</p>
            <dl className="grid gap-3 sm:grid-cols-3">{[["Earnings",settlement.total_earnings],["Deductions",settlement.total_deductions],["Net settlement",settlement.net_settlement]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{applicationMoney(value)}</dd></div>)}</dl>
          </div>)}</div>:<p className="text-sm text-muted-foreground">No settlement has been made available.</p>}
        </>}
      </DetailSection>
      <DetailSection title="Decision evidence & history"><ExitEvidence record={record}/></DetailSection>
    </>}
  </Modal>;
}
function Field({label,id,children}:{label:string;id:string;children:ReactNode}) {return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>;}
function DetailSection({title,children}:{title:string;children:ReactNode}) {return <section className="border-t border-border pt-4"><h2 className="mb-3 text-sm font-semibold text-primary">{title}</h2>{children}</section>;}

function AssetClearance({value}:{value:unknown}) {
  const entries = value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).filter(([,item])=>item!==null&&["string","number","boolean"].includes(typeof item)) : [];
  return <div className="mb-3 border border-border p-3">
    <h3 className="text-xs font-semibold text-primary">Asset clearance</h3>
    {entries.length ? <dl className="mt-2 grid gap-2 sm:grid-cols-2">
      {entries.map(([key,item])=><div key={key}><dt className="text-xs text-muted-foreground">{exitLabel(key)}</dt><dd className="text-sm">{typeof item==="boolean"?(item?"Yes":"No"):String(item)}</dd></div>)}
    </dl> : <p className="mt-1 text-xs text-muted-foreground">Asset clearance details are unavailable.</p>}
  </div>;
}
