"use client";

import {parseApiError} from "@/lib/api-error";
import {useAppSelector} from "@/store/hooks";
import {AppLoader} from "@/components/ui/app-loader";
import {ApiErrorState} from "@/components/ui/api-error-state";
import {Card} from "@/components/ui/card";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from "@/components/shared/listing-ui";
import SearchableSelect from "@/components/ui/searchable-select";
import {Popover,PopoverTrigger,PopoverContent} from "@/components/ui/popover";
import {Modal} from "../access/permissions/permission-dialog";
import { useState, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Shield,
  Users,
  Clock,
  Smartphone,
  Plus,
  RefreshCw, SlidersHorizontal, ChevronDown,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  getSessionPolicies,
  updateSessionPolicy,
  createSessionPolicy,
  type SessionPolicy,
  type UpdateSessionPolicyPayload,
} from "@/lib/api/connect-central/policies";

// ── Constants ─────────────────────────────────────────────────────────────────

const CC_ACCENT = "var(--primary)";

type PolicyRow = SessionPolicy & { label: string };

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  it_admin: "IT Admin",
  hr_manager: "HR Manager",
  hr_officer: "HR Officer",
  manager: "Manager",
  finance: "Finance",
  employee: "Employee",
};

function toPolicyRow(p: SessionPolicy): PolicyRow {
  return { ...p, label: p.role ? (ROLE_LABELS[p.role] ?? p.role) : p.company_id ? "Company Default" : "System Default" };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function minutesToHuman(mins: number | null | undefined): string {
  if (!mins) return "—";
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

type StrictnessLevel = "Strict" | "Standard" | "Flexible";

function getStrictness(p: PolicyRow): StrictnessLevel {
  if (p.require_mfa && p.enforce_single_device) return "Strict";
  if (p.require_mfa || p.enforce_single_device) return "Standard";
  return "Flexible";
}

function StrictnessBadge({ level }: { level: StrictnessLevel }) {
  const styles: Record<StrictnessLevel, string> = {
    Strict: "bg-destructive/10 text-destructive border-destructive/25",
    Standard: "bg-accent/20 text-accent-foreground border-accent/40",
    Flexible: "bg-muted/50 text-muted-foreground border-border",
  };
  return <Badge className={cn("rounded-sm text-xs font-medium", styles[level])}>{level}</Badge>;
}

// ── Edit panel draft type ─────────────────────────────────────────────────────

type DraftPolicy = {
  label: string;
  role: string | null | undefined;
  session_timeout_minutes: number;
  absolute_timeout_minutes: number | null;
  max_concurrent_sessions: number;
  require_mfa: boolean;
  enforce_single_device: boolean;
  enforce_ip_whitelist: boolean;
  is_active: boolean;
};

function toDraft(p: PolicyRow): DraftPolicy {
  return {
    label: p.label,
    role: p.role,
    session_timeout_minutes: p.session_timeout_minutes,
    absolute_timeout_minutes: p.absolute_timeout_minutes ?? null,
    max_concurrent_sessions: p.max_concurrent_sessions,
    require_mfa: p.require_mfa,
    enforce_single_device: p.enforce_single_device,
    enforce_ip_whitelist: p.enforce_ip_whitelist,
    is_active: p.is_active,
  };
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <SessionPoliciesPage key={`${user}-${company}`} user={user} company={company}/>;}
function SessionPoliciesPage({user,company}:{user?:string;company?:string}) {
  const reduced=useReducedMotion();
  const [search,setSearch]=useState("");const [status,setStatus]=useState("");const [filters,setFilters]=useState(false);const [page,setPage]=useState(1);const [size,setSize]=useState(20);
  const queryClient = useQueryClient();
  const { data: apiPolicies, isLoading, isError, isFetching, error, refetch } = useQuery({
    queryKey: ["cc-session-policies",user,company],
    queryFn: ({signal})=>getSessionPolicies(signal),
    enabled:!!user&&!!company,retry:false,gcTime:0,
  });
  const policies: PolicyRow[] = useMemo(
    () => (apiPolicies ?? []).map(toPolicyRow),
    [apiPolicies]
  );
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftPolicy | null>(null);

  const activePolicies = policies.filter((p) => p.is_active).length;
  const rolesCovered = new Set(policies.map(p=>p.role).filter(Boolean)).size;
  const strictestTimeout = (policies.length ? Math.min(...policies.map((p) => p.session_timeout_minutes)) : 0);
  const singleDeviceRoles = policies.filter((p) => p.role && p.enforce_single_device).length;

  const mutation = useMutation({
    mutationFn: (vars: { uuid: string; payload: UpdateSessionPolicyPayload }) =>
      vars.uuid === "new" ? createSessionPolicy(vars.payload) : updateSessionPolicy(vars.uuid, vars.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cc-session-policies"] });
      toast.success("Session policy saved.");
      setSelectedUuid(null);
      setDraft(null);
    },
    onError: (apiFailure) => {
      void apiFailure; // The editor renders the backend error inline.
    },
  });

  function openEdit(policy: PolicyRow) {
    mutation.reset();
    setSelectedUuid(policy.is_system_default ? "new" : policy.uuid);
    setDraft(toDraft(policy));
  }

  function closePanel() {
    if (mutation.isPending) return;
    setSelectedUuid(null);
    setDraft(null);
  }

  function handleSave() {
    if (!draft || !selectedUuid || mutation.isPending) return;
    const existing=policies.find(policy=>policy.uuid===selectedUuid);
    const payload: UpdateSessionPolicyPayload = {
      ...(existing?{require_2fa_on_new_device:existing.require_2fa_on_new_device,allowed_ip_ranges:existing.allowed_ip_ranges,allowed_countries:existing.allowed_countries,effective_from:existing.effective_from}:{}),
      role: draft.role,
      session_timeout_minutes: draft.session_timeout_minutes,
      absolute_timeout_minutes: draft.absolute_timeout_minutes,
      max_concurrent_sessions: draft.max_concurrent_sessions,
      require_mfa: draft.require_mfa,
      enforce_single_device: draft.enforce_single_device,
      enforce_ip_whitelist: draft.enforce_ip_whitelist,
      is_active: draft.is_active,
    };
    mutation.mutate({ uuid: selectedUuid, payload });
  }


 const filtered=policies.filter(p=>(!status||(status==='active'?p.is_active:!p.is_active))&&[p.label,p.role].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 const pages=Math.max(1,Math.ceil(filtered.length/size));const currentPage=Math.min(page,pages);const visible=filtered.slice((currentPage-1)*size,currentPage*size);const ready=!!apiPolicies&&!isError;
 const stats=[{title:'Active policies',value:ready?activePolicies:null,note:'Configured as active',Icon:Shield,tone:'from-brand-800 to-brand-700',light:false},{title:'Roles covered',value:ready?rolesCovered:null,note:'Distinct roles with their own policy',Icon:Users,tone:'from-brand-700 to-brand-600',light:false},{title:'Shortest idle timeout',value:ready?minutesToHuman(strictestTimeout):null,note:'Across returned session policies',Icon:Clock,tone:'from-brand-500 to-brand-300',light:true},{title:'Single-device roles',value:ready?singleDeviceRoles:null,note:'Role policies enforcing one device',Icon:Smartphone,tone:'from-brand-400 to-brand-300',light:true}];
 function create(){mutation.reset();setSelectedUuid('new');setDraft({label:'New company policy',role:null,session_timeout_minutes:30,absolute_timeout_minutes:480,max_concurrent_sessions:3,require_mfa:true,enforce_single_device:false,enforce_ip_whitelist:false,is_active:true});}
 return <ListingPage title="Session policies" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search session policies…">
 <p className="text-[13px] text-muted-foreground">Manage session timeouts, sign-in limits and security requirements by role or company default.</p>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat,index)=><motion.div key={stat.title} className="flex min-w-0" initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.22,delay:reduced?0:index*.025}}><Card className={`h-48 w-full min-w-0 gap-0 border-0 bg-gradient-to-br ${stat.tone} py-0 shadow-md`}><div className={`flex h-full flex-col p-5 ${stat.light?'text-brand-900':'text-brand-contrast'}`}><stat.Icon className="mb-3 size-5 opacity-90"/><p className="text-3xl font-semibold tabular-nums">{typeof stat.value==='number'?stat.value.toLocaleString():stat.value??'—'}</p><p className="mt-1 min-h-10 text-[13px] font-medium leading-5">{stat.title}</p><p className="mt-auto pt-2 text-[11px] leading-4 opacity-80">{stat.note}</p></div></Card></motion.div>)}</div>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filters} onOpenChange={setFilters}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none p-4 font-sidebar"><p className="text-sm font-semibold">Filter session policies</p><div className="space-y-2"><Label>Status</Label><SearchableSelect aria-label="Policy status filter" widthClass="w-full" value={status} allValue="" allLabel="All statuses" options={[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}]} onChange={value=>{setStatus(value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8 rounded-none" aria-label="Refresh policies" disabled={isFetching||mutation.isPending} onClick={()=>void refetch()}><RefreshCw className="size-3.5"/></Button>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<Button className={listingButton} disabled={isLoading||isError||mutation.isPending} onClick={create}><Plus className="size-3.5"/>Add policy</Button>}/>
 {isError?<ApiErrorState error={error} onRetry={()=>void refetch()}/>:<ListingTable rows={visible} rowKey={p=>p.uuid} empty="No session policies match your search and filters." loading={isLoading?<AppLoader label="Loading session policies…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_p,i)=>(currentPage-1)*size+i+1},
 {key:'role',label:'Policy scope',render:p=><div className="font-medium">{p.label}{p.is_system_default&&<p className="text-xs text-muted-foreground font-normal">System fallback · editing creates an override</p>}</div>},
 {key:'max',label:'Max sessions',render:p=>p.max_concurrent_sessions},
 {key:'idle',label:'Idle timeout',render:p=>minutesToHuman(p.session_timeout_minutes)},
 {key:'absolute',label:'Absolute timeout',render:p=>p.absolute_timeout_minutes==null?'No limit':minutesToHuman(p.absolute_timeout_minutes)},
 {key:'device',label:'Single device',render:p=>p.enforce_single_device?'Required':'No'},
 {key:'mfa',label:'2FA',render:p=>p.require_mfa?'Required':'Optional'},
 {key:'controls',label:'Controls',render:p=><StrictnessBadge level={getStrictness(p)}/>},
 {key:'status',label:'Status',render:p=><span className={`inline-block border px-2 py-1 text-xs ${p.is_active?'border-primary/20 bg-primary/5 text-primary':'border-border bg-muted/50 text-muted-foreground'}`}>{p.is_active?'Active':'Inactive'}</span>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:p=><ListingActions label={p.label} actions={[{label:p.is_system_default?'Create override':'Edit policy',onSelect:()=>openEdit(p),disabled:mutation.isPending}]}/>}
 ]}/>}
 <ListingPagination page={currentPage} pages={pages} total={filtered.length} count={visible.length} size={size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={isLoading||isError||mutation.isPending}/></div>
 {selectedUuid&&draft&&<Modal title={selectedUuid==='new'?'Create session policy':'Edit session policy'} description={draft.label} busy={mutation.isPending} onClose={closePanel} footer={<><Button variant="outline" disabled={mutation.isPending} onClick={closePanel}>Cancel</Button><Button disabled={mutation.isPending} onClick={handleSave}>{mutation.isPending?<AppLoader variant="inline" label="Saving…" className="text-inherit"/>:'Save policy'}</Button></>}><fieldset className="grid gap-6 sm:grid-cols-2" disabled={mutation.isPending}>
                {selectedUuid === "new" && <label className="block text-xs text-muted-foreground">Role code (leave empty for company default)
                  <Input value={draft.role ?? ""} maxLength={100} disabled={mutation.isPending} onChange={(event) => setDraft(d => d ? {...d, role:event.target.value.trim() || null} : d)} className="mt-1" />
                </label>}
                {/* Session Limits */}
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Session Limits
                  </p>

                  {/* Max Sessions stepper */}
                  <div className="space-y-1.5">
                    <Label className="text-xs">Max Concurrent Sessions</Label>
                    <div className="flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 w-7 p-0"
                        onClick={() =>
                          setDraft((d) =>
                            d ? { ...d, max_concurrent_sessions: Math.max(1, d.max_concurrent_sessions - 1) } : d
                          )
                        }
                      >
                        –
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold">
                        {draft.max_concurrent_sessions}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 w-7 p-0"
                        onClick={() =>
                          setDraft((d) =>
                            d ? { ...d, max_concurrent_sessions: Math.min(20, d.max_concurrent_sessions + 1) } : d
                          )
                        }
                      >
                        +
                      </Button>
                    </div>
                  </div>

                  {/* Idle Timeout slider */}
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <Label className="text-xs">Idle Timeout</Label>
                      <span className="text-xs font-semibold" style={{ color: CC_ACCENT }}>
                        {minutesToHuman(draft.session_timeout_minutes)}
                      </span>
                    </div>
                    <Slider
                      aria-label="Idle timeout in minutes"
                      disabled={mutation.isPending}
                      min={1}
                      max={1440}
                      step={1}
                      value={[draft.session_timeout_minutes]}
                      onValueChange={([v]: [number]) =>
                        setDraft((d) => (d ? { ...d, session_timeout_minutes: v } : d))
                      }
                    />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>1 min</span>
                      <span>24h</span>
                    </div>
                  </div>

                  {/* Absolute Timeout slider (hours) */}
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <Label className="text-xs">Absolute Timeout</Label>
                      <span className="text-xs font-semibold" style={{ color: CC_ACCENT }}>
                        {minutesToHuman(draft.absolute_timeout_minutes)}
                      </span>
                    </div>
                    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.absolute_timeout_minutes === null} disabled={mutation.isPending} onChange={event => setDraft(d => d ? {...d, absolute_timeout_minutes:event.target.checked ? null : 480} : d)} />No absolute timeout</label>
                    <Slider
                      aria-label="Absolute timeout in minutes"
                      disabled={mutation.isPending || draft.absolute_timeout_minutes === null}
                      min={1}
                      max={1440}
                      step={1}
                      value={[draft.absolute_timeout_minutes ?? 1440]}
                      onValueChange={([v]: [number]) =>
                        setDraft((d) => (d ? { ...d, absolute_timeout_minutes: v } : d))
                      }
                    />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>1 min</span>
                      <span>24h</span>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Security Controls */}
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Security Controls
                  </p>

                  {(
                    [
                      { key: "enforce_single_device", label: "Single Device", desc: "Allow only one active session" },
                      { key: "require_mfa", label: "Require 2FA", desc: "Enforce multi-factor authentication" },
                      { key: "is_active", label: "Policy active", desc: "Apply this policy when admitting sessions" },

                    ] as const
                  ).map(({ key, label, desc }) => (
                    <div key={key} className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-foreground">{label}</p>
                        <p className="text-xs text-muted-foreground">{desc}</p>
                      </div>
                      <Switch
                        size="sm"
                        checked={draft[key]}
                        disabled={mutation.isPending}
                        onCheckedChange={(checked) =>
                          setDraft((d) => (d ? { ...d, [key]: checked } : d))
                        }
                      />
                    </div>
                  ))}
                </div>

</fieldset>{mutation.error&&<p role="alert" className="text-sm text-destructive">{parseApiError(mutation.error).message}</p>}</Modal>}
 </ListingPage>;
}
