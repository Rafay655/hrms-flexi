"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ListingPage, ListingPagination, ListingTable, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { applicationMoney } from "@/lib/loan-application-list";
import { loanHubService } from "@/services/loan-hub";

type MonthlyRow = { month: string; expected: number; actual: number; recovery_pct: number | null };
type DefaultRow = { loan_number: string; employee_id: number; missed_count: number; shortfall_total: number };

const numericColumn = "whitespace-nowrap text-right tabular-nums";
const columns: ListingColumn<DefaultRow>[] = [
  { key: "loan", label: "Loan reference", render: row => <span className="font-medium text-primary">{row.loan_number}</span> },
  { key: "employee", label: "Employee ID", render: row => row.employee_id == null ? "—" : row.employee_id },
  { key: "missed", label: "Missed installments", className: numericColumn, render: row => <span className="font-medium text-destructive">{row.missed_count ?? "—"}</span> },
  { key: "shortfall", label: "Shortfall", className: numericColumn, render: row => applicationMoney(row.shortfall_total) },
];

const compactNumber = new Intl.NumberFormat("en-PK", { notation: "compact", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("en-PK", { style: "percent", maximumFractionDigits: 1 });

export default function RecoveryMonitor() {
  const { scope } = useModuleScope();
  return <RecoveryContent key={scope} scope={scope} />;
}

function RecoveryContent({ scope }: { scope: string }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const dashboard = useQuery({
    queryKey: ["loan-hub", "recovery", scope, "summary"],
    queryFn: ({ signal }) => loanHubService.dashboard(undefined, signal),
    retry: false,
  });
  const monthly = useQuery({
    queryKey: ["loan-hub", "recovery", scope, "monthly-recovery"],
    queryFn: ({ signal }) => loanHubService.report<MonthlyRow[]>("monthly-recovery", undefined, signal),
    retry: false,
  });
  const defaults = useQuery({
    queryKey: ["loan-hub", "recovery", scope, "default-risk"],
    queryFn: ({ signal }) => loanHubService.report<DefaultRow[]>("default-risk", undefined, signal),
    retry: false,
  });

  const recovery = dashboard.data?.recovery_this_month;
  const rate = recovery && recovery.expected > 0 && recovery.actual != null ? recovery.actual / recovery.expected : null;
  const term = search.trim().toLowerCase();
  const matching = (defaults.data ?? []).filter(row =>
    String(row.loan_number ?? "").toLowerCase().includes(term) || String(row.employee_id ?? "").includes(term),
  );
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const currentPage = Math.min(page, pages);
  const visible = matching.slice((currentPage - 1) * size, currentPage * size);
  const refreshing = dashboard.isFetching || monthly.isFetching || defaults.isFetching;

  return (
    <ListingPage title="Loan Recovery" search={search} searchPlaceholder="Search loan reference or employee ID…"
      onSearch={value => { setSearch(value); setPage(1); }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Track collections, compare monthly recovery and review missed installments.</p>
        <Button type="button" variant="outline" className={listingButton} disabled={refreshing} onClick={() => {
          void dashboard.refetch();
          void monthly.refetch();
          void defaults.refetch();
        }}>
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </div>

      <section aria-label="This month's recovery">
        {dashboard.isPending ? <PanelState><AppLoader label="Loading recovery totals…" /></PanelState>
          : dashboard.isError ? <PanelState><ReadError error={dashboard.error} retry={() => void dashboard.refetch()} busy={dashboard.isFetching} /></PanelState>
          : !recovery ? <PanelState>Monthly recovery totals are unavailable.</PanelState>
          : (
            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="Expected this month" value={applicationMoney(recovery.expected)} />
              <Metric label="Collected this month" value={applicationMoney(recovery.actual)} />
              <Metric label="Recovery rate" value={rate == null || !Number.isFinite(rate) ? "—" : percent.format(rate)} />
            </div>
          )}
      </section>

      <section className="min-w-0 border border-border bg-background" aria-labelledby="recovery-trend">
        <SectionHeader id="recovery-trend" title="Recovery trend" description="Expected and collected installments by month (PKR)." />
        <div className="h-72 min-w-0 p-4">
          {monthly.isPending ? <AppLoader label="Loading recovery trend…" />
            : monthly.isError ? <ReadError error={monthly.error} retry={() => void monthly.refetch()} busy={monthly.isFetching} />
            : !monthly.data?.length ? <p className="py-12 text-center text-sm text-muted-foreground">No monthly recovery data available.</p>
            : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly.data}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} tick={{ fill: "var(--muted-foreground)" }} />
                  <YAxis tickLine={false} axisLine={false} width={56} fontSize={11} tick={{ fill: "var(--muted-foreground)" }}
                    tickFormatter={value => compactNumber.format(value)} />
                  <Tooltip formatter={value => applicationMoney(typeof value === "number" || typeof value === "string" ? value : null)}
                    contentStyle={{ backgroundColor: "var(--background)", borderColor: "var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="expected" name="Expected" fill="var(--brand-500)" maxBarSize={32} radius={[2, 2, 0, 0]} />
                  <Bar dataKey="actual" name="Collected" fill="var(--brand-800)" maxBarSize={32} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
        </div>
      </section>

      <section className="min-w-0 overflow-hidden border border-border bg-background" aria-labelledby="default-risk">
        <SectionHeader id="default-risk" title="Missed installments" description="Loans flagged by the default-risk report." />
        <ListingTable columns={columns} rows={visible} rowKey={row => row.loan_number}
          loading={defaults.isPending ? <AppLoader label="Loading missed installments…" /> : undefined}
          empty={defaults.isError
            ? <ReadError error={defaults.error} retry={() => void defaults.refetch()} busy={defaults.isFetching} />
            : term ? "No loans match your search." : "No missed installments were reported."} />
        {defaults.isSuccess && <ListingPagination page={currentPage} pages={pages} total={matching.length}
          count={visible.length} size={size} onPage={setPage} onSize={value => { setSize(value); setPage(1); }} />}
      </section>
    </ListingPage>
  );
}

function SectionHeader({ id, title, description }: { id: string; title: string; description: string }) {
  return <header className="space-y-1 border-b border-border px-4 py-3">
    <h2 id={id} className="text-sm font-semibold text-primary">{title}</h2>
    <p className="text-xs text-muted-foreground">{description}</p>
  </header>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="border border-border border-t-2 border-t-brand-500 bg-background p-4">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-2 break-words text-xl font-semibold tabular-nums text-primary">{value}</p>
  </div>;
}

function PanelState({ children }: { children: ReactNode }) {
  return <div className="border border-border bg-background p-5 text-sm text-muted-foreground">{children}</div>;
}

function ReadError({ error, retry, busy }: { error: unknown; retry: () => void; busy: boolean }) {
  return <div role="alert" className="space-y-2 text-sm">
    <p className="text-destructive">{parseApiError(error).message}</p>
    <Button type="button" variant="outline" className={listingButton} onClick={retry} disabled={busy}>Retry</Button>
  </div>;
}
