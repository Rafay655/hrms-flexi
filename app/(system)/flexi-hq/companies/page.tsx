"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Download, Eye, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppLoader } from "@/components/ui/app-loader";
import { Modal } from "@/components/shared/directory-ui";
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { useCompanies } from "@/hooks/useCompanies";
import type { Company } from "@/types/company";

export default function CompaniesPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [viewing, setViewing] = useState<Company | null>(null);
  useEffect(() => { const timer = setTimeout(() => { setDebounced(search); setPage(1); }, 350); return () => clearTimeout(timer); }, [search]);
  const { companies, meta, isLoading, isFetching, error } = useCompanies({ page, per_page: size, search: debounced });
  const busy = isLoading || isFetching;
  function exportPage() {
    const text = (value: unknown) => { let cell = String(value ?? ""); if (/^[=+@-]/.test(cell)) cell = "'" + cell; return '"' + cell.replaceAll('"', '""') + '"'; };
    const csv = [["Company", "Code", "Registration", "Industry", "City", "Status", "Divisions", "Departments", "Employees"], ...companies.map(row => [row.company_name, row.company_code, row.registration_number, row.industry, row.city?.name, row.status, row.divisions_count, row.departments_count, row.employees_count])].map(row => row.map(text).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `companies-page-${page}.csv`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const columns: ListingColumn<Company>[] = [
    { key: "sr", label: "SR", className: "w-16", render: (_, index) => (page - 1) * size + index + 1 },
    { key: "name", label: "Company", render: row => <div className="min-w-48"><p className="font-medium text-brand-900">{row.company_name}</p><p className="mt-1 text-xs text-gray-500">{[row.city?.name, row.country?.name].filter(Boolean).join(", ") || "—"}</p></div> },
    { key: "code", label: "Code / Registration", render: row => <div><p>{row.company_code}</p><p className="mt-1 text-xs text-gray-500">{row.registration_number || "—"}</p></div> },
    { key: "industry", label: "Industry", render: row => row.industry || "—" },
    { key: "status", label: "Status", render: row => <span className={`inline-block whitespace-nowrap border px-2 py-1 text-xs ${row.status === "active" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-gray-50 text-gray-600"}`}>{row.status === "active" ? "Active" : "Inactive"}</span> },
    ...([['divisions_count', 'Divisions'], ['departments_count', 'Departments'], ['employees_count', 'Employees']] as const).map(([key, label]) => ({ key, label, className: "text-right tabular-nums", render: (row: Company) => row[key]?.toLocaleString() ?? "—" })),
    { key: "actions", label: "Actions", className: "w-20 text-center", render: row => <ListingActions label={row.company_name} actions={[{ label: "View", icon: <Eye className="size-4" />, onSelect: () => setViewing(row) }, { label: "Edit", icon: <Pencil className="size-4" />, onSelect: () => router.push(`/flexi-hq/companies/${encodeURIComponent(row.id)}/edit`) }]} /> },
  ];
  return <ListingPage title="Companies" search={search} onSearch={setSearch} searchPlaceholder="Search name, code or registration…">
    <div className="border border-gray-200 bg-white"><ListingToolbar filters={<span className="text-[13px] text-gray-500">{meta ? `${meta.total.toLocaleString()} companies` : "Company directory"}</span>} actions={<><Button variant="outline" className={listingButton} disabled={busy || !companies.length || Boolean(error)} onClick={exportPage}><Download className="size-4" />Export page</Button><Button className={`${listingButton} bg-brand-800 text-white`} onClick={() => router.push('/flexi-hq/companies/new')}><Plus className="size-4" />Add company</Button></>} />
    {error && <div role="alert" className="border-b border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <ListingTable columns={columns} rows={error ? [] : companies} rowKey={row => row.id} empty={error ? "Company records could not be loaded." : "No companies match your search."} loading={busy ? <AppLoader label="Loading companies…" /> : undefined} />
    <ListingPagination page={meta?.current_page ?? page} pages={meta?.last_page ?? 1} total={meta?.total} count={error ? 0 : companies.length} size={size} onPage={setPage} onSize={value => { setSize(value); setPage(1); }} disabled={busy || Boolean(error)} />
    </div>
    {viewing && <Modal title={viewing.company_name} description="Company details" onClose={() => setViewing(null)} footer={<Button variant="outline" onClick={() => setViewing(null)}>Close</Button>}><dl className="grid gap-4 font-sidebar text-sm sm:grid-cols-2">{Object.entries({ Code: viewing.company_code, Registration: viewing.registration_number, Industry: viewing.industry, Status: viewing.status, Email: viewing.official_email, Phone: viewing.phone, City: viewing.city?.name, Country: viewing.country?.name, Divisions: viewing.divisions_count, Departments: viewing.departments_count, Employees: viewing.employees_count }).map(([label, value]) => <div key={label}><dt className="mb-1 text-xs text-gray-500">{label}</dt><dd className="break-words text-brand-900">{value ?? "—"}</dd></div>)}</dl></Modal>}
  </ListingPage>;
}
