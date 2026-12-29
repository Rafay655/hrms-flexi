"use client";

import { ExceptionRegularizationModal } from "./components/exception-regularization-modal";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import {RefreshCw,MoreVertical,FileClock,Filter,ChevronDown,Users,ShieldAlert,AlertTriangle,Inbox,ListFilter} from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SearchableSelect from "@/components/ui/searchable-select";
import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { useAppSelector } from "@/store/hooks";
import { employeeService } from "@/services/employee.service";
import { departmentService } from "@/services/department.service";
import { attendanceExceptionService } from "@/services/attendance-exception.service";
import {
  regularizationTypeForException,
  exceptionLabel,
  exceptionSeverityTone,
  exceptionStatusTone,
  validateExceptionRange,
} from "@/lib/attendance-exception";
import type {
  AttendanceException,
  ExceptionCategory,
  ExceptionFilters,
  ExceptionSeverity,
  ExceptionStatus,
} from "@/types/attendance-exception";

const categories: { value: ExceptionCategory; label: string }[] = [
  { value: "all", label: "All exceptions" },
  { value: "missing_punch", label: "Missing punch" },
  { value: "late_early", label: "Late / early" },
  { value: "geo_violation", label: "Geo violations" },
  { value: "fraud_alerts", label: "Fraud alerts" },
];
const severities = ["high", "medium", "low"].map((value) => ({
  value,
  label: exceptionLabel(value),
}));
const defaultRange = () => {
  const day = format(subDays(new Date(), 1), "yyyy-MM-dd");
  return { date_from: day, date_to: day };
};
async function allDepartments(signal?: AbortSignal) {
  const first = await departmentService.getAll({ page: 1, per_page: 100 });
  const rows = [...first.data];
  for (let page = 2; page <= first.meta.last_page; page++) {
    if (signal?.aborted) throw new Error("Request cancelled");
    rows.push(
      ...(await departmentService.getAll({ page, per_page: 100 })).data,
    );
  }
  return rows;
}
function explanation(row: AttendanceException) {
  for (const value of [row.message, row.description, row.details])
    if (typeof value === "string" && value.trim()) return value;
  return "";
}
export default function ExceptionsInboxPage() {
  const company = useAppSelector((state) => state.auth.company?.id);
  const user=useAppSelector(state=>state.auth.user?.id);
  const timeZone =
    useAppSelector((state) => state.auth.company?.timezone) || "Asia/Karachi";
  return (
    <ExceptionsInbox key={`${company}-${user}`} company={company} user={user} timeZone={timeZone} />
  );
}
function ExceptionsInbox({
  company,user,
  timeZone,
}: {
  company?: string;user?:string;
  timeZone: string;
}) {
  const [filters, setFilters] = useState<ExceptionFilters>(() => ({
    ...defaultRange(),
    page: 1,
    per_page: 25,
    category: "all",
    status: "all",
  }));
  const [dates, setDates] = useState(() => defaultRange());
  const [rangeError, setRangeError] = useState("");
  const [search, setSearch] = useState("");
  const [regularization, setRegularization] =
    useState<AttendanceException | null>(null);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setFilters((previous) =>
          previous.search === (search.trim() || undefined)
            ? previous
            : { ...previous, search: search.trim() || undefined, page: 1 },
        ),
      350,
    );
    return () => clearTimeout(timer);
  }, [search]);
  const query = useQuery({
    queryKey: ["attendance-exceptions", company,user, filters],
    queryFn: ({ signal }) => attendanceExceptionService.list(filters, signal),
    retry: false,
  });
  const employees = useQuery({
    queryKey: ["exception-employees", company,user],
    queryFn: ({ signal }) => employeeService.getAllForBatches(signal),
    enabled: advanced,
    retry: false,
  });
  const departments = useQuery({
    queryKey: ["exception-departments", company,user],
    queryFn: ({ signal }) => allDepartments(signal),
    enabled: advanced,
    retry: false,
  });
  const rows = query.data?.data ?? [],
    meta = query.data?.meta,
    summary = meta?.summary;
  const total = meta?.total ?? 0,
    pages = Math.max(1, meta?.last_page ?? 1);
  const set = <K extends keyof ExceptionFilters>(
    key: K,
    value: ExceptionFilters[K],
  ) => setFilters((previous) => ({ ...previous, [key]: value, page: 1 }));
  const clear = () => {
    const range = defaultRange();
    setSearch("");
    setDates(range);
    setRangeError("");
    setFilters({
      ...range,
      category: "all",
      status: "all",
      page: 1,
      per_page: filters.per_page,
    });
  };
  const busy =
    query.isFetching || (search.trim() || undefined) !== filters.search;
  const advancedCount = [
    filters.type,
    filters.min_severity,
    filters.employee_id,
    filters.department_id,
  ].filter(Boolean).length;
  return (
    <ListingPage title="Exceptions Inbox" search={search} onSearch={value=>setSearch(value.slice(0,200))} searchPlaceholder="Search exceptions">
      <p className="text-sm text-muted-foreground">Review attendance exceptions and request corrections where needed.</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Total exceptions", value: meta?.total, icon: Inbox },
              {
                label: "High severity",
                value: summary?.by_severity?.high,
                icon: ShieldAlert,
              },
              {
                label: "Medium severity",
                value: summary?.by_severity?.medium,
                icon: AlertTriangle,
              },
              {
                label: "Affected employees",
                value: summary?.affected_employees,
                icon: Users,
              },
            ].map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="rounded-none border border-brand-600/10 bg-brand-100/50 p-4"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{label}</span>
                  <Icon
                    className={`h-4 w-4 ${label === "High severity" ? "text-rose-600" : "text-brand-600"}`}
                  />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-brand-900">
                  {query.isPending
                    ? "…"
                    : value == null
                      ? meta?.total === 0
                        ? "0"
                        : "—"
                      : value.toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Across current filters
                </p>
              </div>
            ))}
          </div>

      <div className="flex overflow-x-auto border-b border-border" role="group" aria-label="Exception categories">{categories.map(category=><Button key={category.value} variant="ghost" aria-pressed={filters.category===category.value} className={listingButton+` h-10 shrink-0 border-b-2 px-4 ${filters.category===category.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground'}`} onClick={()=>set('category',category.value)}>{category.label}</Button>)}</div>
      <section aria-label="Attendance exceptions" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><Filter className="size-3.5"/>Filter{advancedCount?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="max-h-[min(80vh,720px)] w-[min(560px,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-none font-sidebar [&_button]:rounded-none [&_input]:rounded-none"><h2 className="text-sm font-semibold text-primary">Filter exceptions</h2>
          <form
            className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const error = validateExceptionRange(
                dates.date_from,
                dates.date_to,
              );
              setRangeError(error);
              if (!error)
                setFilters((previous) => ({ ...previous, ...dates, page: 1 }));
            }}
          >
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="exceptions-from"
                className="block text-xs font-medium text-muted-foreground"
              >
                From date
              </label>
              <Input
                id="exceptions-from"
                type="date"
                value={dates.date_from}
                aria-invalid={Boolean(rangeError)}
                onChange={(event) => {
                  setRangeError("");
                  setDates((previous) => ({
                    ...previous,
                    date_from: event.target.value,
                  }));
                }}
                className="h-9 w-full min-w-0"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="exceptions-to"
                className="block text-xs font-medium text-muted-foreground"
              >
                To date
              </label>
              <Input
                id="exceptions-to"
                type="date"
                value={dates.date_to}
                aria-invalid={Boolean(rangeError)}
                onChange={(event) => {
                  setRangeError("");
                  setDates((previous) => ({
                    ...previous,
                    date_to: event.target.value,
                  }));
                }}
                className="h-9 w-full min-w-0"
              />
            </div>
            <Button
              type="submit"
              className="h-9 w-full bg-primary hover:bg-primary/90 sm:w-auto sm:justify-self-start"
            >
              Apply dates
            </Button>
            <div className="flex min-h-9 flex-wrap items-center gap-2 sm:justify-end ">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const day = format(subDays(new Date(), 1), "yyyy-MM-dd");
                  setDates({ date_from: day, date_to: day });
                  setRangeError("");
                  setFilters((previous) => ({
                    ...previous,
                    date_from: day,
                    date_to: day,
                    page: 1,
                  }));
                }}
              >
                Yesterday
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const range = {
                    date_from: format(subDays(new Date(), 6), "yyyy-MM-dd"),
                    date_to: format(new Date(), "yyyy-MM-dd"),
                  };
                  setDates(range);
                  setRangeError("");
                  setFilters((previous) => ({
                    ...previous,
                    ...range,
                    page: 1,
                  }));
                }}
              >
                Last 7 days
              </Button>
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Choose up to 62 days, then apply the date range.
            </p>
          </form>
          {rangeError&&<p role="alert" className="text-sm text-destructive">{rangeError}</p>}
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Status</Label><SearchableSelect icon={ListFilter} aria-label="Filter by status" widthClass="w-full" allLabel="All statuses" value={filters.status==='all'?'':filters.status??''} options={['pending','escalated','resolved'].map(value=>({value,label:exceptionLabel(value)}))} onChange={value=>set('status',(value||'all') as ExceptionStatus)}/></div><div className="space-y-2"><Label>Severity</Label><SearchableSelect icon={ShieldAlert} aria-label="Filter by severity" widthClass="w-full" allLabel="All severities" value={filters.severity??''} options={severities} onChange={value=>set('severity',(value||undefined) as ExceptionSeverity|undefined)}/></div></div>
          <Button variant="outline" className={listingButton} aria-expanded={advanced} aria-controls="exception-advanced" onClick={()=>setAdvanced(!advanced)}>More filters{advancedCount?` (${advancedCount})`:''}</Button>
          {advanced && (
            <div
              id="exception-advanced"
              className="grid gap-4 rounded-none border bg-brand-100/40 p-4 sm:grid-cols-2 "
            >
              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor="exceptions-employee"
                  className="text-xs font-medium"
                >
                  Employee
                </label>
                <SearchableSelect
                  id="exceptions-employee" icon={Users}
                  widthClass="w-full"
                  allLabel="All employees"
                  disabled={employees.isPending}
                  options={(employees.data ?? []).map((item) => ({
                    value: String(item.uuid),
                    label: `${item.name} · ${item.employee_code}`,
                  }))}
                  value={filters.employee_id ?? ""}
                  onChange={(value) => set("employee_id", value || undefined)}
                />
                {employees.isError && (
                  <ApiErrorState
                    error={employees.error}
                    onRetry={() => void employees.refetch()}
                  />
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor="exceptions-department"
                  className="text-xs font-medium"
                >
                  Department
                </label>
                <SearchableSelect
                  id="exceptions-department" icon={Users}
                  widthClass="w-full"
                  allLabel="All departments"
                  disabled={departments.isPending}
                  options={(departments.data ?? []).map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  }))}
                  value={
                    filters.department_id == null
                      ? ""
                      : String(filters.department_id)
                  }
                  onChange={(value) =>
                    set("department_id", value ? Number(value) : undefined)
                  }
                />
                {departments.isError && (
                  <ApiErrorState
                    error={departments.error}
                    onRetry={() => void departments.refetch()}
                  />
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor="exceptions-min-severity"
                  className="text-xs font-medium"
                >
                  Minimum severity
                </label>
                <SearchableSelect
                  id="exceptions-min-severity" icon={ShieldAlert}
                  widthClass="w-full"
                  allLabel="Any severity"
                  options={severities}
                  value={filters.min_severity ?? ""}
                  onChange={(value) =>
                    set(
                      "min_severity",
                      (value || undefined) as ExceptionSeverity | undefined,
                    )
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Includes the chosen level and higher.
                </p>
              </div>
              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor="exceptions-type"
                  className="text-xs font-medium"
                >
                  Exception type
                </label>
                <SearchableSelect
                  id="exceptions-type" icon={ListFilter}
                  widthClass="w-full"
                  allLabel="All types"
                  options={Object.keys(summary?.by_type ?? {}).map((value) => ({
                    value,
                    label: exceptionLabel(value),
                  }))}
                  value={filters.type ?? ""}
                  onChange={(value) => set("type", value || undefined)}
                />
                <p className="text-xs text-muted-foreground">
                  Types returned for the current filters.
                </p>
              </div>
            </div>
          )}

          <Button variant="outline" className={listingButton} onClick={clear}>Clear filters</Button>
        </PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh exceptions" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<span className="text-xs text-muted-foreground">{filters.date_from} – {filters.date_to}</span>}/>
        {query.isError?<div className="p-5"><ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.id} loading={query.isPending?<AppLoader label="Loading exceptions inbox…"/>:undefined} empty={<div><p className="font-medium">No exceptions found</p><p className="mt-1">{query.data?.message&&query.data.message!=='Attendance anomalies retrieved successfully.'?query.data.message:'Try another date range or adjust your filters.'}</p><Button variant="outline" className={listingButton+' mt-3'} onClick={clear}>Reset filters</Button></div>} columns={[
          {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(filters.page-1)*filters.per_page+index+1},
          {key:'employee',label:'Employee',render:row=><div><p className="max-w-56 truncate font-medium text-primary" title={row.employee.name}>{row.employee.name}</p><p className="text-xs text-muted-foreground">{row.employee.employee_code}</p>{row.employee.department&&<p className="max-w-56 truncate text-xs text-muted-foreground">{typeof row.employee.department==='string'?row.employee.department:row.employee.department.name}</p>}</div>},
          {key:'date',label:'Date',className:'whitespace-nowrap tabular-nums',render:row=>row.date?.slice(0,10)||'—'},
          {key:'exception',label:'Exception',render:row=><div><p className="font-medium">{row.label||exceptionLabel(row.type)}</p><p className="text-xs text-muted-foreground">{row.exception_code||row.id}</p>{explanation(row)&&<p className="mt-1 max-w-80 truncate text-xs text-muted-foreground" title={explanation(row)}>{explanation(row)}</p>}</div>},
          {key:'severity',label:'Severity',className:'w-28',render:row=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+exceptionSeverityTone(row.severity)}>{exceptionLabel(row.severity)}</span>},
          {key:'status',label:'Status',className:'w-32',render:row=><span title={exceptionLabel(row.status)} className={'inline-block max-w-28 truncate whitespace-nowrap border px-2 py-1 text-xs '+exceptionStatusTone(row.status)}>{exceptionLabel(row.status)}</span>},
          {key:'actions',label:'Actions',className:'w-20 text-right',render:row=>regularizationTypeForException(row.type)&&row.status!=='resolved'?<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${row.exception_code||row.id}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onSelect={()=>setRegularization(row)}><FileClock className="size-3.5"/>Request regularization</DropdownMenuItem></DropdownMenuContent></DropdownMenu>:<span className="text-muted-foreground">—</span>}
        ]}/>}
        <ListingPagination page={meta?.current_page??filters.page} pages={pages} total={total} count={rows.length} size={meta?.per_page||filters.per_page} onPage={page=>setFilters(previous=>({...previous,page}))} onSize={value=>set('per_page',value)} disabled={busy}/>
      </section>
      {regularization && (
        <ExceptionRegularizationModal
          exception={regularization}
          company={company}
          timeZone={timeZone}
          onClose={() => setRegularization(null)}
        />
      )}
    </ListingPage>
  );
}
