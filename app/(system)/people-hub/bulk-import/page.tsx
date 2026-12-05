"use client";

import React, { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  History,
  SlidersHorizontal,
  ChevronDown,
  Eye,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {ListingTable,ListingToolbar,ListingPagination,ListingActions,listingButton,type ListingColumn} from '@/components/shared/listing-ui';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import {Label} from '@/components/ui/label';
import { Progress } from "@/components/ui/progress";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_PER_PAGE = 20;

const ENTITIES = [
  "Bata Pakistan Ltd",
  "Bata Retail Ltd",
  "Bata Services Pvt Ltd",
  "Nexus Ventures",
  "Systems Limited",
];

const IMPORT_MODES = [
  "Create Only",
  "Update Existing",
  "Create + Update",
] as const;

const HISTORY_STATUSES = [
  "Completed",
  "Processing",
  "Failed",
  "Validated",
] as const;

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type ImportMode = (typeof IMPORT_MODES)[number];
type ImportStatus = (typeof HISTORY_STATUSES)[number];

type ImportHistoryRow = {
  id: number;
  job_id: string;
  file_name: string;
  imported_by: string;
  imported_at: string;
  entity: string;
  mode: ImportMode;
  status: ImportStatus;
  total_records: number;
  success_count: number;
  failed_count: number;
};

type PreviewRow = {
  employee: string;
  employee_code: string;
  designation: string;
  department: string;
  email: string;
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function useDebounced<T>(value: T, delay = 400) {
  const [d, setD] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setD(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return d;
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getStatusClass(status: ImportStatus) {
  switch (status) {
    case "Completed":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "Processing":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "Failed":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    case "Validated":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

/* -------------------------------------------------------------------------- */
/*  Mock data                                                                  */
/* -------------------------------------------------------------------------- */

function makeDummyHistory(count = 16): ImportHistoryRow[] {
  const rnd = (min: number, max: number) =>
    Math.floor(Math.random() * (max - min + 1)) + min;

  const pick = <T,>(arr: readonly T[]) => arr[rnd(0, arr.length - 1)];

  return Array.from({ length: count }, (_, i) => {
    const total = rnd(40, 520);
    const status = pick(HISTORY_STATUSES);
    const failed =
      status === "Failed" ? rnd(8, 40) : status === "Completed" ? rnd(0, 6) : rnd(0, 4);
    const success =
      status === "Validated" ? 0 : Math.max(total - failed, 0);

    return {
      id: i + 1,
      job_id: `IMP-${String(1200 + i)}`,
      file_name: `employees_batch_${String(i + 1).padStart(2, "0")}.xlsx`,
      imported_by: ["Rafay Ahmed", "Bilal Khan", "HR Officer", "Admin User"][rnd(0, 3)],
      imported_at: new Date(
        2026,
        1,
        rnd(1, 28),
        rnd(9, 19),
        rnd(0, 59)
      ).toISOString(),
      entity: pick(ENTITIES),
      mode: pick(IMPORT_MODES),
      status,
      total_records: total,
      success_count: success,
      failed_count: failed,
    };
  }).sort((a, b) => +new Date(b.imported_at) - +new Date(a.imported_at));
}

const PREVIEW_ROWS: PreviewRow[] = [
  {
    employee: "Muqadas Mazhar",
    employee_code: "EMP-1043",
    designation: "Team Lead",
    department: "Product",
    email: "sarah.chen@company.com",
  },
  {
    employee: "Aisha Khan",
    employee_code: "EMP-1044",
    designation: "HR Officer",
    department: "HR",
    email: "aisha.khan@company.com",
  },
  {
    employee: "Bilal Ahmed",
    employee_code: "EMP-1045",
    designation: "Finance Executive",
    department: "Finance",
    email: "bilal.ahmed@company.com",
  },
  {
    employee: "Hira Malik",
    employee_code: "EMP-1046",
    designation: "Software Engineer",
    department: "Engineering",
    email: "hira.malik@company.com",
  },
];

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

const EmployeeBulkImportPage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [entity, setEntity] = useState<string>(ENTITIES[0]);
  const [importMode, setImportMode] = useState<ImportMode>("Create + Update");
  const [validateOnly, setValidateOnly] = useState(false);
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);

  const [history, setHistory] = useState<ImportHistoryRow[]>(() => makeDummyHistory(16));
  const [search, setSearch] = useState("");
  const q = useDebounced(search, 400);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);

  const [tab, setTab] = useState("history");
  const [historyStatus,setHistoryStatus] = useState("all");
  const [historyEntity,setHistoryEntity] = useState("all");
  const [viewingJob, setViewingJob] = useState<ImportHistoryRow | null>(null);

  const filteredHistory = useMemo(() => {
    const needle=q.trim().toLowerCase();
    return history.filter(item => (historyStatus === "all" || item.status === historyStatus) && (historyEntity === "all" || item.entity === historyEntity) && `${item.job_id} ${item.file_name} ${item.imported_by} ${item.entity} ${item.mode} ${item.status}`.toLowerCase().includes(needle));
  },[history,q,historyStatus,historyEntity]);

  const totalEntries = filteredHistory.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / perPage));
  const currentPage = Math.min(page, totalPages);
  const paginatedHistory = useMemo(() => {
    const start = (currentPage - 1) * perPage;
    return filteredHistory.slice(start, start + perPage);
  }, [filteredHistory, currentPage, perPage]);

  const selectedFileEstimatedRows = selectedFile
    ? Math.max(20, Math.min(500, Math.floor(selectedFile.size / 180)))
    : 148;

  const selectedFileEstimatedErrors = selectedFile
    ? Math.max(0, Math.floor(selectedFileEstimatedRows * 0.04))
    : 6;

  const selectedFileEstimatedValid = Math.max(
    0,
    selectedFileEstimatedRows - selectedFileEstimatedErrors
  );

  const handleChooseFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextFile = e.target.files?.[0];
    if (!nextFile) return;

    setSelectedFile(nextFile);
    toast.success("File selected", {
      description: `${nextFile.name} is ready for validation/import.`,
    });
  };

  const handleDownloadTemplate = () => {
    const template = [
      [
        "first_name",
        "last_name",
        "official_email",
        "mobile_personal",
        "designation",
        "department",
        "join_date",
        "employment_type",
        "status",
      ],
      [
        "Sarah",
        "Chen",
        "sarah.chen@company.com",
        "+9231110000137",
        "Team Lead",
        "Product",
        "2024-02-02",
        "Contract",
        "Active",
      ],
    ]
      .map((row) => row.join(","))
      .join("\n");

    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([template], { type: "text/csv;charset=utf-8;" }));
    a.download = "employee_bulk_import_template.csv";
    a.click();

    toast.success("Template downloaded", {
      description: "Employee import template has been downloaded.",
    });
  };

  const handleDownloadErrors = (row: ImportHistoryRow) => {
    const csv = [
      ["row", "field", "message"],
      ["12", "official_email", "Email already exists"],
      ["18", "employee_code", "Duplicate employee code"],
      ["21", "join_date", "Invalid date format"],
    ]
      .map((r) => r.join(","))
      .join("\n");

    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    a.download = `${row.job_id.toLowerCase()}_errors.csv`;
    a.click();

    toast.success("Error file downloaded", {
      description: `Downloaded errors for ${row.job_id}.`,
    });
  };

  const handleReRun = (row: ImportHistoryRow) => {
    const rerun: ImportHistoryRow = {
      ...row,
      id: Date.now(),
      job_id: `IMP-${Date.now().toString().slice(-5)}`,
      imported_at: new Date().toISOString(),
      status: "Processing",
      success_count: 0,
      failed_count: 0,
    };

    setHistory((prev) => [rerun, ...prev]);

    toast.success("Re-run started", {
      description: `${row.file_name} has been queued again.`,
    });

    window.setTimeout(() => {
      setHistory((prev) =>
        prev.map((item) =>
          item.id === rerun.id
            ? {
                ...item,
                status: "Completed",
                success_count: Math.max(rerun.total_records - 2, 0),
                failed_count: 2,
              }
            : item
        )
      );
    }, 1600);
  };

  const columns:ListingColumn<ImportHistoryRow>[] = [
    {key:"sr",label:"SR",className:"w-16",render:(_,index)=>(currentPage-1)*perPage+index+1},
    {key:"job",label:"Job",render:row=><div className="min-w-40"><p className="font-medium text-brand-900">{row.job_id}</p><p className="mt-1 text-xs text-gray-500">{formatDateTime(row.imported_at)}</p></div>},
    {key:"file",label:"File",render:row=><div className="min-w-48"><p title={row.file_name} className="max-w-64 truncate font-medium text-brand-900">{row.file_name}</p><p className="mt-1 text-xs text-gray-500">{row.mode}</p></div>},
    {key:"entity",label:"Entity",render:row=><span className="block max-w-48 truncate" title={row.entity}>{row.entity}</span>},
    {key:"user",label:"Imported by",render:row=>row.imported_by},
    {key:"status",label:"Status",render:row=><span className={`inline-block whitespace-nowrap border px-2 py-1 text-xs ${getStatusClass(row.status)}`}>{row.status}</span>},
    {key:"records",label:"Records",className:"text-right tabular-nums",render:row=>row.total_records.toLocaleString()},
    {key:"result",label:"Result",render:row=><div className="whitespace-nowrap text-xs"><p className="text-emerald-700">{row.success_count.toLocaleString()} successful</p><p className="mt-1 text-red-600">{row.failed_count.toLocaleString()} failed</p></div>},
    {key:"actions",label:"Actions",className:"w-20 text-center",render:row=><ListingActions label={row.job_id} actions={[{label:"View details",icon:<Eye className="size-4"/>,onSelect:()=>setViewingJob(row)},{label:"Re-run import",icon:<RefreshCw className="size-4"/>,onSelect:()=>handleReRun(row)},...(row.failed_count>0?[{label:"Download errors",icon:<Download className="size-4"/>,onSelect:()=>handleDownloadErrors(row)}]:[])]}/>},
  ];
  return <div className="space-y-4 bg-white py-2 font-sidebar [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_[role=combobox]]:rounded-none"><div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight text-brand-900">Bulk Import</h1>{tab==="import"&&<p className="mt-1 text-[13px] text-gray-500">Upload a spreadsheet and configure your employee import.</p>}</div>{tab==="history"?<div className="w-full sm:w-72"><Input aria-label="Search import history" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} placeholder="Search jobs, files or users…" className="h-8 rounded-none text-[13px] shadow-none"/></div>:<Button variant="outline" className={listingButton} onClick={handleDownloadTemplate}><Download className="size-4"/>Download template</Button>}</header>
        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="h-auto gap-1 rounded-none bg-gray-100/70 p-1">
            <TabsTrigger
              value="import"
              className="rounded-none px-3 py-1.5 text-[13px] data-[state=active]:bg-white data-[state=active]:text-brand-900 data-[state=active]:shadow-sm"
            >
              <UploadCloud className="mr-2 h-4 w-4" />
              Bulk Import
            </TabsTrigger>
            <TabsTrigger
              value="history"
              className="rounded-none px-3 py-1.5 text-[13px] data-[state=active]:bg-white data-[state=active]:text-brand-900 data-[state=active]:shadow-sm"
            >
              <History className="mr-2 h-4 w-4" />
              Import History
            </TabsTrigger>
          </TabsList>

          
          
          
          <TabsContent value="import" className="space-y-6">
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,.7fr)]">
              
              <div className="space-y-6">
                <Card className="gap-0 overflow-hidden rounded-none border border-gray-200 py-0 shadow-none">
                  <CardHeader className="border-b border-gray-200">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800">
                        <FileSpreadsheet className="h-5 w-5 text-white" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-semibold text-brand-900">
                          Upload Employee File
                        </CardTitle>
                        <CardDescription className="text-brand-700">
                          Supports CSV and Excel formats for employee master upload.
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      className="hidden"
                      onChange={handleFileChange}
                    />

                    <div
                      onClick={handleChooseFile}
                      className="group cursor-pointer rounded-2xl border-2 border-dashed border-brand-300 bg-brand-100/40 p-10 text-center transition-all hover:border-brand-800 hover:bg-brand-100"
                    >
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm">
                        <UploadCloud className="h-8 w-8 text-brand-800" />
                      </div>

                      <h3 className="mt-5 text-lg font-semibold text-brand-900">
                        Drop your file here or click to browse
                      </h3>
                      <p className="mt-1 text-sm text-brand-700">
                        Recommended format: template-based CSV or Excel file
                      </p>

                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <Badge className="border-gray-200 bg-white text-brand-800 hover:bg-white">
                          CSV
                        </Badge>
                        <Badge className="border-gray-200 bg-white text-brand-800 hover:bg-white">
                          XLSX
                        </Badge>
                        <Badge className="border-gray-200 bg-white text-brand-800 hover:bg-white">
                          Max 10 MB
                        </Badge>
                      </div>
                    </div>

                    {selectedFile && (
                      <div className="mt-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800">
                              <FileSpreadsheet className="h-5 w-5 text-white" />
                            </div>
                            <div>
                              <p className="font-semibold text-brand-900">{selectedFile.name}</p>
                              <p className="text-xs text-brand-700">
                                {formatBytes(selectedFile.size)} • Ready for validation/import
                              </p>
                            </div>
                          </div>

                          <Badge className="w-fit bg-brand-700 text-white border-transparent hover:bg-brand-700">
                            File Selected
                          </Badge>
                        </div>

                        <div className="mt-5 grid gap-4 md:grid-cols-3">
                          <div className="rounded-xl bg-brand-100 p-4">
                            <p className="text-xs text-brand-700">Estimated Rows</p>
                            <p className="mt-1 text-2xl font-bold text-brand-900">
                              {selectedFileEstimatedRows}
                            </p>
                          </div>
                          <div className="rounded-xl bg-brand-100 p-4">
                            <p className="text-xs text-brand-700">Likely Valid</p>
                            <p className="mt-1 text-2xl font-bold text-brand-900">
                              {selectedFileEstimatedValid}
                            </p>
                          </div>
                          <div className="rounded-xl bg-brand-100 p-4">
                            <p className="text-xs text-brand-700">Possible Issues</p>
                            <p className="mt-1 text-2xl font-bold text-brand-900">
                              {selectedFileEstimatedErrors}
                            </p>
                          </div>
                        </div>

                        <div className="mt-5 space-y-3">
                          <div>
                            <div className="mb-2 flex items-center justify-between text-sm">
                              <span className="text-brand-700">Valid rows confidence</span>
                              <span className="font-semibold text-brand-900">
                                {Math.round(
                                  (selectedFileEstimatedValid / selectedFileEstimatedRows) * 100
                                )}
                                %
                              </span>
                            </div>
                            <Progress
                              value={
                                (selectedFileEstimatedValid / selectedFileEstimatedRows) * 100
                              }
                              className="h-2"
                            />
                          </div>

                          <div>
                            <div className="mb-2 flex items-center justify-between text-sm">
                              <span className="text-brand-700">Import readiness</span>
                              <span className="font-semibold text-brand-900">
                                {selectedFileEstimatedErrors === 0 ? "Excellent" : "Needs review"}
                              </span>
                            </div>
                            <Progress
                              value={selectedFileEstimatedErrors === 0 ? 100 : 82}
                              className="h-2"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="gap-0 rounded-none border border-gray-200 py-0 shadow-none">
                  <CardHeader className="border-b border-gray-200">
                    <CardTitle className="text-lg font-semibold text-brand-900">
                      Preview Sample Rows
                    </CardTitle>
                    <CardDescription className="text-brand-700">
                      A quick look at what the import file should resemble.
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="border-b border-gray-200 bg-brand-100/60">
                          <tr>
                            {["Employee", "Code", "Designation", "Department", "Email"].map((head) => (
                              <th
                                key={head}
                                className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-brand-800"
                              >
                                {head}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-300/40 bg-white">
                          {PREVIEW_ROWS.map((row) => (
                            <tr key={`${row.employee}-${row.employee_code}`} className="hover:bg-brand-100/40">
                              <td className="px-5 py-3 text-sm font-medium text-brand-900">
                                {row.employee}
                              </td>
                              <td className="px-5 py-3 text-sm text-brand-900">
                                {row.employee_code}
                              </td>
                              <td className="px-5 py-3 text-sm text-brand-900">
                                {row.designation}
                              </td>
                              <td className="px-5 py-3 text-sm text-brand-900">
                                {row.department}
                              </td>
                              <td className="px-5 py-3 text-sm text-brand-900">
                                {row.email}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </div>

              
              <div className="space-y-6">
                <Card className="gap-0 rounded-none border border-gray-200 py-0 shadow-none">
                  <CardHeader className="border-b border-gray-200">
                    <CardTitle className="text-lg font-semibold text-brand-900">
                      Import Settings
                    </CardTitle>
                    <CardDescription className="text-brand-700">
                      Configure how this employee batch should be processed.
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 p-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-brand-800">Entity</label>
                      <Select value={entity} onValueChange={setEntity}>
                        <SelectTrigger className="border-gray-200 text-brand-800">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ENTITIES.map((item) => (
                            <SelectItem key={item} value={item}>
                              {item}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-brand-800">Import Mode</label>
                      <Select value={importMode} onValueChange={(v) => setImportMode(v as ImportMode)}>
                        <SelectTrigger className="border-gray-200 text-brand-800">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {IMPORT_MODES.map((item) => (
                            <SelectItem key={item} value={item}>
                              {item}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-3">
                      <label className="text-sm font-medium text-brand-800">Processing Options</label>

                      <button
                        type="button"
                        onClick={() => setValidateOnly((prev) => !prev)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                          validateOnly
                            ? "border-brand-800 bg-brand-100"
                            : "border-gray-200 bg-white hover:bg-brand-100/40"
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-brand-900">Validate Only</p>
                          <p className="text-xs text-brand-700">
                            Check issues but do not import records.
                          </p>
                        </div>
                        <Badge
                          className={
                            validateOnly
                              ? "bg-brand-800 text-white border-transparent"
                              : "bg-white text-brand-800 border-gray-200"
                          }
                        >
                          {validateOnly ? "Enabled" : "Disabled"}
                        </Badge>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSendWelcomeEmail((prev) => !prev)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                          sendWelcomeEmail
                            ? "border-brand-800 bg-brand-100"
                            : "border-gray-200 bg-white hover:bg-brand-100/40"
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-brand-900">Send Welcome Emails</p>
                          <p className="text-xs text-brand-700">
                            Notify newly created employees after successful import.
                          </p>
                        </div>
                        <Badge
                          className={
                            sendWelcomeEmail
                              ? "bg-brand-800 text-white border-transparent"
                              : "bg-white text-brand-800 border-gray-200"
                          }
                        >
                          {sendWelcomeEmail ? "Enabled" : "Disabled"}
                        </Badge>
                      </button>
                    </div>

                    <div className="rounded-2xl bg-brand-100/60 p-4">
                      <p className="text-sm font-semibold text-brand-900">Supported field examples</p>
                      <ul className="mt-3 space-y-2 text-xs text-brand-700">
                        <li>• First Name, Last Name, Official Email</li>
                        <li>• Mobile, Designation, Department, Join Date</li>
                        <li>• Employment Type, Status, Work Location</li>
                        <li>• Employee Code can be optional if system auto-generates it</li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>

                
              </div>
            </div>
          </TabsContent>

          
          
          
          <TabsContent value="history" className="space-y-4"><div className="border border-gray-200 bg-white"><ListingToolbar filters={<Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter{(historyStatus!=="all"||historyEntity!=="all")&&<span className="bg-brand-100 px-1.5 text-xs">{Number(historyStatus!=="all")+Number(historyEntity!=="all")}</span>}<ChevronDown className="size-3"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar shadow-sm"><h2 className="text-[13px] font-semibold">Filter import history</h2><div className="space-y-1.5"><Label className="block text-xs">Status</Label><SearchableSelect aria-label="Import history status" widthClass="w-full" value={historyStatus} allowAll={false} onChange={value=>{setHistoryStatus(value);setPage(1);}} options={[{value:"all",label:"All statuses"},...HISTORY_STATUSES.map(value=>({value,label:value}))]}/></div><div className="space-y-1.5"><Label className="block text-xs">Entity</Label><SearchableSelect aria-label="Import history entity" widthClass="w-full" value={historyEntity} allowAll={false} onChange={value=>{setHistoryEntity(value);setPage(1);}} options={[{value:"all",label:"All entities"},...ENTITIES.map(value=>({value,label:value}))]}/></div><Button variant="outline" className={listingButton} onClick={()=>{setHistoryStatus("all");setHistoryEntity("all");setPage(1);}}>Clear filters</Button></PopoverContent></Popover>} actions={<><Button variant="outline" className={listingButton} onClick={handleDownloadTemplate}><Download className="size-4"/>Download template</Button><Button className={`${listingButton} bg-brand-800 text-white`} onClick={()=>setTab("import")}><UploadCloud className="size-4"/>New import</Button></>}/>
          <ListingTable columns={columns} rows={paginatedHistory} rowKey={row=>String(row.id)} empty="No import jobs match your search and filters."/>
          <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={paginatedHistory.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}}/>
          </div></TabsContent>
        </Tabs>

        
        
        
        <Dialog open={!!viewingJob} onOpenChange={()=>setViewingJob(null)}><DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-none border-gray-200 bg-white p-0 font-sidebar sm:max-w-[560px] data-[state=open]:animate-none data-[state=closed]:animate-none"><DialogHeader className="border-b border-gray-200 px-5 py-4 text-left"><DialogTitle className="text-base font-semibold text-brand-900">Import job details</DialogTitle><DialogDescription className="text-xs text-gray-500">{viewingJob?.job_id}</DialogDescription></DialogHeader>{viewingJob&&<div className="min-h-0 space-y-5 overflow-y-auto p-5"><dl className="grid gap-5 text-sm sm:grid-cols-2">{Object.entries({File:viewingJob.file_name,Status:viewingJob.status,"Imported by":viewingJob.imported_by,"Imported at":formatDateTime(viewingJob.imported_at),Entity:viewingJob.entity,Mode:viewingJob.mode}).map(([label,value])=><div key={label}><dt className="mb-1 text-xs text-gray-500">{label}</dt><dd className="break-words leading-6 text-brand-900">{value}</dd></div>)}</dl><div className="grid grid-cols-3 divide-x divide-gray-200 border border-gray-200">{[{label:"Total",value:viewingJob.total_records},{label:"Successful",value:viewingJob.success_count},{label:"Failed",value:viewingJob.failed_count}].map(item=><div key={item.label} className="p-3"><p className="text-xs text-gray-500">{item.label}</p><p className="mt-1 text-lg font-semibold text-brand-900">{item.value.toLocaleString()}</p></div>)}</div></div>}<div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50/60 px-5 py-3">{viewingJob&&viewingJob.failed_count>0&&<Button variant="outline" className={listingButton} onClick={()=>handleDownloadErrors(viewingJob)}>Download errors</Button>}{viewingJob&&<Button className={`${listingButton} bg-brand-800 text-white`} onClick={()=>{handleReRun(viewingJob);setViewingJob(null);}}>Re-run import</Button>}<Button variant="outline" className={listingButton} onClick={()=>setViewingJob(null)}>Close</Button></div></DialogContent></Dialog>
      </div>
    </div>
  ;
};

export default EmployeeBulkImportPage;