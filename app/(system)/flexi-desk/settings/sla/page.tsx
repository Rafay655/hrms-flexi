"use client";

/**
 * FlexiDesk settings — SLA targets (flexidesk.settings.manage).
 *
 * One SLA per category and priority; a row with no category is the company default for that priority. Resolution must
 * be longer than the first response. "Working hours only" means the clock stops outside the working days and hours (and,
 * if chosen, on public holidays) — the screen says exactly when it runs so nobody has to guess.
 */

import React from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { AppLoader } from "@/components/ui/app-loader";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { Plus, RefreshCw, SlidersHorizontal, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ListingPage, ListingToolbar, ListingTable, ListingActions, ListingPagination, listingButton } from "@/components/shared/listing-ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { flattenFieldErrors, parseApiError, slaCoverageLabel, validateSlaForm, type SlaFormErrors } from "@/lib/flexi-desk";
import type { AdminCategory, Priority, SlaConfig } from "@/types/flexi-desk.types";
import { Field, SettingsTabs, SettingsSelect, fieldInput } from "@/components/flexi-desk/SettingsParts";

const PRIORITIES: Priority[] = ["low", "normal", "high", "critical"];
const DAYS = [
  { n: 1, label: "Mon" }, { n: 2, label: "Tue" }, { n: 3, label: "Wed" }, { n: 4, label: "Thu" }, { n: 5, label: "Fri" }, { n: 6, label: "Sat" }, { n: 7, label: "Sun" },
];

type FormState = {
  category_uuid: string;
  name: string;
  priority: Priority;
  response_hours: string;
  resolution_hours: string;
  warning_at_percent: string;
  auto_escalate: boolean;
  working_hours_only: boolean;
  working_days: number[];
  workday_start: string;
  workday_end: string;
  timezone: string;
  holiday_provider: boolean;
  is_active: boolean;
};

const blank: FormState = {
  category_uuid: "", name: "", priority: "normal", response_hours: "4", resolution_hours: "16", warning_at_percent: "80", auto_escalate: true,
  working_hours_only: true, working_days: [1, 2, 3, 4, 5], workday_start: "09:00", workday_end: "18:00", timezone: "Asia/Karachi", holiday_provider: false, is_active: true,
};

function fromSla(s: SlaConfig): FormState {
  return {
    category_uuid: s.category_uuid ?? "", name: s.name, priority: s.priority, response_hours: String(s.response_hours), resolution_hours: String(s.resolution_hours),
    warning_at_percent: String(s.warning_at_percent), auto_escalate: s.auto_escalate, working_hours_only: s.working_hours_only, working_days: s.working_days,
    workday_start: s.workday_start, workday_end: s.workday_end, timezone: s.timezone, holiday_provider: !!s.holiday_provider, is_active: s.is_active,
  };
}

function SlaForm({ sla, categories, onDone, onClose }: { sla?: SlaConfig; categories: AdminCategory[]; onDone: () => void; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [f, setF] = React.useState<FormState>(sla ? fromSla(sla) : blank);
  const [errors, setErrors] = React.useState<SlaFormErrors & Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch }));

  const numbers = { response_hours: Number(f.response_hours), resolution_hours: Number(f.resolution_hours), warning_at_percent: Number(f.warning_at_percent) };
  const coverage = slaCoverageLabel({ working_hours_only: f.working_hours_only, working_days: f.working_days, workday_start: f.workday_start, workday_end: f.workday_end, timezone: f.timezone, holiday_provider: f.holiday_provider ? "leave_ease" : null });

  const save = useMutation({
    mutationFn: () => flexiDeskService.saveSlaConfig(sla?.uuid ?? null, {
      category_uuid: f.category_uuid || null,
      name: f.name.trim(),
      priority: f.priority,
      ...numbers,
      auto_escalate: f.auto_escalate,
      working_hours_only: f.working_hours_only,
      working_days: [...f.working_days].sort((a, b) => a - b),
      workday_start: f.workday_start,
      workday_end: f.workday_end,
      timezone: f.timezone.trim(),
      holiday_provider: f.holiday_provider ? "leave_ease" : null,
      is_active: f.is_active,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: flexiDeskKeys.adminSla() });
      onDone();
    },
    onError: (err) => {
      const parsed = parseApiError(err);
      setErrors(flattenFieldErrors(parsed?.field_errors));
      setError(parsed?.message ?? "That did not work. Please try again.");
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateSlaForm({ name: f.name, ...numbers, working_hours_only: f.working_hours_only, working_days: f.working_days, workday_start: f.workday_start, workday_end: f.workday_end });
    setErrors(found);
    setError(null);
    if (!save.isPending && Object.keys(found).length === 0) save.mutate();
  };

  const toggleDay = (n: number) => set({ working_days: f.working_days.includes(n) ? f.working_days.filter((d) => d !== n) : [...f.working_days, n] });

  return (
    <Modal title={sla ? "Edit SLA target" : "Add SLA target"} description="Define service targets, working time and escalation behavior." busy={save.isPending} onClose={onClose} footer={<><Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button><Button type="submit" form="sla-settings-form" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button></>}>
    <form id="sla-settings-form" noValidate onSubmit={submit} className="space-y-5" aria-label={sla ? "Edit SLA" : "New SLA"}><fieldset disabled={save.isPending} className="min-w-0 space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name" error={errors.name}><input value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} className={fieldInput} /></Field>
        <Field label="Applies to" error={errors.category_uuid}>
          <SettingsSelect value={f.category_uuid} onChange={(e) => set({ category_uuid: e.target.value })} className={fieldInput}>
            <option value="">Every category (company default)</option>
            {categories.map((c) => <option key={c.uuid} value={c.uuid}>{c.name}</option>)}
          </SettingsSelect>
        </Field>
        <Field label="Priority" error={errors.priority}>
          <SettingsSelect value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })} className={fieldInput}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </SettingsSelect>
        </Field>
        <Field label="First response within (hours)" error={errors.response_hours}><input type="number" min={1} value={f.response_hours} onChange={(e) => set({ response_hours: e.target.value })} className={fieldInput} /></Field>
        <Field label="Resolved within (hours)" error={errors.resolution_hours} hint="Must be longer than the response time."><input type="number" min={1} value={f.resolution_hours} onChange={(e) => set({ resolution_hours: e.target.value })} className={fieldInput} /></Field>
        <Field label="Warn at (% of the time used)" error={errors.warning_at_percent} hint="The resolver is warned at this point; auto-escalation triggers at a breach."><input type="number" min={1} max={99} value={f.warning_at_percent} onChange={(e) => set({ warning_at_percent: e.target.value })} className={fieldInput} /></Field>
      </div>

      <label className="flex items-center justify-between gap-3 border border-border bg-muted/15 p-3 text-sm text-foreground"><Switch checked={f.auto_escalate} onCheckedChange={value => set({ auto_escalate: value })} disabled={save.isPending} /> Escalate automatically when the SLA is breached</label>
      <label className="flex items-center justify-between gap-3 border border-border bg-muted/15 p-3 text-sm text-foreground"><Switch checked={f.working_hours_only} onCheckedChange={value => set({ working_hours_only: value })} disabled={save.isPending} /> Count working hours only</label>

      {f.working_hours_only && (
        <fieldset className="space-y-3 border border-border bg-muted/15 p-4">
          <legend className="px-1 text-xs text-muted-foreground">Working time</legend>
          <div className="flex flex-wrap gap-3" role="group" aria-label="Working days">
            {DAYS.map((d) => (
              <label key={d.n} className="flex items-center gap-1 text-sm text-foreground"><Checkbox checked={f.working_days.includes(d.n)} onCheckedChange={() => toggleDay(d.n)} /> {d.label}</label>
            ))}
          </div>
          {errors.working_days && <p role="alert" className="text-xs text-destructive">{errors.working_days}</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Starts" error={errors.workday_start}><input type="time" value={f.workday_start} onChange={(e) => set({ workday_start: e.target.value })} className={fieldInput} /></Field>
            <Field label="Ends" error={errors.workday_end}><input type="time" value={f.workday_end} onChange={(e) => set({ workday_end: e.target.value })} className={fieldInput} /></Field>
            <Field label="Time zone" error={errors.timezone}><input value={f.timezone} onChange={(e) => set({ timezone: e.target.value })} className={fieldInput} /></Field>
          </div>
          <label className="flex items-center justify-between gap-3 border border-border bg-muted/15 p-3 text-sm text-foreground"><Switch checked={f.holiday_provider} onCheckedChange={value => set({ holiday_provider: value })} disabled={save.isPending} /> Skip public holidays (from the LeaveEase calendar)</label>
        </fieldset>
      )}

      <p className="border border-brand-500/40 bg-brand-500/10 p-3 text-sm text-foreground" aria-live="polite"><span className="font-medium">The clock: </span>{coverage}</p>

      <label className="flex items-center justify-between gap-3 border border-border bg-muted/15 p-3 text-sm text-foreground"><Switch checked={f.is_active} onCheckedChange={value => set({ is_active: value })} disabled={save.isPending} /> Active</label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {errors.holiday_provider && <p role="alert" className="text-xs text-destructive">{errors.holiday_provider}</p>}
      </fieldset>
    </form></Modal>
  );
}

export default function SlaSettingsPage(){const {scope}=useModuleScope();return <SlaSettings key={scope} scope={scope}/>;}
function SlaSettings({scope}:{scope:string}) {
 const client=useQueryClient();
 const slaQuery=useQuery({queryKey:[...flexiDeskKeys.adminSla(),scope],queryFn:flexiDeskService.listSlaConfigs,retry:false,gcTime:0});
 const categoriesQuery=useQuery({queryKey:[...flexiDeskKeys.adminCategories(),scope],queryFn:flexiDeskService.listAdminCategories,retry:false,gcTime:0});
 const [editing,setEditing]=React.useState<SlaConfig|"new"|null>(null);const [target,setTarget]=React.useState<SlaConfig|null>(null);
 const [search,setSearch]=React.useState("");const [status,setStatus]=React.useState("");const [priority,setPriority]=React.useState("");const [category,setCategory]=React.useState("");
 const [page,setPage]=React.useState(1);const [size,setSize]=React.useState(20);
 const [error,setError]=React.useState<string|null>(null);const [success,setSuccess]=React.useState<string|null>(null);
 const categories=categoriesQuery.data??[];
 const categoryName=(uuid:string|null)=>uuid?categories.find(c=>c.uuid===uuid)?.name??"Removed category":"Company default";
 const rows=[...(slaQuery.data??[])].sort((a,b)=>categoryName(a.category_uuid).localeCompare(categoryName(b.category_uuid))||PRIORITIES.indexOf(a.priority)-PRIORITIES.indexOf(b.priority));
 const filtered=rows.filter(row=>(!status||String(row.is_active)===status)&&(!priority||row.priority===priority)&&(!category||(category==="default"?!row.category_uuid:row.category_uuid===category))&&[row.name,categoryName(row.category_uuid),row.priority].some(value=>value.toLowerCase().includes(search.trim().toLowerCase())));
 const pages=Math.max(1,Math.ceil(filtered.length/size));const current=Math.min(page,pages);const visible=filtered.slice((current-1)*size,current*size);
 const loading=slaQuery.isPending||categoriesQuery.isPending;const failed=slaQuery.isError||categoriesQuery.isError;
 const remove=useMutation({mutationFn:(uuid:string)=>flexiDeskService.deleteSlaConfig(uuid),onSuccess:()=>{setTarget(null);setSuccess("SLA target deleted.");void client.invalidateQueries({queryKey:flexiDeskKeys.adminSla()});},onError:err=>setError(parseApiError(err)?.message??"Could not delete this SLA target.")});
 const refresh=()=>{void slaQuery.refetch();void categoriesQuery.refetch();};
 const activeFilters=[status,priority,category].filter(Boolean).length;
 return <ListingPage title="SLA targets" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search targets, categories or priorities…"><p className="text-sm leading-6 text-muted-foreground">Set response and resolution times. Category targets override the company default for the same priority.</p><SettingsTabs/>
 <section className="border border-border bg-background"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+" border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5"/>Filter{activeFilters>0&&` (${activeFilters})`}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none font-sidebar"><p className="text-sm font-semibold">Filter SLA targets</p><Field label="Category"><SettingsSelect value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">All categories</option><option value="default">Company default</option>{categories.map(c=><option key={c.uuid} value={c.uuid}>{c.name}</option>)}</SettingsSelect></Field><Field label="Priority"><SettingsSelect value={priority} onChange={e=>{setPriority(e.target.value);setPage(1);}}><option value="">All priorities</option>{PRIORITIES.map(value=><option key={value} value={value}>{value[0].toUpperCase()+value.slice(1)}</option>)}</SettingsSelect></Field><Field label="Status"><SettingsSelect value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></SettingsSelect></Field><Button variant="outline" className={listingButton} onClick={()=>{setStatus("");setPriority("");setCategory("");setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" aria-label="Refresh SLA targets" className={listingButton} disabled={slaQuery.isFetching||categoriesQuery.isFetching||remove.isPending} onClick={refresh}><RefreshCw className="size-4"/></Button></>} actions={<Button className={listingButton} disabled={loading||failed||remove.isPending} onClick={()=>setEditing("new")}><Plus className="size-4"/>Add SLA target</Button>}/>
 {failed?<div role="alert" className="space-y-3 p-6 text-sm"><p className="text-destructive">{parseApiError(slaQuery.error??categoriesQuery.error)?.message??"Could not load SLA settings."}</p><Button variant="outline" onClick={refresh}>Retry</Button></div>:<><ListingTable rows={visible} rowKey={row=>row.uuid} loading={loading?<AppLoader label="Loading SLA targets…"/>:undefined} empty="No matching SLA targets. Add a target or clear the filters." columns={[
 {key:"sr",label:"Sr.",className:"w-16",render:(_,i)=>(current-1)*size+i+1},
 {key:"name",label:"SLA target",render:row=><div><p className="font-medium text-primary">{row.name}</p><p className="mt-1 text-xs text-muted-foreground">{categoryName(row.category_uuid)}</p></div>},
 {key:"priority",label:"Priority",render:row=><span className="capitalize">{row.priority}</span>},
 {key:"response",label:"Response",render:row=><span className="whitespace-nowrap tabular-nums">{row.response_hours} hours</span>},
 {key:"resolution",label:"Resolution",render:row=><span className="whitespace-nowrap tabular-nums">{row.resolution_hours} hours</span>},
 {key:"clock",label:"Working time",className:"min-w-56 max-w-72",render:row=><div><p className="text-xs leading-5 text-muted-foreground">{slaCoverageLabel(row)}</p><p className="mt-1 text-xs">Warn at {row.warning_at_percent}%{row.auto_escalate?" · Auto-escalation":""}</p></div>},
 {key:"status",label:"Status",render:row=><span className="inline-flex whitespace-nowrap border border-primary/15 bg-primary/5 px-2 py-0.5 text-xs text-primary">{row.is_active?"Active":"Inactive"}</span>},
 {key:"actions",label:"Actions",className:"w-20 text-center",render:row=><ListingActions label={row.name} actions={[{label:"Edit",onSelect:()=>setEditing(row),disabled:remove.isPending},{label:"Delete",onSelect:()=>{setError(null);setTarget(row);},disabled:remove.isPending}]} />}
 ]}/>{!loading&&<ListingPagination page={current} pages={pages} total={filtered.length} count={visible.length} size={size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}}/>}</>}
 </section>
 {editing&&<SlaForm sla={editing==="new"?undefined:editing} categories={categories} onClose={()=>setEditing(null)} onDone={()=>{setEditing(null);setSuccess("SLA target saved.");}}/>}
 {target&&<Modal title="Delete SLA target?" description="This action cannot be undone." busy={remove.isPending} onClose={()=>setTarget(null)} footer={<><Button variant="outline" disabled={remove.isPending} onClick={()=>setTarget(null)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={()=>remove.mutate(target.uuid)}>{remove.isPending?"Deleting…":"Delete target"}</Button></>}><p className="text-sm">Delete <strong>{target.name}</strong>? Tickets that use this configuration may no longer receive its service targets.</p>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</Modal>}
 {success&&<Modal title="Changes saved" description="SLA settings are up to date." onClose={()=>setSuccess(null)} footer={<Button onClick={()=>setSuccess(null)}>Done</Button>}><p className="text-sm">{success}</p></Modal>}
 </ListingPage>;
}
