"use client";

import React, { useMemo, useState } from "react";
import { DownloadIcon, Eye, Pencil, PlusIcon, Trash2, Loader2, SlidersHorizontal, ChevronDown, RefreshCw } from "lucide-react";
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import { AppLoader } from "@/components/ui/app-loader";
import { parseApiError } from "@/lib/api-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import {
  useCreateValidationRule,
  useDeleteValidationRule,
  useUpdateValidationRule,
  useValidationRules,
} from "@/hooks/useValidationRules";
import type {
  ValidationRule,
  ValidationRuleCategory,
  ValidationRuleFormData,
  ValidationRuleParamType,
} from "@/types/validation-rule";

const DEFAULT_PER_PAGE = 10;

const CATEGORIES: ValidationRuleCategory[] = [
  "format",
  "string",
  "length",
  "numeric",
  "date",
  "file",
  "custom",
];

const PARAM_TYPES: ValidationRuleParamType[] = ["integer", "float", "string"];

const FIELD_TYPES = [
  "text",
  "email",
  "phone",
  "number",
  "select",
  "checkbox",
  "file",
  "date",
  "textarea",
];

const emptyFormData: ValidationRuleFormData = {
  key: "",
  label: "",
  description: "",
  applies_to: [],
  has_param: false,
  param_label: "",
  param_type: "",
  laravel_rule: "",
  category: "format",
  is_active: true,
};

function useDebounced<T>(value: T, delay = 400) {
  const [debouncedValue, setDebouncedValue] = React.useState(value);

  React.useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timeout);
  }, [value, delay]);

  return debouncedValue;
}

const toFormData = (rule: ValidationRule): ValidationRuleFormData => ({
  key: rule.key,
  label: rule.label,
  description: rule.description ?? "",
  applies_to: rule.applies_to ?? [],
  has_param: rule.has_param,
  param_label: rule.param_label ?? "",
  param_type: rule.param_type ?? "",
  laravel_rule: rule.laravel_rule,
  category: rule.category,
  is_active: rule.is_active,
});

export default function ValidationRulesListing() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 400);
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");

  const {
    data: rulesResponse,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useValidationRules({
    page,
    per_page: perPage,
    search: debouncedSearch,
  });

  const createMutation = useCreateValidationRule();
  const updateMutation = useUpdateValidationRule();
  const deleteMutation = useDeleteValidationRule();

  const rules = useMemo(() => rulesResponse?.data ?? [], [rulesResponse]);
  const meta = rulesResponse?.meta;

  const totalEntries = meta?.total ?? 0;
  const totalPages = Math.max(1, meta?.last_page ?? 1);
  const currentPage = meta?.current_page ?? page;

  const showingFrom =
    totalEntries > 0 ? meta?.from ?? (currentPage - 1) * perPage + 1 : 0;

  const rows: (ValidationRule & { sr: number })[] = useMemo(() => {
    return rules.map((rule, index) => ({
      sr: showingFrom + index,
      ...rule,
    }));
  }, [rules, showingFrom]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "edit" | "create">(
    "create"
  );
  const [selectedRule, setSelectedRule] = useState<ValidationRule | null>(null);
  const [formData, setFormData] =
    useState<ValidationRuleFormData>(emptyFormData);

  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isViewMode = modalMode === "view";
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const isDeleting = deleteMutation.isPending;

  const openCreate = () => {
    setSelectedRule(null);
    setFormData(emptyFormData);
    setModalMode("create");
    setIsModalOpen(true);
  };

  const openView = (rule: ValidationRule) => {
    setSelectedRule(rule);
    setFormData(toFormData(rule));
    setModalMode("view");
    setIsModalOpen(true);
  };

  const openEdit = (rule: ValidationRule) => {
    setSelectedRule(rule);
    setFormData(toFormData(rule));
    setModalMode("edit");
    setIsModalOpen(true);
  };

  const handleFieldTypeToggle = (type: string, checked: boolean) => {
    setFormData((previous) => ({
      ...previous,
      applies_to: checked
        ? [...previous.applies_to, type]
        : previous.applies_to.filter((item) => item !== type),
    }));
  };

  const validateForm = () => {
    if (!formData.key.trim()) return "Key is required.";
    if (!/^[a-z0-9_]+$/.test(formData.key.trim())) {
      return "Key must be lowercase letters, numbers, and underscores only.";
    }

    if (!formData.label.trim()) return "Label is required.";
    if (!formData.applies_to.length) return "Please select at least one field type.";
    if (!formData.laravel_rule.trim()) return "Laravel rule is required.";
    if (!formData.category) return "Category is required.";

    if (formData.has_param) {
      if (!formData.param_label.trim()) {
        return "Param label is required when has_param is true.";
      }

      if (!formData.param_type) {
        return "Param type is required when has_param is true.";
      }

      if (!formData.laravel_rule.includes("{value}")) {
        return "Laravel rule should include {value} when this rule has a parameter.";
      }
    }

    return null;
  };

  const handleSave = async () => {
    const errorMessage = validateForm();

    if (errorMessage) {
      alert(errorMessage);
      return;
    }

    if (modalMode === "create") {
      await createMutation.mutateAsync(formData);
      setIsModalOpen(false);
      return;
    }

    if (modalMode === "edit" && selectedRule) {
      await updateMutation.mutateAsync({
        id: selectedRule.id,
        payload: formData,
      });

      setIsModalOpen(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;

    await deleteMutation.mutateAsync(deleteId);
    setDeleteId(null);
  };

  const handleExportCSV = () => {
    const headers = [
      "Sr",
      "Key",
      "Label",
      "Description",
      "Applies To",
      "Param",
      "Laravel Rule",
      "Category",
      "Active",
    ];

    const csvRows = rows.map((rule) => [
      rule.sr,
      rule.key,
      rule.label,
      rule.description ?? "",
      rule.applies_to?.join("; ") ?? "",
      rule.has_param
        ? `Yes (${rule.param_label ?? ""} : ${rule.param_type ?? ""})`
        : "No",
      rule.laravel_rule,
      rule.category,
      rule.is_active ? "Yes" : "No",
    ]);

    const csv = [headers, ...csvRows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replaceAll('"', '""')}"`)
          .join(",")
      )
      .join("\n");

    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    anchor.download = "validation-rules.csv";
    anchor.click();
  };

  const getErrorMessage = () => parseApiError(error).message;

  const visibleRows = rows.filter(row => (category === "all" || row.category === category) && (status === "all" || row.is_active === (status === "active")));
  const columns: ListingColumn<(typeof rows)[0]>[] = [
    { key: "sr", label: "SR", className: "w-16", render: row => row.sr },
    { key: "name", label: "Rule", render: row => <div className="min-w-48"><p className="font-medium text-brand-900">{row.label}</p><p title={row.description ?? ""} className="mt-1 max-w-64 truncate text-xs text-gray-500">{row.description || "—"}</p></div> },
    { key: "key", label: "Key", render: row => row.key },
    { key: "category", label: "Category", render: row => row.category },
    { key: "types", label: "Applies to", render: row => <span className="block max-w-64 truncate" title={row.applies_to.join(", ")}>{row.applies_to.join(", ") || "—"}</span> },
    { key: "parameter", label: "Parameter", render: row => row.has_param ? row.param_label || row.param_type || "Required" : "None" },
    { key: "status", label: "Status", render: row => <span className={`whitespace-nowrap border px-2 py-1 text-xs ${row.is_active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-gray-50 text-gray-600"}`}>{row.is_active ? "Active" : "Inactive"}</span> },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: row => <ListingActions label={row.label} actions={[{ label: "View", icon: <Eye className="size-4" />, onSelect: () => openView(row) }, { label: "Edit", icon: <Pencil className="size-4" />, onSelect: () => openEdit(row) }, { label: "Delete", icon: <Trash2 className="size-4" />, onSelect: () => setDeleteId(row.id) }]} /> },
  ];
  return <ListingPage title="Validation Catalog" search={search} onSearch={value => { setSearch(value); setPage(1); }} searchPlaceholder="Search validation rules…">
    <div className="border border-gray-200 bg-white"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5" />Filter<ChevronDown className="size-3" /></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter rules</h2><p className="text-xs text-gray-500">Filters apply to the current page.</p><div className="space-y-1.5"><Label className="text-xs">Category</Label><SearchableSelect value={category} onChange={setCategory} allowAll={false} options={[{ value: "all", label: "All categories" }, ...CATEGORIES.map(value => ({ value, label: value }))]} /></div><div className="space-y-1.5"><Label className="text-xs">Status</Label><SearchableSelect value={status} onChange={setStatus} allowAll={false} options={[{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} /></div><Button variant="outline" className={listingButton} onClick={() => { setCategory("all"); setStatus("all"); }}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh rules" variant="ghost" size="icon" className="size-8 rounded-none" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} /></Button></>} actions={<><Button variant="outline" className={listingButton} disabled={!rows.length || isFetching} onClick={handleExportCSV}><DownloadIcon className="size-4" />Export page</Button><Button className={`${listingButton} bg-brand-800 text-white`} onClick={openCreate}><PlusIcon className="size-4" />Add rule</Button></>} />
      {isError && <p role="alert" className="p-4 text-sm text-red-700">{getErrorMessage()}</p>}
      <ListingTable columns={columns} rows={isError ? [] : visibleRows} rowKey={row => String(row.id)} empty={isError ? "Validation rules could not be loaded." : "No rules match your search and filters."} loading={isLoading || isFetching ? <AppLoader label="Loading validation rules…" /> : undefined} />
      <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={rows.length} size={perPage} onPage={setPage} onSize={value => { setPerPage(value); setPage(1); }} disabled={isFetching || isError} />
    </div>
      <Dialog open={isModalOpen} onOpenChange={open => { if (!isSaving) setIsModalOpen(open); }}>
        <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-none border border-gray-200 bg-white p-0 font-sidebar shadow-lg sm:max-w-[640px] [&_input]:h-9 [&_input]:rounded-none [&_textarea]:rounded-none [&_button:not([role=switch])]:rounded-none [&_[role=combobox]]:rounded-none data-[state=open]:animate-none data-[state=closed]:animate-none">
          <div className="shrink-0 border-b border-gray-200 px-5 py-4">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-brand-900">
                {modalMode === "create" && "Add Validation Rule"}
                {modalMode === "edit" && "Edit Validation Rule"}
                {modalMode === "view" && "Validation Rule Details"}
              </DialogTitle>
            </DialogHeader>

            <DialogDescription className="mt-1 text-[13px] text-gray-500">
              {modalMode === "create" && "Create a reusable field validation rule."}
              {modalMode === "edit" && "Update this reusable validation rule."}
              {modalMode === "view" && "View validation rule details."}
            </DialogDescription>
          </div>

          {isViewMode && selectedRule ? <dl className="grid gap-x-6 gap-y-5 overflow-y-auto p-5 text-sm sm:grid-cols-2">{Object.entries({ "Rule name": selectedRule.label, Key: selectedRule.key, Category: selectedRule.category, Status: selectedRule.is_active ? "Active" : "Inactive", "Applies to": selectedRule.applies_to.join(", "), Parameter: selectedRule.has_param ? `${selectedRule.param_label || "Required"} (${selectedRule.param_type || "—"})` : "None", "Laravel rule": selectedRule.laravel_rule, Description: selectedRule.description }).map(([label,value]) => <div key={label} className={label === "Description" || label === "Laravel rule" ? "sm:col-span-2" : ""}><dt className="mb-1 text-xs text-gray-500">{label}</dt><dd className="break-words leading-6 text-brand-900">{value || "—"}</dd></div>)}</dl> : <div className="min-h-0 space-y-4 overflow-y-auto p-5">
            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Key <span className="text-red-500">*</span>
              </Label>

              <Input
                value={formData.key}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    key: event.target.value,
                  }))
                }
                disabled={isViewMode}
                placeholder="e.g. cnic_format"
                className="border-gray-200 focus:border-brand-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Label <span className="text-red-500">*</span>
              </Label>

              <Input
                value={formData.label}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    label: event.target.value,
                  }))
                }
                disabled={isViewMode}
                placeholder="e.g. CNIC Format"
                className="border-gray-200 focus:border-brand-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Description
              </Label>

              <Textarea
                value={formData.description}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
                disabled={isViewMode}
                placeholder="Optional description"
                className="border-gray-200 focus:border-brand-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Applies To <span className="text-red-500">*</span>
              </Label>

              <div className="mt-1 flex flex-wrap gap-3">
                {FIELD_TYPES.map((type) => (
                  <label key={type} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={formData.applies_to.includes(type)}
                      disabled={isViewMode}
                      onCheckedChange={(checked) =>
                        handleFieldTypeToggle(type, Boolean(checked))
                      }
                    />
                    {type}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Has Parameter?
              </Label>

              <div className="flex items-center gap-2">
                <Switch
                  className="rounded-full transition-colors duration-150 motion-reduce:transition-none [&_[data-slot=switch-thumb]]:transition-transform [&_[data-slot=switch-thumb]]:duration-150"
                  checked={formData.has_param}
                  disabled={isViewMode}
                  onCheckedChange={(checked) =>
                    setFormData((previous) => ({
                      ...previous,
                      has_param: checked,
                      param_label: checked ? previous.param_label : "",
                      param_type: checked ? previous.param_type : "",
                    }))
                  }
                />

                <span className="text-xs text-brand-700">
                  {formData.has_param
                    ? "Rule requires a parameter"
                    : "No parameter"}
                </span>
              </div>
            </div>

            {formData.has_param && (
              <>
                <div className="grid grid-cols-1 gap-1.5">
                  <Label className="text-xs font-medium text-brand-800">
                    Param Label <span className="text-red-500">*</span>
                  </Label>

                  <Input
                    value={formData.param_label}
                    onChange={(event) =>
                      setFormData((previous) => ({
                        ...previous,
                        param_label: event.target.value,
                      }))
                    }
                    disabled={isViewMode}
                    placeholder="e.g. Minimum characters"
                    className="border-gray-200 focus:border-brand-800"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  <Label className="text-xs font-medium text-brand-800">
                    Param Type <span className="text-red-500">*</span>
                  </Label>

                  <Select
                    value={formData.param_type || undefined}
                    disabled={isViewMode}
                    onValueChange={(value) =>
                      setFormData((previous) => ({
                        ...previous,
                        param_type: value as ValidationRuleParamType,
                      }))
                    }
                  >
                    <SelectTrigger className="border-gray-200 text-brand-800">
                      <SelectValue placeholder="Select param type" />
                    </SelectTrigger>

                    <SelectContent>
                      {PARAM_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Laravel Rule <span className="text-red-500">*</span>
              </Label>

              <Textarea
                value={formData.laravel_rule}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    laravel_rule: event.target.value,
                  }))
                }
                disabled={isViewMode}
                placeholder="e.g. min:{value} or regex:/^[0-9]{13}$/"
                className="min-h-[80px] border-gray-200 font-mono text-xs focus:border-brand-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Category <span className="text-red-500">*</span>
              </Label>

              <Select
                value={formData.category || undefined}
                disabled={isViewMode}
                onValueChange={(value) =>
                  setFormData((previous) => ({
                    ...previous,
                    category: value as ValidationRuleCategory,
                  }))
                }
              >
                <SelectTrigger className="border-gray-200 text-brand-800">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>

                <SelectContent>
                  {CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <Label className="text-xs font-medium text-brand-800">
                Active
              </Label>

              <div className="flex items-center gap-2">
                <Switch
                  className="rounded-full transition-colors duration-150 motion-reduce:transition-none [&_[data-slot=switch-thumb]]:transition-transform [&_[data-slot=switch-thumb]]:duration-150"
                  checked={formData.is_active}
                  disabled={isViewMode}
                  onCheckedChange={(checked) =>
                    setFormData((previous) => ({
                      ...previous,
                      is_active: checked,
                    }))
                  }
                />

                <span className="text-xs text-brand-700">
                  {formData.is_active ? "Rule is active" : "Inactive"}
                </span>
              </div>
            </div>
          </div>

          }
          <DialogFooter className="shrink-0 border-t border-gray-200 bg-gray-50/60 px-5 py-3 [&_button]:h-8 [&_button]:text-[13px]">
            <Button
              variant="outline"
              className="border-gray-200 text-brand-800"
              onClick={() => setIsModalOpen(false)}
              disabled={isSaving}
            >
              {isViewMode ? "Close" : "Cancel"}
            </Button>

            {modalMode === "view" && selectedRule && (
              <Button
                className="bg-brand-800 text-white hover:bg-brand-900"
                onClick={() => setModalMode("edit")}
              >
                Edit
              </Button>
            )}

            {modalMode !== "view" && (
              <Button
                className="bg-brand-800 text-white hover:bg-brand-900"
                onClick={handleSave}
                disabled={isSaving}
              >
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {modalMode === "create" ? "Create Rule" : "Update Rule"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={open => { if (!open && !isDeleting) setDeleteId(null); }}>
        <AlertDialogContent className="gap-5 rounded-none border border-gray-200 bg-white p-5 font-sidebar shadow-lg sm:max-w-[420px] [&_button]:h-8 [&_button:not([role=switch])]:rounded-none [&_button]:text-[13px] data-[state=open]:animate-none data-[state=closed]:animate-none">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold text-brand-900">
              Delete Validation Rule?
            </AlertDialogTitle>

            <AlertDialogDescription className="text-brand-700">
              Delete “{rules.find(rule => rule.id === deleteId)?.label ?? "this rule"}”? This permanently removes the rule and cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              className="border-gray-200 text-brand-800 hover:bg-brand-100"
              disabled={isDeleting}
            >
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              onClick={event => { event.preventDefault(); void confirmDelete(); }}
              disabled={isDeleting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>;
}