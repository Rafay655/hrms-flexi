"use client";
import {Permission} from "@/components/shared/PermissionBoundary";
import { useEffect, useState } from "react";
import {Eye,KeyRound,MoreVertical,Pencil,Plus,RefreshCw,Trash2,Unplug,SlidersHorizontal,ChevronDown,ListFilter} from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import SearchableSelect from "@/components/ui/searchable-select";
import { useAttendanceDevices } from "@/hooks/useAttendanceDevices";
import { canSyncDevice, deviceDate } from "@/lib/attendance-device";
import type { AttendanceDeviceFilters } from "@/types/attendance-device";
import {
  DeviceFormModal,
  DeviceError,
} from "./components/device-form-modal";
import {
  DeviceActionModal,
  DeviceBadge,
  DeviceDetailModal,
  type DeviceAction,
} from "./components/device-detail-modal";
type Modal =
  | { mode: "create" }
  | { mode: "view" | "edit"; uuid: string }
  | { mode: "action"; uuid: string; action: DeviceAction };
export default function AttendanceDeviceListingPage() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<AttendanceDeviceFilters>({
    page: 1,
    per_page: 10,
  });
  const [modal, setModal] = useState<Modal | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const value = search.trim() || undefined;
      setFilters((previous) =>
        previous.search === value
          ? previous
          : { ...previous, search: value, page: 1 },
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useAttendanceDevices(filters);
  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const page = meta?.current_page ?? filters.page ?? 1;
  const pages = Math.max(1, meta?.last_page ?? 1);
  const total = meta?.total ?? 0;
  const textPending = (search.trim() || undefined) !== filters.search;
  const paginationBusy = query.isFetching || !meta || textPending;
  const hasFilters = Boolean(search || filters.is_active !== undefined);
  if (
    meta &&
    !query.isPlaceholderData &&
    meta.current_page > pages &&
    filters.page !== pages
  )
    setFilters({ ...filters, page: pages });
  function filter(patch: Partial<AttendanceDeviceFilters>) {
    setFilters((previous) => ({ ...previous, ...patch, page: 1 }));
  }
  function clear() {
    setSearch("");
    setFilters((previous) => ({ page: 1, per_page: previous.per_page }));
  }
  function paginate(value: number) {
    setFilters((previous) => ({ ...previous, page: value }));
  }
  return (
    <ListingPage title="Device Management" search={search} onSearch={setSearch} searchPlaceholder="Search attendance devices">
      <p className="text-sm text-muted-foreground">Manage device connections, punch mappings and attendance synchronization.</p>
      <section aria-label="Attendance devices" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{filters.is_active!==undefined?' (1)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter devices</h2><div className="space-y-2"><Label htmlFor="device-filter-status">Status</Label><SearchableSelect id="device-filter-status" icon={ListFilter} aria-label="Filter devices by status" allLabel="All statuses" widthClass="w-full" value={filters.is_active===undefined?'':String(filters.is_active)} options={[{value:'1',label:'Active'},{value:'0',label:'Inactive'}]} onChange={value=>filter({is_active:value===''?undefined:Number(value)})}/></div><Button variant="outline" className={listingButton} onClick={clear}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh devices" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="device.create" className={listingButton} onClick={()=>setModal({mode:'create'})}><Plus className="size-3.5"/>Create device</Button>}/>
        {query.isError?<div className="p-5"><DeviceError error={query.error} retry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={device=>device.id} loading={query.isPending?<AppLoader label="Loading attendance devices…"/>:undefined} empty={hasFilters?'No devices match your search or filters.':'No attendance devices yet.'} columns={[
          {key:'sr',label:'Sr.',className:'w-14',render:(_device,index)=>(page-1)*(meta?.per_page??filters.per_page??10)+index+1},
          {key:'device',label:'Device',render:device=><div><button type="button" className="max-w-64 truncate text-left font-medium text-primary hover:underline" title={device.friendly_name} onClick={()=>setModal({mode:'view',uuid:device.id})}>{device.friendly_name}</button><p className="text-xs text-muted-foreground">{device.hardware_device_id} · {device.device_type?.name||device.device_name||'No device type'}</p></div>},
          {key:'branch',label:'Branch',render:device=><div><p>{device.branch?.name??'—'}</p><p className="text-xs text-muted-foreground">{device.internal_location_name}</p></div>},
          {key:'sync',label:'Last sync',render:device=><div><p>{deviceDate(device.last_synced_at)}</p><p className="text-xs text-muted-foreground">{device.last_sync_count==null?'No sync result':`${device.last_sync_count} punches in last sync`}</p></div>},
          {key:'status',label:'Status',className:'w-36',render:device=><div><DeviceBadge active={device.is_active}>{device.is_active?'Active':'Inactive'}</DeviceBadge><p className="mt-1 text-xs text-muted-foreground">Sync {device.sync_enabled?'enabled':'disabled'}</p></div>},
          {key:'actions',label:'Actions',className:'w-20 text-right',render:device=>(
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 shrink-0"
                                aria-label={`Actions for ${device.friendly_name}`}
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 rounded-none font-sidebar [&_[role=menuitem]]:rounded-none">
                              <DropdownMenuItem
                                onSelect={() =>
                                  setModal({ mode: "view", uuid: device.id })
                                }
                              >
                                <Eye className="mr-2 h-4 w-4" />
                                View details
                              </DropdownMenuItem>
                              <Permission name="device.edit"><DropdownMenuItem permission="device.edit"
                                onSelect={() =>
                                  setModal({ mode: "edit", uuid: device.id })
                                }
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit
                              </DropdownMenuItem></Permission>
                              <Permission name="device.test"><DropdownMenuItem permission="device.test"
                                onSelect={() =>
                                  setModal({
                                    mode: "action",
                                    uuid: device.id,
                                    action: "test",
                                  })
                                }
                              >
                                <Unplug className="mr-2 h-4 w-4" />
                                Test connection
                              </DropdownMenuItem></Permission>
                              <Permission name="device.sync"><DropdownMenuItem permission="device.sync"
                                disabled={!canSyncDevice(device)}
                                onSelect={() =>
                                  setModal({
                                    mode: "action",
                                    uuid: device.id,
                                    action: "sync",
                                  })
                                }
                              >
                                <RefreshCw className="mr-2 h-4 w-4" />
                                Sync now
                              </DropdownMenuItem></Permission>
                              <Permission name="device.rotate_key"><DropdownMenuItem permission="device.rotate_key"
                                onSelect={() =>
                                  setModal({
                                    mode: "action",
                                    uuid: device.id,
                                    action: "rotate-key",
                                  })
                                }
                              >
                                <KeyRound className="mr-2 h-4 w-4" />
                                Rotate API key
                              </DropdownMenuItem></Permission>
                              <Permission name="device.delete"><DropdownMenuItem permission="device.delete"
                                className="text-destructive"
                                onSelect={() =>
                                  setModal({
                                    mode: "action",
                                    uuid: device.id,
                                    action: "delete",
                                  })
                                }
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                              </DropdownMenuItem></Permission>
                            </DropdownMenuContent>
                          </DropdownMenu>
          )}
        ]}/>}
        <ListingPagination page={page} pages={pages} total={total} count={rows.length} size={meta?.per_page??filters.per_page??10} onPage={paginate} onSize={value=>filter({per_page:value})} disabled={paginationBusy}/>
      </section>
      {modal?.mode === "create" && (
        <DeviceFormModal onClose={() => setModal(null)} />
      )}
      {modal?.mode === "edit" && (
        <DeviceFormModal
          key={modal.uuid}
          uuid={modal.uuid}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.mode === "view" && (
        <DeviceDetailModal
          key={modal.uuid}
          uuid={modal.uuid}
          onClose={() => setModal(null)}
          onEdit={() => setModal({ mode: "edit", uuid: modal.uuid })}
        />
      )}
      {modal?.mode === "action" && (
        <DeviceActionModal
          key={`${modal.uuid}-${modal.action}`}
          uuid={modal.uuid}
          action={modal.action}
          onClose={() => setModal(null)}
        />
      )}
    </ListingPage>
  );
}
