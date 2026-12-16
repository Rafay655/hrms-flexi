"use client";
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {CalendarDays,Clock3,Bell,FileText,Wallet,Package,Sparkles,Plus,Files,CalendarClock,Briefcase,Eye,EyeOff,Download,CheckCircle2,Link2,LockKeyhole} from 'lucide-react';
import {useAppSelector} from '@/store/hooks';
import {Button} from '@/components/ui/button';
import {EmployeeAvatar} from '@/components/people-hub/employee-avatar';
import {AppLoader} from '@/components/ui/app-loader';
import {parseApiError} from '@/lib/api-error';
import {webPunchService} from '@/services/web-punch.service';
import {acquireLocation,PUNCH_LABELS} from '@/lib/web-punch';
import type {PunchType} from '@/types/web-punch';
import {essDashboardService} from '@/services/ess-dashboard.service';
import {EssLayout,EssLayoutProvider,EssCustomizeButton} from './dashboard-layout';
import {Panel} from './workspace';
import {EmployeeServices,QuickShortcuts} from './employee-services';
import {useModuleScope} from '@/hooks/use-module-visibility';
import {LeaveBalanceDetails,AnnouncementDetails} from './dashboard-details';
import {AttentionWidget,MoneyWidget,AssetsTicketsWidget} from './connected-widgets';
import {AttendanceSummary} from './attendance-summary';
export function LiveEssDashboard(){const {scope}=useModuleScope();return <Content key={scope} scope={scope}/>;}
function Content({scope}:{scope:string}){
 const [unlinked,setUnlinked]=useState(false);const onUnlinked=useCallback(()=>setUnlinked(true),[]);
 const authUser=useAppSelector(state=>state.auth.user);
 const query=useQuery({queryKey:['ess-dashboard',scope],queryFn:({signal})=>essDashboardService.get(signal),retry:false});
 const data=query.data;
 const employee=data?.employee;
 const employeeName=employee?.name?.trim() || authUser?.name || 'My profile';
 const live=useQuery({queryKey:['ess-dashboard-live',scope,data?.attendance?.live_endpoint],queryFn:({signal})=>essDashboardService.live(data!.attendance!.live_endpoint!,signal),enabled:!!data?.attendance?.live_endpoint,retry:false,refetchInterval:60000});
 const [amount,setAmount]=useState<{net_pay:number;currency?:string}|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const [selfie,setSelfie]=useState<File>();
 const [punchError,setPunchError]=useState('');
 const [selfieRequired,setSelfieRequired]=useState(false);
 const selfieId=useId();
 const selfieInput=useRef<HTMLInputElement>(null);
 const punching=useRef(false);
 const abort=useRef<AbortController|null>(null);const generation=useRef(0);
 useEffect(()=>()=>{generation.current++;abort.current?.abort();},[]);
 async function reveal(){generation.current++;abort.current?.abort();if(amount){setAmount(null);return;}if(!data?.payslip?.uuid)return;const revision=generation.current;const controller=new AbortController();abort.current=controller;setBusy(true);setError('');try{const value=await essDashboardService.amounts(data.payslip.uuid,controller.signal);if(revision===generation.current)setAmount(value);}catch(e){if(!controller.signal.aborted)setError(parseApiError(e).message);}finally{if(revision===generation.current)setBusy(false);}}
 async function download(){if(!data?.payslip?.uuid)return;setBusy(true);setError('');const controller=new AbortController();abort.current=controller;try{const result=await essDashboardService.download(data.payslip.uuid,controller.signal);if(controller.signal.aborted)return;const url=URL.createObjectURL(result.blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=result.filename;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(!controller.signal.aborted)setError(parseApiError(e).message);}finally{if(!controller.signal.aborted)setBusy(false);}}
 async function punch(type:PunchType){
  if(busy||punching.current)return;
  if(selfieRequired&&!selfie){
   setPunchError('Attach an attendance selfie to record your punch.');
   selfieInput.current?.focus();
   return;
  }
  const revision=generation.current;
  punching.current=true;
  setBusy(true);
  setPunchError('');
  try{
   const location=await acquireLocation();
   if(revision!==generation.current)return;
   await webPunchService.submit({
    punch_type:type,client_idempotency_key:crypto.randomUUID(),selfie,
    lat:location.lat,lng:location.lng,accuracy_meters:location.accuracy_meters,
    device_info:{user_agent:navigator.userAgent,timezone:data?.timezone??Intl.DateTimeFormat().resolvedOptions().timeZone},
   });
   if(revision!==generation.current)return;
   setSelfie(undefined);
   if(selfieInput.current)selfieInput.current.value='';
   await Promise.all([query.refetch(),live.refetch()]);
  }catch(error){
   if(revision!==generation.current)return;
   const issue=parseApiError(error);
   const missingSelfie=!selfie&&/selfie.*required|required.*selfie/i.test(issue.message);
   if(missingSelfie)setSelfieRequired(true);
   setPunchError(missingSelfie?'Attach an attendance selfie, then try again.':issue.fieldErrors.file?.[0]??issue.message);
  }finally{
   punching.current=false;
   if(revision===generation.current)setBusy(false);
  }
 }
 if(unlinked)return <div role="alert" className="p-8 font-sidebar"><h1 className="text-xl font-semibold">Employee profile not linked</h1><p className="mt-3 text-sm text-muted-foreground">Please contact HR to link your employee profile before using My ESS.</p></div>;
 if(query.isPending)return <AppLoader variant="page" label="Loading your workspace…"/>;
 if(query.isError){const e=parseApiError(query.error);return <div className="p-8 font-sidebar" role="alert"><h1 className="text-xl font-semibold">{e.code==='ESS_EMPLOYEE_NOT_LINKED'?'Employee profile not linked':e.status===403?'Workspace access restricted':'Unable to load your workspace'}</h1><p className="my-3 text-sm text-muted-foreground">{e.message}</p><Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></div>;}
 const unavailable=(id:string)=>data?.availability?.[id]?.reason??'This section is not available yet.';
 const empty=(message:string)=><div className="flex min-h-36 flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-5 py-6 text-center"><span className="mb-3 flex size-9 items-center justify-center rounded-full bg-primary/5 text-primary/60"><Link2 className="size-4"/></span><p className="text-xs font-medium text-foreground">Not connected yet</p><p className="mt-1.5 max-w-64 text-[11px] leading-5 text-muted-foreground">{message}</p></div>;
 const disabled=(id:string)=>data?.availability?.[id]?.available===false;
 const attendance=data?.attendance;const pay=data?.payslip;
 const punchActions=([{type:"in",flag:"can_punch_in"},{type:"out",flag:"can_punch_out"},{type:"break_start",flag:"can_break_start"},{type:"break_end",flag:"can_break_end"}] as const).filter(action=>live.data?.actions?.[action.flag]===true);
 const widgets=[
 {id:'Attendance today',content:<Panel title="Attendance today" icon={Clock3}>{disabled('attendance_today')?empty(unavailable('attendance_today')):<AttendanceSummary attendance={attendance} live={live.data} date={data?.reporting_date} timeZone={data?.timezone}>{live.isFetching&&<AppLoader variant="inline" label="Updating attendance…"/>}{live.isError&&<p className="text-xs text-destructive">Live attendance: {parseApiError(live.error).message}</p>}{punchActions.length>0&&<div className="space-y-2">
 <label htmlFor={selfieId} className="block text-xs font-medium">Attendance selfie</label>
 <input ref={selfieInput} id={selfieId} type="file" accept="image/jpeg,image/png,image/webp" capture="user"
  disabled={busy||live.isFetching} aria-required={selfieRequired} aria-describedby={selfieId+'-help'}
  onChange={event=>{setSelfie(event.currentTarget.files?.[0]);setPunchError('');}} className="block w-full text-xs"/>
 <p id={selfieId+'-help'} className="text-xs text-muted-foreground">{selfieRequired?'Attach a selfie before punching.':'Attach a selfie if your company requires one.'}</p>
 <div className="flex flex-wrap gap-2">{punchActions.map((action,index)=><Button className={`h-9 min-w-28 flex-1 rounded-md text-xs ${index===0?'':'border border-primary/15 bg-primary/5 text-primary hover:bg-primary/10'}`} key={action.type} disabled={busy||live.isFetching} onClick={()=>void punch(action.type)}>{PUNCH_LABELS[action.type]}</Button>)}</div>
 </div>}
 {punchError&&<p role="alert" className="text-xs text-destructive">{punchError}</p>}</AttendanceSummary>}</Panel>},
 {id:'Leave balances',content:<Panel title="My leave balances" icon={CalendarDays} action={<span className="rounded border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground">{data?.leave?.year??'—'}</span>}>{disabled('leave_balances')?empty(unavailable('leave_balances')):<LeaveBalanceDetails leave={data?.leave}/>}</Panel>},
 {id:'Latest payslip',content:<Panel title="My latest payslip" icon={FileText} action={<span className="rounded-md bg-primary/5 px-2 py-1 text-[10px] font-medium capitalize text-primary">{pay?.status??'Unavailable'}</span>}>{disabled('latest_payslip')?empty(unavailable('latest_payslip')):!pay?.uuid?empty('No paid payslip available.'):<><div><p className="text-[11px] text-muted-foreground">Payroll period</p><p className="mt-1 text-base font-semibold text-brand-900">{pay.period_label}</p></div><div className="my-4 flex items-center justify-between rounded-lg border border-primary/10 bg-gradient-to-br from-primary/10 to-primary/5 p-5"><div><p className="mb-2 text-[11px] text-muted-foreground">Net pay</p><span className="text-2xl font-semibold tracking-wide text-primary">{amount?`${amount.currency??''} ${amount.net_pay.toLocaleString()}`:'••••••••'}</span></div>{pay.can_reveal&&<Button size="icon" variant="ghost" disabled={busy} aria-label={amount?'Hide net pay':'Reveal net pay'} onClick={reveal}>{amount?<EyeOff className="size-4"/>:<Eye className="size-4"/>}</Button>}</div><p className="mb-4 flex items-center gap-1.5 text-[11px] text-muted-foreground"><LockKeyhole className="size-3"/>Your pay stays hidden until you reveal it.</p>{pay.can_download&&<Button className="mt-auto h-9 w-full rounded-md text-xs" variant="outline" disabled={busy} onClick={download}><Download className="size-4"/>Download payslip</Button>}{error&&<p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}</>}</Panel>},
 {id:'My requests',content:<Panel title="My pending requests" icon={Files} action={<span className="rounded-md bg-brand-500/20 px-2.5 py-1 text-[11px] font-medium text-primary">{data?.requests?.total_pending??'—'} pending</span>}>{disabled('my_requests')?empty(unavailable('my_requests')):<>{data?.requests?.items?.map(item=><div key={item.id} className="flex items-center justify-between gap-3 border-b border-border py-3 text-sm"><p className="min-w-0 truncate font-medium">{item.title}</p><span className="shrink-0 rounded bg-primary/5 px-2 py-1 text-[10px] text-primary">{item.status_label??item.status}</span></div>)}{!data?.requests?.items?.length&&<div className="flex min-h-44 flex-1 flex-col items-center justify-center rounded-lg bg-primary/[0.03] p-6 text-center"><span className="mb-3 flex size-11 items-center justify-center rounded-full border border-primary/10 bg-background text-primary"><CheckCircle2 className="size-5"/></span><h3 className="text-sm font-semibold text-brand-900">You’re all caught up</h3><p className="mt-2 max-w-60 text-xs leading-5 text-muted-foreground">You have no pending requests to track right now.</p></div>}</>}</Panel>},
 {id:'Announcements',content:<Panel title="Company announcements" icon={Bell} action={<span className="rounded-md bg-brand-400/20 px-2.5 py-1 text-[11px] font-medium text-primary">{data?.announcements?.unread_count??'—'} unread</span>}>{disabled('announcements')?empty(unavailable('announcements')):<AnnouncementDetails items={data?.announcements?.items??[]} timeZone={data?.timezone??'Asia/Karachi'}/>}</Panel>},
 {id:'Quick actions',content:<Panel title="Quick shortcuts" icon={Plus}><QuickShortcuts scope={scope} onUnlinked={onUnlinked}/></Panel>},
 {id:'Your services',content:<Panel title="Employee services" icon={Briefcase}><EmployeeServices scope={scope} snapshot={data?.services} onUnlinked={onUnlinked}/></Panel>},
 {id:'Needs your attention',content:<Panel title="My action centre" icon={Bell} action={<span className="rounded bg-brand-500/20 px-2 py-1 text-[11px]">{data?.attention_count??'—'} actions</span>}>{disabled('needs_attention')?empty(unavailable('needs_attention')):Array.isArray(data?.attention)?<AttentionWidget items={data.attention} timeZone={data?.timezone??'Asia/Karachi'}/>:empty('No action-centre data was returned by the dashboard API.')}</Panel>},
 {id:'Money & compliance',content:<Panel title="Money & benefits" icon={Wallet}>{disabled('money_compliance')?empty(unavailable('money_compliance')):data?.money?<MoneyWidget money={data.money}/>:empty('No financial summary was returned by the dashboard API.')}</Panel>},
 {id:'My assets & tickets',content:<Panel title="Assets & support" icon={Package}>{disabled('assets_tickets')?empty(unavailable('assets_tickets')):data?.assets_tickets?<AssetsTicketsWidget data={data.assets_tickets}/>:empty('No asset or ticket summary was returned by the dashboard API.')}</Panel>},
 ...([{id:'Ask Flexi',key:'ask_flexi',icon:Sparkles},{id:'Upcoming',key:'upcoming',icon:CalendarClock}].map(item=>({id:item.id,content:<Panel title={item.id==='Upcoming'?'Coming up':item.id} icon={item.icon}>{empty(unavailable(item.key))}</Panel>})))
 ];
 return <EssLayoutProvider scope={scope}><div className="space-y-5 py-2 font-sidebar">
 <header className="flex flex-wrap items-center justify-between gap-4">
   <div>
     <h1 className="text-2xl font-semibold text-brand-900">My workspace</h1>
     <p className="mt-1 text-xs text-muted-foreground">{[data?.reporting_date,data?.timezone].filter(Boolean).join(' · ')}</p>
   </div>
   <EssCustomizeButton/>
 </header>
 <section className="relative isolate overflow-hidden rounded-xl border border-brand-600/30 bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-5 py-6 text-brand-contrast shadow-sm sm:px-7 sm:py-7">
 <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-32 size-80 rounded-full border border-brand-contrast/10 bg-brand-contrast/[0.025]"/><div aria-hidden="true" className="pointer-events-none absolute -bottom-36 right-28 size-64 rounded-full border border-brand-500/15 bg-brand-500/5"/>
 <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
 <div className="flex min-w-0 items-center gap-4">
   <EmployeeAvatar key={employee?.uuid} name={employeeName} photo={employee?.avatar_url} className="size-14 shrink-0 border border-brand-500/40 shadow-sm ring-4 ring-brand-contrast/5" />
   <div className="min-w-0">
     <p className="mb-2 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-brand-500"><span className="h-px w-5 bg-brand-500/60"/>Your personal workspace</p>
     <h2 className="break-words text-lg font-semibold tracking-tight sm:text-2xl">Welcome back{employee?.name || authUser?.name ? `, ${employeeName}` : ''}</h2>
     {employee?.employee_code && <p className="mt-1 break-words text-xs text-brand-contrast/80">Employee ID {employee.employee_code}</p>}
     <p className="mt-2 text-xs leading-5 text-brand-contrast/65">Your workday, requests and updates — all in one place.</p>
   </div>
 </div>
 {data?.reporting_date&&<div className="flex items-center gap-3 border-t border-brand-contrast/10 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0"><span className="flex size-10 items-center justify-center rounded-xl border border-brand-contrast/10 bg-brand-contrast/5 text-brand-500"><CalendarDays className="size-5"/></span><div><p className="text-[11px] text-brand-contrast/60">{new Intl.DateTimeFormat('en-GB',{weekday:'long',timeZone:'UTC'}).format(new Date(`${data.reporting_date}T12:00:00Z`))}</p><p className="mt-1 text-sm font-semibold">{new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${data.reporting_date}T12:00:00Z`))}</p>{data.company?.name&&<p className="mt-1 text-[10px] text-brand-contrast/60">{data.company.name}</p>}</div></div>}
 </div>
 </section><EssLayout widgets={widgets}/></div></EssLayoutProvider>;
}
