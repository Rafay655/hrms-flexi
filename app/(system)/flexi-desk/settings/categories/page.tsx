"use client";

/**
 * FlexiDesk settings — categories and sub-categories (flexidesk.settings.manage).
 *
 * Employees only ever see ACTIVE categories, so turning one off hides it from the new-ticket form without touching its history.
 * A category or sub-category that tickets already use cannot be deleted (the API says so); switch it off instead.
 * A sub-category's default resolver is a person of this company, chosen by name search.
 */

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { flattenFieldErrors, parseApiError } from "@/lib/flexi-desk";
import type { AdminCategory, AdminSubCategory, Priority } from "@/types/flexi-desk.types";


import { SettingsTabs } from "@/components/flexi-desk/SettingsParts";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { AppLoader } from "@/components/ui/app-loader";

import { Plus, RefreshCw, SlidersHorizontal, ChevronDown } from "lucide-react";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";
import { ListingPage, ListingTable, ListingToolbar, ListingActions, ListingPagination, listingButton } from "@/components/shared/listing-ui";
import SearchableSelect from "@/components/ui/searchable-select";
import { useModuleScope } from "@/hooks/use-module-visibility";
const fieldInput = "w-full rounded-none border border-border bg-background p-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";


const PRIORITIES: Priority[] = ["low", "normal", "high", "critical"];

function useSaveFeedback() {
  const [error, setError] = React.useState<string | null>(null);
  const [fields, setFields] = React.useState<Record<string, string>>({});
  const fail = (err: unknown) => {
    const parsed = parseApiError(err);
    setFields(flattenFieldErrors(parsed?.field_errors));
    setError(parsed?.message ?? "That did not work. Please try again.");
  };
  const clear = () => {
    setError(null);
    setFields({});
  };

  return { error, fields, fail, clear };
}

function SettingsEditor({ edit, onClose, onDone }: { edit: EditTarget; onClose: () => void; onDone: () => void }) {
  const client = useQueryClient();
  const { scope } = useModuleScope();
  const feedback = useSaveFeedback();
  const [name, setName] = React.useState(edit.sub?.name ?? edit.category?.name ?? "");
  const [priority, setPriority] = React.useState<Priority>(edit.category?.default_priority ?? "normal");
  const [active, setActive] = React.useState(edit.sub?.is_active ?? edit.category?.is_active ?? true);
  const [resolver, setResolver] = React.useState({ uuid: edit.sub?.default_resolver_uuid ?? null, name: edit.sub?.default_resolver_name ?? null });
  const [term, setTerm] = React.useState("");
  const [nameError, setNameError] = React.useState<string | null>(null);
  const results = useQuery({ queryKey: [...flexiDeskKeys.routingTargets(term), scope], queryFn: () => flexiDeskService.getRoutingTargets(term), enabled: !!edit.parent && term.trim().length >= 2, gcTime: 0, retry: false });
  const save = useMutation({
    mutationFn: async (): Promise<AdminCategory | AdminSubCategory> => edit.parent
      ? flexiDeskService.saveAdminSubCategory(edit.sub?.uuid ?? null, { category_uuid: edit.parent.uuid, name: name.trim(), default_resolver_uuid: resolver.uuid, is_active: active })
      : flexiDeskService.saveAdminCategory(edit.category?.uuid ?? null, { name: name.trim(), default_priority: priority, is_active: active }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: [...flexiDeskKeys.all, "admin"] }); void client.invalidateQueries({ queryKey: flexiDeskKeys.categories() }); onDone(); }, onError: feedback.fail,
  });
  const title = `${edit.category || edit.sub ? "Edit" : "Add"} ${edit.parent ? "sub-category" : "category"}`;
  const fieldError = nameError ?? feedback.fields.name;
  return <Modal title={title} description={edit.parent ? `Organize a topic under ${edit.parent.name}.` : "Set up a ticket topic and its default behavior."} busy={save.isPending} onClose={onClose} footer={<><Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button><Button type="submit" form="category-settings-form" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button></>}>
    <form id="category-settings-form" noValidate onSubmit={event => { event.preventDefault(); if (save.isPending) return; if (!name.trim()) { setNameError("Enter a name."); return; } setNameError(null); feedback.clear(); save.mutate(); }} className="space-y-5">
      {feedback.error && <p role="alert" className="border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{feedback.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={edit.parent ? "sm:col-span-2" : ""}><label htmlFor="category-name" className="mb-2 block text-sm font-medium">{edit.parent ? "Sub-category name" : "Category name"} <span className="text-destructive">*</span></label><input id="category-name" autoFocus value={name} onChange={event => { setName(event.target.value); setNameError(null); }} maxLength={100} disabled={save.isPending} aria-invalid={!!fieldError} aria-describedby={fieldError ? "category-name-error" : undefined} className={fieldInput + (fieldError ? " border-destructive" : "")} placeholder={edit.parent ? "e.g. Laptop support" : "e.g. IT support"} />{fieldError && <p id="category-name-error" role="alert" className="mt-1 text-xs text-destructive">{fieldError}</p>}</div>
        {!edit.parent && <div><p className="mb-2 text-sm font-medium">Default priority</p><SearchableSelect aria-label="Default priority" disabled={save.isPending} value={priority} onChange={value => setPriority(value as Priority)} allowAll={false} options={PRIORITIES.map(value => ({value,label:value[0].toUpperCase()+value.slice(1)}))} widthClass="w-full" />{feedback.fields.default_priority && <p role="alert" className="mt-1 text-xs text-destructive">{feedback.fields.default_priority}</p>}</div>}
      </div>
      {edit.parent && <section className="space-y-3 border border-border p-4"><div><label htmlFor="resolver-search" className="text-sm font-medium">Default resolver</label><p className="mt-1 text-xs text-muted-foreground">Choose a person to receive new tickets for this topic.</p></div><input id="resolver-search" value={term} disabled={save.isPending} onChange={event => setTerm(event.target.value)} placeholder="Type at least 2 characters to search…" className={fieldInput} />
        {term.trim().length >= 2 && <div className="max-h-44 overflow-y-auto border border-border">{results.isError ? <div role="alert" className="space-y-2 p-3 text-sm text-destructive"><p>Could not load people.</p><Button type="button" variant="outline" onClick={() => void results.refetch()}>Retry</Button></div> : results.isPending ? <AppLoader label="Searching people…" /> : results.data?.users.length ? results.data.users.map(person => <button type="button" key={person.uuid} disabled={save.isPending} onClick={() => { setResolver({uuid:person.uuid,name:person.name}); setTerm(""); }} className="block w-full border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-muted focus-visible:bg-muted">{person.name}</button>) : <p className="p-3 text-sm text-muted-foreground">No people found. Try another name.</p>}</div>}
        <div className="flex items-center justify-between gap-3 bg-muted/40 p-3 text-sm"><div><p className="font-medium">{resolver.name ?? (resolver.uuid ? "Assigned resolver" : "Unassigned queue")}</p><p className="mt-1 text-xs text-muted-foreground">{resolver.uuid ? "Tickets route to this person by default." : "No default resolver selected."}</p></div>{resolver.uuid && <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => setResolver({uuid:null,name:null})}>Clear</Button>}</div>{feedback.fields.default_resolver_uuid && <p role="alert" className="text-xs text-destructive">{feedback.fields.default_resolver_uuid}</p>}
      </section>}
      <div className="flex items-center justify-between gap-4 border border-border bg-muted/20 p-4"><div><label htmlFor="category-active" className="text-sm font-medium">Active</label><p className="mt-1 text-xs text-muted-foreground">{active ? "Available when employees create a ticket." : "Hidden from new tickets. Existing history is retained."}</p></div><Switch id="category-active" checked={active} onCheckedChange={setActive} disabled={save.isPending} /></div>
    </form>
  </Modal>;
}

type EditTarget = { category?: AdminCategory; parent?: AdminCategory; sub?: AdminSubCategory };
export default function CategorySettingsPage() {
 const {scope} = useModuleScope();
 return <Categories key={scope} scope={scope} />;
}
function Categories({scope}:{scope:string}) {
 const client=useQueryClient();
 const categories=useQuery({queryKey:[...flexiDeskKeys.adminCategories(),scope],queryFn:flexiDeskService.listAdminCategories,retry:false,gcTime:0});
 const subs=useQuery({queryKey:[...flexiDeskKeys.adminSubCategories(),scope],queryFn:flexiDeskService.listAdminSubCategories,retry:false,gcTime:0});
 const [search,setSearch]=React.useState("");
 const [status,setStatus]=React.useState("");
 const [page,setPage]=React.useState(1);
 const [size,setSize]=React.useState(20);
 const [edit,setEdit]=React.useState<EditTarget|null>(null);
 const [manage,setManage]=React.useState<AdminCategory|null>(null);
 const [subSearch,setSubSearch]=React.useState("");
 const [target,setTarget]=React.useState<{uuid:string;name:string;sub:boolean}|null>(null);
 const [error,setError]=React.useState<string|null>(null);
 const [success,setSuccess]=React.useState(false);

 const remove=useMutation({mutationFn:(item:NonNullable<typeof target>)=>item.sub?flexiDeskService.deleteAdminSubCategory(item.uuid):flexiDeskService.deleteAdminCategory(item.uuid),onSuccess:()=>{setTarget(null);setSuccess(true);void client.invalidateQueries({queryKey:[...flexiDeskKeys.all,"admin"]});void client.invalidateQueries({queryKey:flexiDeskKeys.categories()});},onError:e=>setError(parseApiError(e)?.message??"Could not delete this item. Try again.")});
 const filtered=(categories.data??[]).filter(c=>(!status||String(c.is_active)===status)&&[c.name,...(subs.data??[]).filter(s=>s.category_uuid===c.uuid).map(s=>s.name)].some(name=>name.toLowerCase().includes(search.trim().toLowerCase())));
 const pages=Math.max(1,Math.ceil(filtered.length/size));
 const current=Math.min(page,pages);
 const rows=filtered.slice((current-1)*size,current*size);
 const loading=categories.isPending||subs.isPending;
 const failed=categories.isError||subs.isError;
 const badge=(active:boolean)=><span className={`inline-flex whitespace-nowrap border px-2 py-0.5 text-xs ${active?"border-primary/20 bg-primary/5 text-primary":"border-border bg-muted text-muted-foreground"}`}>{active?"Active":"Inactive"}</span>;
 const askDelete=(uuid:string,name:string,sub:boolean)=>{setError(null);setTarget({uuid,name,sub});};
 const saved=()=>{setEdit(null);setSuccess(true);};
 return <ListingPage title="Categories" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search categories or sub-categories…">
 <p className="text-sm text-muted-foreground">Manage ticket topics and default routing. Inactive categories stay in history and are hidden from new tickets.</p>
 <SettingsTabs />
 <section className="border border-border bg-background"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+" border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5" />Filter{status&&" (1)"}<ChevronDown className="size-3.5" /></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-3 rounded-none font-sidebar"><p className="text-sm font-semibold">Filter categories</p><p className="text-xs text-muted-foreground">Status</p><SearchableSelect aria-label="Category status" value={status} onChange={value=>{setStatus(value);setPage(1);}} allowAll={false} options={[{value:"",label:"All statuses"},{value:"true",label:"Active"},{value:"false",label:"Inactive"}]} widthClass="w-full" /><Button variant="outline" className={listingButton} onClick={()=>{setStatus("");setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" aria-label="Refresh categories" className={listingButton} disabled={categories.isFetching||subs.isFetching} onClick={()=>{void categories.refetch();void subs.refetch();}}><RefreshCw className="size-4" /></Button></>} actions={<Button className={listingButton} onClick={()=>setEdit({})}><Plus className="size-4" />Add category</Button>} />
 {failed?<div role="alert" className="space-y-3 p-6 text-sm"><p className="text-destructive">{parseApiError(categories.error??subs.error)?.message??"Could not load categories. Check your settings access and try again."}</p><Button variant="outline" onClick={()=>{void categories.refetch();void subs.refetch();}}>Retry</Button></div>:<><ListingTable rows={rows} rowKey={row=>row.uuid} loading={loading?<AppLoader label="Loading categories…" />:undefined} empty="No matching categories. Add a category or clear your filters." columns={[
 {key:"sr",label:"Sr.",render:(_,i)=>(current-1)*size+i+1,className:"w-16"},
 {key:"name",label:"Category",render:row=><button type="button" onClick={()=>{setSubSearch("");setManage(row);}} className="text-left font-medium text-primary underline-offset-4 hover:underline">{row.name}</button>},
 {key:"priority",label:"Default priority",render:row=><span className="capitalize">{row.default_priority??"—"}</span>},
 {key:"subs",label:"Sub-categories",render:row=>(subs.data??[]).filter(s=>s.category_uuid===row.uuid).length},
 {key:"status",label:"Status",render:row=>badge(row.is_active)},
 {key:"actions",label:"Actions",className:"w-20 text-center",render:row=><ListingActions label={row.name} actions={[{label:"Manage sub-categories",onSelect:()=>{setSubSearch("");setManage(row);}},{label:"Edit",onSelect:()=>setEdit({category:row})},{label:"Delete",onSelect:()=>askDelete(row.uuid,row.name,false)}]} />}
 ]} />{!loading&&<ListingPagination page={current} pages={pages} total={filtered.length} count={rows.length} size={size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} />}</>}
 </section>
 {manage&&!edit&&!target&&!success&&<Modal title={manage.name} description="Manage sub-categories and default assignment for this ticket topic." onClose={()=>setManage(null)} footer={<><Button variant="outline" onClick={()=>setManage(null)}>Close</Button><Button onClick={()=>setEdit({parent:manage})}><Plus className="size-4" />Add sub-category</Button></>}>
 <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/20 px-4 py-3"><div className="flex items-center gap-2 text-sm">{badge(manage.is_active)}<span className="text-muted-foreground">Priority: <span className="capitalize text-foreground">{manage.default_priority}</span></span></div><span className="text-xs text-muted-foreground">{(subs.data??[]).filter(s=>s.category_uuid===manage.uuid).length} sub-categories</span></div>
 <input aria-label="Search sub-categories" placeholder="Search sub-categories or resolvers…" value={subSearch} onChange={event=>setSubSearch(event.target.value)} className={fieldInput} />
 <div className="max-h-80 overflow-auto border border-border"><table className="w-full min-w-[540px] text-left text-[length:var(--data-table-body-size)]"><thead className="sticky top-0 bg-muted text-[length:var(--data-table-detail-size)] text-muted-foreground"><tr>{["Sub-category","Default resolver","Status","Actions"].map(label=><th key={label} className="border-b border-border px-3 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{(subs.data??[]).filter(s=>s.category_uuid===manage.uuid&&[s.name,s.default_resolver_name??""].some(value=>value.toLowerCase().includes(subSearch.trim().toLowerCase()))).map(sub=><tr key={sub.uuid} className="hover:bg-muted/40"><td className="border-b border-border px-3 py-3 font-medium">{sub.name}</td><td className="border-b border-border px-3 py-3 text-muted-foreground">{sub.default_resolver_name??(sub.default_resolver_uuid?"Assigned resolver":"Unassigned queue")}</td><td className="border-b border-border px-3 py-3">{badge(sub.is_active)}</td><td className="border-b border-border px-3 py-3"><ListingActions label={sub.name} actions={[{label:"Edit",onSelect:()=>setEdit({parent:manage,sub})},{label:"Delete",onSelect:()=>askDelete(sub.uuid,sub.name,true)}]} /></td></tr>)}{!(subs.data??[]).some(s=>s.category_uuid===manage.uuid&&[s.name,s.default_resolver_name??""].some(value=>value.toLowerCase().includes(subSearch.trim().toLowerCase())))&&<tr><td colSpan={4} className="p-8 text-center text-sm text-muted-foreground">{subSearch?"No matching sub-categories.":"No sub-categories yet. Add a topic to configure default assignment."}</td></tr>}</tbody></table></div>
 </Modal>}
 {edit&&<SettingsEditor edit={edit} onClose={()=>setEdit(null)} onDone={saved} />}
 {target&&<Modal title={`Delete ${target.sub?"sub-category":"category"}?`} description="This action cannot be undone." busy={remove.isPending} onClose={()=>setTarget(null)} footer={<><Button variant="outline" disabled={remove.isPending} onClick={()=>setTarget(null)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={()=>remove.mutate(target)}>{remove.isPending?"Deleting…":"Delete"}</Button></>}><p className="text-sm">Delete <strong>{target.name}</strong>? Items used by tickets cannot be deleted. Deactivate them instead to preserve history.</p>{error&&<p role="alert" className="border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}</Modal>}
 {success&&<Modal title="Changes saved" description="Your ticket settings are up to date." onClose={()=>setSuccess(false)} footer={<Button onClick={()=>setSuccess(false)}>Done</Button>}><p className="text-sm">Changes saved successfully.</p></Modal>}
 </ListingPage>;
}
