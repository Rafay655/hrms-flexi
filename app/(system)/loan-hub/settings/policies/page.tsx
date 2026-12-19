"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Layers, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import { ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton } from "@/components/shared/listing-ui";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { loanHubService } from "@/services/loan-hub";
import type { LoanPolicy } from "@/types/loan-hub";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";

type DialogState =
  | { kind: "create" }
  | { kind: "view" | "edit" | "delete"; item: LoanPolicy }
  | { kind: "success"; message: string };

import { LoanPolicyForm } from "../../_components/LoanPolicyForm";
import { INTEREST_TYPE_LABELS } from "@/lib/loan-hub";
import { applicationMoney as money, applicationDate } from "@/lib/loan-application-list";

const categories = Object.entries(INTEREST_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const typeName = (item: LoanPolicy) => item.loan_type?.name ?? "Type #" + item.loan_type_id;
const interest = (item: LoanPolicy) => INTEREST_TYPE_LABELS[item.interest_type] ?? item.interest_type;
const tenure = (item: LoanPolicy) => item.min_tenure + "–" + item.max_tenure + " months";
const statuses = [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }];

export default function LoanPoliciesManager() {
  const { scope } = useModuleScope();
  return <LoanPolicies key={scope} scope={scope} />;
}

function LoanPolicies({ scope }: { scope: string }) {
  const client = useQueryClient();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("default");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const query = useQuery({
    queryKey: ["loan-hub", "policies", scope],
    queryFn: ({ signal }) => loanHubService.getPolicies(undefined, signal),
    gcTime: 0,
    retry: false,
  });
  const term = search.trim().toLowerCase();
  const rows = (query.data ?? []).filter(item =>
    (category === "all" || item.interest_type === category) &&
    (status === "all" || item.is_active === (status === "active")) &&
    [item.loan_type?.code, typeName(item)].some(value => value?.toLowerCase().includes(term)),
  );
  if (sort === "name" || sort === "name-desc") {
    rows.sort((a, b) => typeName(a).localeCompare(typeName(b)) * (sort === "name-desc" ? -1 : 1));
  }
  if (sort === "code" || sort === "code-desc") {
    rows.sort((a, b) => (a.loan_type?.code ?? "").localeCompare(b.loan_type?.code ?? "", undefined, { numeric: true }) * (sort === "code-desc" ? -1 : 1));
  }
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const offset = (current - 1) * size;
  const visible = rows.slice(offset, offset + size);
  const filterCount = [category !== "all", status !== "all", sort !== "default"].filter(Boolean).length;
  const close = () => setDialog(null);
  function saved(message: string) {
    void client.invalidateQueries({ queryKey: ["loan-hub", "policies"] });
    setDialog({ kind: "success", message });
  }

  return (
    <ListingPage title="Loan Policies" search={search} onSearch={value => { setSearch(value); setPage(1); }}
      searchPlaceholder="Search by loan type or code…">
      <p className="text-sm text-muted-foreground">Configure loan limits, interest and eligibility rules.</p>
      <section className="border border-border bg-background">
        <ListingToolbar filters={<>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}>
                <SlidersHorizontal className="size-3.5" />Filter{filterCount > 0 && " (" + filterCount + ")"}<ChevronDown className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] space-y-4 rounded-none font-sidebar">
              <p className="text-sm font-semibold">Filter loan policies</p>
              <Choice label="Interest type" value={category} options={[{ value: "all", label: "All interest types" }, ...categories]}
                onChange={value => { setCategory(value); setPage(1); }} />
              <Choice label="Status" value={status} options={[{ value: "all", label: "All statuses" }, ...statuses]}
                onChange={value => { setStatus(value); setPage(1); }} />
              <Choice label="Sort by" value={sort} options={[{ value: "default", label: "Default order" }, { value: "name", label: "Name (ascending)" }, { value: "name-desc", label: "Name (descending)" }, { value: "code", label: "Code (ascending)" }, { value: "code-desc", label: "Code (descending)" }]}
                onChange={value => { setSort(value); setPage(1); }} />
              <Button variant="outline" className={listingButton} onClick={() => { setCategory("all"); setStatus("all"); setSort("default"); setPage(1); }}>Clear filters</Button>
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh loan policies"
            disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="size-3.5" /></Button>
        </>} actions={<Button className={listingButton} onClick={() => setDialog({ kind: "create" })}>
          <Plus className="size-4" />Add loan policy
        </Button>} />
        {query.isError ? (
          <div role="alert" className="space-y-3 p-6 text-sm">
            <p className="text-destructive">{parseApiError(query.error).message}</p>
            <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Retry</Button>
          </div>
        ) : <>
          <ListingTable rows={visible} rowKey={item => item.uuid} empty="No loan policies match your search or filters."
            loading={query.isPending ? <AppLoader label="Loading loan policies…" /> : undefined}
            columns={[
              { key: "sr", label: "Sr.", className: "w-16", render: (_, index) => offset + index + 1 },
              { key: "name", label: "Loan type", render: item => <div><p className="font-medium text-primary">{typeName(item)}</p><p className="text-xs text-muted-foreground">{item.loan_type?.code}</p></div> },
              { key: "amount", label: "Amount range", render: item => <span className="tabular-nums">{money(item.min_amount)} – {item.max_amount_absolute == null ? "No fixed cap" : money(item.max_amount_absolute)}</span> },
              { key: "tenure", label: "Tenure", render: tenure },
              { key: "interest", label: "Interest", render: interest },
              { key: "scope", label: "Scope", render: item => item.is_system ? "System default" : "Company" },
              { key: "status", label: "Status", render: item => <span className={"inline-flex whitespace-nowrap border px-2 py-0.5 text-xs " + (item.is_active ? "border-primary/20 bg-primary/5 text-primary" : "border-border bg-muted text-muted-foreground")}>{item.is_active ? "Active" : "Inactive"}</span> },
              { key: "actions", label: "Actions", className: "w-20 text-center", render: item => <ListingActions label={typeName(item)} actions={[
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
      {(dialog?.kind === "create" || dialog?.kind === "edit") && <LoanPolicyForm
        mode={dialog.kind} item={dialog.kind === "edit" ? dialog.item : undefined} onClose={close} onSaved={saved} />}
      {dialog?.kind === "view" && <Modal title={typeName(dialog.item)} description="Loan policy details" onClose={close}
        footer={<Button variant="outline" onClick={close}>Close</Button>}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["Scope", dialog.item.is_system ? "System default" : "Company"],
            ["Status", dialog.item.is_active ? "Active" : "Inactive"],
            ["Minimum amount", money(dialog.item.min_amount)],
            ["Fixed maximum", dialog.item.max_amount_absolute == null ? "No fixed cap" : money(dialog.item.max_amount_absolute)],
            ["Tenure", tenure(dialog.item)],
            ["Interest", interest(dialog.item) + (dialog.item.interest_type === "interest_free" ? "" : " · " + dialog.item.interest_rate + "%")],
            ["Maximum installment", dialog.item.max_emi_pct_of_gross + "% of gross pay"],
            ["Minimum service", dialog.item.min_tenure_months + " months"],
            ["Concurrent loans", String(dialog.item.max_concurrent_loans)],
            ["Concurrent loans of this type", String(dialog.item.max_concurrent_same_type)],
            ["Guarantor required", dialog.item.requires_guarantor ? "Yes" : "No"],
            ["Documents required", dialog.item.requires_documents ? "Yes" : "No"],
            ["Prepayment allowed", dialog.item.allow_prepayment ? "Yes" : "No"],
            ["Effective from", applicationDate(dialog.item.effective_from)],
            ["Effective to", applicationDate(dialog.item.effective_to)],
          ].map(([label, value]) => <div key={label} className="min-w-0 border-b border-border pb-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm">{value || "—"}</dd>
          </div>)}
        </dl>
      </Modal>}
      {dialog?.kind === "delete" && <DeletePolicy item={dialog.item} onClose={close} onSaved={saved} />}
      {dialog?.kind === "success" && <Modal title={dialog.message} description="The loan policy catalogue has been updated."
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

function DeletePolicy({ item, onClose, onSaved }: { item: LoanPolicy; onClose: () => void; onSaved: (message: string) => void }) {
  const lock = useRef(false);
  const remove = useMutation({
    mutationFn: () => loanHubService.deletePolicy(item.uuid),
    retry: false,
    onSuccess: () => onSaved("Loan policy deleted"),
    onSettled: () => { lock.current = false; },
  });
  return <Modal title="Delete loan policy?" description="Review the type before removing it from your catalogue."
    busy={remove.isPending} onClose={onClose} footer={<>
      <Button variant="outline" onClick={onClose} disabled={remove.isPending}>Cancel</Button>
      <Button variant="destructive" disabled={remove.isPending} onClick={() => {
        if (lock.current) return;
        lock.current = true;
        remove.mutate();
      }}>{remove.isPending ? "Deleting…" : "Delete policy"}</Button>
    </>}>
    <p className="text-sm">Delete <strong>{typeName(item)}</strong>?</p>
    {remove.error && <p role="alert" className="text-sm text-destructive">{parseApiError(remove.error).message}</p>}
  </Modal>;
}
