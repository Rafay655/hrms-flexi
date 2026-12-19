"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Layers, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton } from "@/components/shared/listing-ui";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { loanHubService } from "@/services/loan-hub";
import type { LoanCategory, LoanType } from "@/types/loan-hub";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";

type DialogState =
  | { kind: "create" }
  | { kind: "view" | "edit" | "delete"; item: LoanType }
  | { kind: "success"; message: string };

const categories = [{ value: "loan", label: "Loan" }, { value: "advance", label: "Advance" }];
const statuses = [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }];

export default function LoanTypesManager() {
  const { scope } = useModuleScope();
  return <LoanTypes key={scope} scope={scope} />;
}

function LoanTypes({ scope }: { scope: string }) {
  const client = useQueryClient();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("default");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const query = useQuery({
    queryKey: ["loan-hub", "types", scope],
    queryFn: ({ signal }) => loanHubService.getTypes(undefined, signal),
    gcTime: 0,
    retry: false,
  });
  const term = search.trim().toLowerCase();
  const rows = (query.data ?? []).filter(item =>
    (category === "all" || item.category === category) &&
    (status === "all" || item.is_active === (status === "active")) &&
    [item.code, item.name, item.name_ur, item.category].some(value => value?.toLowerCase().includes(term)),
  );
  if (sort === "name" || sort === "name-desc") {
    rows.sort((a, b) => a.name.localeCompare(b.name) * (sort === "name-desc" ? -1 : 1));
  }
  if (sort === "code" || sort === "code-desc") {
    rows.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }) * (sort === "code-desc" ? -1 : 1));
  }
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const offset = (current - 1) * size;
  const visible = rows.slice(offset, offset + size);
  const filterCount = [category !== "all", status !== "all", sort !== "default"].filter(Boolean).length;
  const close = () => setDialog(null);
  function saved(message: string) {
    void client.invalidateQueries({ queryKey: ["loan-hub", "types"] });
    setDialog({ kind: "success", message });
  }

  return (
    <ListingPage title="Loan Types" search={search} onSearch={value => { setSearch(value); setPage(1); }}
      searchPlaceholder="Search by name, code or category…">
      <p className="text-sm text-muted-foreground">Manage the loan and advance types available to your company.</p>
      <section className="border border-border bg-background">
        <ListingToolbar filters={<>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}>
                <SlidersHorizontal className="size-3.5" />Filter{filterCount > 0 && " (" + filterCount + ")"}<ChevronDown className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] space-y-4 rounded-none font-sidebar">
              <p className="text-sm font-semibold">Filter loan types</p>
              <Choice label="Category" value={category} options={[{ value: "all", label: "All categories" }, ...categories]}
                onChange={value => { setCategory(value); setPage(1); }} />
              <Choice label="Status" value={status} options={[{ value: "all", label: "All statuses" }, ...statuses]}
                onChange={value => { setStatus(value); setPage(1); }} />
              <Choice label="Sort by" value={sort} options={[{ value: "default", label: "Default order" }, { value: "name", label: "Name (ascending)" }, { value: "name-desc", label: "Name (descending)" }, { value: "code", label: "Code (ascending)" }, { value: "code-desc", label: "Code (descending)" }]}
                onChange={value => { setSort(value); setPage(1); }} />
              <Button variant="outline" className={listingButton} onClick={() => { setCategory("all"); setStatus("all"); setSort("default"); setPage(1); }}>Clear filters</Button>
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh loan types"
            disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="size-3.5" /></Button>
        </>} actions={<Button className={listingButton} onClick={() => setDialog({ kind: "create" })}>
          <Plus className="size-4" />Add loan type
        </Button>} />
        {query.isError ? (
          <div role="alert" className="space-y-3 p-6 text-sm">
            <p className="text-destructive">{parseApiError(query.error).message}</p>
            <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Retry</Button>
          </div>
        ) : <>
          <ListingTable rows={visible} rowKey={item => item.uuid} empty="No loan types match your search or filters."
            loading={query.isPending ? <AppLoader label="Loading loan types…" /> : undefined}
            columns={[
              { key: "sr", label: "Sr.", className: "w-16", render: (_, index) => offset + index + 1 },
              { key: "name", label: "Loan type", render: item => <div><p className="font-medium text-primary">{item.name}</p>{item.name_ur && <p dir="auto" className="mt-1 w-fit text-xs text-muted-foreground">{item.name_ur}</p>}</div> },
              { key: "code", label: "Code", render: item => item.code },
              { key: "category", label: "Category", render: item => <span className="capitalize">{item.category}</span> },
              { key: "scope", label: "Scope", render: item => item.is_system ? "System default" : "Company" },
              { key: "status", label: "Status", render: item => <span className={"inline-flex whitespace-nowrap border px-2 py-0.5 text-xs " + (item.is_active ? "border-primary/20 bg-primary/5 text-primary" : "border-border bg-muted text-muted-foreground")}>{item.is_active ? "Active" : "Inactive"}</span> },
              { key: "actions", label: "Actions", className: "w-20 text-center", render: item => <ListingActions label={item.name} actions={[
                { label: "View details", onSelect: () => setDialog({ kind: "view", item }) },
                ...(!item.is_system ? [
                  { label: "Edit", onSelect: () => setDialog({ kind: "edit", item }) },
                  { label: "Delete", onSelect: () => setDialog({ kind: "delete", item }) },
                ] : []),
              ]} /> },
            ]} />
          {!query.isPending && <ListingPagination page={current} pages={pages} total={rows.length} count={visible.length} size={size}
            onPage={setPage} onSize={value => { setSize(value); setPage(1); }} />}
        </>}
      </section>
      {(dialog?.kind === "create" || dialog?.kind === "edit") && <LoanTypeEditor
        item={dialog.kind === "edit" ? dialog.item : undefined} onClose={close} onSaved={saved} />}
      {dialog?.kind === "view" && <Modal title={dialog.item.name} description="Loan type details" onClose={close}
        footer={<Button variant="outline" onClick={close}>Close</Button>}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["Code", dialog.item.code], ["Category", dialog.item.category],
            ["Scope", dialog.item.is_system ? "System default" : "Company"],
            ["Status", dialog.item.is_active ? "Active" : "Inactive"], ["Urdu name", dialog.item.name_ur],
            ["Description", dialog.item.description],
          ].map(([label, value]) => <div key={label} className="min-w-0 border-b border-border pb-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm">{value || "—"}</dd>
          </div>)}
        </dl>
      </Modal>}
      {dialog?.kind === "delete" && <DeleteType item={dialog.item} onClose={close} onSaved={saved} />}
      {dialog?.kind === "success" && <Modal title={dialog.message} description="The loan type catalogue has been updated."
        onClose={close} footer={<Button onClick={close}>Done</Button>}>{null}</Modal>}
    </ListingPage>
  );
}

function Choice({ label, value, options, onChange, id, invalid, describedBy, disabled }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  id?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  return <div className="space-y-1.5">
    {!id && <p className="text-xs font-medium">{label}</p>}
    <SearchableSelect id={id} aria-label={label} aria-invalid={invalid} aria-describedby={describedBy}
      disabled={disabled} value={value} options={options} onChange={onChange} allowAll={false}
      icon={Layers} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar" />
  </div>;
}

function LoanTypeEditor({ item, onClose, onSaved }: { item?: LoanType; onClose: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({
    code: item?.code ?? "", name: item?.name ?? "", name_ur: item?.name_ur ?? "",
    category: item?.category ?? "", description: item?.description ?? "", is_active: item?.is_active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const lock = useRef(false);
  const save = useMutation({
    mutationFn: (payload: Partial<LoanType>) => item ? loanHubService.updateType(item.uuid, payload) : loanHubService.createType(payload),
    retry: false,
    onSuccess: () => onSaved(item ? "Loan type updated" : "Loan type created"),
    onError: error => setErrors(parseApiError(error).fieldErrors),
    onSettled: () => { lock.current = false; },
  });

  function change<K extends keyof typeof form>(field: K, value: typeof form[K]) {
    setForm(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: [] }));
    if (save.isError) save.reset();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const validation: Record<string, string[]> = {};
    if (!form.code.trim()) validation.code = ["Enter a code."];
    if (!form.name.trim()) validation.name = ["Enter a display name."];
    if (!categories.some(option => option.value === form.category)) validation.category = ["Choose Loan or Advance."];
    save.reset();
    setErrors(validation);
    if (Object.keys(validation).length) return;
    lock.current = true;
    save.mutate({ ...form, code: form.code.trim(), name: form.name.trim(), category: form.category as LoanCategory });
  }

  return <Modal title={item ? "Edit loan type" : "Add loan type"} description="Set the name, category and availability of this loan type."
    busy={save.isPending} onClose={onClose} footer={<>
      <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
      <Button type="submit" form="loan-type-form" disabled={save.isPending}>{save.isPending ? "Saving…" : item ? "Save changes" : "Create type"}</Button>
    </>}>
    <form id="loan-type-form" noValidate onSubmit={submit} className="space-y-4">
      {save.error && <p role="alert" className="text-sm text-destructive">{parseApiError(save.error).message}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="code" label="Code (required)" error={errors.code}><Input id="code" required value={form.code} onChange={event => change("code", event.target.value)} disabled={save.isPending} aria-invalid={!!errors.code?.length} aria-describedby={errors.code?.length ? "code-error" : undefined} /></Field>
        <Field id="category" label="Category (required)" error={errors.category}><Choice id="category" label="Category" options={categories} value={form.category} onChange={value => change("category", value)} disabled={save.isPending} invalid={!!errors.category?.length} describedBy={errors.category?.length ? "category-error" : undefined} /></Field>
        <Field id="name" label="Display name (required)" error={errors.name}><Input id="name" required value={form.name} onChange={event => change("name", event.target.value)} disabled={save.isPending} aria-invalid={!!errors.name?.length} aria-describedby={errors.name?.length ? "name-error" : undefined} /></Field>
        <Field id="name_ur" label="Urdu name" error={errors.name_ur}><Input id="name_ur" dir="rtl" lang="ur" value={form.name_ur} onChange={event => change("name_ur", event.target.value)} disabled={save.isPending} aria-invalid={!!errors.name_ur?.length} aria-describedby={errors.name_ur?.length ? "name_ur-error" : undefined} /></Field>
      </div>
      <Field id="description" label="Description" error={errors.description}><Textarea id="description" rows={3} value={form.description} onChange={event => change("description", event.target.value)} disabled={save.isPending} aria-invalid={!!errors.description?.length} aria-describedby={errors.description?.length ? "description-error" : undefined} /></Field>
      <div className="flex items-center justify-between gap-3 border border-border bg-muted/20 p-3">
        <Label htmlFor="loan-type-active">Active</Label>
        <Switch id="loan-type-active" checked={form.is_active} onCheckedChange={value => change("is_active", value)} disabled={save.isPending} />
      </div>
      {!!errors.is_active?.length && <p role="alert" className="text-xs text-destructive">{errors.is_active.join(" ")}</p>}
    </form>
  </Modal>;
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string[]; children: ReactNode }) {
  return <div className="min-w-0 space-y-2">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {!!error?.length && <p id={id + "-error"} role="alert" className="text-xs text-destructive">{error.join(" ")}</p>}
  </div>;
}

function DeleteType({ item, onClose, onSaved }: { item: LoanType; onClose: () => void; onSaved: (message: string) => void }) {
  const lock = useRef(false);
  const remove = useMutation({
    mutationFn: () => loanHubService.deleteType(item.uuid),
    retry: false,
    onSuccess: () => onSaved("Loan type deleted"),
    onSettled: () => { lock.current = false; },
  });
  return <Modal title="Delete loan type?" description="Review the type before removing it from your catalogue."
    busy={remove.isPending} onClose={onClose} footer={<>
      <Button variant="outline" onClick={onClose} disabled={remove.isPending}>Cancel</Button>
      <Button variant="destructive" disabled={remove.isPending} onClick={() => {
        if (lock.current) return;
        lock.current = true;
        remove.mutate();
      }}>{remove.isPending ? "Deleting…" : "Delete type"}</Button>
    </>}>
    <p className="text-sm">Delete <strong>{item.name}</strong> ({item.code})?</p>
    {remove.error && <p role="alert" className="text-sm text-destructive">{parseApiError(remove.error).message}</p>}
  </Modal>;
}
