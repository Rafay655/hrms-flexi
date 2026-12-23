"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, SlidersHorizontal, ChevronDown, ListFilter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { ListingPage, ListingTable, ListingToolbar, ListingActions, ListingPagination, listingButton } from "@/components/shared/listing-ui";
import { Modal } from "../../connect-central/access/permissions/permission-dialog";
import { attendancePolicyService as service } from "@/services/attendance-policy.service";
import type { AttendancePolicy } from "@/types/attendance-policy";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { usePermissions } from "@/hooks/use-permissions";
import { useDebouncedValue } from "@/lib/use-expense-list";
import { parseApiError } from "@/lib/api-error";
import { PolicyFormModal } from "./components/policy-form-modal";
import { PolicySimulationModal } from "./components/policy-simulation-modal";

function policyDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value.slice(0, 10) + "T00:00:00");
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function AttendancePoliciesPage() {
  const { scope } = useModuleScope();
  return <PolicyDirectory key={scope} scope={scope} />;
}

function PolicyDirectory({ scope }: { scope: string }) {
  const { can } = usePermissions();
  const manage = can("policy.manage");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editor, setEditor] = useState<string | null>(null);
  const [simulate, setSimulate] = useState<AttendancePolicy | null>(null);
  const [remove, setRemove] = useState<AttendancePolicy | null>(null);
  const [deleted, setDeleted] = useState(false);
  const lock = useRef(false);
  const term = useDebouncedValue(search.trim(), 350);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["attendance-policies", scope, "list", page, perPage, term],
    queryFn: ({ signal }) => service.getAll({ page, per_page: perPage, search: term || undefined }, signal),
    retry: false,
  });
  const loaded = query.data?.data.data ?? [];
  const rows = loaded.filter(policy => !status || (status === "active" ? policy.is_active : !policy.is_active));
  const meta = query.data?.data.meta;
  const current = meta?.current_page ?? page;
  const deletion = useMutation({
    mutationFn: service.delete,
    retry: false,
    onSuccess: async () => {
      setRemove(null);
      setDeleted(true);
      if (loaded.length === 1 && page > 1) setPage(page - 1);
      await client.invalidateQueries({ queryKey: ["attendance-policies"] });
    },
    onSettled: () => { lock.current = false; },
  });
  const busy = query.isFetching || search.trim() !== term;
  const openDelete = (policy: AttendancePolicy) => { deletion.reset(); setRemove(policy); };

  return <ListingPage title="Attendance Policies" search={search} onSearch={value => { setSearch(value); setPage(1); }} searchPlaceholder="Search policies…">
    <p className="text-sm text-muted-foreground">Manage attendance rules, applicability and effective dates.</p>
    <section className="min-w-0 overflow-hidden border border-border bg-background" aria-label="Attendance policies">
      <ListingToolbar filters={<>
        <Popover>
          <PopoverTrigger asChild><Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}>
            <SlidersHorizontal className="size-3.5" />Filter{status ? " (1)" : ""}<ChevronDown className="size-3.5" />
          </Button></PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
            <h2 className="text-sm font-semibold text-primary">Filter policies</h2>
            <div className="space-y-2">
              <Label htmlFor="policy-status">Status (this page)</Label>
              <SearchableSelect id="policy-status" widthClass="w-full" icon={ListFilter} allLabel="All statuses" value={status} onChange={setStatus}
                options={[{value:"active",label:"Active"},{value:"inactive",label:"Inactive"}]} />
            </div>
            <Button variant="outline" className={listingButton} onClick={() => setStatus("")}>Clear filters</Button>
          </PopoverContent>
        </Popover>
        <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh policies" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="size-3.5" /></Button>
      </>} actions={manage && <Button className={listingButton} onClick={() => setEditor("new")}><Plus className="size-4" />Create policy</Button>} />
      {query.isError ? <div className="p-5"><ApiErrorState error={query.error} onRetry={() => void query.refetch()} /></div> :
        <ListingTable rows={rows} rowKey={row => row.id}
          loading={query.isPending ? <AppLoader label="Loading attendance policies…" /> : undefined}
          empty={term || status ? "No policies match your search or selected status." : "No attendance policies yet."}
          columns={[
            {key:"sr",label:"Sr.",className:"w-14 tabular-nums",render:row => (current - 1) * perPage + loaded.indexOf(row) + 1},
            {key:"policy",label:"Policy",render:policy => <div className="max-w-64">
              {manage ? <button type="button" className="block max-w-full truncate text-left font-medium text-primary hover:underline" title={policy.policy_name} onClick={() => setEditor(policy.id)}>{policy.policy_name}</button>
                : <p className="truncate font-medium" title={policy.policy_name}>{policy.policy_name}</p>}
              {policy.is_default && <p className="mt-1 text-xs text-muted-foreground">Default policy</p>}
            </div>},
            {key:"scope",label:"Applicability",render:policy => <div className="space-y-1 whitespace-nowrap text-xs text-muted-foreground">
              <p>{policy.branch_ids?.length ? policy.branch_ids.length + " branches" : "All branches"}</p>
              <p>{policy.department_ids?.length ? policy.department_ids.length + " departments" : "All departments"}</p>
              <p>{policy.employment_types?.length ? policy.employment_types.length + " employment types" : "All employment types"}</p>
            </div>},
            {key:"in",label:"Clock-in grace",className:"whitespace-nowrap text-right tabular-nums",render:policy => policy.grace_in_minutes == null ? "—" : policy.grace_in_minutes + " min"},
            {key:"out",label:"Clock-out grace",className:"whitespace-nowrap text-right tabular-nums",render:policy => policy.grace_out_minutes == null ? "—" : policy.grace_out_minutes + " min"},
            {key:"dates",label:"Effective dates",className:"whitespace-nowrap",render:policy => <div><p>{policyDate(policy.effective_from)}</p><p className="mt-1 text-xs text-muted-foreground">{policy.effective_to ? "Until " + policyDate(policy.effective_to) : "No end date"}</p></div>},
            {key:"status",label:"Status",className:"w-28",render:policy => <span className={"inline-block whitespace-nowrap border px-2 py-1 text-xs " + (policy.is_active ? "border-primary/15 bg-primary/5 text-primary" : "border-destructive/20 bg-destructive/5 text-destructive")}>{policy.is_active ? "Active" : "Inactive"}</span>},
            {key:"actions",label:"Actions",className:"w-20 text-center",render:policy => <ListingActions label={policy.policy_name} actions={[
              ...(manage ? [{label:"Edit",onSelect:()=>setEditor(policy.id)}] : []),
              {label:"Simulate",onSelect:()=>setSimulate(policy)},
              ...(manage ? [{label:"Delete",onSelect:()=>openDelete(policy)}] : []),
            ]}/>},
          ]} />}
      {!query.isPending && !query.isError && meta && <ListingPagination page={current} pages={Math.max(current, meta.last_page)}
        total={meta.total} count={loaded.length} size={perPage} onPage={setPage} onSize={value => {setPerPage(value);setPage(1);}} disabled={busy}/>}
    </section>
    {editor && <PolicyFormModal uuid={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} />}
    {simulate && <PolicySimulationModal policy={simulate} onClose={() => setSimulate(null)} />}
    {remove && <Modal title="Delete attendance policy" description="This action permanently removes the selected policy."
      busy={deletion.isPending} onClose={() => setRemove(null)} footer={<>
        <Button variant="outline" disabled={deletion.isPending} onClick={() => setRemove(null)}>Cancel</Button>
        <Button variant="destructive" disabled={deletion.isPending} onClick={() => {if(lock.current)return;lock.current=true;deletion.mutate(remove.id);}}>{deletion.isPending ? "Deleting…" : "Delete policy"}</Button>
      </>}>
      <p className="text-sm">Delete <strong>{remove.policy_name}</strong>?</p>
      {deletion.error && <div role="alert" className="space-y-1 text-sm text-destructive">
        <p>{parseApiError(deletion.error).message}</p>
        {Object.entries(parseApiError(deletion.error).fieldErrors).map(([key,messages])=><p key={key}>{messages.join(" ")}</p>)}
      </div>}
    </Modal>}
    {deleted && <Modal title="Policy deleted" description="The attendance policy list has been refreshed." onClose={() => setDeleted(false)}
      footer={<Button onClick={() => setDeleted(false)}>Done</Button>}>{null}</Modal>}
  </ListingPage>;
}
