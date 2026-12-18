"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Pencil, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { formatNotHelpful, formatTicketDate, parseApiError } from "@/lib/flexi-desk";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import SearchableSelect from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import type { KbArticle, KbAnalyticsRow, KbStatus } from "@/types/flexi-desk.types";

type Tab = "articles" | "health";
const STATUS_LABEL: Record<KbStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };
const STATUS_TONE: Record<KbStatus, string> = {
  draft: "border-primary/10 bg-primary/5 text-primary",
  published: "border-brand-500/40 bg-brand-500/20 text-primary",
  archived: "border-border bg-muted/30 text-muted-foreground",
};

export default function KnowledgeBasePage() {
  const { scope } = useModuleScope();
  return <KnowledgeBase key={scope} scope={scope} />;
}

function KnowledgeBase({ scope }: { scope: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("articles");
  const [status, setStatus] = useState<"" | KbStatus>("");
  const [search, setSearch] = useState("");
  const [healthSearch, setHealthSearch] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const params = useMemo(() => ({ page, per_page: size, ...(status ? { status } : {}), ...(search.trim() ? { q: search.trim() } : {}) }), [page, size, status, search]);
  const articles = useQuery({ queryKey: [...flexiDeskKeys.kbArticles(params), scope], queryFn: () => flexiDeskService.getKbArticles(params), retry: false, enabled: tab === "articles", gcTime: 0 });
  const health = useQuery({ queryKey: [...flexiDeskKeys.kbAnalytics(), scope], queryFn: () => flexiDeskService.getKbAnalytics(), retry: false, enabled: tab === "health", gcTime: 0 });
  const active = tab === "articles" ? articles : health;
  const forbidden = (active.error as { response?: { status?: number } } | null)?.response?.status === 403;
  const articlePath = (uuid: string) => `/flexi-desk/knowledge-base/${encodeURIComponent(uuid)}`;
  const actions = (uuid: string, title: string) => <ListingActions label={title} actions={[
    { label: "Edit article", icon: <Pencil className="size-4" />, onSelect: () => router.push(articlePath(uuid)) },
  ]} />;
  const articleColumns: ListingColumn<KbArticle>[] = [
    { key: "sr", label: "Sr.", className: "w-14", render: (_, index) => ((articles.data?.current_page ?? page) - 1) * (articles.data?.per_page ?? size) + index + 1 },
    { key: "title", label: "Article", render: article => <Link href={articlePath(article.uuid)} title={article.title} className="block max-w-80 truncate font-medium text-primary hover:underline">{article.title}</Link> },
    { key: "category", label: "Category", render: article => article.category?.name ?? "—" },
    { key: "status", label: "Status", render: article => <span className={`inline-block whitespace-nowrap rounded-sm border px-2 py-1 text-xs ${article.status ? STATUS_TONE[article.status] : ""}`}>{article.status ? STATUS_LABEL[article.status] : "—"}</span> },
    { key: "views", label: "Views", render: article => article.views ?? 0 },
    { key: "updated", label: "Updated", className: "whitespace-nowrap", render: article => formatTicketDate(article.updated_at) },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: article => actions(article.uuid, article.title) },
  ];
  const healthColumns: ListingColumn<KbAnalyticsRow>[] = [
    { key: "title", label: "Article", render: article => <Link href={articlePath(article.uuid)} className="block max-w-72 truncate font-medium text-primary hover:underline" title={article.title}>{article.title}</Link> },
    { key: "views", label: "Views", render: article => article.views },
    { key: "helpful", label: "Feedback", render: article => <div><p>{article.helpful} helpful · {article.not_helpful} unhelpful</p><p className="mt-1 text-[11px] text-muted-foreground">{formatNotHelpful(article.not_helpful_ratio)}</p></div> },
    { key: "deflections", label: "Deflections", render: article => article.deflections },
    { key: "flags", label: "Review status", render: article => <div className="flex max-w-64 flex-wrap gap-1">{article.needs_review && <span className="border border-brand-400/40 bg-brand-400/15 px-2 py-1 text-[11px] text-primary">Needs review</span>}{article.stale && <span className="border border-brand-500/40 bg-brand-500/15 px-2 py-1 text-[11px] text-primary">Not reviewed lately</span>}{!article.needs_review && !article.stale && <span className="text-muted-foreground">—</span>}</div> },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: article => actions(article.uuid, article.title) },
  ];
  const healthRows = (health.data?.articles ?? []).filter(article => article.title.toLowerCase().includes(healthSearch.trim().toLowerCase()));
  const refreshButton = <Button variant="ghost" size="icon" className="size-8" aria-label="Refresh knowledge base" disabled={active.isFetching} onClick={() => void active.refetch()}><RefreshCw className={"size-4" + (active.isFetching ? " motion-safe:animate-spin" : "")} /></Button>;

  return <ListingPage title="Knowledge base" search={tab === "articles" ? search : healthSearch} onSearch={value => {
    if (tab === "articles") { setSearch(value); setPage(1); } else setHealthSearch(value);
  }} searchPlaceholder={tab === "articles" ? "Search articles…" : "Search article health…"}>
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] leading-6 text-muted-foreground">Manage employee help articles and review their effectiveness.</p><Button asChild className={listingButton}><Link href="/flexi-desk/knowledge-base/new"><Plus className="size-3.5" />New article</Link></Button></div>
    <Tabs value={tab} onValueChange={value => setTab(value as Tab)}>
      <TabsList aria-label="Knowledge base views" className="mb-3 h-auto rounded-none border border-border bg-muted/30 p-1"><TabsTrigger value="articles" className="rounded-none text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Articles</TabsTrigger><TabsTrigger value="health" className="rounded-none text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Article health</TabsTrigger></TabsList>
      {active.isError ? <div role="alert" className="space-y-3 border border-border bg-background p-5 text-sm"><p className="text-destructive">{forbidden ? "You do not have permission to manage the knowledge base." : parseApiError(active.error)?.message ?? "Could not load the knowledge base."}</p>{!forbidden && <Button variant="outline" className={listingButton} onClick={() => void active.refetch()}>Retry</Button>}</div> : <>
      <TabsContent value="articles" className="overflow-hidden border border-border bg-background">
        <ListingToolbar actions={null} filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton + " border-brand-500 bg-brand-500/30"}><SlidersHorizontal className="size-3.5" />Filter{status && <span>(1)</span>}<ChevronDown className="size-3.5" /></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter articles</h2><label className="block space-y-2 text-xs font-medium">Status<SearchableSelect aria-label="Article status" widthClass="w-full" value={status} allValue="" allLabel="All statuses" options={Object.entries(STATUS_LABEL).map(([value,label]) => ({ value,label }))} onChange={value => { setStatus(value as "" | KbStatus); setPage(1); }} /></label><Button variant="outline" className={listingButton} onClick={() => { setStatus(""); setPage(1); }}>Clear filters</Button></PopoverContent></Popover>{refreshButton}</>} />
        <ListingTable rows={articles.data?.data ?? []} rowKey={article => article.uuid} columns={articleColumns} loading={articles.isPending ? <AppLoader label="Loading articles…" /> : undefined} empty={search || status ? "No articles match your search and filters." : "No articles yet."} />
        {articles.data && <ListingPagination page={articles.data.current_page} pages={articles.data.last_page} size={articles.data.per_page} total={articles.data.total} count={articles.data.data.length} disabled={articles.isFetching} onPage={setPage} onSize={value => { setSize(value); setPage(1); }} />}
      </TabsContent>
      <TabsContent value="health" className="space-y-4">
        {health.isPending || !health.data ? <AppLoader label="Loading article health…" /> : <>
          <p className="rounded-lg border border-border bg-muted/10 px-4 py-3 text-xs leading-6 text-muted-foreground">{health.data.window.from} to {health.data.window.to} · Deflection reporting window. {health.data.notes}</p>
          <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4">{[{label:"Views",value:health.data.totals.views,tone:"bg-primary/5 border-primary/10"},{label:"Feedback votes",value:health.data.totals.votes,tone:"bg-brand-500/20 border-brand-500/30"},{label:"Deflections",value:health.data.totals.deflections,tone:"bg-primary/5 border-primary/10"},{label:"Need review",value:health.data.totals.needs_review,tone:"bg-brand-400/20 border-brand-400/30"}].map(item => <section key={item.label} className={`rounded-lg border p-5 ${item.tone}`}><h2 className="text-xs font-medium text-primary">{item.label}</h2><p className="mt-3 text-2xl font-semibold tracking-tight text-primary">{item.value.toLocaleString()}</p></section>)}</div>
          <div className="overflow-hidden border border-border bg-background"><ListingToolbar actions={<span className="text-[11px] text-muted-foreground">Search filters the returned health report.</span>} filters={refreshButton} /><ListingTable rows={healthRows} rowKey={article => article.uuid} columns={healthColumns} empty={healthSearch ? "No articles match your health search." : "No article health data yet."} /></div>
        </>}
      </TabsContent>
      </>}
    </Tabs>
  </ListingPage>;
}
