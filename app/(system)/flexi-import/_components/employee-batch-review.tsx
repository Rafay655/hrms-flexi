"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useIsMutating,useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { RefreshCw,ArrowLeft,RotateCcw,Download,CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import {BatchModal as Modal,BatchWorkspace as StudioFrame,BatchSection as ImportSection,BatchStat as ImportStat,BatchNavigation} from './batch-workspace-ui';
import { useAppSelector } from '@/store/hooks';
import { employeeImportService as service,type EmployeeImportBatch,type ImportOptions,type QueuedResult } from '@/services/employee-import.service';
import { flexiImportService } from '@/services/flexi-import.service';
import { canConfirmImport,displayImportValue,downloadImportFile,importPollInterval,observeImportProgress,importWaitingMessage,hasRetryableImportFailures,type ImportProgressSnapshot,IMPORT_TERMINAL_STATUSES } from '@/lib/employee-import';
import {initialBatchStage} from "@/lib/import-batch-stage";
import {importGuidance} from "@/lib/import-guidance";
import { showApiError } from '@/lib/error-toast';
import { ReferenceGaps } from './reference-gaps';
import { ImportWorkflow } from './import-workflow';
import { ImportRows } from './import-rows';
import { api } from '@/lib/api';
import {rowCorrectionMutationKey,type SavedRowCorrection} from './PreviewRowEditor';
import { ImportErrorFeedback } from './import-error-feedback';
import type {StudioStage} from './studio-frame';
import {ImportAudit} from './import-audit';
import { StatusBadge } from './status';
import {importPrimary} from './import-ui';
type Action='process'|'revalidate'|'rollback'|'approve'|'reject'|'retry';
function waitForOperation(operation:{action:Action;at:number}|null,state:string|undefined,updatedAt:number):boolean{
 if(!operation)return false;
 if(updatedAt<=operation.at)return true;
 if(operation.action==='rollback')return !['rolled_back','failed','rejected'].includes(state??'');
 if(operation.action==='retry')return !['processing','completed','failed','rejected'].includes(state??'');
 if(operation.action==='process')return !['processing','completed','failed','pending_approval','approved','rejected'].includes(state??'');
 if(operation.action==='approve'||operation.action==='reject')return state==='pending_approval';
 return !['validation_complete','pending_approval','failed','rejected'].includes(state??'');
}
export function EmployeeBatchReview({uuid}:{uuid:string}){
 const client=useQueryClient();
 const company=useAppSelector(s=>s.auth.company?.id),user=useAppSelector(s=>s.auth.user?.id);
 const scope=`${company}:${user}`,root=['employee-import',scope,uuid],statusKey=[...root,'status'];
 const [operation,setOperation]=useState<{action:Action;at:number}|null>(null),[resolvedAt,setResolvedAt]=useState(0),[revalidatedAt,setRevalidatedAt]=useState(0);
 const [draftOptions,setDraftOptions]=useState<ImportOptions|null>(null),[confirmation,setConfirmation]=useState<'process'|'rollback'|'approve'|'reject'|'retry'|null>(null),[comments,setComments]=useState('');
 const [selectedStage,setSelectedStage]=useState<StudioStage|null>(null);
 const [confirmSplit,setConfirmSplit]=useState(false);
 const [replacement,setReplacement]=useState<{version:string;file:File|null}|null>(null);
 const [rowJump,setRowJump]=useState<{rowNumber:number}|null>(null);
 const [revision,setRevision]=useState(0);
 const [skipAcknowledged,setSkipAcknowledged]=useState(false);
 const detail=useQuery({queryKey:[...root,'detail'],queryFn:({signal})=>service.detail(uuid,signal),retry:false,refetchInterval:query=>{
  const latestStatus=client.getQueryData<EmployeeImportBatch>(statusKey)?.status;
  const staleDetail=!!query.state.data&&!!latestStatus&&query.state.data.status!==latestStatus;
  return staleDetail||query.state.data?.status==='pending_approval'?importPollInterval('pending_approval',query.state.error,query.state.errorUpdateCount):false;
 }});
 const status=useQuery({queryKey:statusKey,queryFn:async({signal})=>{
  const previous=client.getQueryData<ImportProgressSnapshot>(statusKey);
  const incoming=await service.status(uuid,signal) as Awaited<ReturnType<typeof service.status>>&{has_unvalidated_corrections?:boolean;can_submit_valid_rows?:boolean;split_child_uuid?:string|null;split_child_status?:string|null;can_replace_file?:boolean;source_file_version?:string|null};
  const cachedDetail=client.getQueryData<EmployeeImportBatch>([...root,'detail']);
  if(previous&&previous.status!==incoming.status||cachedDetail&&cachedDetail.status!==incoming.status){
   void client.invalidateQueries({predicate:query=>root.every((part,index)=>query.queryKey[index]===part)&&query.queryKey[root.length]!=='status'});
   void client.invalidateQueries({queryKey:['import-studio',scope,uuid,'audit']});
  }
  return {...observeImportProgress(previous,incoming),has_unvalidated_corrections:incoming.has_unvalidated_corrections===true,can_submit_valid_rows:incoming.can_submit_valid_rows===true,split_child_uuid:incoming.split_child_uuid,split_child_status:incoming.split_child_status,can_replace_file:incoming.can_replace_file===true,source_file_version:incoming.source_file_version};
 },retry:false,refetchIntervalInBackground:false,refetchInterval:query=>importPollInterval(query.state.data?.status??detail.data?.status,query.state.error,query.state.errorUpdateCount,waitForOperation(operation,query.state.data?.status,query.state.dataUpdatedAt),query.state.data?.unchangedChecks??0)});
 const batch={...detail.data,...status.data} as EmployeeImportBatch;
 const waiting=waitForOperation(operation,batch.status,status.dataUpdatedAt);
 const queueMessage=importWaitingMessage(batch.status,status.data?.unchangedChecks??0);
 const retryActive=operation?.action==='retry'&&waiting;
 const reviewing=batch.status==='validation_complete'&&!retryActive,terminal=IMPORT_TERMINAL_STATUSES.has(batch.status);
 const hasPreview=reviewing||terminal||['pending_approval','approved','processing'].includes(batch.status);
 const employeeScope=['employees','employee'].includes(batch.import_type??'employees');
 const loadGaps=reviewing&&(employeeScope||batch.has_gaps===true);
 const gaps=useQuery({queryKey:[...root,'gaps',batch.status],queryFn:({signal})=>service.gaps(uuid,signal),enabled:loadGaps,retry:false});
 const summary=useQuery({queryKey:[...root,'summary',batch.status],queryFn:({signal})=>service.summary(uuid,signal),enabled:hasPreview,retry:false});
 const failedRows=useQuery({queryKey:[...root,'retry-failures',batch.status],queryFn:({signal})=>service.rows(uuid,'failed',1,signal),enabled:terminal&&batch.import_mode==='skip_errors'&&['employees','employee'].includes(batch.import_type??''),retry:false});
 const payroll=batch.import_type==='historical_payroll';
 const approvalBound=batch.import_type==='loan_opening_balances'||batch.requires_approval===true||summary.data?.requires_approval===true;
 const options=draftOptions??{import_mode:summary.data?.import_mode==='all_or_nothing'?'all_or_nothing':'skip_errors',send_welcome_email:batch.send_welcome_email??summary.data?.send_welcome_email??false,ignore_gaps:false};
 const valid=Number(summary.data?.valid_rows??batch.valid_rows??batch.successful_rows??0),invalid=Number(summary.data?.invalid_rows??batch.invalid_rows??batch.failed_rows??0);
 const unresolved=batch.has_gaps===true||gaps.data?.has_gaps===true||gaps.data?.tables.some(table=>table.values.some(value=>!value.decision))===true;
 const pendingCorrections=status.data?.has_unvalidated_corrections===true;
 const correctionKey=rowCorrectionMutationKey(scope,uuid);
 const savingCorrection=useIsMutating({mutationKey:correctionKey})>0;
 const needsRevalidation=pendingCorrections||resolvedAt>revalidatedAt||(operation?.action==='revalidate'&&waiting);
 function refresh(){void client.invalidateQueries({queryKey:root});void client.invalidateQueries({queryKey:['import-studio',scope,uuid,'audit']});void client.invalidateQueries({queryKey:['flexi-import']});setRevision(value=>value+1);}
 function queued(action:Action,result:QueuedResult|null){
  const at=status.dataUpdatedAt;setOperation({action,at});if(action==='revalidate')setRevalidatedAt(resolvedAt);
  if(result?.status)client.setQueryData(statusKey,(previous:EmployeeImportBatch|undefined)=>({...previous,uuid,status:result.status!}));
  setConfirmation(null);setSelectedStage(action==='revalidate'?'staging':result?.status==='pending_approval'?'approval':'recovery');refresh();
 }
 function correctionSaved(result:SavedRowCorrection){
  if(result.status==='validating'){
   queued('revalidate',result);
   return;
  }
  client.setQueryData<typeof status.data>(statusKey,previous=>previous&&{...previous,has_unvalidated_corrections:true});
  toast.success('Correction saved.');
  refresh();
 }
 function failure(error:unknown){showApiError(error);refresh();}
 const revalidate=useMutation({mutationFn:()=>service.revalidate(uuid),retry:false,onSuccess:result=>{toast.success('Checking the spreadsheet…');queued('revalidate',result);},onError:failure});
 const process=useMutation({mutationFn:()=>{const submittedOptions=approvalBound?{...options,import_mode:'all_or_nothing' as const,ignore_gaps:false}:options;return employeeScope?service.process(uuid,submittedOptions):service.process(uuid,submittedOptions,batch.import_type);},retry:false,onSuccess:result=>{toast.success(result?.status==='pending_approval'?'Submitted for approval.':'Import queued. Tracking the server result.');queued('process',result);},onError:failure});
 const retryFailed=useMutation({mutationFn:()=>service.retryFailed(uuid),retry:false,onSuccess:result=>{toast.success(`Retry queued for ${result.retry_rows} failed processing ${result.retry_rows===1?'row':'rows'}.`);queued('retry',result);},onError:failure});
 const rollback=useMutation({mutationFn:()=>service.rollback(uuid),retry:false,onSuccess:result=>{toast.success('Rollback queued.');queued('rollback',result);},onError:failure});
 const [emailPayslips,setEmailPayslips]=useState(false);
 const approve=useMutation({mutationFn:()=>payroll?api.post(`/flexi-import/batches/${uuid}/approve`,{comments:comments.trim(),email_payslips:emailPayslips}).then(response=>response.data?.data):service.approve(uuid,comments.trim()),retry:false,onSuccess:result=>{toast.success('Approval submitted.');queued('approve',result);},onError:failure});
 const reject=useMutation({mutationFn:()=>service.reject(uuid,comments.trim()),retry:false,onSuccess:result=>{toast.success('Rejection submitted.');queued('reject',result);},onError:failure});
 const download=useMutation({
  mutationFn:async()=>{
   if(!employeeScope&&!payroll)return flexiImportService.downloadErrorReport(uuid);
   const {data}=await api.get<Blob>(`/flexi-import/batches/${uuid}/error-report`,{params:{format:'xlsx'},responseType:'blob'});
   return data;
  },
  onSuccess:blob=>{
   const suffix=(employeeScope||payroll)?'corrections.xlsx':'errors.csv';
   downloadImportFile(blob,`import-${uuid}-${suffix}`);
  },
  onError:(error:unknown)=>showApiError(error),
 });
 const split=useMutation({
  mutationFn:async()=>{
   const {data:response}=await api.post(`/flexi-import/batches/${uuid}/submit-valid-rows`,{valid_rows:valid,invalid_rows:invalid});
   return response.data as {batch_uuid:string};
  },
  retry:false,
  onSuccess:()=>{toast.success('Valid rows queued for validation and approval.');setConfirmSplit(false);refresh();},
  onError:failure,
 });
 const replaceFile=useMutation({
  mutationFn:async(selected:{version:string;file:File})=>{
   const body=new FormData();
   body.append('file',selected.file);
   body.append('source_file_version',selected.version);
   const {data:response}=await api.post(`/flexi-import/batches/${uuid}/replace-file`,body,{headers:{'Content-Type':'multipart/form-data'}});
   return response.data as QueuedResult;
  },
  retry:false,
  onSuccess:result=>{setReplacement(null);toast.success('Corrected file uploaded to the same batch.');queued('revalidate',result);},
  onError:failure,
 });
 const replaceVersion=status.data?.source_file_version;
 const childUuid=status.data?.split_child_uuid??split.data?.batch_uuid;
 const batchActionBusy=[revalidate,process,rollback,approve,reject,retryFailed,split,replaceFile].some(mutation=>mutation.isPending);
 const busy=savingCorrection||batchActionBusy;
 const canDirectProcess=!payroll&&status.data?.can_edit_preview===true&&canConfirmImport({...batch,requires_approval:approvalBound},gaps.data??(!employeeScope&&!batch.has_gaps?{status:batch.status,has_gaps:false,total_gap_values:0,tables:[]}:undefined),options)&&!needsRevalidation&&!waiting&&!gaps.isFetching&&!gaps.error&&!status.isFetching&&!status.error&&!detail.error&&!summary.isFetching&&!summary.error&&!busy&&(options.import_mode==='skip_errors'||invalid===0)&&valid>0;
 const canReplace=status.data?.can_replace_file===true&&!!replaceVersion&&!childUuid&&!busy&&!waiting&&!status.isFetching&&!status.error;
 function openReplacement(){
  if(canReplace&&replaceVersion){
   replaceFile.reset();
   setReplacement({version:replaceVersion,file:null});
  }
 }
 const canEditPreview=!childUuid&&reviewing&&status.data?.can_edit_preview===true&&!waiting&&!batchActionBusy&&!status.error;
 const canSplit=canEditPreview&&!busy&&!childUuid&&status.data?.can_submit_valid_rows===true&&!needsRevalidation
  &&valid>0&&invalid>0&&!status.isFetching&&!detail.error&&!summary.isFetching&&!summary.error;
 const canSubmit=canEditPreview&&!childUuid&&!busy&&approvalBound&&valid>0&&invalid===0&&!unresolved&&!needsRevalidation&&!gaps.isFetching&&!gaps.error&&!status.isFetching&&!detail.error&&!summary.isFetching&&!summary.error;
 const canProcess=approvalBound?canSubmit:canDirectProcess;

 const retryEligible=!!failedRows.data&&hasRetryableImportFailures(batch,failedRows.data.data);
 const canRetry=retryEligible&&!busy&&!waiting&&!status.isFetching&&!status.error&&!detail.isFetching&&!detail.error&&!failedRows.isFetching&&!failedRows.error;
 const reconciliationRequired=failedRows.data?.data.some(row=>row.created_record_id!==undefined&&row.created_record_id!==null);
 const canRollback=employeeScope&&batch.status==='completed'&&!waiting&&!status.error&&batch.is_rollbackable===true&&batch.rollback_window_open===true;
 const workflow=detail.data?.workflow;
 const legacyApproval=batch.status==='pending_approval'&&(workflow===null||workflow?.owner==='legacy'&&workflow.owned!==true);
 const actor=batch.initiated_by;
 const actorId=typeof actor==='object'&&actor?(actor.uuid??actor.id):actor;
 const isInitiator=actorId!==undefined&&String(actorId)===String(user);
 const studioStage=selectedStage??(retryActive?'recovery':initialBatchStage(batch));
 const failedBeforeProcessing=batch.status==='failed'&&!(Number(batch.processed_rows)>0);
 const batchValidationErrors=Array.isArray(batch.validation_errors)?batch.validation_errors:[];
 const fileStructureFailed=failedBeforeProcessing&&batchValidationErrors.some(error=>error.row===0||error.field==='file');
 const activeStep=terminal||['processing','pending_approval','approved'].includes(batch.status)||waiting&&operation?.action==='process'?6:reviewing?unresolved||needsRevalidation?4:5:3;
 const processingResults=['completed','processing','rolled_back'].includes(batch.status)||batch.status==='failed'&&(batch.processed_rows??0)>0||retryActive;
 const guidance=fileStructureFailed?{title:'File validation failed',body:'Review the file-level errors below. Upload a workbook that matches the pinned template version.',next:undefined,action:undefined}:importGuidance(batch.status,invalid,valid,approvalBound);
 const canReview=!failedBeforeProcessing&&hasPreview&&!waiting&&!summary.isFetching&&!summary.error&&!busy;
 const confirmationHint=status.error||detail.error?'Refresh the batch state before confirming.':summary.isFetching?'The server summary is refreshing.':waiting?'Wait for validation to finish.':needsRevalidation?'Re-check the batch before confirming your saved changes.':valid<=0?'There are no valid rows to import.':unresolved&&!options.ignore_gaps?'Resolve missing reference values, or explicitly choose to skip affected rows.':invalid>0&&(approvalBound||options.import_mode==='all_or_nothing')?approvalBound?`Fix all ${invalid} invalid rows before submitting for approval.`:`Fix all ${invalid} invalid rows, or choose Save valid rows only.`:'';
 const progress=Math.min(100,Math.max(0,Number(batch.progress??batch.progress_percentage??0)));
 if(detail.isPending)return <AppLoader label="Loading employee import…" />;
 if(detail.error&&!detail.data)return <ApiErrorState error={detail.error} onRetry={()=>void detail.refetch()} />;
 return <StudioFrame title="Import review" description={`${batch.file_name??uuid} · ${employeeScope?(batch.form_mode==='detailed'?'Detailed onboarding':'Quick onboarding'):(batch.import_type??'Import').replaceAll('_',' ')}`} actions={<><Button size="sm" variant="outline" asChild><Link href="/flexi-import/batches"><ArrowLeft className="mr-2 h-4 w-4" />History</Link></Button>{status.data?.can_replace_file&&<Button size="sm" variant="outline" disabled={!canReplace} onClick={openReplacement}>Upload corrected file</Button>}<Button size="sm" variant="outline" disabled={busy||status.isFetching} onClick={refresh}><RefreshCw className={`mr-2 h-4 w-4 ${status.isFetching?'animate-spin':''}`} />Refresh</Button></>}>
 <section className="overflow-hidden border border-gray-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3"><div className="flex flex-wrap items-center gap-x-4 gap-y-2"><StatusBadge status={batch.status} size="md" className="whitespace-nowrap rounded-none"/>{batch.template_uuid&&batch.template_version&&<Link className="text-[12px] text-brand-800 hover:underline" href={`/flexi-import/templates/new?template_uuid=${encodeURIComponent(batch.template_uuid)}&version=${batch.template_version}`}>Template v{batch.template_version}</Link>}<span className="text-[11px] text-gray-400">Last checked {status.dataUpdatedAt?new Date(status.dataUpdatedAt).toLocaleTimeString():'—'}</span></div>{status.isFetching&&<AppLoader variant="inline" label="Refreshing status…"/>}</div><div aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div><h2 className="text-[14px] font-semibold text-brand-900">{guidance.title}</h2><p className="mt-1 max-w-3xl text-[12px] leading-5 text-gray-500">{guidance.body}</p></div>{guidance.next&&guidance.next!==studioStage&&<Button size="sm" className={importPrimary} disabled={guidance.next==='approval'&&!canReview} onClick={()=>setSelectedStage(guidance.next!)}>{guidance.action}</Button>}</div></section>
 <BatchNavigation active={studioStage} onChange={setSelectedStage} approval={approvalBound}/><span className="sr-only">Employee Import Review · Import stage {activeStep} of 6</span>
 {queueMessage&&(status.data?.unchangedChecks??0)>=20&&<p role="status" className="rounded-lg border border-brand-800/10 bg-brand-100/50 px-4 py-3 text-xs leading-5 text-muted-foreground">{queueMessage}</p>}
 {detail.error&&detail.data&&<ApiErrorState error={detail.error} onRetry={()=>void detail.refetch()} />}
 {status.error&&<ApiErrorState error={status.error} onRetry={()=>void status.refetch()} />}
 {(batch.error_message||batch.rejection_reason)&&<div role="alert" className="rounded-lg border border-brand-400/40 bg-brand-400/10 p-4 text-sm text-destructive">{batch.error_message??batch.rejection_reason}</div>}
 {batchValidationErrors.length>0&&<div role="alert" className="space-y-2 rounded-xl border border-brand-400/40 bg-brand-400/10 p-4"><h2 className="font-semibold text-brand-900">Validation needs attention</h2><ul className="max-h-44 overflow-auto space-y-1 text-sm">{batchValidationErrors.slice(0,20).map((error,index)=><li key={index}>{error.row&&error.row>0?`Row ${error.row}: `:'File: '}{error.message}</li>)}</ul>{batchValidationErrors.length>20&&<p className="text-xs text-muted-foreground">Download the correction workbook to see all validation findings.</p>}</div>}
 {failedBeforeProcessing&&<div role="alert" className="space-y-3 rounded-lg border border-brand-400/40 bg-brand-400/10 p-4"><p className="text-sm text-foreground">This batch failed before any processed rows were reported. Review the validation or template errors below. It has not been treated as a completed import.</p>{status.data?.can_replace_file?<Button variant="outline" size="sm" disabled={!canReplace} onClick={openReplacement}>Upload corrected file to this batch</Button>:<Button variant="outline" size="sm" asChild><Link href={batch.template_uuid&&batch.template_version?`/flexi-import/new?template_uuid=${encodeURIComponent(batch.template_uuid)}&version=${batch.template_version}`:'/flexi-import/templates'}>{batch.template_uuid&&batch.template_version?'Use this version':'Choose a template'}</Link></Button>}</div>}
  {pendingCorrections&&reviewing&&!waiting&&<p role="status" className="rounded-lg border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-xs leading-5 text-brand-800">Saved corrections need a re-check. Row results and counts reflect the previous validation.</p>}
 {waiting&&<p role="status" className="rounded-lg border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-xs leading-5 text-brand-800">{operation?.action==='rollback'?'Rollback was queued. Waiting for the import worker to finish.':operation?.action==='retry'?'Retry is queued or in progress. Only failed processing rows are being retried; committed and validation-invalid rows remain unchanged.':operation?.action==='revalidate'?'Checking the spreadsheet… The previous preview cannot be confirmed yet.':'Request accepted. Waiting for the server to advance this batch.'}</p>}
 <div hidden={studioStage!=='template'} className="space-y-4"><ImportSection number={1} title="Template and uploaded file" description="The saved template version stays with this batch."><dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">File</dt><dd className="mt-1 break-all text-sm font-medium">{batch.file_name??'Uploaded file'}</dd><dt className="mt-3 text-xs text-muted-foreground">Batch ID</dt><dd className="mt-1 break-all text-xs text-gray-500">{uuid}</dd></div><div><dt className="text-xs text-muted-foreground">Template</dt><dd className="mt-1 text-sm">{batch.template_version?`Saved version ${batch.template_version}`:'Standard generated template or custom mapped file'}</dd></div></dl><Button variant="outline" asChild><Link href="/flexi-import/templates">Choose another template</Link></Button>{status.data?.can_replace_file&&<Button className="ml-2" variant="outline" disabled={!canReplace} onClick={openReplacement}>Upload corrected file</Button>}</ImportSection></div>
 <div hidden={studioStage!=='staging'} className="space-y-4">
 {!hasPreview&&<section className="border bg-white p-5"><h2 className="text-sm font-semibold text-brand-900">Preparing spreadsheet preview</h2><p className="mt-2 text-xs leading-5 text-gray-500">Validation is not ready yet. This page checks server progress automatically; you can also refresh the status above.</p></section>}
 <div id="import-data" className="scroll-mt-40" />
 {hasPreview&&<ImportSection number={2} title="Spreadsheet validation workspace" description={employeeScope?"Employee matching and proposed changes come from the server. Blank cells preserve existing values on update.":"Review server validation and the records this scope will create."} actions={<Button size="sm" variant="outline" disabled={download.isPending} onClick={()=>download.mutate()}><Download className="mr-2 h-4 w-4" />{(employeeScope||payroll)?'Correction workbook':'Error report'}</Button>}>
  {fileStructureFailed?<p className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">{batch.total_rows??'—'} source rows were detected, but row validation could not finish because the file structure does not match the selected template. Upload the correct file before reviewing row results.</p>:summary.isPending?<AppLoader label="Loading validation summary…" />:summary.error?<ApiErrorState error={summary.error} onRetry={()=>void summary.refetch()} />:<><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><ImportStat label="Staged rows" value={batch.total_rows??summary.data?.total_rows??0} /><ImportStat label="Blocking rows" value={invalid} /><ImportStat label="Warnings" value={summary.data?.warning_rows??'Not reported'} /><ImportStat label="Ready rows" value={valid} /></div><div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">{[['New',summary.data?.new_rows],['Update',summary.data?.update_rows],['Unchanged',summary.data?.unchanged_rows],['Missing master values',gaps.data?.total_gap_values]].map(([label,value])=><span key={String(label)} className="rounded-full border border-border bg-muted/20 px-3 py-1">{label}: <strong className="font-semibold text-brand-800">{value??'—'}</strong></span>)}</div><p className="text-xs text-muted-foreground">{valid.toLocaleString()} valid rows · {invalid.toLocaleString()} invalid rows · {batch.total_rows??summary.data?.total_rows??0} total</p>{!!Object.keys(summary.data?.errors_by_field??{}).length&&<details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-xs font-medium text-brand-800">Validation errors by field</summary><ul className="mt-3 space-y-2 text-xs text-destructive">{Object.entries(summary.data?.errors_by_field??{}).map(([label,value])=><li key={label}><strong>{label}</strong>: {typeof value==='number'?`${value} rows`:displayImportValue(value)}</li>)}</ul></details>}</>}
  {!fileStructureFailed&&<ImportRows jumpTarget={rowJump} onJumpHandled={()=>setRowJump(null)} uuid={uuid} scope={scope} revision={revision} mode={batch.form_mode??'detailed'} importType={batch.import_type??'employees'} templateUuid={batch.template_uuid} templateVersion={batch.template_version} canEdit={canEditPreview} previewFields={status.data?.preview_fields} columnMapping={status.data?.column_mapping??batch.column_mapping} totalRows={batch.total_rows} onRecheck={()=>{if(!childUuid&&!busy&&!client.isMutating({mutationKey:correctionKey}))revalidate.mutate();}} rechecking={revalidate.isPending||waiting||status.isFetching||savingCorrection||split.isPending} hasDraftCorrections={pendingCorrections} onQueued={correctionSaved} onRefresh={refresh} />}
  <div className="rounded-lg border border-brand-800/10 bg-brand-100/50 px-4 py-3 text-xs leading-5 text-muted-foreground">Blank update cells keep existing values. Use <strong className="text-brand-800">{'{clear}'}</strong> only to clear an optional field. Conflicting employee identities are blocked; identifiers such as Device Badge ID stay text.</div>
 </ImportSection>}
 <div id="import-references" className="scroll-mt-40" />
 {loadGaps&&(unresolved||gaps.isFetching||gaps.error)&&<ImportSection number={4} title="Complete missing reference data" description="Resolve values across their own source tables, then rebuild the preview.">
  {gaps.isPending&&gaps.isFetching?<AppLoader label="Loading missing references…" />:gaps.error?<ApiErrorState error={gaps.error} onRetry={()=>void gaps.refetch()} />:gaps.data&&<ReferenceGaps onJumpToRow={fileStructureFailed?undefined:rowNumber=>setRowJump({rowNumber})} uuid={uuid} report={gaps.data} disabled={!!childUuid||busy||waiting||status.isFetching} onResolved={response=>{setResolvedAt(value=>value+1);if(response.failed.length)toast.error(`${response.decided} decisions applied, ${response.failed.length} failed.`);else toast.success(`${response.decided} decisions saved.`);void client.invalidateQueries({queryKey:[...root,'gaps']});}} onRefresh={()=>void client.invalidateQueries({queryKey:[...root,'gaps']})} />}
  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="max-w-lg text-xs leading-5 text-muted-foreground">After saving decisions, use Re-check batch in the spreadsheet toolbar. New parent values can reveal further child gaps.</p></div><ImportErrorFeedback error={revalidate.error} />
 </ImportSection>}
 <div className="flex justify-end"><Button className={importPrimary} disabled={!canReview} onClick={()=>setSelectedStage('approval')}>Review import impact →</Button></div></div>
 <div hidden={studioStage!=='approval'} className="space-y-4">
 {!reviewing&&!approvalBound&&batch.status!=='pending_approval'&&<section className="space-y-3 border bg-white p-5"><h2 className="text-sm font-semibold">No confirmation is available in this state</h2><p className="text-xs text-gray-500">Review the server status and results before taking another action.</p><Button variant="outline" onClick={()=>setSelectedStage('recovery')}>View results</Button></section>}
 <div id="import-confirmation" className="scroll-mt-40" />
 {reviewing&&payroll&&!approvalBound&&<p role="status" className="border bg-white p-4 text-sm">Payroll preview is available. Posting must be enabled for a new batch before it can be submitted for approval.</p>}{reviewing&&!payroll&&!approvalBound&&<ImportSection number={3} title="Review, approval and commit" description="Choose how to handle invalid rows and whether to email newly created accounts.">
  <fieldset disabled={busy||waiting||!!batch.confirmed_at} className="grid gap-5 sm:grid-cols-2"><div className="space-y-2"><legend className="mb-2 text-sm font-medium text-foreground">If rows still have errors</legend>{[{value:'skip_errors' as const,title:'Save valid rows only',description:'Invalid rows are skipped and included in the error report.'},{value:'all_or_nothing' as const,title:'Require every row to be valid',description:'Nothing is imported until all rows pass validation.'}].map(item=><label key={item.value} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${options.import_mode===item.value?'border-brand-800/30 bg-brand-100':'border-border'}`}><input type="radio" name="employee-processing-policy" checked={options.import_mode===item.value} onChange={()=>setDraftOptions({...options,import_mode:item.value,ignore_gaps:item.value==='all_or_nothing'?false:options.ignore_gaps})} className="mt-1 accent-brand-800" /><span><span className="block text-sm font-medium">{item.title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.description}</span></span></label>)}</div><div className="space-y-3">{employeeScope&&<><Label>Notifications</Label><label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4"><Checkbox checked={options.send_welcome_email} onCheckedChange={value=>setDraftOptions({...options,send_welcome_email:value===true})} /><span><span className="block text-sm font-medium">Share welcome credentials by email</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">New accounts only. Updating an employee does not reset or resend credentials.</span></span></label></>}{unresolved&&<label className="flex cursor-pointer items-start gap-3 rounded-lg border border-brand-400/50 bg-brand-400/10 p-4"><Checkbox checked={options.ignore_gaps} disabled={options.import_mode!=='skip_errors'} onCheckedChange={value=>setDraftOptions({...options,ignore_gaps:value===true})} /><span><span className="block text-sm font-medium">Skip employees with unresolved missing data</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">This explicitly skips affected employee rows. Those employees will not be imported. Available only with Save valid rows only.</span></span></label>}</div></fieldset>
  {needsRevalidation&&<p className="text-xs text-destructive">Re-check the batch before confirming your saved changes.</p>}{unresolved&&!options.ignore_gaps&&<p className="text-xs text-muted-foreground">Resolve missing data, or explicitly choose to skip affected employee rows.</p>}
  {confirmationHint&&<p role="status" className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">{confirmationHint}</p>}
  <div className="flex justify-end border-t border-border pt-4"><Button className={importPrimary} disabled={!canProcess} onClick={()=>{setSkipAcknowledged(false);setConfirmation('process');}}>Review & confirm import</Button></div>
 </ImportSection>}
 <div id="import-approval" className="scroll-mt-40" />
 {((hasPreview&&approvalBound)||batch.status==='pending_approval')&&<ImportSection number={5} title={batch.status==='pending_approval'?'Awaiting another approver':'Approval is configured for this import'} description="The initiator cannot approve their own batch. Approval requirements are owned by the backend.">
  {childUuid&&<div className="space-y-3">
   <p className="text-sm text-muted-foreground">The valid rows are in a separate approval batch. Download this batch’s correction workbook for the remaining rows.</p>
   <div className="flex flex-wrap gap-2">
    <Button asChild className={importPrimary}><Link href={`/flexi-import/batches/${childUuid}`}>Open approval batch</Link></Button>
    <Button variant="outline" disabled={download.isPending} onClick={()=>download.mutate()}>Download correction workbook</Button>
    {status.data?.split_child_status==='uploaded'&&<Button variant="outline" disabled={busy} onClick={()=>split.mutate()}>Queue validation again</Button>}
   </div>
   <ImportErrorFeedback error={split.error} />
  </div>}
  {reviewing&&approvalBound&&!childUuid&&<div className="space-y-3"><p className="text-sm text-muted-foreground">Review and correct the spreadsheet before submission. All rows must be valid and missing references resolved. Submission freezes the preview and starts approval.</p>{confirmationHint&&<p role="status" className="text-xs text-muted-foreground">{confirmationHint}</p>}<Button className={importPrimary} disabled={!canSubmit} onClick={()=>setConfirmation('process')}>Submit for approval</Button>{status.data?.can_submit_valid_rows&&<Button variant="outline" className="ml-2" disabled={!canSplit} onClick={()=>setConfirmSplit(true)}>{payroll?'Skip invalid rows and submit':'Submit valid rows for approval'}</Button>}<ImportErrorFeedback error={process.error} /></div>}
  {employeeScope&&<p className="text-sm leading-6 text-muted-foreground">Welcome email choice saved at upload: <strong className="text-foreground">{batch.send_welcome_email??summary.data?.send_welcome_email?'On':'Off'}</strong>. These options cannot be changed on a frozen approval-bound batch. Use a supported workflow amendment or upload a revised file.</p>}
  {batch.import_type==='loan_opening_balances'&&<p className="rounded-lg border border-brand-500/40 bg-brand-500/10 p-3 text-sm text-brand-800">Loan opening balances require all-or-nothing processing and a different authorized approver. Processing is handled by the approval job. Use LoanHub for corrections to posted balances.</p>}
  {!reviewing&&workflow&&(workflow.owned===true||workflow.owner==='system_flex')?<ImportWorkflow readOnly={isInitiator} workflow={workflow} uuid={uuid} scope={scope} onChanged={refresh} />:<p className="text-xs text-muted-foreground">The server checks approval access, company scope and separation of duties before applying any decision.</p>}
  {legacyApproval&&(!isInitiator||payroll)&&<div className="flex flex-wrap gap-2"><Button className={importPrimary} disabled={busy||waiting||(isInitiator&&!payroll)} onClick={()=>{setComments('');setEmailPayslips(false);setConfirmation('approve');}}>Approve legacy import</Button><Button variant="outline" disabled={busy||waiting||isInitiator} onClick={()=>{setComments('');setConfirmation('reject');}}>Reject legacy import</Button>{isInitiator&&<p className="w-full text-xs text-muted-foreground">You submitted this batch. Another eligible operator must decide.</p>}</div>}
 </ImportSection>}
 </div><div hidden={studioStage!=='recovery'} className="space-y-4">
 <div id="import-results" className="scroll-mt-40" />
 <ImportSection number={4} title="Import results" description={processingResults?'Actual server processing results. Queue acceptance alone is not completion.':'Validation results are a preview; employee changes are not committed yet.'}>
  <div role="progressbar" aria-label="Import progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-2 overflow-hidden rounded-full bg-brand-100"><div className="h-full rounded-full bg-brand-700 transition-[width] duration-300 motion-reduce:transition-none" style={{width:`${progress}%`}} /></div>
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{processingResults?<><ImportStat label="Rows processed" value={batch.processed_rows??0} /><ImportStat label="Successful rows" value={batch.successful_rows??0} /><ImportStat label="Failed rows" value={batch.failed_rows??0} /><ImportStat label="Skipped rows" value={batch.skipped_rows??0} /></>:<><ImportStat label="Rows in file" value={batch.total_rows??0} /><ImportStat label="Validation passed" value={batch.successful_rows??0} /><ImportStat label="Validation failed" value={batch.failed_rows??0} /><ImportStat label="Skipped rows" value={batch.skipped_rows??0} /></>}</div>
  {batch.import_type==='salary_structures'&&<p className="text-sm text-muted-foreground">PayEdge salary approval is separate from import approval. Use batch reference <span className="font-mono">{uuid}</span> when inspecting the pending salary assignments. Current assignments remain effective until PayEdge approval. <Link className="font-medium text-primary underline" href="/pay-edge/salary-assignments">Review salary revisions</Link></p>}
 {batch.status==='completed'&&<p className="flex items-center gap-2 text-sm font-medium text-brand-800"><CheckCircle2 className="h-4 w-4" />{({salary_structures:'Salary revisions created — pending PayEdge approval',attendance_records:'Raw attendance punches imported. Daily attendance still needs TimeSync processing.',leave_adjustments:'Pending leave adjustments created for LeaveEase review.',loan_opening_balances:'Reconciled legacy loans imported. Use LoanHub for subsequent corrections.',historical_payroll:'Payroll records posted. An authorized approver must finalize the period for payslips and PeopleHub exits.',expense_claims:'Expense drafts created for later submission and approval.'} as Record<string,string>)[batch.import_type??'']??'The server marked this import completed.'}</p>}
  {reconciliationRequired&&<p className="text-xs text-muted-foreground">Some failed rows reference saved records and require backend reconciliation before retrying.</p>}
  {failedRows.error&&<ApiErrorState error={failedRows.error} onRetry={()=>void failedRows.refetch()} />}
  <ImportErrorFeedback error={retryFailed.error} />
  <div className="flex flex-wrap justify-end gap-2 border-t pt-4"><Button size="sm" variant="outline" disabled={download.isPending} onClick={()=>download.mutate()}><Download className="mr-2 h-4 w-4" />{(employeeScope||payroll)?'Correction workbook':'Error report'}</Button>{retryEligible&&<Button size="sm" className={importPrimary} disabled={!canRetry} onClick={()=>setConfirmation('retry')}>Retry failed rows</Button>}{canRollback&&<Button size="sm" variant="outline" disabled={busy||status.isFetching} onClick={()=>setConfirmation('rollback')}><RotateCcw className="mr-2 h-4 w-4" />Rollback</Button>}<Button size="sm" variant="outline" asChild><Link href="/flexi-import/templates">Choose template</Link></Button></div>
 </ImportSection>

 <ImportAudit uuid={uuid} scope={scope} active={studioStage==='recovery'} /><section id="import-recovery" className="space-y-3 rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">History and corrections</h2><p className="text-xs leading-6 text-muted-foreground">{employeeScope?'Eligible employee rollback and failed-row retry actions appear above when the server permits them.':'Financial, leave and attendance corrections must be made in the owning module.'}</p><Button size="sm" variant="outline" asChild><Link href="/flexi-import/batches">Open import history</Link></Button></section>
 </div>
 {replacement&&<Modal title="Upload corrected file to this batch" description="The corrected workbook replaces the current input. The batch ID, template version and original file history are retained." busy={replaceFile.isPending} onClose={()=>setReplacement(null)} footer={<>
  <Button variant="outline" disabled={replaceFile.isPending} onClick={()=>setReplacement(null)}>Cancel</Button>
  <Button className={importPrimary} disabled={!canReplace||!replacement.file||replacement.version!==replaceVersion} onClick={()=>{if(replacement.file)replaceFile.mutate({version:replacement.version,file:replacement.file});}}>{replaceFile.isPending?'Uploading…':'Upload and re-check'}</Button>
 </>}>
  <div className="space-y-3">
   <Label htmlFor="batch-replacement-file">Corrected CSV or XLSX</Label>
   <Input id="batch-replacement-file" type="file" accept=".csv,.xlsx" disabled={replaceFile.isPending} onChange={event=>{const file=event.currentTarget.files?.[0]??null;setReplacement(previous=>previous&&{...previous,file});}} />
   <p className="text-sm text-muted-foreground">{valid>0?'Include the complete workbook, including the rows that already passed validation.':'The corrected workbook can be used when all rows were invalid.'}</p>
   {pendingCorrections&&<p className="text-sm text-brand-800">Include any saved browser edits you want to keep in the workbook you upload.</p>}
   <ImportErrorFeedback error={replaceFile.error} />
  </div>
 </Modal>}
 {confirmSplit&&!childUuid&&<Modal title="Submit valid rows for approval?" description="The selected rows will be checked again before the new batch enters approval." busy={split.isPending} onClose={()=>setConfirmSplit(false)} footer={<><Button variant="outline" disabled={split.isPending} onClick={()=>setConfirmSplit(false)}>Cancel</Button><Button className={importPrimary} disabled={!canSplit} onClick={()=>split.mutate()}>{split.isPending?'Creating batch…':'Create approval batch'}</Button></>}>
    {payroll&&<p className="text-sm">Invalid rows stay in this batch. Their earnings, taxes and deductions are excluded from the approval batch. The remaining rows are revalidated before approval.</p>}
  <p className="text-sm">{valid.toLocaleString()} valid rows will move to the new approval batch. {invalid.toLocaleString()} invalid rows will remain available in this batch’s correction workbook.</p>
  <ImportErrorFeedback error={split.error} />
 </Modal>}
 {confirmation&&<Modal title={confirmation==='process'?(approvalBound?'Submit import for approval':employeeScope?'Confirm employee import':'Confirm import'):confirmation==='rollback'?'Rollback employee import':confirmation==='retry'?'Retry failed processing rows':confirmation==='approve'?'Approve legacy import':'Reject legacy import'} description={confirmation==='retry'?'Retry the original failed processing rows without uploading the file again.':confirmation==='rollback'?'Rollback restores eligible employee changes. Reference records created during resolution remain.':'Review your decision before it is sent to the server.'} busy={busy} onClose={()=>setConfirmation(null)} footer={<><Button variant="outline" disabled={busy} onClick={()=>setConfirmation(null)}>Cancel</Button><Button className={importPrimary} disabled={busy||(confirmation==='process'?(!canProcess||!approvalBound&&options.import_mode==='skip_errors'&&invalid>0&&!skipAcknowledged):confirmation==='rollback'?!canRollback:confirmation==='retry'?!canRetry:!legacyApproval||(isInitiator&&!(payroll&&confirmation==='approve'))||confirmation==='reject'&&!comments.trim())} onClick={()=>confirmation==='process'?process.mutate():confirmation==='rollback'?rollback.mutate():confirmation==='retry'?retryFailed.mutate():confirmation==='approve'?approve.mutate():reject.mutate()}>{busy?'Submitting…':confirmation==='process'?(approvalBound?'Submit for approval':'Confirm import'):confirmation==='rollback'?'Confirm rollback':confirmation==='retry'?'Queue retry':confirmation==='approve'?'Submit approval':'Submit rejection'}</Button></>}>
  {confirmation==='process'?<div className="space-y-3 text-sm">{approvalBound&&<p>This submits the validated preview for approval. Records will not be imported until approval is granted.</p>}<p>Mode: <strong>{approvalBound||options.import_mode==='all_or_nothing'?'Require every row to be valid':'Save valid rows only'}</strong></p><p>Send welcome credentials: <strong>{options.send_welcome_email?'Yes':'No'}</strong></p><p>{valid} valid rows · {invalid} invalid rows</p>{options.import_mode==='skip_errors'&&invalid>0&&<Label className="flex items-start gap-2 rounded-lg border border-brand-400/40 p-3"><Checkbox checked={skipAcknowledged} onCheckedChange={value=>setSkipAcknowledged(value===true)} />I understand {invalid} invalid rows will be skipped and will not create or update records.</Label>}{options.ignore_gaps&&<p className="rounded-lg border border-brand-400/40 bg-brand-400/10 p-3 text-xs leading-5 text-destructive">You explicitly chose to skip employees with unresolved missing reference data. This does not import every employee in the file.</p>}</div>:confirmation==='rollback'?<p className="text-sm leading-6 text-muted-foreground">The server checks both eligibility and the rollback window again. Processing stays asynchronous.</p>:confirmation==='retry'?<div className="space-y-3 text-sm leading-6 text-muted-foreground"><p>Deploy the backend fix before retrying. Otherwise the same processing error may occur again.</p><p>Only failed processing rows are retried. Committed rows and validation-invalid rows stay unchanged. The original mapped data, email preference, and approval are retained.</p><p>The server checks eligibility and may require reconciliation for rows with saved records or unfinished processing.</p></div>:<div className="space-y-2"><Label htmlFor="legacy-import-decision">{confirmation==='reject'?'Reason *':'Comments'}</Label><Textarea id="legacy-import-decision" maxLength={500} required={confirmation==='reject'} value={comments} onChange={event=>setComments(event.target.value)} /><p className="text-xs text-muted-foreground">{comments.length}/500</p></div>}
  {payroll&&confirmation==='approve'&&<Label className="flex items-center gap-2"><Checkbox checked={emailPayslips} disabled={busy} onCheckedChange={value=>setEmailPayslips(value===true)} />Email payslips to employees</Label>}
  <ImportErrorFeedback error={confirmation==='process'?process.error:confirmation==='rollback'?rollback.error:confirmation==='retry'?retryFailed.error:confirmation==='approve'?approve.error:reject.error} />
 </Modal>}
 </StudioFrame>;
}
