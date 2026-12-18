"use client";

/**
 * FlexiDesk (system shell) — tickets for HR / resolvers.
 *
 * Four views over the API (all authorized server-side; the API answers 403 to callers without the
 * permission and this page shows an honest "no access" state):
 *   - All tickets   (flexidesk.ticket.view-all)
 *   - Unassigned    (flexidesk.ticket.view-all)
 *   - My queue      (flexidesk.ticket.view-assigned) — filterable by SLA state and escalated-only
 *   - Exceptions    (flexidesk.ticket.view-all) — escalations with no target, and tickets with no SLA
 * Each row opens the resolver workspace.
 */

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Eye, RefreshCw, SlidersHorizontal, UserRoundPlus } from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SearchableSelect from "@/components/ui/searchable-select";
import { ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { useQuery } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { formatTicketDate, parseApiError } from "@/lib/flexi-desk";
import { TicketStatusBadge } from "@/components/flexi-desk/TicketStatusBadge";
import { SlaBadge } from "@/components/flexi-desk/SlaBadge";
import type { ExceptionType, FlexiDeskTicket, Paginated, SlaState, TicketListParams } from "@/types/flexi-desk.types";

type View = "all" | "unassigned" | "queue" | "exceptions";

const VIEWS: { key: View; label: string }[] = [
  { key: "all", label: "All tickets" },
  { key: "unassigned", label: "Unassigned" },
  { key: "queue", label: "My queue" },
  { key: "exceptions", label: "Exceptions" },
];

const SLA_FILTERS: { value: "" | SlaState; label: string }[] = [
  { value: "", label: "Any SLA state" },
  { value: "breached", label: "Breached" },
  { value: "at_risk", label: "At risk" },
  { value: "paused", label: "Paused" },
  { value: "ok", label: "Within SLA" },
  { value: "none", label: "No SLA" },
];

const EXCEPTION_FILTERS: { value: "" | ExceptionType; label: string }[] = [
  { value: "", label: "All exceptions" },
  { value: "escalation_target_missing", label: "Escalation had no target" },
  { value: "sla_not_configured", label: "No SLA configured" },
];

export default function FlexiDeskTicketsPage() {
  const { scope } = useModuleScope();
  return <TicketQueue key={scope} scope={scope} />;
}

function TicketQueue({ scope }: { scope: string }) {
  const [search, setSearch] = React.useState("");
  const [size, setSize] = React.useState(20);
  const [view, setView] = React.useState<View>("all");
  const [page, setPage] = React.useState(1);
  const [slaState, setSlaState] = React.useState<"" | SlaState>("");
  const [escalatedOnly, setEscalatedOnly] = React.useState(false);
  const [exceptionType, setExceptionType] = React.useState<"" | ExceptionType>("");

  const params = React.useMemo<TicketListParams>(
    () => ({ page, per_page: size, ...(view === "queue" && slaState ? { sla_state: slaState } : {}), ...(view === "queue" && escalatedOnly ? { escalated: true } : {}) }),
    [page, size, view, slaState, escalatedOnly],
  );


  const viewKey = view === "all"
        ? flexiDeskKeys.allTickets(params)
        : view === "unassigned"
          ? flexiDeskKeys.unassigned(params)
          : view === "queue"
            ? flexiDeskKeys.queue(params)
            : flexiDeskKeys.exceptions(exceptionType || "all", params);

  const tickets = useQuery<Paginated<FlexiDeskTicket>>({
    queryKey: [...viewKey, scope],
    queryFn: () =>
      view === "all"
        ? flexiDeskService.getAllTickets(params)
        : view === "unassigned"
          ? flexiDeskService.getUnassignedTickets(params)
          : view === "queue"
            ? flexiDeskService.getQueue(params)
            : flexiDeskService.getExceptions(exceptionType || undefined, params),
    retry: false,
  });

  const forbidden = (tickets.error as { response?: { status?: number } } | null)?.response?.status === 403;
  const term = search.trim().toLowerCase();
  const rows = (tickets.data?.data ?? []).filter(ticket =>
    [ticket.ticket_number, ticket.subject, ticket.category?.name, ticket.assignee?.name]
      .some(value => value?.toLowerCase().includes(term))
  );
  const resetPage = () => { setPage(1); setSearch(""); };
  const canAssign = (ticket: FlexiDeskTicket) =>
    view === "unassigned" && !ticket.assignee && ticket.abilities.reassign;
  const ticketPath = (ticket: FlexiDeskTicket) => "/flexi-desk/tickets/" + ticket.uuid;
  const columns: ListingColumn<FlexiDeskTicket>[] = [
    { key: "sr", label: "Sr.", className: "w-14", render: ticket =>
      ((tickets.data?.current_page ?? page) - 1) * (tickets.data?.per_page ?? size)
      + (tickets.data?.data.findIndex(row => row.uuid === ticket.uuid) ?? 0) + 1 },
    { key: "ticket", label: "Ticket", render: ticket =>
      <Link href={ticketPath(ticket)} className="whitespace-nowrap font-medium text-primary hover:underline">{ticket.ticket_number}</Link> },
    { key: "subject", label: "Subject", render: ticket => (
      <div className="max-w-72">
        <p className="truncate font-medium" title={ticket.subject}>{ticket.subject}</p>
        {(ticket.escalation_level ?? 0) > 0 && (
          <span className="mt-1 inline-block border border-brand-500/40 bg-brand-500/15 px-1.5 text-xs">Escalation level {ticket.escalation_level}</span>
        )}
      </div>
    ) },
    { key: "category", label: "Category", render: ticket => ticket.category?.name ?? "—" },
    { key: "priority", label: "Priority", className: "capitalize", render: ticket => ticket.priority },
    { key: "status", label: "Status", render: ticket => <TicketStatusBadge status={ticket.status} audience="resolver" /> },
    { key: "sla", label: "SLA", render: ticket => ticket.sla ? <SlaBadge state={ticket.sla.state} /> : "—" },
    { key: "assignee", label: "Assignee", render: ticket => ticket.assignee?.name ?? "Unassigned" },
    { key: "due", label: "Due", className: "whitespace-nowrap", render: ticket =>
      ticket.sla?.configured ? formatTicketDate(ticket.sla.due_at) : "No SLA" },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: ticket => (
      <TicketActions path={ticketPath(ticket)} number={ticket.ticket_number} canAssign={canAssign(ticket)} />
    ) },
  ];

  return (
    <ListingPage title="FlexiDesk tickets" search={search} onSearch={setSearch} searchPlaceholder="Search this page…">
      <Tabs value={view} onValueChange={value => { setView(value as View); resetPage(); }}>
        <TabsList aria-label="Ticket views" className="mb-3 h-auto flex-wrap justify-start rounded-none border border-border bg-muted/30 p-1">
          {VIEWS.map(item => (
            <TabsTrigger key={item.key} value={item.key} className="rounded-none px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={view} className="overflow-hidden border border-border bg-background">
          <ListingToolbar actions={null} filters={<>
            {(view === "queue" || view === "exceptions") && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}>
                    <SlidersHorizontal className="size-3.5" /> Filter <ChevronDown className="size-3.5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
                  {view === "queue" ? <>
                    <SearchableSelect aria-label="SLA state" widthClass="w-full" allowAll={false} options={SLA_FILTERS} value={slaState}
                      onChange={value => { setSlaState(value as "" | SlaState); resetPage(); }} />
                    <label className="flex items-center gap-2 text-xs">
                      <Checkbox checked={escalatedOnly} onCheckedChange={value => { setEscalatedOnly(value === true); resetPage(); }} />
                      Escalated only
                    </label>
                  </> : (
                    <SearchableSelect aria-label="Exception type" widthClass="w-full" allowAll={false} options={EXCEPTION_FILTERS} value={exceptionType}
                      onChange={value => { setExceptionType(value as "" | ExceptionType); resetPage(); }} />
                  )}
                  <Button variant="outline" className={listingButton} onClick={() => {
                    if (view === "queue") { setSlaState(""); setEscalatedOnly(false); }
                    else setExceptionType("");
                    resetPage();
                  }}>Clear filters</Button>
                </PopoverContent>
              </Popover>
            )}
            <Button variant="ghost" size="icon" className="size-8" aria-label="Refresh tickets" disabled={tickets.isFetching} onClick={() => void tickets.refetch()}>
              <RefreshCw className={"size-4" + (tickets.isFetching ? " motion-safe:animate-spin" : "")} />
            </Button>
          </>} />
          {tickets.isError ? (
            <div role="alert" className="space-y-3 p-5 text-sm">
              <p className="text-destructive">{forbidden ? "You do not have permission to view this list." : parseApiError(tickets.error)?.message ?? "Could not load tickets."}</p>
              {!forbidden && <Button variant="outline" className={listingButton} onClick={() => void tickets.refetch()}>Retry</Button>}
            </div>
          ) : (
            <ListingTable rows={rows} columns={columns} rowKey={ticket => ticket.uuid}
              loading={tickets.isPending ? <AppLoader label="Loading tickets…" /> : undefined}
              empty={term ? "No tickets on this page match your search." : "No tickets to show."} />
          )}
          {tickets.data && !tickets.isError && (
            <ListingPagination page={tickets.data.current_page} pages={tickets.data.last_page} size={tickets.data.per_page}
              total={tickets.data.total} count={tickets.data.data.length} disabled={tickets.isFetching}
              onPage={value => { setPage(value); setSearch(""); }}
              onSize={value => { setSize(value); resetPage(); }} />
          )}
        </TabsContent>
      </Tabs>
    </ListingPage>
  );
}

function TicketActions({ path, number, canAssign }: { path: string; number: string; canAssign: boolean }) {
  const router = useRouter();
  return <ListingActions label={number} actions={[
    { label: "View ticket", icon: <Eye className="size-4" />, onSelect: () => router.push(path) },
    ...(canAssign ? [{ label: "Assign ticket", icon: <UserRoundPlus className="size-4" />, onSelect: () => router.push(path + "#assign-ticket") }] : []),
  ]} />;
}
