"use client";

import { useState } from "react";
import Link from "next/link";
import { NewLoanApplicationButton } from "../_components/NewLoanApplication";
import { useQuery } from "@tanstack/react-query";
import { ListFilter, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppLoader } from "@/components/ui/app-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SearchableSelect from "@/components/ui/searchable-select";
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { applicationDate, applicationMoney, searchApplications } from "@/lib/loan-application-list";
import { filterLoanPage, installmentProgress } from "@/lib/loan-register";
import { applicationStatusMeta, loanStatusMeta } from "@/lib/loan-hub";
import { LoanStatusBadge } from "@/components/loan-hub/LoanStatusBadge";
import { loanHubService } from "@/services/loan-hub";
import type { Loan, LoanApplication } from "@/types/loan-hub";

const linkStyle = "font-medium text-primary underline-offset-4 hover:underline";
const moneyStyle = "whitespace-nowrap text-right tabular-nums";
const tabStyle = "h-10 flex-none rounded-none border-0 border-b-2 px-4 text-xs data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:text-primary data-[state=active]:shadow-none";

export default function MyLoans() {
  const { scope } = useModuleScope();
  return <MyLoansContent key={scope} scope={scope}/>;
}

function MyLoansContent({ scope }: { scope: string }) {
  const [tab, setTab] = useState("loans");
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["loan-hub", "my", scope],
    queryFn: ({ signal }) => loanHubService.getMine(signal),
    retry: false,
    gcTime: 0,
  });

  const loans = query.data?.loans ?? [];
  const applications = query.data?.applications ?? [];
  const balances = loans.map(loan => loan.outstanding_balance);
  const hasUnknownBalance = balances.some(value => value == null || String(value).trim() === "" || !Number.isFinite(Number(value)));
  const outstanding = hasUnknownBalance ? null : balances.reduce<number>((sum, value) => sum + Number(value), 0);

  return <ListingPage title="My Loans & Advances" search={search} onSearch={setSearch} searchPlaceholder="Search by reference, type or status…">
    <p className="text-sm text-muted-foreground">Track your loan balances, installments and application decisions.</p>
    {query.isPending ? <div className="border border-border p-6"><AppLoader label="Loading your loans…"/></div> : query.isError ? (
      <div role="alert" className="space-y-3 border border-border p-5 text-sm">
        <p className="text-destructive">{parseApiError(query.error).message}</p>
        <Button variant="outline" className={listingButton} disabled={query.isFetching} onClick={() => void query.refetch()}>Retry</Button>
      </div>
    ) : <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Summary label="Total outstanding" value={applicationMoney(outstanding)}/>
        <Summary label="Loan accounts" value={loans.length}/>
        <Summary label="Applications awaiting approval" value={applications.filter(row => ["submitted", "pending_l1", "pending_l2"].includes(row.status)).length}/>
      </div>
      <Tabs value={tab} onValueChange={value => { setTab(value); setSearch(""); }}>
        <TabsList aria-label="My Loans views" className="h-auto w-full justify-start overflow-x-auto rounded-none border-b border-border bg-background p-0">
          <TabsTrigger className={tabStyle} value="loans">Loan accounts</TabsTrigger>
          <TabsTrigger className={tabStyle} value="applications">My applications</TabsTrigger>
        </TabsList>
        <TabsContent value="loans">
        <PersonalList key="loans" rows={loans} searched={filterLoanPage(loans, search)} columns={loanColumns}
          statusLabel={key => loanStatusMeta(key).label} empty="You have no loan accounts yet."
          fetching={query.isFetching} refresh={() => void query.refetch()}/>
        </TabsContent>
        <TabsContent value="applications">
        <PersonalList key="applications" rows={applications} searched={searchApplications(applications, search)} columns={applicationColumns}
          statusLabel={key => key === "revision_requested" ? "Revision requested" : applicationStatusMeta(key).label}
          empty="You have no applications yet." fetching={query.isFetching} refresh={() => void query.refetch()}/>
        </TabsContent>
      </Tabs>
    </>}
  </ListingPage>;
}

function Summary({ label, value }: { label: string; value: string | number }) {
  return <div className="border border-border border-t-2 border-t-brand-500 bg-background p-4">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-2 break-words text-xl font-semibold tabular-nums text-primary">{value}</p>
  </div>;
}

function PersonalList<T extends {uuid: string; status: string}>({ rows, searched, columns, statusLabel, empty, fetching, refresh }: {
  rows: T[];
  searched: T[];
  columns: ListingColumn<T>[];
  statusLabel: (value: string) => string;
  empty: string;
  fetching: boolean;
  refresh: () => void;
}) {
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const filtered = searched.filter(row => status === "all" || row.status === status);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const offset = (current - 1) * size;
  const visible = filtered.slice(offset, offset + size);
  const statuses = [...new Set(rows.map(row => row.status))];

  return <section className="border border-border bg-background">
    <ListingToolbar filters={<>
      <SearchableSelect aria-label="Filter by status" icon={ListFilter} value={status} allowAll={false}
        options={[{value:"all",label:"All statuses"}, ...statuses.map(value => ({value,label:statusLabel(value)}))]}
        onChange={value => { setStatus(value); setPage(1); }} className={listingButton}/>
      <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh My Loans" disabled={fetching} onClick={refresh}><RefreshCw className="size-4"/></Button>
    </>} actions={<NewLoanApplicationButton selfOnly />}/>
    <ListingTable rows={visible} rowKey={row => row.uuid}
      empty={rows.length ? "No records match your search or filter." : empty}
      columns={[{key:"sr",label:"Sr.",className:"w-16",render:(_, index) => offset + index + 1}, ...columns]}/>
    <ListingPagination page={current} pages={pages} total={filtered.length} count={visible.length} size={size}
      onPage={setPage} onSize={value => { setSize(value); setPage(1); }}/>
  </section>;
}

const loanColumns: ListingColumn<Loan>[] = [
  {key:"number",label:"Loan",render:row=><Link className={linkStyle} href={`/loan-hub/${row.uuid}`}>{row.loan_number || "Loan record"}</Link>},
  {key:"type",label:"Type",render:row=>row.loan_type?.name || "—"},
  {key:"principal",label:"Principal",className:moneyStyle,render:row=>applicationMoney(row.principal_amount)},
  {key:"balance",label:"Outstanding",className:moneyStyle,render:row=><span className="font-semibold text-primary">{applicationMoney(row.outstanding_balance)}</span>},
  {key:"emi",label:"Monthly installment",className:moneyStyle,render:row=>applicationMoney(row.emi_amount)},
  {key:"paid",label:"Installments paid",render:row=>{
    const progress = installmentProgress(row);
    if (progress === null) return "—";
    return <div className="min-w-24 space-y-1">
      <span className="text-xs tabular-nums">{row.emis_paid} / {row.total_emis}</span>
      <progress aria-label="Installments paid" value={progress} max={100} className="block h-1.5 w-full accent-primary"/>
    </div>;
  }},
  {key:"status",label:"Status",render:row=><LoanStatusBadge status={row.status}/>},
];

const applicationColumns: ListingColumn<LoanApplication>[] = [
  {key:"number",label:"Application",render:row=><Link className={linkStyle} href={`/loan-hub/applications/${row.uuid}`}>{row.application_number || "Draft application"}</Link>},
  {key:"type",label:"Type",render:row=>row.loan_type?.name || "—"},
  {key:"amount",label:"Requested amount",className:moneyStyle,render:row=>applicationMoney(row.requested_amount)},
  {key:"approved",label:"Approved amount",className:moneyStyle,render:row=>applicationMoney(row.approved_amount)},
  {key:"submitted",label:"Submitted",className:"whitespace-nowrap",render:row=>applicationDate(row.submitted_at)},
  {key:"status",label:"Status",render:row=><LoanStatusBadge status={row.status} kind="application"/>},
];
