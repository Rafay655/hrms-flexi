"use client";

import { RosterTemplateModal } from "./components/roster-template-modal";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { AppLoader } from "@/components/ui/app-loader";
import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {Label} from "@/components/ui/label";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import SearchableSelect from "@/components/ui/searchable-select";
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
import {MoreVertical,RefreshCw,PlusIcon,Eye,Pencil,Trash2,SlidersHorizontal,ChevronDown,ListFilter,CalendarDays} from 'lucide-react';

import {
  useRosterTemplates,
  useDeleteRosterTemplate,
} from "@/hooks/useRosterTemplates";
import type {
  RosterTemplate,
  TemplateType,
} from "@/types/roster-template";

const DEFAULT_PER_PAGE = 10;

const TEMPLATE_TYPES: { value: TemplateType; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "fortnightly", label: "Fortnightly" },
  { value: "yearly", label: "Yearly" },

];

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}

function formatTemplateType(value?: string) {
  if (!value) return "-";
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("-");
}

export default function RosterTemplateListingPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 400);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<string>("all");

  const isActiveParam =
    activeFilter === "all" ? undefined : activeFilter === "active" ? 1 : 0;
  const templateTypeParam = typeFilter === "all" ? undefined : typeFilter;

  const { data, isLoading, isFetching, error, refetch } = useRosterTemplates({
    page,
    per_page: perPage,
    search: debouncedSearch || undefined,
    template_type: templateTypeParam,
    is_active: isActiveParam,
  });

  const templates = useMemo(() => data?.data ?? [], [data]);
  const totalEntries = data?.meta?.total ?? 0;
  const totalPages = Math.max(1, data?.meta?.last_page ?? 1);

  const deleteMutation = useDeleteRosterTemplate();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "edit" | "create">("create");
  const [selectedItem, setSelectedItem] = useState<RosterTemplate | null>(null);
  const [deleteUuid, setDeleteUuid] = useState<string | null>(null);

  const handleView = (item: RosterTemplate) => {
    setSelectedItem(item);
    setModalMode("view");
    setIsModalOpen(true);
  };

  const handleEdit = (item: RosterTemplate) => {
    setSelectedItem(item);
    setModalMode("edit");
    setIsModalOpen(true);
  };

  const handleCreate = () => {
    setSelectedItem(null);
    setModalMode("create");
    setIsModalOpen(true);
  };

  const confirmDelete = () => {
    if (!deleteUuid) return;
    deleteMutation.mutate(deleteUuid, {
      onSuccess: () => { setDeleteUuid(null); if (templates.length === 1 && page > 1) setPage(page - 1); },
    });
  };

  return (
    <ListingPage title="Roster Templates" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search roster templates…">
      <p className="text-sm text-muted-foreground">Build reusable shift patterns for your team’s rosters.</p>
      <section aria-label="Roster templates" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{typeFilter!=='all'||activeFilter!=='all'?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter templates</h2><div className="space-y-2"><Label htmlFor="roster-filter-type">Template type</Label><SearchableSelect id="roster-filter-type" icon={CalendarDays} aria-label="Filter by template type" widthClass="w-full" value={typeFilter==='all'?'':typeFilter} options={TEMPLATE_TYPES} allLabel="All types" onChange={value=>{setTypeFilter(value||'all');setPage(1);}}/></div><div className="space-y-2"><Label htmlFor="roster-filter-status">Status</Label><SearchableSelect id="roster-filter-status" icon={ListFilter} aria-label="Filter by status" widthClass="w-full" value={activeFilter==='all'?'':activeFilter} options={[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}]} allLabel="All statuses" onChange={value=>{setActiveFilter(value||'all');setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setTypeFilter('all');setActiveFilter('all');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh roster templates" disabled={isFetching} onClick={()=>void refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="roster_template.create" className={listingButton} onClick={handleCreate}><PlusIcon className="size-3.5"/>Create template</Button>}/>
        {error?<div className="p-5"><ApiErrorState error={error} onRetry={()=>void refetch()}/></div>:<ListingTable rows={templates} rowKey={row=>row.id} loading={isLoading?<AppLoader label="Loading roster templates…"/>:undefined} empty={search||typeFilter!=='all'||activeFilter!=='all'?'No templates match your search or filters.':'No roster templates yet.'} columns={[
          {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
          {key:'name',label:'Template',render:row=><button type="button" className="max-w-64 truncate text-left font-medium text-primary hover:underline" title={row.name} onClick={()=>handleView(row)}>{row.name}</button>},
          {key:'type',label:'Type',render:row=>formatTemplateType(row.template_type)},
          {key:'days',label:'Working days',className:'capitalize',render:row=>row.working_days?.map(day=>day.slice(0,3)).join(', ')||'Not configured'},
          {key:'patterns',label:'Pattern days',className:'text-right tabular-nums',render:row=>row.pattern_data?.length??0},
          {key:'auto',label:'Auto-generate',render:row=>row.auto_generate?'Enabled':'Disabled'},
          {key:'status',label:'Status',className:'w-28',render:row=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+(row.is_active?'border-primary/15 bg-primary/5 text-primary':'border-destructive/20 bg-destructive/5 text-destructive')}>{row.is_active?'Active':'Inactive'}</span>},
          {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${row.name}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-44 rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onSelect={()=>handleView(row)}><Eye className="size-3.5"/>View details</DropdownMenuItem><DropdownMenuItem permission="roster_template.edit" onSelect={()=>handleEdit(row)}><Pencil className="size-3.5"/>Edit</DropdownMenuItem><DropdownMenuItem permission="roster_template.delete" className="text-destructive" onSelect={()=>setDeleteUuid(row.id)}><Trash2 className="size-3.5"/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
        ]}/>}
        <ListingPagination page={data?.meta?.current_page??page} pages={totalPages} total={totalEntries} count={templates.length} size={data?.meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||search!==debouncedSearch}/>
      </section>

      {isModalOpen && <RosterTemplateModal mode={modalMode} item={selectedItem ?? undefined} onClose={() => setIsModalOpen(false)} />}

      <AlertDialog open={!!deleteUuid} onOpenChange={(open) => { if (!open && !deleteMutation.isPending) setDeleteUuid(null); }}>
        <AlertDialogContent className="rounded-none border-border bg-background font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-primary">
              Delete Template?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              This action cannot be undone. The selected roster template will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteMutation.error&&<ApiErrorState error={deleteMutation.error}/>}
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleteMutation.isPending}
              className="rounded-none border-border"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => { event.preventDefault(); confirmDelete(); }}
              className="rounded-none bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && <AppLoader variant="inline" label="Deleting…"/>}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>
  );
}
