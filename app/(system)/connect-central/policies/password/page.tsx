"use client";
import {useState,type ReactNode} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {motion,useReducedMotion} from 'framer-motion';
import {KeyRound,History,Timer,Lock,CheckCircle2,RefreshCw,Save,RotateCcw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Switch} from '@/components/ui/switch';
import {Separator} from '@/components/ui/separator';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import {useAppSelector} from '@/store/hooks';
import {parseApiError} from '@/lib/api-error';
import {getPasswordPolicy,updatePasswordPolicy,type PasswordPolicy} from '@/lib/api/connect-central/policies';
import {listingButton} from '@/components/shared/listing-ui';
function Section({title,children}:{title:string;children:ReactNode}){return <section className="space-y-4"><h2 className="border-b border-border pb-3 text-base font-semibold">{title}</h2>{children}</section>;}
function ToggleRow({id,label,checked,onCheckedChange}:{id:string;label:string;checked:boolean;onCheckedChange:(value:boolean)=>void}){return <div className="flex items-center justify-between gap-4 py-1"><Label htmlFor={id} className="text-sm font-normal">{label}</Label><Switch id={id} checked={checked} onCheckedChange={onCheckedChange}/></div>;}
function NumField({label,hint,value,min,max,step=1,onChange}:{label:string;hint?:string;value:number;min:number;max:number;step?:number;onChange:(value:number)=>void}){return <div className="flex items-start gap-4"><div className="flex-1"><Label htmlFor={label} className="text-sm font-medium">{label}</Label>{hint&&<p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}</div><Input id={label} aria-label={label} type="number" required min={min} max={max} step={step} value={Number.isNaN(value)?'':value} onChange={e=>onChange(e.target.value===''?NaN:Number(e.target.value))} className="h-9 w-24 rounded-none text-right"/></div>;}
function LivePreview({ form }: { form: PasswordPolicy }) {
  const bullets: string[] = [];

  bullets.push(`Passwords must be at least ${form.min_length} characters`);

  const reqs: string[] = [];
  if (form.require_uppercase) reqs.push("uppercase");
  if (form.require_lowercase) reqs.push("lowercase");
  if (form.require_numbers) reqs.push("numbers");
  if (form.require_symbols) reqs.push("symbols");
  if (reqs.length > 0)
    bullets.push(`Must include: ${reqs.join(", ")}`);
  else
    bullets.push("No character-type requirements enforced");

  if (form.history_count > 0)
    bullets.push(`Cannot reuse last ${form.history_count} passwords`);

  if (form.min_age_days > 0)
    bullets.push(
      `Password cannot be changed for ${form.min_age_days} day${form.min_age_days !== 1 ? "s" : ""} after reset`
    );

  if (form.expiry_days > 0)
    bullets.push(`Expires every ${form.expiry_days} days`);
  else
    bullets.push("Password never expires");

  bullets.push(
    `Account locked after ${form.max_failed_attempts} failed attempt${form.max_failed_attempts !== 1 ? "s" : ""} for ${form.lockout_duration_minutes} min`
  );

  bullets.push(
    `Max ${form.max_login_attempts_per_minute} login attempt${form.max_login_attempts_per_minute !== 1 ? "s" : ""} per minute`
  );

  return (
    <div className="rounded-none border border-border bg-muted/30 p-5 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-3">
        Policy preview
      </p>
      <p className="text-xs text-muted-foreground -mt-2 mb-2">
        Updates as you edit
      </p>
      <ul className="space-y-1.5">
        
          {bullets.map((b) => (
            <li
              key={b}
              className="flex items-start gap-2 text-[12px] text-foreground"
            >
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
              {b}
            </li>
          ))}
        
      </ul>
    </div>
  );
}


export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <PasswordPolicyPage key={`${user}-${company}`} user={user} company={company}/>;}
function PasswordPolicyPage({user,company}:{user?:string;company?:string}){
 const client=useQueryClient();const reduced=useReducedMotion();const [draft,setDraft]=useState<PasswordPolicy|null>(null);
 const query=useQuery({queryKey:['connect-central','password-policy',user,company],queryFn:({signal})=>getPasswordPolicy(signal),enabled:!!user&&!!company,retry:false,gcTime:0});
 const form=draft??query.data;const isDirty=!!draft&&JSON.stringify(draft)!==JSON.stringify(query.data);
 const mutation=useMutation({mutationFn:()=>{if(!form)throw new Error('Load the policy before saving.');return updatePasswordPolicy({min_length:form.min_length,require_uppercase:form.require_uppercase,require_lowercase:form.require_lowercase,require_numbers:form.require_numbers,require_symbols:form.require_symbols,history_count:form.history_count,expiry_days:form.expiry_days,min_age_days:form.min_age_days,max_failed_attempts:form.max_failed_attempts,lockout_duration_minutes:form.lockout_duration_minutes,max_login_attempts_per_minute:form.max_login_attempts_per_minute,is_active:form.is_active});},onSuccess:saved=>{client.setQueryData(['connect-central','password-policy',user,company],saved);setDraft(null);},retry:false});
 const isPending=mutation.isPending;
 function set<K extends keyof PasswordPolicy>(key:K,value:PasswordPolicy[K]){if(form)setDraft({...form,[key]:value});mutation.reset();}
 if(query.isPending)return <AppLoader variant="page" label="Loading password policy…"/>;
 if(query.error||!form)return <ApiErrorState error={query.error??new Error('Password policy unavailable.')} onRetry={()=>void query.refetch()}/>;
 const stats=[{title:'Minimum length',value:String(form.min_length),note:'Characters required per password',Icon:KeyRound,tone:'from-brand-800 to-brand-700',light:false},{title:'Password history',value:String(form.history_count),note:'Previous passwords blocked from reuse',Icon:History,tone:'from-brand-700 to-brand-600',light:false},{title:'Password expiry',value:form.expiry_days?`${form.expiry_days} days`:'Never',note:'Configured password lifetime',Icon:Timer,tone:'from-brand-500 to-brand-300',light:true},{title:'Account lockout',value:String(form.max_failed_attempts),note:`Failed attempts · ${form.lockout_duration_minutes} minute lockout`,Icon:Lock,tone:'from-brand-400 to-brand-300',light:true}];
 return <div className="w-full min-w-0 space-y-4 py-2 font-sidebar text-foreground"><header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight text-brand-900">Password policy</h1><p className="mt-1 text-[13px] text-muted-foreground">Configure company password requirements, expiry and sign-in protection.</p></div><div className="flex items-center gap-3"><span className="border border-border bg-muted/50 px-2 py-1 text-xs">{form.is_active?'Active':'Inactive'}{isDirty?' · Unsaved changes':''}</span><Button variant="outline" className={listingButton} disabled={isPending||query.isFetching||isDirty} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/>Refresh</Button></div></header>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat,index)=><motion.div key={stat.title} className="flex min-w-0" initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.22,delay:reduced?0:index*.025}}><Card className={`h-48 w-full min-w-0 gap-0 border-0 bg-gradient-to-br ${stat.tone} py-0 shadow-md`}><div className={`flex h-full flex-col p-5 ${stat.light?'text-brand-900':'text-brand-contrast'}`}><stat.Icon className="mb-3 size-5 opacity-90"/><p className="text-3xl font-semibold tabular-nums">{stat.value}</p><p className="mt-1 min-h-10 text-[13px] font-medium leading-5">{stat.title}</p><p className="mt-auto pt-2 text-xs leading-4 opacity-80">{stat.note}</p></div></Card></motion.div>)}</div>
 <form onSubmit={event=>{event.preventDefault();if(isDirty&&!isPending)mutation.mutate();}} className="space-y-4"><div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]"><fieldset disabled={isPending} className="min-w-0 space-y-6 border border-border bg-background p-5 sm:p-6">
          {/* Password Complexity */}
          <Section title="Password Complexity">
            <ToggleRow
              id="require_uppercase"
              label="Require uppercase letters (A–Z)"
              checked={form.require_uppercase}
              onCheckedChange={(v) => set("require_uppercase", v)}
            />
            <ToggleRow
              id="require_lowercase"
              label="Require lowercase letters (a–z)"
              checked={form.require_lowercase}
              onCheckedChange={(v) => set("require_lowercase", v)}
            />
            <ToggleRow
              id="require_numbers"
              label="Require numbers (0–9)"
              checked={form.require_numbers}
              onCheckedChange={(v) => set("require_numbers", v)}
            />
            <ToggleRow
              id="require_symbols"
              label="Require symbols (!@#$…)"
              checked={form.require_symbols}
              onCheckedChange={(v) => set("require_symbols", v)}
            />
            <Separator />
            <NumField
              label="Minimum length"
              hint="Characters required (8–32)"
              value={form.min_length}
              min={8}
              max={32}
              onChange={(v) => set("min_length", v)}
            />
          </Section>

          <Separator />

          {/* Password History */}
          <Section title="Password History">
            <NumField
              label="Prevent reuse of last N passwords"
              hint="Set to 0 to disable"
              value={form.history_count}
              min={0}
              max={24}
              onChange={(v) => set("history_count", v)}
            />
            <NumField
              label="Minimum password age (days)"
              hint="Days before a user can change their password (0 = no restriction)"
              value={form.min_age_days}
              min={0}
              max={30}
              onChange={(v) => set("min_age_days", v)}
            />
          </Section>

          <Separator />

          {/* Expiry & Lockout */}
          <Section title="Expiry & Lockout">
            <NumField
              label="Password expires in (days)"
              hint="0 = never expires"
              value={form.expiry_days}
              min={0}
              max={365}
              onChange={(v) => set("expiry_days", v)}
            />
            <NumField
              label="Max failed attempts"
              hint="Before account is locked"
              value={form.max_failed_attempts}
              min={1}
              max={20}
              onChange={(v) => set("max_failed_attempts", v)}
            />
            <NumField
              label="Lockout duration (minutes)"
              hint="Duration of the automatic lockout"
              value={form.lockout_duration_minutes}
              min={1}
              max={1440}
              onChange={(v) => set("lockout_duration_minutes", v)}
            />
            <NumField
              label="Max login attempts per minute"
              hint="Rate-limiting threshold per email"
              value={form.max_login_attempts_per_minute}
              min={1}
              max={60}
              onChange={(v) => set("max_login_attempts_per_minute", v)}
            />
          </Section>

 <Separator/><Section title="Policy status"><ToggleRow id="is_active" label="Enable password policy" checked={form.is_active} onCheckedChange={v=>set('is_active',v)}/></Section>
 </fieldset><aside className="min-w-0"><LivePreview form={form}/></aside></div>
 {mutation.error&&<div role="alert" className="border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"><p>{parseApiError(mutation.error).message}</p>{Object.entries(parseApiError(mutation.error).fieldErrors).map(([key,values])=><p key={key} className="mt-1">{key.replaceAll('_',' ')}: {values.join(' ')}</p>)}</div>}
 {mutation.isSuccess&&!isDirty&&<p role="status" className="text-sm text-primary">Password policy saved successfully.</p>}
 <footer className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/30 px-5 py-4"><p className="text-xs text-muted-foreground">{isDirty?'Changes are not saved yet.':'Showing the saved company policy.'}</p><div className="flex gap-2"><Button type="button" variant="outline" className={listingButton} disabled={isPending||!isDirty} onClick={()=>{setDraft(null);mutation.reset();}}><RotateCcw className="size-3.5"/>Discard changes</Button><Button type="submit" className={listingButton} disabled={isPending||!isDirty}>{isPending?<AppLoader variant="inline" label="Saving…" className="text-inherit"/>:<><Save className="size-3.5"/>Save changes</>}</Button></div></footer></form></div>;
}
