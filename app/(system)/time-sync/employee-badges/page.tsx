"use client";
import { useEffect, useState } from "react";
import {MoreVertical,Pencil,Plus,RefreshCw,Trash2,SlidersHorizontal,ChevronDown,ListFilter} from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import SearchableSelect from "@/components/ui/searchable-select";
import { useEmployeeBadges } from "@/hooks/use-employee-badges";
import type {
  EmployeeBadge,
  EmployeeBadgeFilters,
} from "@/types/employee-badge";
import {
  BadgeError,
  BulkBadgeModal,
  EditBadgeModal,
  RemoveBadgeModal,
} from "./components/badge-modals";
type Modal =
  | { mode: "bulk" }
  | { mode: "edit" | "remove"; employee: EmployeeBadge };
export default function EmployeeBadgesPage() {
  const [search, setSearch] = useState("");
  const [badge, setBadge] = useState("");
  const [filters, setFilters] = useState<EmployeeBadgeFilters>({
    page: 1,
    per_page: 50,
  });
  const [modal, setModal] = useState<Modal | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const nextSearch = search.trim() || undefined,
        nextBadge = badge.trim() || undefined;
      setFilters((previous) =>
        previous.search === nextSearch && previous.badge === nextBadge
          ? previous
          : { ...previous, search: nextSearch, badge: nextBadge, page: 1 },
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [search, badge]);
  const query = useEmployeeBadges(filters);
  const rows = query.data?.data ?? [],
    meta = query.data?.meta;
  const page = meta?.current_page ?? filters.page ?? 1,
    pages = Math.max(1, meta?.last_page ?? 1),
    total = meta?.total ?? 0;
  const pendingFilters =
    (search.trim() || undefined) !== filters.search ||
    (badge.trim() || undefined) !== filters.badge;
  const paginationBusy = query.isFetching || !meta || pendingFilters;
  const hasFilters = Boolean(search || badge || filters.status);
  if (
    meta &&
    !query.isPlaceholderData &&
    meta.current_page > pages &&
    filters.page !== pages
  )
    setFilters({ ...filters, page: pages });
  function filter(patch: Partial<EmployeeBadgeFilters>) {
    setFilters((previous) => ({ ...previous, ...patch, page: 1 }));
  }
  function clear() {
    setSearch("");
    setBadge("");
    setFilters((previous) => ({ page: 1, per_page: previous.per_page }));
  }
  function paginate(value: number) {
    setFilters((previous) => ({ ...previous, page: value }));
  }
  return (
    <ListingPage title="Employee Badges" search={search} onSearch={setSearch} searchPlaceholder="Search employee name or code…">
      <p className="text-sm text-muted-foreground">Map device badge IDs to employee records and manage existing assignments.</p>
      <section aria-label="Employee badge assignments" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{badge||filters.status?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter badge mappings</h2><div className="space-y-2"><Label htmlFor="badge-filter-status">Mapping status</Label><SearchableSelect id="badge-filter-status" icon={ListFilter} aria-label="Filter badge mapping status" widthClass="w-full" value={filters.status??''} allLabel="All mappings" options={[{value:'mapped',label:'Mapped'},{value:'unmapped',label:'Unmapped'}]} onChange={value=>filter({status:value?value as 'mapped'|'unmapped':undefined})}/></div><div className="space-y-2"><Label htmlFor="badge-filter-id">Badge ID</Label><Input id="badge-filter-id" aria-label="Filter by badge ID" type="text" placeholder="Enter badge ID…" className="rounded-none" value={badge} onChange={event=>setBadge(event.target.value)}/></div><Button variant="outline" className={listingButton} onClick={clear}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh employee badges" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button className={listingButton} onClick={()=>setModal({mode:'bulk'})}><Plus className="size-3.5"/>Assign badges</Button>}/>
        {query.isError?<div className="p-5"><BadgeError error={query.error} retry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={employee=>employee.id} loading={query.isPending?<AppLoader label="Loading employee badges…"/>:undefined} empty={hasFilters?'No employees match your search or filters.':'No employee badge records yet.'} columns={[
          {key:'sr',label:'Sr.',className:'w-14',render:(_employee,index)=>(page-1)*(meta?.per_page??filters.per_page??50)+index+1},
          {key:'employee',label:'Employee',render:employee=><div><button type="button" className="max-w-64 truncate text-left font-medium text-primary hover:underline" title={employee.full_name} onClick={()=>setModal({mode:'edit',employee})}>{employee.full_name}</button><p className="text-xs text-muted-foreground">{employee.employee_code}</p><p className="text-xs capitalize text-muted-foreground">{employee.employment_status.replaceAll('_',' ')}</p></div>},
          {key:'badge',label:'Device badge',className:'tabular-nums',render:employee=>employee.device_badge_id??'—'},
          {key:'mapping',label:'Mapping',className:'w-32',render:employee=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+(employee.has_device_badge?'border-primary/15 bg-primary/5 text-primary':'border-brand-500/40 bg-brand-500/15 text-primary')}>{employee.has_device_badge?'Mapped':'Unmapped'}</span>},
          {key:'updated',label:'Updated',render:employee=>employee.updated_at??'—'},
          {key:'actions',label:'Actions',className:'w-20 text-right',render:employee=>(
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              aria-label={`Actions for ${employee.full_name}`}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44 rounded-none font-sidebar [&_[role=menuitem]]:rounded-none">
                            <DropdownMenuItem
                              onSelect={() =>
                                setModal({ mode: "edit", employee })
                              }
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              {employee.has_device_badge
                                ? "Edit badge"
                                : "Assign badge"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              disabled={!employee.has_device_badge}
                              onSelect={() =>
                                setModal({ mode: "remove", employee })
                              }
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Remove badge
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
          )}
        ]}/>}
        <ListingPagination page={page} pages={pages} total={total} count={rows.length} size={meta?.per_page??filters.per_page??50} onPage={paginate} onSize={value=>filter({per_page:value})} disabled={paginationBusy}/>
      </section>
      {modal?.mode === "bulk" && (
        <BulkBadgeModal onClose={() => setModal(null)} />
      )}
      {modal?.mode === "edit" && (
        <EditBadgeModal
          key={modal.employee.id}
          employee={modal.employee}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.mode === "remove" && (
        <RemoveBadgeModal
          key={modal.employee.id}
          employee={modal.employee}
          onClose={() => setModal(null)}
        />
      )}
    </ListingPage>
  );
}
