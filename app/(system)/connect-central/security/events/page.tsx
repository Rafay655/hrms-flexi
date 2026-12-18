"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppLoader } from "@/components/ui/app-loader";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton } from "@/components/shared/listing-ui";
import { Modal } from "../../access/permissions/permission-dialog";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { getSecurityEvents, type SecurityEvent } from "@/lib/api/connect-central/security";

function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
function actor(event: SecurityEvent) {
  return event.causer?.name || event.causer?.email || (event.causer_id ? "Unavailable user" : "System");
}

export default function SecurityEventsPage() {
  const { scope } = useModuleScope();
  return <SecurityEvents key={scope} scope={scope} />;
}
function SecurityEvents({ scope }: { scope: string }) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [search, setSearch] = useState("");
  const [eventDraft, setEventDraft] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState<SecurityEvent | null>(null);
  const query = useQuery({
    queryKey: ["cc-security-events", scope, { page, per_page: size, event: eventFilter }],
    queryFn: ({ signal }) => getSecurityEvents({ page, per_page: size, ...(eventFilter ? { event: eventFilter } : {}) }, signal),
    gcTime: 0,
    retry: false,
  });
  const events = query.data?.data ?? [];
  const meta = query.data?.meta;
  const visible = events.filter(event => [event.event, event.description, event.log_name, event.causer?.name, event.causer?.email].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));
  const error = query.isError ? parseApiError(query.error) : null;
  const forbidden = error?.status === 403;
  return <ListingPage title="Security events" search={search} onSearch={setSearch} searchPlaceholder="Search this page…">
    <p className="text-sm leading-6 text-muted-foreground">Company security activity, most recent first. Search checks the current page; use the event filter across the full log.</p>
    <section className="border border-border bg-background">
      <ListingToolbar filters={<>
        <Popover open={filterOpen} onOpenChange={open => { setFilterOpen(open); if (open) setEventDraft(eventFilter); }}>
          <PopoverTrigger asChild><Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5" />Filter{eventFilter && " (1)"}<ChevronDown className="size-3.5" /></Button></PopoverTrigger>
          <PopoverContent align="start" className="w-80 rounded-none font-sidebar"><form className="space-y-4" onSubmit={event => { event.preventDefault(); setEventFilter(eventDraft.trim()); setPage(1); setFilterOpen(false); }}>
            <h2 className="text-sm font-semibold text-primary">Filter security events</h2>
            <div className="space-y-1.5"><label htmlFor="security-event-key" className="text-sm font-medium">Event key</label><Input id="security-event-key" value={eventDraft} onChange={event => setEventDraft(event.target.value)} placeholder="e.g. created or updated" className="h-9 rounded-none" /><p className="text-xs leading-5 text-muted-foreground">Use the recorded event key shown in the table.</p></div>
            <div className="flex gap-2"><Button type="submit" className={listingButton}>Apply filters</Button><Button type="button" variant="outline" className={listingButton} onClick={() => { setEventDraft(""); setEventFilter(""); setPage(1); setFilterOpen(false); }}>Clear filters</Button></div>
          </form></PopoverContent>
        </Popover>
        <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh security events" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="size-3.5" /></Button>
      </>} actions={eventFilter ? <span className="max-w-64 truncate text-xs text-muted-foreground" title={eventFilter}>Event: {eventFilter}</span> : null} />
      {error ? <div role="alert" className="space-y-3 p-6 text-sm"><p className="text-destructive">{forbidden ? "You do not have access to security events for this company." : error.message}</p>{!forbidden && <Button variant="outline" className={listingButton} onClick={() => void query.refetch()}>Retry</Button>}</div> : <>
        <ListingTable rows={visible} rowKey={event => String(event.id)} loading={query.isPending ? <AppLoader label="Loading security events…" /> : undefined} empty={search ? "No matches on this page. Try another search or clear it to see all rows." : eventFilter ? "No events match this filter." : "No security events recorded."} columns={[
          { key: "sr", label: "Sr.", className: "w-16", render: (event) => ((meta?.current_page ?? page) - 1) * (meta?.per_page ?? size) + events.indexOf(event) + 1 },
          { key: "time", label: "Date & time", className: "whitespace-nowrap", render: event => <span className="text-muted-foreground" title={event.created_at}>{formatTime(event.created_at)}</span> },
          { key: "event", label: "Event", className: "max-w-48", render: event => <span title={event.event ?? undefined} className="block max-w-44 truncate border border-primary/15 bg-primary/5 px-2 py-1 text-xs font-medium text-primary">{event.event || "—"}</span> },
          { key: "description", label: "Description", className: "max-w-80", render: event => <p title={event.description ?? undefined} className="max-w-80 truncate">{event.description || "—"}</p> },
          { key: "user", label: "User", className: "max-w-56", render: event => <div className="max-w-52"><p className="truncate font-medium" title={actor(event)}>{actor(event)}</p>{event.causer?.name && event.causer?.email && <p className="mt-1 truncate text-xs text-muted-foreground" title={event.causer.email}>{event.causer.email}</p>}</div> },
          { key: "stream", label: "Stream", className: "max-w-40", render: event => <span title={event.log_name} className="block max-w-36 truncate text-muted-foreground">{event.log_name || "—"}</span> },
          { key: "actions", label: "Actions", className: "w-20 text-center", render: event => <ListingActions label={`event ${event.id}`} actions={[{label:"View details",onSelect:()=>setSelected(event)}]} /> },
        ]} />
        {!query.isPending && <ListingPagination page={meta?.current_page ?? page} pages={Math.max(1, meta?.last_page ?? 1)} total={meta?.total} count={events.length} size={meta?.per_page ?? size} onPage={setPage} onSize={value => { setSize(value); setPage(1); }} disabled={query.isFetching} />}
      </>}
    </section>
    {selected && <Modal title="Security event details" description="Recorded activity from your company security log." onClose={() => setSelected(null)} footer={<Button onClick={() => setSelected(null)}>Close</Button>}>
      <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/20 p-4"><span className="break-all text-sm font-semibold text-primary">{selected.event || "Event"}</span><span className="text-xs text-muted-foreground">{formatTime(selected.created_at)}</span></div>
      <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2">{[["User",actor(selected)],["Email",selected.causer?.email || "—"],["Stream",selected.log_name || "—"],["Event ID",String(selected.id)]].map(([label,value]) => <div key={label} className="min-w-0 border-b border-border pb-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}</dl>
      <div className="space-y-2"><h3 className="text-sm font-semibold">Description</h3><p className="whitespace-pre-wrap break-words border border-border bg-muted/15 p-4 text-sm leading-6">{selected.description || "No description recorded."}</p></div>
    </Modal>}
  </ListingPage>;
}
