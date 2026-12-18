"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Eye, RefreshCw, SlidersHorizontal } from "lucide-react";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { GRIEVANCE_STAGES, formatTicketDate, grievanceStatusLabel, grievanceTypeLabel, parseApiError } from "@/lib/flexi-desk";
import { GrievanceStatusBadge } from "@/components/flexi-desk/GrievanceParts";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import {
  ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar,
  listingButton, type ListingColumn,
} from "@/components/shared/listing-ui";
import { useModuleScope } from "@/hooks/use-module-visibility";
import type { GrievanceStatus, GrievanceSummary } from "@/types/flexi-desk.types";

export default function GrievanceListPage() {
  const { scope } = useModuleScope();
  return <GrievanceList key={scope} scope={scope} />;
}

function GrievanceList({ scope }: { scope: string }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | GrievanceStatus>("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const params = useMemo(() => ({ page, per_page: size, ...(status ? { status } : {}) }), [page, size, status]);
  const grievances = useQuery({
    queryKey: [...flexiDeskKeys.grievances(params), scope],
    queryFn: () => flexiDeskService.getGrievances(params),
    retry: false,
    gcTime: 0,
  });
  const forbidden = (grievances.error as { response?: { status?: number } } | null)?.response?.status === 403;
  const term = search.trim().toLowerCase();
  const rows = (grievances.data?.data ?? []).filter(item =>
    [item.grievance_number, grievanceTypeLabel(item.grievance_type), grievanceStatusLabel(item.status)]
      .some(value => value.toLowerCase().includes(term))
  );
  const casePath = (item: GrievanceSummary) => `/flexi-desk/grievances/${encodeURIComponent(item.uuid)}`;
  const columns: ListingColumn<GrievanceSummary>[] = [
    { key: "sr", label: "Sr.", className: "w-14", render: item =>
      ((grievances.data?.current_page ?? page) - 1) * (grievances.data?.per_page ?? size)
      + (grievances.data?.data.findIndex(row => row.uuid === item.uuid) ?? 0) + 1 },
    { key: "case", label: "Case", render: item => (
      <div className="min-w-40">
        <Link href={casePath(item)} className="font-medium text-primary hover:underline">{item.grievance_number}</Link>
        {item.is_identity_masked && <p className="mt-1 text-[11px] text-muted-foreground">Confidential</p>}
      </div>
    ) },
    { key: "type", label: "Type", render: item => grievanceTypeLabel(item.grievance_type) },
    { key: "stage", label: "Stage", render: item => (
      <span title={grievanceStatusLabel(item.status)} className="inline-block max-w-44 truncate whitespace-nowrap align-middle [&>span]:rounded-sm [&>span]:whitespace-nowrap">
        <GrievanceStatusBadge status={item.status} />
      </span>
    ) },
    { key: "filed", label: "Filed", className: "whitespace-nowrap", render: item => formatTicketDate(item.created_at) },
    { key: "due", label: "Intake due", className: "whitespace-nowrap", render: item => item.status === "filed" ? formatTicketDate(item.intake_due_at) : "—" },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: item => (
      <ListingActions label={item.grievance_number} actions={[
        { label: "View case", icon: <Eye className="size-4" />, onSelect: () => router.push(casePath(item)) },
      ]} />
    ) },
  ];

  return (
    <ListingPage title="Grievances" search={search} onSearch={setSearch} searchPlaceholder="Search this page…">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] leading-6 text-muted-foreground">Confidential cases available to you.</p>
        <div className="flex gap-2">
          <Button asChild variant="outline" className={listingButton}><Link href="/flexi-desk/grievances/report">Statistics</Link></Button>
          <Button asChild variant="outline" className={listingButton}><Link href="/flexi-desk/grievances/committees">Committees</Link></Button>
        </div>
      </div>
      <div className="overflow-hidden border border-border bg-background">
        <ListingToolbar actions={null} filters={<>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}>
                <SlidersHorizontal className="size-3.5" /> Filter {status && <span className="text-xs">(1)</span>}<ChevronDown className="size-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
              <h2 className="text-sm font-semibold text-primary">Filter grievances</h2>
              <label className="block space-y-2 text-xs font-medium">Stage
                <SearchableSelect aria-label="Grievance stage" widthClass="w-full" allLabel="All stages" allValue="" value={status}
                  options={GRIEVANCE_STAGES.map(value => ({ value, label: grievanceStatusLabel(value) }))}
                  onChange={value => { setStatus(value as "" | GrievanceStatus); setPage(1); setSearch(""); }} />
              </label>
              <Button variant="outline" className={listingButton} onClick={() => { setStatus(""); setPage(1); setSearch(""); }}>Clear filters</Button>
            </PopoverContent>
          </Popover>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Refresh grievances" disabled={grievances.isFetching} onClick={() => void grievances.refetch()}>
            <RefreshCw className={"size-4" + (grievances.isFetching ? " motion-safe:animate-spin" : "")} />
          </Button>
        </>} />
        {grievances.isError ? (
          <div role="alert" className="space-y-3 p-5 text-sm">
            <p className="text-destructive">{forbidden ? "You do not have permission to view grievances." : parseApiError(grievances.error)?.message ?? "Could not load grievances."}</p>
            {!forbidden && <Button variant="outline" className={listingButton} onClick={() => void grievances.refetch()}>Retry</Button>}
          </div>
        ) : (
          <ListingTable rows={rows} rowKey={item => item.uuid} columns={columns}
            loading={grievances.isPending ? <AppLoader label="Loading grievances…" /> : undefined}
            empty={term ? "No cases on this page match your search." : "No grievances to show."} />
        )}
        {grievances.data && !grievances.isError && (
          <ListingPagination page={grievances.data.current_page} pages={grievances.data.last_page} size={grievances.data.per_page}
            total={grievances.data.total} count={grievances.data.data.length} disabled={grievances.isFetching}
            onPage={value => { setPage(value); setSearch(""); }}
            onSize={value => { setSize(value); setPage(1); setSearch(""); }} />
        )}
      </div>
    </ListingPage>
  );
}
