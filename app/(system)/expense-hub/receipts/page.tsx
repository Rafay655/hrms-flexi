"use client";

/**
 * app/(system)/expense-hub/receipts/page.tsx — receipt store (over DMS) + upload.
 * Data: /expense-hub/receipts. Upload is multipart; duplicates are blocked server-side.
 */

import { showApiError } from "@/lib/error-toast";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RefreshCw, SlidersHorizontal, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { expenseHubService } from "@/services/expense-hub";
import { searchLetterEmployees, type LetterEmployeeOption } from "@/services/letterforge-employee-search";
import { useExpenseList } from "@/lib/use-expense-list";
import { ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton } from "@/components/shared/listing-ui";
import { AppLoader } from "@/components/ui/app-loader";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import { useModuleScope } from "@/hooks/use-module-visibility";

const statuses = [
  { value: "attached", label: "Attached" },
  { value: "flagged_duplicate", label: "Duplicate" },
  { value: "pending", label: "Pending" },
];
const tones = {
  attached: "bg-primary/10 text-primary",
  flagged_duplicate: "bg-destructive/10 text-destructive",
  pending: "bg-primary/50/30 text-primary",
};

export default function ReceiptsPage() {
  const { scope } = useModuleScope();
  return <ReceiptsListing key={scope} scope={scope} />;
}

function ReceiptsListing({ scope }: { scope: string }) {
  const qc = useQueryClient();
  const [perPage, setPerPage] = useState(20);
  const [recStatus, setRecStatus] = useState("");

  const {
    items: data,
    meta: pageMeta,
    isLoading,
    isFetching,
    isError,
    search: listSearch,
    setSearch: setListSearch,
    setPage,
    resetPage,
  } = useExpenseList(["expense-hub", "receipts", scope], expenseHubService.getReceipts, {
    perPage,
    filters: { status: recStatus || undefined },
  });

  const [open, setOpen] = useState(false);
  const [employee, setEmployee] = useState<LetterEmployeeOption | null>(null);
  const [search, setSearch] = useState("");
  const [meta, setMeta] = useState({ receipt_number: "", receipt_date: "", vendor: "", amount: "" });
  const [file, setFile] = useState<File | null>(null);

  const { data: results = [] } = useQuery({
    queryKey: ["expense-hub", "receipt-employee-search", scope, search],
    queryFn: ({ signal }) => searchLetterEmployees(search, 10, signal),
    enabled: open && search.trim().length >= 2 && !employee,
  });

  const upload = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      if (!file) throw new Error("Select a receipt file.");
      fd.append("file", file);
      if (employee) fd.append("employee_id", employee.uuid);
      if (meta.receipt_number) fd.append("receipt_number", meta.receipt_number);
      if (meta.receipt_date) fd.append("receipt_date", meta.receipt_date);
      if (meta.vendor) fd.append("vendor", meta.vendor);
      if (meta.amount) fd.append("amount", meta.amount);
      return expenseHubService.uploadReceipt(fd);
    },
    onSuccess: () => {
      toast.success("Receipt uploaded.");
      setOpen(false);
      setFile(null);
      setEmployee(null);
      setMeta({ receipt_number: "", receipt_date: "", vendor: "", amount: "" });
      qc.invalidateQueries({ queryKey: ["expense-hub", "receipts"] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      showApiError(e, { fallbackMessage: e.response?.data?.message ?? "Could not upload the receipt (possible duplicate)." }),
  });

  const page = pageMeta?.current_page ?? 1;
  const refresh = () => void qc.invalidateQueries({ queryKey: ["expense-hub", "receipts", scope] });

  function changeUploadOpen(value: boolean) {
    if (value) {
      setFile(null);
      setEmployee(null);
      setSearch("");
      setMeta({ receipt_number: "", receipt_date: "", vendor: "", amount: "" });
    }
    setOpen(value);
  }

  return (
    <ListingPage title="Receipts" search={listSearch} onSearch={setListSearch} searchPlaceholder="Search receipt number or vendor…">
      <p className="text-sm text-muted-foreground">Upload supporting documents and track their attachment status.</p>
      <section aria-label="Expense receipts" className="min-w-0 border border-border bg-background">
        <ListingToolbar filters={<>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={listingButton + " border-brand-500 bg-primary/50/30"}>
                <SlidersHorizontal className="size-3.5" /> Filter{recStatus ? " (1)" : ""}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
              <div className="space-y-2">
                <Label htmlFor="receipt-status-filter">Status</Label>
                <SearchableSelect id="receipt-status-filter" widthClass="w-full" allLabel="All statuses" value={recStatus}
                  options={statuses} onChange={value => { setRecStatus(value); resetPage(); }} />
              </div>
              <Button variant="outline" className={listingButton} onClick={() => { setRecStatus(""); resetPage(); }}>Clear filters</Button>
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh receipts"
            disabled={isFetching} onClick={refresh}><RefreshCw className="size-3.5" /></Button>
        </>} actions={<Button className={listingButton} onClick={() => changeUploadOpen(true)}>
          <Upload className="size-4" /> Upload receipt
        </Button>} />
        <ListingTable rows={isError ? [] : data} rowKey={row => row.uuid}
          loading={isLoading ? <AppLoader label="Loading receipts…" /> : undefined}
          empty={isError ? <div role="alert" className="space-y-3">
            <p className="text-destructive">Could not load receipts.</p>
            <Button variant="outline" className={listingButton} disabled={isFetching} onClick={refresh}>Retry</Button>
          </div> : listSearch.trim() || recStatus ? "No receipts match your search or filters." : "No receipts uploaded yet."}
          columns={[
            { key: "serial", label: "Sr.", className: "w-14", render: (_, index) => (pageMeta?.from ?? ((page - 1) * perPage + 1)) + index },
            { key: "file", label: "File", render: row => <span className="block max-w-64 truncate font-medium" title={row.original_filename ?? undefined}>{row.original_filename ?? "—"}</span> },
            { key: "reference", label: "Receipt number", render: row => <span className="text-primary">{row.receipt_number ?? "—"}</span> },
            { key: "date", label: "Date", className: "whitespace-nowrap", render: row => row.receipt_date ?? "—" },
            { key: "vendor", label: "Vendor", render: row => row.vendor ?? "—" },
            { key: "amount", label: "Amount", className: "whitespace-nowrap text-right tabular-nums", render: row => row.amount ?? "—" },
            { key: "status", label: "Status", render: row => {
              const status = row.is_duplicate ? "flagged_duplicate" : row.status;
              const label = statuses.find(option => option.value === status)?.label ?? status;
              return <span title={label} className={`inline-block max-w-32 truncate whitespace-nowrap px-2 py-0.5 align-middle text-xs font-medium ${tones[status] ?? "bg-muted text-muted-foreground"}`}>{label}</span>;
            } },
          ]}
        />
        {!isLoading && !isError && pageMeta && <ListingPagination page={page} pages={Math.max(page, pageMeta.last_page ?? 1)}
          total={pageMeta.total} count={data.length} size={perPage} onPage={setPage}
          onSize={size => { setPerPage(size); resetPage(); }} disabled={isFetching} />}
      </section>

      <Dialog open={open} onOpenChange={value => { if (!upload.isPending) changeUploadOpen(value); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-xl [&_input]:rounded-none [&_button]:rounded-none">
          <DialogHeader><DialogTitle>Upload receipt</DialogTitle><DialogDescription>Attach a receipt file and add any available details.</DialogDescription></DialogHeader>
          <fieldset className="grid gap-4 py-2" disabled={upload.isPending}>
            <div className="grid gap-1">
              <Label htmlFor="rcpt-emp">Employee (optional — defaults to you)</Label>
              {employee ? (
                <div className="flex items-center justify-between rounded-none border border-brand-200 bg-primary/5 px-3 py-2 text-sm">
                  <span>{employee.name}</span>
                  <button onClick={() => setEmployee(null)} className="cursor-pointer text-xs font-medium text-brand-700 hover:underline">Change</button>
                </div>
              ) : (
                <div className="relative">
                  <Input id="rcpt-emp" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employee…" />
                  {results.length > 0 && (
                    <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-none border border-border bg-background shadow-lg">
                      {results.map((r) => (
                        <li key={r.uuid}>
                          <button onClick={() => { setEmployee(r); setSearch(""); }} className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-sm hover:bg-primary/5">
                            <span>{r.name}</span><span className="text-xs text-gray-500">{r.employee_code}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <div className="grid gap-1">
              <Label htmlFor="rcpt-file">File (jpg, png, pdf)</Label>
              <Input id="rcpt-file" type="file" accept=".jpg,.jpeg,.png,.pdf,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1"><Label htmlFor="rcpt-num">Receipt #</Label><Input id="rcpt-num" value={meta.receipt_number} onChange={(e) => setMeta({ ...meta, receipt_number: e.target.value })} /></div>
              <div className="grid gap-1"><Label htmlFor="rcpt-date">Date</Label><Input id="rcpt-date" type="date" value={meta.receipt_date} onChange={(e) => setMeta({ ...meta, receipt_date: e.target.value })} /></div>
              <div className="grid gap-1"><Label htmlFor="rcpt-vendor">Vendor</Label><Input id="rcpt-vendor" value={meta.vendor} onChange={(e) => setMeta({ ...meta, vendor: e.target.value })} /></div>
              <div className="grid gap-1"><Label htmlFor="rcpt-amt">Amount</Label><Input id="rcpt-amt" type="number" value={meta.amount} onChange={(e) => setMeta({ ...meta, amount: e.target.value })} /></div>
            </div>
          </fieldset>
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => changeUploadOpen(false)} disabled={upload.isPending}>Cancel</Button>
            <Button onClick={() => upload.mutate()} disabled={upload.isPending || !file} className={listingButton}>{upload.isPending ? "Uploading…" : "Upload receipt"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListingPage>
  );
}
