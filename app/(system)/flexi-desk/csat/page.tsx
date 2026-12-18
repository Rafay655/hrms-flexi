"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, RefreshCw, SlidersHorizontal } from "lucide-react";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { csatRowLabel, formatReportMetric, parseApiError } from "@/lib/flexi-desk";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListingTable, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import type { CsatBreakdownRow } from "@/types/flexi-desk.types";

const columns: ListingColumn<CsatBreakdownRow>[] = [
  { key: "name", label: "Name", render: row => <span className={row.insufficient_responses ? "text-muted-foreground" : "font-medium text-primary"}>{csatRowLabel(row)}</span> },
  { key: "responses", label: "Responses", className: "text-right", render: row => row.insufficient_responses ? "—" : row.responses.toLocaleString() },
  { key: "average", label: "Average rating", className: "text-right", render: row => row.insufficient_responses ? "—" : formatReportMetric(row.average_rating) },
  { key: "low", label: "Low ratings", className: "text-right", render: row => row.insufficient_responses ? "—" : formatReportMetric(row.poor_rating_percent, "%") },
];

export default function CsatReportPage() {
  const { scope } = useModuleScope();
  return <CsatReport key={scope} scope={scope} />;
}

function CsatReport({ scope }: { scope: string }) {
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [period, setPeriod] = useState({ from: "", to: "" });
  const [filterOpen, setFilterOpen] = useState(false);
  const params = useMemo(() => ({ ...(period.from ? { from: period.from } : {}), ...(period.to ? { to: period.to } : {}) }), [period]);
  const report = useQuery({
    queryKey: [...flexiDeskKeys.csatReport(period.from, period.to), scope],
    queryFn: () => flexiDeskService.getCsatReport(params),
    retry: false,
    gcTime: 0,
  });
  const forbidden = (report.error as { response?: { status?: number } } | null)?.response?.status === 403;
  const data = report.data;
  const invalidRange = !!draftFrom && !!draftTo && draftFrom > draftTo;
  const ratings = data?.distribution ? Object.entries(data.distribution).sort(([a], [b]) => Number(b) - Number(a)) : [];
  const maxRatingCount = Math.max(1, ...ratings.map(([, count]) => count));

  return <div className="space-y-5 py-2 font-sidebar">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight text-primary">Customer satisfaction</h1><p className="mt-1 text-[13px] leading-6 text-muted-foreground">Employee ratings for resolved tickets, with small groups withheld for privacy.</p></div>
      <Button asChild variant="outline" className={listingButton}><Link href="/flexi-desk/tickets"><ArrowLeft className="size-3.5" />Tickets</Link></Button>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-background px-4 py-3">
      <div className="flex items-center gap-2">
        <Popover open={filterOpen} onOpenChange={setFilterOpen}>
          <PopoverTrigger asChild><Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5" />Filter{(period.from || period.to) && <span>(active)</span>}<ChevronDown className="size-3.5" /></Button></PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-4 rounded-none font-sidebar">
            <h2 className="text-sm font-semibold text-primary">Reporting period</h2>
            <label className="block space-y-2 text-xs font-medium">From date<Input type="date" aria-label="CSAT from date" value={draftFrom} onChange={event => setDraftFrom(event.target.value)} className="h-9 rounded-none" /></label>
            <label className="block space-y-2 text-xs font-medium">To date<Input type="date" aria-label="CSAT to date" value={draftTo} min={draftFrom || undefined} aria-invalid={invalidRange} onChange={event => setDraftTo(event.target.value)} className="h-9 rounded-none" /></label>
            {invalidRange && <p role="alert" className="text-xs text-destructive">To date must be on or after From date.</p>}
            <p className="text-[11px] text-muted-foreground">Defaults to the last 90 days.</p>
            <div className="flex gap-2"><Button className={listingButton} disabled={invalidRange} onClick={() => { setPeriod({ from: draftFrom, to: draftTo }); setFilterOpen(false); }}>Apply filters</Button><Button variant="outline" className={listingButton} onClick={() => { setDraftFrom(""); setDraftTo(""); setPeriod({ from: "", to: "" }); setFilterOpen(false); }}>Clear filters</Button></div>
          </PopoverContent>
        </Popover>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Refresh satisfaction report" disabled={report.isFetching} onClick={() => void report.refetch()}><RefreshCw className={"size-4" + (report.isFetching ? " motion-safe:animate-spin" : "")} /></Button>
      </div>
      <p className="text-xs text-muted-foreground">{data && !report.isError ? `${data.window.from} – ${data.window.to}` : "Satisfaction report"}</p>
    </div>
    {report.isError ? <div role="alert" className="space-y-3 rounded-lg border border-destructive/20 bg-destructive/5 p-5 text-sm"><p className="text-destructive">{forbidden ? "You do not have permission to view satisfaction reports." : parseApiError(report.error)?.message ?? "Could not load the satisfaction report."}</p>{!forbidden && <Button variant="outline" className={listingButton} onClick={() => void report.refetch()}>Retry</Button>}</div> : report.isPending || !data ? <AppLoader label="Loading satisfaction report…" /> : <>
      <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[{label:"Surveys sent",value:data.surveys_sent.toLocaleString(),tone:"bg-primary/5 border-primary/10"},{label:"Answered",value:data.submitted.toLocaleString(),tone:"bg-brand-500/20 border-brand-500/30"},{label:"Average rating",value:formatReportMetric(data.average_rating),tone:"bg-primary/5 border-primary/10"},{label:"Response rate",value:formatReportMetric(data.response_rate_percent,"%"),tone:"bg-brand-400/20 border-brand-400/30"}].map(item => <section key={item.label} className={`min-w-0 rounded-lg border p-5 ${item.tone}`}><h2 className="text-xs font-medium text-primary">{item.label}</h2><p className="mt-3 text-2xl font-semibold tracking-tight text-primary">{item.value}</p></section>)}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rounded-lg border border-border bg-background p-5"><h2 className="text-sm font-semibold text-primary">Rating distribution</h2><p className="mt-1 text-[11px] leading-5 text-muted-foreground">Submitted responses by rating</p>{data.distribution === null ? <p className="mt-5 rounded-lg border border-dashed border-border bg-muted/10 p-6 text-center text-xs leading-6 text-muted-foreground">Rating distribution is withheld until the reporting threshold is met.</p> : ratings.length === 0 ? <p className="py-8 text-center text-xs text-muted-foreground">No rating distribution returned for this period.</p> : <div className="mt-5 space-y-4">{ratings.map(([rating,count]) => <div key={rating} className="flex items-center gap-3"><span className="w-14 shrink-0 text-xs text-muted-foreground">{rating} / 5</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-primary/5"><div className="h-full rounded-full bg-brand-600" style={{width:`${count/maxRatingCount*100}%`}} /></div><span className="min-w-8 text-right text-xs font-medium text-primary">{count.toLocaleString()}</span></div>)}</div>}</section>
        <section className="rounded-lg border border-border bg-background p-5"><h2 className="text-sm font-semibold text-primary">Response overview</h2><dl className="mt-4 divide-y divide-border text-xs">{[{label:"Low ratings (2 or below)",value:formatReportMetric(data.poor_rating_percent,"%")},{label:"Not yet answered",value:data.pending.toLocaleString()},{label:"Expired unanswered",value:data.expired_unanswered.toLocaleString()}].map(item => <div key={item.label} className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{item.label}</dt><dd className="font-medium text-primary">{item.value}</dd></div>)}</dl>{data.notes && <p className="mt-4 rounded-lg bg-muted/20 p-3 text-[11px] leading-6 text-muted-foreground">{data.notes}</p>}</section>
      </div>
      <Tabs defaultValue="category" className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><TabsList aria-label="Satisfaction breakdown" className="h-auto rounded-none border border-border bg-muted/30 p-1"><TabsTrigger value="category" className="rounded-none text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">By category</TabsTrigger><TabsTrigger value="resolver" className="rounded-none text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">By resolver</TabsTrigger></TabsList><p className="text-[11px] text-muted-foreground">Groups below the minimum sample remain withheld.</p></div>{[{key:"category",rows:data.by_category},{key:"resolver",rows:data.by_resolver}].map(item => <TabsContent key={item.key} value={item.key} className="overflow-hidden border border-border bg-background"><ListingTable rows={item.rows} columns={columns} rowKey={row => String(item.rows.indexOf(row))} empty="No submitted surveys in this period." /></TabsContent>)}</Tabs>
    </>}
  </div>;
}
