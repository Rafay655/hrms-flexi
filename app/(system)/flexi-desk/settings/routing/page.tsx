"use client";

/**
 * FlexiDesk settings — routing rules (flexidesk.settings.manage).
 *
 * Rules are checked from the top; the FIRST active rule whose conditions ALL match decides where a ticket goes, so the
 * order on this screen is the order of evaluation. Drag a rule (or use the arrows) to reorder: the whole list is saved in
 * one step, so the order is never half-changed. A rule needs at least one thing to match and exactly one target.
 */

import React from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { AppLoader } from "@/components/ui/app-loader";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { Plus, RefreshCw, SlidersHorizontal, ChevronDown, GripVertical } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ListingPage, ListingToolbar, ListingActions, listingButton } from "@/components/shared/listing-ui";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { flattenFieldErrors, moveItem, parseApiError, parseKeywords, routingRuleSummary, validateRoutingRuleForm, type RoutingLookups, type RoutingRuleFormInput } from "@/lib/flexi-desk";
import type { AdminCategory, AdminSubCategory, Priority, RoutingRule, RoutingTargets } from "@/types/flexi-desk.types";
import { Field, SettingsTabs, SettingsSelect, fieldInput } from "@/components/flexi-desk/SettingsParts";

const PRIORITIES: Priority[] = ["low", "normal", "high", "critical"];

const emptyForm: RoutingRuleFormInput = {
  rule_name: "", match_category_uuid: "", match_sub_category_uuid: "", match_department_id: "", match_branch_uuid: "",
  match_priority: "", match_keywords: "", assign_to_user_uuid: "", assign_to_department_id: "",
};

function toForm(rule: RoutingRule): RoutingRuleFormInput {
  return {
    rule_name: rule.rule_name,
    match_category_uuid: rule.match_category_uuid ?? "",
    match_sub_category_uuid: rule.match_sub_category_uuid ?? "",
    match_department_id: rule.match_department_id ? String(rule.match_department_id) : "",
    match_branch_uuid: rule.match_branch_uuid ?? "",
    match_priority: rule.match_priority ?? "",
    match_keywords: (rule.match_keywords ?? []).join(", "),
    assign_to_user_uuid: rule.assign_to_user_uuid ?? "",
    assign_to_department_id: rule.assign_to_department_id ? String(rule.assign_to_department_id) : "",
  };
}

function RuleForm({ rule, rules, categories, subCategories, targets, onDone, onClose }: {
  rule?: RoutingRule; rules: RoutingRule[]; categories: AdminCategory[]; subCategories: AdminSubCategory[]; targets: RoutingTargets | undefined; onDone: () => void; onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = React.useState<RoutingRuleFormInput>(rule ? toForm(rule) : emptyForm);
  const [override, setOverride] = React.useState<string>(rule?.priority_override ?? "");
  const [active, setActive] = React.useState(rule?.is_active ?? true);
  const [targetKind, setTargetKind] = React.useState<"user" | "department">(rule?.assign_to_department_id ? "department" : "user");
  const [person, setPerson] = React.useState<{ uuid: string; name: string } | null>(rule?.assign_to_user_uuid ? { uuid: rule.assign_to_user_uuid, name: rule.assign_to_user_name ?? "Assigned person" } : null);
  const [term, setTerm] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);

  const set = (patch: Partial<RoutingRuleFormInput>) => setForm((f) => ({ ...f, ...patch }));
  const { scope } = useModuleScope();
  const people = useQuery({ queryKey: [...flexiDeskKeys.routingTargets(term), scope], gcTime: 0, queryFn: () => flexiDeskService.getRoutingTargets(term), enabled: term.trim().length >= 2, staleTime: 30_000 });
  const subsOfCategory = subCategories.filter((s) => (s.is_active || s.uuid === form.match_sub_category_uuid) && s.category_uuid === form.match_category_uuid);

  const save = useMutation({
    mutationFn: () => {
      const nextSort = rule ? rule.sort_order : Math.max(0, ...rules.map((r) => r.sort_order)) + 10;

      return flexiDeskService.saveRoutingRule(rule?.uuid ?? null, {
        rule_name: form.rule_name.trim(),
        match_category_uuid: form.match_category_uuid || null,
        match_sub_category_uuid: form.match_sub_category_uuid || null,
        match_department_id: form.match_department_id ? Number(form.match_department_id) : null,
        match_branch_uuid: form.match_branch_uuid || null,
        match_priority: (form.match_priority || null) as Priority | null,
        match_keywords: parseKeywords(form.match_keywords),
        assign_to_user_uuid: form.assign_to_user_uuid || null,
        assign_to_department_id: form.assign_to_department_id ? Number(form.assign_to_department_id) : null,
        priority_override: (override || null) as Priority | null,
        is_active: active,
        sort_order: nextSort,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: flexiDeskKeys.adminRules() });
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
    const found = validateRoutingRuleForm(form);
    setErrors(found);
    setError(null);
    if (!save.isPending && Object.keys(found).length === 0) save.mutate();
  };

  return (
    <Modal title={rule ? "Edit routing rule" : "Add routing rule"} description="Set matching conditions and choose a ticket destination." busy={save.isPending} onClose={onClose} footer={<><Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button><Button type="submit" form="routing-settings-form" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button></>}>
    <form id="routing-settings-form" noValidate onSubmit={submit} className="space-y-5" aria-label={rule ? "Edit routing rule" : "New routing rule"}><fieldset disabled={save.isPending} className="min-w-0 space-y-5">
      <Field label="Rule name" error={errors.rule_name}>
        <input value={form.rule_name} onChange={(e) => set({ rule_name: e.target.value })} maxLength={150} className={fieldInput} />
      </Field>

      <fieldset className="space-y-3 border border-border bg-muted/10 p-4">
        <legend className="text-sm font-medium text-primary">When a ticket matches ALL of these</legend>
        {errors.match_category_uuid && <p role="alert" className="text-xs text-destructive">{errors.match_category_uuid}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category" error={errors.match_category_uuid}>
            <SettingsSelect value={form.match_category_uuid} onChange={(e) => set({ match_category_uuid: e.target.value, match_sub_category_uuid: "" })} className={fieldInput}>
              <option value="">Any</option>
              {categories.filter((c) => c.is_active || c.uuid === form.match_category_uuid).map((c) => <option key={c.uuid} value={c.uuid}>{c.name}</option>)}
            </SettingsSelect>
          </Field>
          <Field label="Sub-category" error={errors.match_sub_category_uuid} hint={form.match_category_uuid ? undefined : "Choose a category first."}>
            <SettingsSelect value={form.match_sub_category_uuid} disabled={!form.match_category_uuid} onChange={(e) => set({ match_sub_category_uuid: e.target.value })} className={fieldInput}>
              <option value="">Any</option>
              {subsOfCategory.map((s) => <option key={s.uuid} value={s.uuid}>{s.name}</option>)}
            </SettingsSelect>
          </Field>
          <Field label="Requester's department" error={errors.match_department_id}>
            <SettingsSelect value={form.match_department_id} onChange={(e) => set({ match_department_id: e.target.value })} className={fieldInput}>
              <option value="">Any</option>
              {(targets?.departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </SettingsSelect>
          </Field>
          <Field label="Requester's branch" error={errors.match_branch_uuid}>
            <SettingsSelect value={form.match_branch_uuid} onChange={(e) => set({ match_branch_uuid: e.target.value })} className={fieldInput}>
              <option value="">Any</option>
              {(targets?.branches ?? []).map((b) => <option key={b.uuid} value={b.uuid}>{b.name}</option>)}
            </SettingsSelect>
          </Field>
          <Field label="Priority" error={errors.match_priority}>
            <SettingsSelect value={form.match_priority} onChange={(e) => set({ match_priority: e.target.value })} className={fieldInput}>
              <option value="">Any</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </SettingsSelect>
          </Field>
          <Field label="Keywords (comma separated; any one matches)" error={errors.match_keywords} hint="Looked for in the subject and description.">
            <input value={form.match_keywords} onChange={(e) => set({ match_keywords: e.target.value })} className={fieldInput} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-3 border border-border bg-muted/10 p-4">
        <legend className="text-sm font-medium text-primary">Then</legend>
        <div className="flex flex-wrap gap-4 border-b border-border pb-3 text-sm text-foreground [&_input]:accent-primary">
          <label className="flex items-center gap-1.5"><input type="radio" name="target-kind" checked={targetKind === "user"} onChange={() => { setTargetKind("user"); set({ assign_to_department_id: "" }); }} /> Assign to a person</label>
          <label className="flex items-center gap-1.5"><input type="radio" name="target-kind" checked={targetKind === "department"} onChange={() => { setTargetKind("department"); set({ assign_to_user_uuid: "" }); setPerson(null); }} /> Send to a department</label>
        </div>
        {errors.assign_to_user_uuid && <p role="alert" className="text-xs text-destructive">{errors.assign_to_user_uuid}</p>}
        {errors.assign_to_department_id && <p role="alert" className="text-xs text-destructive">{errors.assign_to_department_id}</p>}

        {targetKind === "user" ? (
          <div className="space-y-1">
            <p className="text-sm text-primary">{person ? person.name : "Nobody chosen yet"}</p>
            <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search a person by name…" aria-label="Search for a person to assign to" className={fieldInput} />
            {term.trim().length >= 2 && (
              <ul className="max-h-36 overflow-auto rounded-lg border border-border bg-background text-sm">
                {people.isError ? <li role="alert" className="p-3 text-destructive">Could not load people. Try another search.</li> : people.isPending ? <li className="p-3"><AppLoader label="Searching people…" /></li> : (people.data?.users ?? []).length === 0 ? <li className="px-3 py-2 text-muted-foreground">No matches.</li> : (
                  people.data!.users.map((u) => (
                    <li key={u.uuid}><button type="button" onClick={() => { setPerson(u); set({ assign_to_user_uuid: u.uuid }); setTerm(""); }} className="block w-full px-3 py-2 text-left hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">{u.name}</button></li>
                  ))
                )}
              </ul>
            )}
          </div>
        ) : (
          <Field label="Department" error={errors.assign_to_department_id}>
            <SettingsSelect value={form.assign_to_department_id} onChange={(e) => set({ assign_to_department_id: e.target.value })} className={fieldInput}>
              <option value="">Choose a department</option>
              {(targets?.departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </SettingsSelect>
          </Field>
        )}

        <Field label="Also change the priority to (optional)" error={errors.priority_override}>
          <SettingsSelect value={override} onChange={(e) => setOverride(e.target.value)} className={fieldInput}>
            <option value="">Keep the ticket&apos;s priority</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </SettingsSelect>
        </Field>
      </fieldset>

      <label className="flex items-center justify-between gap-3 border border-border bg-muted/15 p-3 text-sm text-foreground"><Switch checked={active} onCheckedChange={setActive} disabled={save.isPending} /> Active (an inactive rule is skipped but keeps its place)</label>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </fieldset>
    </form></Modal>
  );
}

function SortableRule({rule,position,lookups,busy,dragDisabled,onEdit,onDelete}:{rule:RoutingRule;position:number;lookups:RoutingLookups;busy:boolean;dragDisabled:boolean;onEdit:()=>void;onDelete:()=>void}) {
 const {attributes,listeners,setNodeRef,transform,transition,isDragging}=useSortable({id:rule.uuid,disabled:busy||dragDisabled});
 const summary=routingRuleSummary(rule,lookups);
 return <tr ref={setNodeRef} style={{transform:CSS.Translate.toString(transform?{...transform,x:0}:null),transition,position:"relative",zIndex:isDragging?20:undefined}} className={isDragging?"bg-muted shadow-lg":"bg-background hover:bg-muted/40"}>
 <td className="w-10 border-b border-r border-border p-2"><button type="button" disabled={busy||dragDisabled} {...attributes} {...listeners} aria-label={`Drag to reorder ${rule.rule_name}`} className="flex size-8 touch-none items-center justify-center text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-30" style={{cursor:busy||dragDisabled?undefined:isDragging?"grabbing":"grab"}}><GripVertical className="size-4" /></button></td>
 <td className="w-14 border-b border-r border-border p-3 text-muted-foreground">{position}</td>
 <td className="border-b border-r border-border p-3"><p className="font-medium text-primary">{rule.rule_name}</p>{rule.assign_to_user_uuid&&rule.assign_to_user_can_work===false&&<p className="mt-2 max-w-sm text-xs text-destructive">The selected resolver cannot work tickets. Choose another person.</p>}</td>
 <td className="max-w-sm border-b border-r border-border p-3 text-muted-foreground"><p className="break-words">{summary.when}</p></td><td className="max-w-xs border-b border-r border-border p-3 text-muted-foreground"><p className="break-words">{summary.then}</p></td>
 <td className="border-b border-r border-border p-3"><span className="inline-flex whitespace-nowrap border border-primary/15 bg-primary/5 px-2 py-0.5 text-xs text-primary">{rule.is_active?"Active":"Inactive"}</span></td>
 <td className="border-b border-border p-3"><ListingActions label={rule.rule_name} actions={[{label:"Edit",onSelect:onEdit,disabled:busy},{label:"Delete",onSelect:onDelete,disabled:busy}]} /></td>
 </tr>;
}
export default function RoutingSettingsPage(){const {scope}=useModuleScope();return <RoutingSettings key={scope} scope={scope}/>;}
function RoutingSettings({scope}:{scope:string}) {
 const client=useQueryClient();
 const rulesKey=[...flexiDeskKeys.adminRules(),scope];
 const rulesQuery=useQuery({queryKey:rulesKey,queryFn:flexiDeskService.listRoutingRules,retry:false,gcTime:0});
 const categoriesQuery=useQuery({queryKey:[...flexiDeskKeys.adminCategories(),scope],queryFn:flexiDeskService.listAdminCategories,retry:false,gcTime:0});
 const subsQuery=useQuery({queryKey:[...flexiDeskKeys.adminSubCategories(),scope],queryFn:flexiDeskService.listAdminSubCategories,retry:false,gcTime:0});
 const targetsQuery=useQuery({queryKey:[...flexiDeskKeys.routingTargets(""),scope],queryFn:()=>flexiDeskService.getRoutingTargets(""),retry:false,gcTime:0});
 const [editing,setEditing]=React.useState<RoutingRule|"new"|null>(null);
 const [target,setTarget]=React.useState<RoutingRule|null>(null);
 const [search,setSearch]=React.useState("");const [status,setStatus]=React.useState("");
 const [error,setError]=React.useState<string|null>(null);const [success,setSuccess]=React.useState<string|null>(null);
 const [message,setMessage]=React.useState<string|null>(null);
 const rules=React.useMemo(()=>rulesQuery.data??[],[rulesQuery.data]);
 const lookups:RoutingLookups={categories:Object.fromEntries((categoriesQuery.data??[]).map(c=>[c.uuid,c.name])),subCategories:Object.fromEntries((subsQuery.data??[]).map(c=>[c.uuid,c.name])),departments:Object.fromEntries((targetsQuery.data?.departments??[]).map(c=>[String(c.id),c.name])),branches:Object.fromEntries((targetsQuery.data?.branches??[]).map(c=>[c.uuid,c.name])),users:Object.fromEntries(rules.filter(r=>r.assign_to_user_uuid&&r.assign_to_user_name).map(r=>[r.assign_to_user_uuid!,r.assign_to_user_name!]))};
 const reorder=useMutation({mutationFn:(order:string[])=>flexiDeskService.reorderRoutingRules(order),onMutate:async order=>{setError(null);setMessage(null);await client.cancelQueries({queryKey:rulesKey});const previous=client.getQueryData<RoutingRule[]>(rulesKey);if(previous){const byId=new Map(previous.map(r=>[r.uuid,r]));client.setQueryData(rulesKey,order.map(id=>byId.get(id)!).filter(Boolean));}return {previous};},onSuccess:saved=>{client.setQueryData(rulesKey,saved);setMessage("Rule order saved.");},onError:(err,_,context)=>{if(context?.previous)client.setQueryData(rulesKey,context.previous);setError(parseApiError(err)?.message??"Could not save the order. The previous order has been restored.");void client.invalidateQueries({queryKey:rulesKey});}});
 const remove=useMutation({mutationFn:(uuid:string)=>flexiDeskService.deleteRoutingRule(uuid),onSuccess:()=>{setTarget(null);setSuccess("Routing rule deleted.");void client.invalidateQueries({queryKey:flexiDeskKeys.adminRules()});},onError:err=>setError(parseApiError(err)?.message??"Could not delete the routing rule.")});
 const queries=[rulesQuery,categoriesQuery,subsQuery,targetsQuery];const loading=queries.some(q=>q.isPending);const failed=queries.some(q=>q.isError);
 const filtersActive=!!search.trim()||!!status;
 const visible=rules.filter(rule=>(!status||String(rule.is_active)===status)&&[rule.rule_name,routingRuleSummary(rule,lookups).when,routingRuleSummary(rule,lookups).then].some(value=>value.toLowerCase().includes(search.trim().toLowerCase())));
 const busy=reorder.isPending||remove.isPending;
 const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
 const onDragEnd=(event:DragEndEvent)=>{if(busy||filtersActive||!event.over||event.active.id===event.over.id)return;const from=rules.findIndex(r=>r.uuid===event.active.id);const to=rules.findIndex(r=>r.uuid===event.over!.id);if(from>=0&&to>=0)reorder.mutate(moveItem(rules,from,to).map(r=>r.uuid));};
 const refresh=()=>queries.forEach(query=>void query.refetch());
 return <ListingPage title="Routing rules" search={search} onSearch={setSearch} searchPlaceholder="Search rules, conditions or destinations…"><p className="text-sm leading-6 text-muted-foreground">Rules run from top to bottom. The first active match wins; otherwise tickets use the sub-category resolver or unassigned queue.</p><SettingsTabs/>
 <section className="border border-border bg-background"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+" border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5"/>Filter{status&&" (1)"}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-3 rounded-none font-sidebar"><p className="text-sm font-semibold">Filter routing rules</p><Field label="Status"><SettingsSelect value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></SettingsSelect></Field><Button variant="outline" className={listingButton} onClick={()=>setStatus("")}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" aria-label="Refresh routing rules" className={listingButton} disabled={queries.some(q=>q.isFetching)||busy} onClick={refresh}><RefreshCw className="size-4"/></Button></>} actions={<Button className={listingButton} disabled={loading||failed||busy} onClick={()=>setEditing("new")}><Plus className="size-4"/>Add rule</Button>}/>
 <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/15 px-4 py-2 text-xs text-muted-foreground"><span>{filtersActive?"Clear search and filters to reorder rules.":"Drag the handle vertically to change evaluation order. Keyboard: Space, arrow keys, Space."}</span><span aria-live="polite">{reorder.isPending?"Saving order…":message??`${visible.length} rules`}</span></div>
 {error&&!target&&<p role="alert" className="border-b border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
 {failed?<div role="alert" className="space-y-3 p-6 text-sm"><p className="text-destructive">{parseApiError(queries.find(q=>q.isError)?.error)?.message??"Could not load routing settings."}</p><Button variant="outline" onClick={refresh}>Retry</Button></div>:loading?<AppLoader label="Loading routing settings…"/>:<DndContext sensors={sensors} modifiers={[({transform})=>({...transform,x:0})]} collisionDetection={closestCenter} onDragEnd={onDragEnd}><div className="h-[clamp(320px,65vh,720px)] overflow-auto"><table data-table-layout="custom" className="w-full min-w-[1000px] border-separate border-spacing-0 text-left font-sidebar text-[length:var(--data-table-body-size)]"><thead className="sticky top-0 z-30 bg-muted text-[length:var(--data-table-detail-size)] text-muted-foreground"><tr>{["","Order","Rule","Conditions","Destination","Status","Actions"].map((label,i)=><th key={i} scope="col" className="border-b border-r border-border px-3 py-3 font-medium last:border-r-0">{label||<span className="sr-only">Reorder</span>}</th>)}</tr></thead><tbody><SortableContext items={visible.map(r=>r.uuid)} strategy={verticalListSortingStrategy}>{visible.map(rule=><SortableRule key={rule.uuid} rule={rule} position={rules.findIndex(r=>r.uuid===rule.uuid)+1} lookups={lookups} busy={busy} dragDisabled={filtersActive} onEdit={()=>setEditing(rule)} onDelete={()=>{setError(null);setTarget(rule);}}/>)}</SortableContext>{!visible.length&&<tr><td colSpan={7} className="p-12 text-center text-sm text-muted-foreground">{filtersActive?"No matching routing rules.":"No rules yet. Add a rule to configure automatic assignment."}</td></tr>}</tbody></table></div></DndContext>}
 <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">All rules are loaded together to preserve their evaluation order.</div></section>
 {editing&&<RuleForm rule={editing==="new"?undefined:editing} rules={rules} categories={categoriesQuery.data??[]} subCategories={subsQuery.data??[]} targets={targetsQuery.data} onClose={()=>setEditing(null)} onDone={()=>{setEditing(null);setSuccess("Routing rule saved.");}}/>}
 {target&&<Modal title="Delete routing rule?" description="This action cannot be undone." busy={remove.isPending} onClose={()=>setTarget(null)} footer={<><Button variant="outline" disabled={remove.isPending} onClick={()=>setTarget(null)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={()=>remove.mutate(target.uuid)}>{remove.isPending?"Deleting…":"Delete rule"}</Button></>}><p className="text-sm">Delete <strong>{target.rule_name}</strong>? New tickets will use the remaining matching rules.</p>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</Modal>}
 {success&&<Modal title="Changes saved" description="Routing settings are up to date." onClose={()=>setSuccess(null)} footer={<Button onClick={()=>setSuccess(null)}>Done</Button>}><p className="text-sm">{success}</p></Modal>}
 </ListingPage>;
}
