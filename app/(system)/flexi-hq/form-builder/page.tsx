"use client";

import React, { useMemo, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, ChevronDown, RefreshCw, DownloadIcon, Eye, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import SearchableSelect from "@/components/ui/searchable-select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { AppLoader } from "@/components/ui/app-loader";
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { useCompanies } from "@/hooks/useCompanies";
import { useFormBuilders } from "@/hooks/useFormBuilders";
import type { FormBuildersQueryParams } from "@/types/form-builder";
import toast from "react-hot-toast";

const DEFAULT_PER_PAGE = 20;

type FormStatus = "active" | "inactive";

type OnboardingFormRow = {
  sr: number;
  id: string;
  name: string;
  code: string;
  type: string;
  description: string;
  status: FormStatus;
  totalSteps: number;
  totalFields: number;
  quickFields: number;
  detailFields: number;
  lastUpdated: string;
  updatedBy: string;
};

function useDebounced<T>(value: T, delay = 400) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

export default function OnboardingSettingsListingPage() {
  const router = useRouter();

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FormBuildersQueryParams["status"]>("all");

  const [companySelection, setSelectedCompanyUuid] = useState<string | undefined>(undefined);

  const {
    companies,
    isLoading: companiesLoading,
    error: companiesError,
  } = useCompanies({ per_page: 200, page: 1 });

  const selectedCompanyUuid = companySelection ?? companies[0]?.id;

  const q = useDebounced(search, 400);

  const {
    data: apiResponse,
    isLoading: formsLoading,
    isFetching,
    error: formsError,
    refetch,
  } = useFormBuilders({
    page,
    per_page: perPage,
    search: q || undefined,
    status: statusFilter,
    company_uuid: selectedCompanyUuid,
  });

  const totalEntries = apiResponse?.meta.pagination.total ?? 0;
  const totalPages = apiResponse?.meta.pagination.last_page ?? 1;
  const showingFrom = apiResponse?.meta.pagination.from ?? 0;
  const currentPage = apiResponse?.meta.pagination.current_page ?? 1;

  const rows: OnboardingFormRow[] = useMemo(() => {
    if (!apiResponse?.data) return [];

    return apiResponse.data.map((form, index) => ({
      sr: showingFrom + index,
      id: form.id.toString(),
      name: form.name,
      code: `F-${form.id}`,
      type: form.is_default ? "Default" : "Custom",
      description: form.description ?? "",
      status: form.is_active ? "active" : "inactive",
      totalSteps: form.steps_count,
      totalFields: form.fields_count,
      quickFields: 0,
      detailFields: 0,
      lastUpdated: new Date(form.updated_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      updatedBy: "System",
    }));
  }, [apiResponse, showingFrom]);

  // ✅ Wrapped in useCallback with selectedCompanyUuid as dependency
  const openEdit = useCallback(
    (form: OnboardingFormRow) => {
      if (!selectedCompanyUuid) {
        toast.error("Please select a company first");
        return;
      }
      router.push(
        `/flexi-hq/settings?company_uuid=${selectedCompanyUuid}&form_builder_id=${form.id}`
      );
    },
    [selectedCompanyUuid, router]
  );

  const handleExportCSV = () => {
    const headers = [
      "Sr", "Name", "Code", "Type", "Status", "Steps",
      "Total Fields", "Quick Fields", "Detail Fields", "Last Updated", "Updated By",
    ];

    const csvRows = rows.map((form) => [
      form.sr,
      form.name,
      form.code,
      form.type,
      form.status,
      form.totalSteps,
      form.totalFields,
      form.quickFields,
      form.detailFields,
      form.lastUpdated,
      form.updatedBy,
    ]);

    const csv = [headers, ...csvRows].map(row => row.map(value => '"' + String(value ?? "").replaceAll('"', '""') + '"').join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    link.download = "onboarding-form-settings.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const columns: ListingColumn<OnboardingFormRow>[] = [
    { key: "sr", label: "SR", className: "w-16", render: row => row.sr },
    { key: "name", label: "Form name", render: row => <div className="min-w-48"><p className="font-medium text-brand-900">{row.name}</p><p title={row.description} className="mt-1 max-w-72 truncate text-xs text-gray-500">{row.description || "—"}</p></div> },
    { key: "type", label: "Type", render: row => row.type },
    { key: "status", label: "Status", render: row => <span className={`inline-block whitespace-nowrap border px-2 py-1 text-xs ${row.status === "active" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-gray-50 text-gray-600"}`}>{row.status === "active" ? "Active" : "Inactive"}</span> },
    { key: "steps", label: "Steps", className: "text-right tabular-nums", render: row => row.totalSteps },
    { key: "fields", label: "Fields", className: "text-right tabular-nums", render: row => row.totalFields },
    { key: "updated", label: "Last updated", render: row => row.lastUpdated },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: row => <ListingActions label={row.name} actions={[{ label: "View", icon: <Eye className="size-4" />, onSelect: () => openEdit(row) }, { label: "Edit", icon: <Pencil className="size-4" />, onSelect: () => openEdit(row) }]} /> },
  ];
  return <ListingPage title="Form Builder" search={search} onSearch={value => { setSearch(value); setPage(1); }} searchPlaceholder="Search forms…">
    <div className="border border-gray-200 bg-white">
      <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5" />Filter<ChevronDown className="size-3" /></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none border-gray-200 p-4 font-sidebar shadow-sm"><h2 className="text-[13px] font-semibold">Filter forms</h2><div className="space-y-1.5"><Label className="text-xs">Company</Label><SearchableSelect aria-label="Filter by company" value={selectedCompanyUuid ?? ""} onChange={value => { setSelectedCompanyUuid(value || undefined); setPage(1); }} options={companies.map(company => ({ value: company.id, label: company.company_name }))} allowAll={false} placeholder={companiesLoading ? "Loading companies…" : "Select company"} className="h-8 rounded-none text-[13px]" contentClassName="rounded-none font-sidebar" /></div><div className="space-y-1.5"><Label className="text-xs">Status</Label><SearchableSelect aria-label="Filter by status" value={statusFilter ?? "all"} onChange={value => { setStatusFilter(value as typeof statusFilter); setPage(1); }} options={[{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} allowAll={false} className="h-8 rounded-none text-[13px]" contentClassName="rounded-none font-sidebar" /></div><Button variant="outline" className={listingButton} onClick={() => { setSelectedCompanyUuid(undefined); setStatusFilter("all"); setPage(1); }}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh forms" title="Refresh forms" variant="ghost" size="icon" className="h-8 w-8 rounded-none" disabled={isFetching || !selectedCompanyUuid} onClick={() => void refetch()}><RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} /></Button></>} actions={<Button variant="outline" className={listingButton} onClick={handleExportCSV} disabled={formsLoading || isFetching || !rows.length}><DownloadIcon className="size-4" />Export page</Button>} />
      {companiesError && <p role="alert" className="p-4 text-sm text-red-700">{String(companiesError)}</p>}
      <ListingTable columns={columns} rows={formsError ? [] : rows} rowKey={row => row.id} empty={formsError ? "Forms could not be loaded. Please try again." : "No forms match your search and filters."} loading={formsLoading || isFetching ? <AppLoader label="Loading forms…" /> : undefined} />
      <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={rows.length} size={perPage} onPage={setPage} onSize={value => { setPerPage(value); setPage(1); }} disabled={formsLoading || isFetching} />
    </div>
    </ListingPage>;
}