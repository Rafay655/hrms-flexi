/* eslint-disable react-hooks/set-state-in-effect -- Reconcile server grants and initialize role forms when external records change. */
"use client";

import { showApiError } from "@/lib/error-toast";
import { reconcilePermissionDraft, savePermissionDrafts } from "@/lib/connect-central/access-state";
import { parseApiError } from "@/lib/api-error";
import React, {
  useState, useCallback, useMemo, useRef, useEffect,
} from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type ColumnDef, flexRender, getCoreRowModel, useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Shield, ShieldCheck, Users, Landmark,
  DollarSign, Wallet, CalendarClock, Clock3, Network, Settings2, Sparkles,
  Plus, Pencil, Trash2, LayoutGrid,
  Lock, AlertTriangle, Search, 
  X, Filter, Check, Minus, RefreshCw, MoreVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { AppLoader } from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { toast } from "react-hot-toast";
import {
  getAccessMatrix,
  updateRolePermissions,
  createRole,
  updateRole,
  deleteRole,
} from "@/lib/api/connect-central/access";
import { cn } from "@/lib/utils";

// ----------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------

export interface ApiPermission {
  id: number;
  name: string;
  description: string | null;
  action: string;
}
export interface ApiGroup  { label: string; permissions: ApiPermission[] }
export interface ApiModule { module: string; label: string; groups: ApiGroup[] }
export interface ApiRole {
  id: number;
  name: string;
  display_name: string;
  description: string | null;
  is_system: boolean;
  users_count: number;
  locked: boolean;
  permissions: string[];
}
export interface AccessMatrixResponse {
  roles: ApiRole[];
  modules: ApiModule[];
  actions: string[];
}

export interface MatrixMeta {
  isEnabled: (role: string, permName: string) => boolean;
  isChanged: (role: string, permName: string) => boolean;
  onToggle:  (role: string, permName: string) => void;
  selectedRole: string;
  isLocked: boolean;
}

// ----------------------------------------------------------------------
// Design tokens & icons
// ----------------------------------------------------------------------

const ACCENT = "var(--primary)";
const NAVY   = "var(--brand-800)";

const MODULE_ICON: Record<string, React.ElementType> = {
  Compliance: ShieldCheck, ConnectCentral: Network, ExpenseHub: Wallet,
  FlexiMeta: Sparkles, General: LayoutGrid, LeaveEase: CalendarClock,
  LoanHub: Landmark, PayEdge: DollarSign, PeopleHub: Users,
  SystemFlex: Settings2, TimeSync: Clock3,
};
const moduleIcon = (key: string) => MODULE_ICON[key] ?? LayoutGrid;

// ----------------------------------------------------------------------
// Row builder (flat rows for matrix)
// ----------------------------------------------------------------------

interface MatrixRow {
  id: string;
  moduleKey: string;
  moduleLabel: string;
  groupLabel: string;
  Icon: React.ElementType;
  byAction: Record<string, ApiPermission[]>;
  allPermissionNames: string[];
}

function buildRows(modules: ApiModule[]): MatrixRow[] {
  const rows: MatrixRow[] = [];
  for (const mod of modules) {
    for (const group of mod.groups) {
      const byAction: Record<string, ApiPermission[]> = {};
      for (const p of group.permissions) (byAction[p.action] ??= []).push(p);
      rows.push({
        id: `${mod.module}::${group.label}`,
        moduleKey: mod.module,
        moduleLabel: mod.label,
        groupLabel: group.label,
        Icon: moduleIcon(mod.module),
        byAction,
        allPermissionNames: group.permissions.map(p => p.name),
      });
    }
  }
  return rows;
}

// ----------------------------------------------------------------------
// Cell components
// ----------------------------------------------------------------------

function GroupCell({ row }: { row: MatrixRow }) {
  return <div className="min-w-0"><p className="text-[length:var(--data-table-body-size)] font-medium truncate" title={row.groupLabel}>{row.groupLabel}</p><p className="text-[length:var(--data-table-detail-size)] text-muted-foreground truncate">{row.moduleLabel}</p></div>;
}

function buildColumns(actions: string[]): ColumnDef<MatrixRow>[] {
  return [
    {
      id: "group",
      header: () => (
        <span className="text-[length:var(--data-table-detail-size)] font-semibold uppercase tracking-wider text-muted-foreground">
          Group
        </span>
      ),
      cell: ({ row }) => <GroupCell row={row.original} />,
    },
    ...actions.map((action): ColumnDef<MatrixRow> => ({
      id: action,
      header: () => <span className="text-[length:var(--data-table-detail-size)] font-medium capitalize">{action.replaceAll("_", " ")}</span>,
      cell: ({ row, table }) => {
        const m = table.options.meta as MatrixMeta;
        const perms = row.original.byAction[action] ?? [];
        return (
          <ActionCell
            perms={perms}
            role={m.selectedRole}
            isEnabled={m.isEnabled}
            isChanged={m.isChanged}
            onToggle={m.onToggle}
            isLocked={m.isLocked}
          />
        );
      },
    })),
  ];
}

// ----------------------------------------------------------------------
// Custom hook (unchanged)
// ----------------------------------------------------------------------

function useAccessMatrix() {
  const [rolePerms, setRolePerms]         = useState<Map<string, Set<string>>>(new Map());
  const [originalPerms, setOriginalPerms] = useState<Map<string, Set<string>>>(new Map());
  const [isSaving, setIsSaving]           = useState(false);
  const [lastSavedAt, setLastSavedAt]     = useState<Date | null>(null);
  const currentRef = useRef(rolePerms);
  const originalRef = useRef(originalPerms);
  useEffect(() => { currentRef.current = rolePerms; originalRef.current = originalPerms; }, [rolePerms, originalPerms]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, isFetching, refetch } = useQuery<AccessMatrixResponse>({
    queryKey: ["connect-central-access-matrix"],
    queryFn: ({signal}) => getAccessMatrix(signal),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (data) {
      const rebased = reconcilePermissionDraft(currentRef.current, originalRef.current, data.roles);
      setRolePerms(rebased.current);
      setOriginalPerms(rebased.baseline);
    }
  }, [data]);

  const { mutateAsync: doSave } = useMutation({
    mutationFn: updateRolePermissions,
  });

  // Role CRUD mutations
  const createMutation = useMutation({
    mutationFn: createRole,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["connect-central-access-matrix"] });
      toast.success("Role created successfully.");
    },
    onError: (err: unknown) => showApiError(err, { fallbackMessage: "Failed to create role." }),
  });

  const updateMutation = useMutation({
    mutationFn: updateRole,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["connect-central-access-matrix"] });
      toast.success("Role updated.");
    },
    onError: (err: unknown) => showApiError(err, { fallbackMessage: "Failed to update role." }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteRole,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["connect-central-access-matrix"] });
      toast.success("Role deleted.");
    },
    onError: (err: unknown) => showApiError(err, { fallbackMessage: "Failed to delete role." }),
  });

  const dirtyKeys = useMemo<Set<string>>(() => {
    const dirty = new Set<string>();
    for (const [role, perms] of rolePerms) {
      const orig = originalPerms.get(role) ?? new Set<string>();
      for (const p of perms) if (!orig.has(p)) dirty.add(`${role}::${p}`);
      for (const p of orig)  if (!perms.has(p)) dirty.add(`${role}::${p}`);
    }
    return dirty;
  }, [rolePerms, originalPerms]);

  const dirtyRoles = useMemo(
    () => [...new Set([...dirtyKeys].map(k => k.split("::")[0]))],
    [dirtyKeys],
  );
  const isDirty    = dirtyKeys.size > 0;
  const dirtyCount = dirtyKeys.size;

  const toggle = useCallback((role: string, permName: string) => {
    setRolePerms(prev => {
      const next  = new Map(prev);
      const perms = new Set(prev.get(role) ?? []);
      if (perms.has(permName)) perms.delete(permName); else perms.add(permName);
      next.set(role, perms);
      return next;
    });
  }, []);

  const isEnabled = useCallback(
    (role: string, permName: string) => (rolePerms.get(role) ?? new Set()).has(permName),
    [rolePerms],
  );
  const isChanged = useCallback(
    (role: string, permName: string) => dirtyKeys.has(`${role}::${permName}`),
    [dirtyKeys],
  );

  const save = useCallback(async () => {
    if (isSaving || !dirtyRoles.length || !data) return;
    setIsSaving(true); setSaveError(null);
    try {
      const result = await savePermissionDrafts(dirtyRoles.map((name) => ({ name, permissions: [...(rolePerms.get(name) ?? [])] })), doSave);
      setOriginalPerms((previous) => {
        const updated = new Map(previous);
        result.saved.forEach((role) => updated.set(role.role, new Set(role.permissions)));
        return updated;
      });
      setRolePerms((previous) => {
        const updated = new Map(previous);
        result.saved.forEach((role) => updated.set(role.role, new Set(role.permissions)));
        return updated;
      });
      if (result.saved.length) {
        setLastSavedAt(new Date());
        toast.success(result.saved.length + " role" + (result.saved.length === 1 ? "" : "s") + " saved.");
      }
      if (result.failed.length) setSaveError("Could not confirm changes for: " + result.failed.map((item) => item.role).join(", ") + ". Saved roles are retained. Review the remaining changes before retrying.");
      void queryClient.invalidateQueries({ queryKey: ["connect-central-access-matrix"] });
    } finally { setIsSaving(false); }
  }, [dirtyRoles, doSave, rolePerms, data, isSaving, queryClient]);

  const discard = useCallback(() => {
    setSaveError(null);
    setRolePerms(prev => {
      const next = new Map(prev);
      for (const role of dirtyRoles) next.set(role, new Set(originalPerms.get(role)));
      return next;
    });
  }, [dirtyRoles, originalPerms]);

  const changeSummary = useMemo(
    () => [...dirtyKeys].map(dk => {
      const [role, permName] = dk.split("::");
      const enabled = (rolePerms.get(role) ?? new Set()).has(permName);
      return { role, permName, enabled };
    }),
    [dirtyKeys, rolePerms],
  );

  return {
    data, isLoading, isError, isFetching, refetch,
    isDirty, dirtyCount, dirtyRoles, changeSummary, lastSavedAt,
    toggle, save, discard, isEnabled, isChanged, saveError, isSaving,
    createMutation, updateMutation, deleteMutation,
  };
}

// ----------------------------------------------------------------------
// ActionCell (unchanged)
// ----------------------------------------------------------------------

function ActionCell({
  perms, role, isEnabled, isChanged, onToggle, isLocked,
}: {
  perms: ApiPermission[]; role: string;
  isEnabled: (r: string, p: string) => boolean;
  isChanged: (r: string, p: string) => boolean;
  onToggle:  (r: string, p: string) => void;
  isLocked: boolean;
}) {
  if (!perms.length) {
    return <div className="flex justify-center"><span className="text-muted-foreground select-none text-sm">—</span></div>;
  }

  if (perms.length === 1) {
    const p = perms[0];
    const enabled = isEnabled(role, p.name);
    const dirty   = isChanged(role, p.name);
    return (
      <div className="flex justify-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => !isLocked && onToggle(role, p.name)}
              disabled={isLocked}
              aria-pressed={enabled}
              aria-label={`${enabled ? "Disable" : "Enable"} ${p.name}`}
              className={cn(
                "h-[18px] w-[18px] rounded-[5px] flex items-center justify-center border-2 transition-all duration-100",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                enabled ? "bg-primary border-primary text-brand-contrast" : "bg-background border-border hover:border-primary",
                dirty && "ring-2 ring-brand-500 ring-offset-1",
                isLocked && "opacity-40 pointer-events-none",
              )}
            >
              {enabled && <Check className="h-2.5 w-2.5 stroke-[3]" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-[length:var(--data-table-detail-size)] max-w-[220px] font-mono">
            {isLocked ? "Role locked" : p.name}{dirty && " · unsaved"}
          </TooltipContent>
        </Tooltip>
      </div>
    );
  }

  const grantedCount = perms.filter(p => isEnabled(role, p.name)).length;
  const anyDirty      = perms.some(p => isChanged(role, p.name));
  const state: "all" | "some" | "none" =
    grantedCount === perms.length ? "all" : grantedCount === 0 ? "none" : "some";

  return (
    <div className="flex justify-center">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={isLocked}
            aria-label={`${perms.length} permissions — ${grantedCount} granted`}
            className={cn(
              "h-[18px] w-[18px] rounded-[5px] flex items-center justify-center border-2 transition-all duration-100",
              state === "all"  && "bg-primary border-primary text-brand-contrast",
              state === "some" && "bg-primary/10 border-primary text-primary",
              state === "none" && "bg-background border-border hover:border-primary",
              anyDirty && "ring-2 ring-brand-500 ring-offset-1",
              isLocked && "opacity-40 pointer-events-none",
            )}
          >
            {state === "all"  && <Check className="h-2.5 w-2.5 stroke-[3]" />}
            {state === "some" && <Minus className="h-2.5 w-2.5 stroke-[3]" />}
          </button>
        </PopoverTrigger>
        <PopoverContent align="center" collisionPadding={12} className="w-72 max-w-[calc(100vw-24px)] max-h-[min(420px,var(--radix-popover-content-available-height))] flex flex-col overflow-hidden p-2 font-sidebar">
          <p className="shrink-0 text-[length:var(--data-table-detail-size)] font-semibold uppercase tracking-wider text-muted-foreground px-1 pb-1.5">
            {perms.length} permissions on this action
          </p>
          <div className="min-h-0 overflow-y-auto overscroll-contain space-y-0.5 px-1 py-1 [scrollbar-gutter:stable]">
            {perms.map(p => {
              const enabled = isEnabled(role, p.name);
              const dirty   = isChanged(role, p.name);
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => !isLocked && onToggle(role, p.name)}
                  disabled={isLocked}
                  className="w-full flex items-center gap-2 px-1.5 py-1.5 rounded-sm hover:bg-muted text-left"
                >
                  <span className={cn(
                    "h-4 w-4 rounded flex items-center justify-center border-2 shrink-0",
                    enabled ? "bg-primary border-primary text-brand-contrast" : "bg-background border-border",
                    dirty && "ring-2 ring-brand-500 ring-offset-1",
                  )}>
                    {enabled && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                  <span className="text-[length:var(--ui-control-size)] font-mono text-foreground truncate">{p.name}</span>
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

// ----------------------------------------------------------------------
// Module Sidebar (unchanged)
// ----------------------------------------------------------------------

function PermissionMatrix({
  rows, columns, selectedRole, isLocked, isEnabled, isChanged, onToggle, isLoading, actionsCount,
}: {
  rows: MatrixRow[]; columns: ColumnDef<MatrixRow>[]; selectedRole: string; isLocked: boolean;
  isEnabled: (r: string, p: string) => boolean; isChanged: (r: string, p: string) => boolean;
  onToggle: (r: string, p: string) => void; isLoading: boolean; actionsCount: number;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const table = useReactTable<MatrixRow>({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    meta: { isEnabled, isChanged, onToggle, selectedRole, isLocked } as MatrixMeta,
  });

  const { rows: tableRows } = table.getRowModel();
  const virtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 48,
    overscan: 12,
  });
  const virtualItems  = virtualizer.getVirtualItems();
  const totalSize     = virtualizer.getTotalSize();
  const paddingTop    = virtualItems.length ? virtualItems[0].start : 0;
  const paddingBottom = virtualItems.length ? totalSize - virtualItems[virtualItems.length - 1].end : 0;

  const totalCols = 1 + actionsCount;

  if (isLoading) return <AppLoader label="Loading permissions…" />;

  return (
    <div ref={parentRef} className="flex-1 min-h-0 bg-background rounded-none border border-border shadow-sm overflow-auto">
      <table className="w-full border-collapse table-fixed min-w-[860px]">
        <thead className="sticky top-0 z-20 bg-background">
          {table.getHeaderGroups().map(hg => (
            <tr key={hg.id} className="border-b border-border">
              {hg.headers.map(header => {
                const isGroup = header.id === "group";
                return (
                  <th
                    key={header.id}
                    className={cn(
                      "py-3 border-r border-border",
                      isGroup
                        ? "sticky left-0 z-30 bg-background pl-4 pr-3 w-[260px] text-left"
                        : "w-[104px] text-center px-1",
                    )}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {paddingTop > 0 && (
            <tr>
              <td colSpan={totalCols} style={{ height: paddingTop }} />
            </tr>
          )}
          {virtualItems.map(vi => {
            const row = tableRows[vi.index];
            return (
              <tr
                key={row.id}
                className="border-b border-border hover:bg-primary/5 transition-colors duration-75"
                style={{ height: vi.size }}
              >
                {row.getVisibleCells().map(cell => {
                  const isGroup = cell.column.id === "group";
                  return (
                    <td
                      key={cell.id}
                      className={cn(
                        isGroup
                          ? "sticky left-0 z-10 bg-background/95 pl-4 pr-3 py-2.5 border-r border-border backdrop-blur-sm"
                          : "py-2.5 px-1 w-[104px] border-r border-border",
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {paddingBottom > 0 && (
            <tr>
              <td colSpan={totalCols} style={{ height: paddingBottom }} />
            </tr>
          )}
        </tbody>
      </table>

      {rows.length === 0 && (
        <div className="flex flex-col items-center justify-center h-40 gap-2 text-muted-foreground">
          <Filter className="h-5 w-5 opacity-40" />
          <p className="text-xs">No groups found</p>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// Role Row with edit/delete actions (updated)
// ----------------------------------------------------------------------

function RoleRow({
  role, active, dirty, onClick, onEdit, onDelete,
}: {
  role: ApiRole; active: boolean; dirty: boolean; onClick: () => void;
  onEdit: () => void; onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={cn(
        "group relative w-full text-left px-3 py-2.5 rounded-none transition-all duration-150 flex items-start gap-2.5 mb-0.5",
        active ? "shadow-sm" : "hover:bg-muted",
        role.locked && !active && "opacity-70",
      )}
      style={active ? { backgroundColor: NAVY } : undefined}
    >
      <button type="button" aria-pressed={active} onClick={onClick} className="flex items-start gap-2.5 flex-1 min-w-0">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-sm mt-0.5 transition-colors", active ? "bg-background/15" : "bg-muted group-hover:bg-muted")}>
          <Shield className={cn("h-4 w-4", active ? "text-brand-contrast" : "text-muted-foreground")} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={cn("text-xs font-semibold truncate", active ? "text-brand-contrast" : "text-foreground")}>
              {role.display_name}
            </span>
            {role.locked && <Lock className={cn("h-2.5 w-2.5 shrink-0", active ? "text-brand-contrast/50" : "text-muted-foreground")} />}
            {dirty && !role.locked && <span className="h-1.5 w-1.5 rounded-full bg-brand-500 shrink-0" />}
          </div>
          <p className={cn("text-[length:var(--data-table-detail-size)] leading-snug mt-0.5 truncate", active ? "text-brand-contrast/60" : "text-muted-foreground")}>
            {role.locked ? "Read-only role" : (role.description || "No description")}
          </p>
          <p className={cn("text-[length:var(--data-table-detail-size)] font-medium mt-0.5", active ? "text-brand-contrast/40" : "text-muted-foreground")}>
            {role.users_count} {role.users_count === 1 ? "user" : "users"} · {role.permissions.length} perms
          </p>
        </div>
      </button>

      {/* Actions dropdown – visible on hover or when menuOpen */}
      {!role.locked && (
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "shrink-0 mt-1 opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity",
                menuOpen && "opacity-100",
                active ? "text-brand-contrast/70 hover:text-brand-contrast" : "text-muted-foreground hover:text-foreground",
              )}
              aria-label={`Actions for ${role.display_name}`}
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-32 p-1.5">
            <button
              type="button"
              onClick={() => { setMenuOpen(false); onEdit(); }}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded-md hover:bg-muted text-foreground"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            {!role.is_system && (
            <button
              type="button"
              onClick={() => { setMenuOpen(false); onDelete(); }}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded-md hover:bg-destructive/10 text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            )}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// Role Selector with Create button (updated)
// ----------------------------------------------------------------------

function RoleSelector({
  roles, selectedRole, onSelect, dirtyRoles, search, onSearchChange,
  onCreateRole, onEditRole, onDeleteRole,
}: {
  roles: ApiRole[]; selectedRole: string; onSelect: (n: string) => void;
  dirtyRoles: string[]; search: string; onSearchChange: (v: string) => void;
  onCreateRole: () => void;
  onEditRole: (role: ApiRole) => void;
  onDeleteRole: (role: ApiRole) => void;
}) {
  const q = search.trim().toLowerCase();
  const filtered = roles.filter(r =>
    r.display_name.toLowerCase().includes(q) || r.name.toLowerCase().includes(q));
  const system = filtered.filter(r => r.is_system);
  const custom = filtered.filter(r => !r.is_system);

  return (
    <div className="flex flex-col overflow-hidden rounded-none border border-border bg-background shrink-0 w-full lg:w-64" >
      <div className="px-4 pt-4 pb-3 border-b border-border shrink-0 space-y-2">
        <p className="text-[length:var(--data-table-detail-size)] font-semibold uppercase tracking-wider text-muted-foreground">Role Selector</p>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => onSearchChange(e.target.value)}
            placeholder="Filter roles…"
            className="h-8 pl-8 text-xs rounded-sm"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto py-1.5 px-1.5 min-h-0 max-h-64 lg:max-h-none">
        {system.length > 0 && <p className="px-2.5 pt-2 pb-1 text-[length:var(--data-table-detail-size)] font-semibold uppercase tracking-wider text-muted-foreground">System</p>}
        {system.map(r => (
          <RoleRow
            key={r.id}
            role={r}
            active={r.name === selectedRole}
            dirty={dirtyRoles.includes(r.name)}
            onClick={() => onSelect(r.name)}
            onEdit={() => onEditRole(r)}
            onDelete={() => onDeleteRole(r)}
          />
        ))}
        {custom.length > 0 && <p className="px-2.5 pt-3 pb-1 text-[length:var(--data-table-detail-size)] font-semibold uppercase tracking-wider text-muted-foreground">Custom</p>}
        {custom.map(r => (
          <RoleRow
            key={r.id}
            role={r}
            active={r.name === selectedRole}
            dirty={dirtyRoles.includes(r.name)}
            onClick={() => onSelect(r.name)}
            onEdit={() => onEditRole(r)}
            onDelete={() => onDeleteRole(r)}
          />
        ))}
        {filtered.length === 0 && (
          <p className="px-3 py-8 text-center text-[length:var(--ui-control-size)] text-muted-foreground">No roles match &quot;{search}&quot;</p>
        )}
      </div>
      <div className="p-2 border-t border-border">
        <Button
          size="sm"
          variant="outline"
          className="w-full gap-1.5 text-xs h-8"
          onClick={onCreateRole}
        >
          <Plus className="h-3.5 w-3.5" />
          Create Role
        </Button>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// Create / Edit Role Modals
// ----------------------------------------------------------------------

function CreateRoleModal({
  open,
  onOpenChange,
  onSave,
  isSaving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (data: { name: string; description: string }) => Promise<void>;
  isSaving: boolean;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => { if (open) setFailure(null); }, [open]);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setFailure(null);
    try { await onSave({ name: name.trim(), description: description.trim() }); }
    catch (error) { setFailure(parseApiError(error).message); return; }
    setName("");
    setDescription("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!isSaving) onOpenChange(value); }}>
      <DialogContent className="sm:max-w-md font-sidebar rounded-sm data-[state=open]:animate-none data-[state=closed]:animate-none" showCloseButton={!isSaving} onEscapeKeyDown={(event) => { if (isSaving) event.preventDefault(); }} onInteractOutside={(event) => { if (isSaving) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            Create New Role
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-foreground">Role Name *</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Finance Officer"
              aria-label="Role name"
              maxLength={100}
              className="h-9 text-sm"
              disabled={isSaving}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-foreground">Description</Label>
            <Textarea
              aria-label="Role description"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description..."
              className="resize-none h-20 text-sm"
              disabled={isSaving}
            />
          </div>
        </div>
        {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" size="sm" disabled={isSaving}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!name.trim() || isSaving}
            style={{ backgroundColor: ACCENT, color: "var(--primary-foreground)" }}
          >
            {isSaving ? <AppLoader variant="inline" label="" className="text-inherit mr-1" /> : null}
            Create Role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditRoleModal({
  open,
  onOpenChange,
  role,
  onSave,
  isSaving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: ApiRole | null;
  onSave: (data: { id: number; display_name: string; description: string }) => Promise<void>;
  isSaving: boolean;
}) {
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => { if (open) setFailure(null); }, [open]);

  useEffect(() => {
    if (role) {
      setDisplayName(role.display_name);
      setDescription(role.description || "");
    }
  }, [role, open]);

  const handleSubmit = async () => {
    if (!role || !displayName.trim()) return;
    setFailure(null);
    try { await onSave({
      id: role.id,
      display_name: displayName.trim(),
      description: description.trim(),
    }); } catch (error) { setFailure(parseApiError(error).message); return; }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!isSaving) onOpenChange(value); }}>
      <DialogContent className="sm:max-w-md font-sidebar rounded-sm data-[state=open]:animate-none data-[state=closed]:animate-none" showCloseButton={!isSaving} onEscapeKeyDown={(event) => { if (isSaving) event.preventDefault(); }} onInteractOutside={(event) => { if (isSaving) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-primary" />
            Edit Role
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-foreground">Display Name *</Label>
            <Input
              aria-label="Role display name"
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter display name"
              className="h-9 text-sm"
              disabled={isSaving}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-foreground">Description</Label>
            <Textarea
              aria-label="Role description"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description..."
              className="resize-none h-20 text-sm"
              disabled={isSaving}
            />
          </div>
        </div>
        {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" size="sm" disabled={isSaving}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!displayName.trim() || isSaving}
            style={{ backgroundColor: ACCENT, color: "var(--primary-foreground)" }}
          >
            {isSaving ? <AppLoader variant="inline" label="" className="text-inherit mr-1" /> : null}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteRoleConfirmModal({
  open,
  role,
  onOpenChange,
  onConfirm,
  isDeleting,
}: {
  open: boolean;
  role: ApiRole | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void>;
  isDeleting: boolean;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => { setFailure(null); }, [open, role]);
  if (!role) return null;
  return (
    <AlertDialog open={open} onOpenChange={value => { if (!isDeleting) onOpenChange(value); }}>
      <AlertDialogContent className="font-sidebar rounded-sm data-[state=open]:animate-none data-[state=closed]:animate-none">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-destructive" />
            Delete &quot;{role.display_name}&quot;?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This role will be permanently removed. Users assigned to this role will lose all associated permissions.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive hover:bg-destructive text-brand-contrast border-0"
            onClick={async event => { event.preventDefault(); setFailure(null); try { await onConfirm(); } catch (error) { setFailure(parseApiError(error).message); } }}
            disabled={isDeleting}
          >
            {isDeleting ? <AppLoader variant="inline" label="" className="text-inherit mr-1" /> : null}
            Delete Role
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ----------------------------------------------------------------------
// UnsavedChangesPanel, MatrixLegend (unchanged)
// ----------------------------------------------------------------------



function DiscardConfirmModal({
  open, dirtyCount, onOpenChange, onConfirm,
}: {
  open: boolean; dirtyCount: number;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="font-sidebar rounded-sm data-[state=open]:animate-none data-[state=closed]:animate-none">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <X className="h-4 w-4 text-destructive" />
            Discard {dirtyCount} change{dirtyCount !== 1 ? "s" : ""}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            All unsaved permission changes will be permanently discarded and cannot be recovered.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction className="bg-destructive hover:bg-destructive text-brand-contrast border-0" onClick={onConfirm}>
            Discard all changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function AccessManagerPage() {
  const hook = useAccessMatrix();
  const { data } = hook;

  const [selectedRole, setSelectedRole]         = useState("");
  const [selectedModule, setSelectedModule]     = useState("");
  const [roleSearch, setRoleSearch]             = useState("");
  const [permSearch, setPermSearch]             = useState("");
  const [showChangedOnly, setShowChangedOnly]   = useState(false);
  const [discardModalOpen, setDiscardModalOpen] = useState(false);

  // Role CRUD modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<ApiRole | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingRole, setDeletingRole] = useState<ApiRole | null>(null);

  useEffect(() => {
    if (data && (!selectedRole || !data.roles.some((role) => role.name === selectedRole))) {
      const firstAssignable = data.roles.find(r => !r.locked) ?? data.roles[0];
      if (firstAssignable) setSelectedRole(firstAssignable.name);
    }
    if (data && selectedModule && !data.modules.some(module => module.module === selectedModule)) {
      setSelectedModule("");
    }
  }, [data, selectedRole, selectedModule]);

  const selectedRoleObj = data?.roles.find(r => r.name === selectedRole);
  const isLocked = !selectedRoleObj || selectedRoleObj.locked || hook.isSaving;

  useEffect(() => {
    if (!hook.isDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hook.isDirty]);

  const allRows = useMemo(() => (data ? buildRows(data.modules) : []), [data]);
  const columns = useMemo(() => buildColumns(data?.actions ?? []), [data?.actions]);

  const filteredRows = useMemo(() => {
    let rows = selectedModule ? allRows.filter(r => r.moduleKey === selectedModule) : allRows;
    const q = permSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter(r =>
        r.groupLabel.toLowerCase().includes(q) || r.moduleLabel.toLowerCase().includes(q) ||
        r.allPermissionNames.some(n => n.toLowerCase().includes(q))
      );
    }
    if (showChangedOnly) {
      rows = rows.filter(r =>
        r.allPermissionNames.some(n => hook.isChanged(selectedRole, n))
      );
    }
    return rows;
  }, [allRows, selectedModule, permSearch, showChangedOnly, selectedRole, hook]);

  const handleDiscard = useCallback(() => {
    hook.discard();
    setDiscardModalOpen(false);
    setShowChangedOnly(false);
  }, [hook]);

  // Role CRUD handlers
  const handleCreateRole = async (data: { name: string; description: string }) => {
    const created = await hook.createMutation.mutateAsync({
      name: data.name,
      description: data.description,
      permissions: [], // will set via matrix later
    });
    setRoleSearch("");
    await hook.refetch();
    if (created?.name) setSelectedRole(created.name);
  };

  const handleEditRole = async (data: { id: number; display_name: string; description: string }) => {
    await hook.updateMutation.mutateAsync({
      id: data.id,
      display_name: data.display_name,
      description: data.description,
    });
  };

  const handleDeleteRole = async () => {
    if (!deletingRole) return;
    await hook.deleteMutation.mutateAsync(deletingRole.id);
    // If deleted role was selected, reset selection
    if (selectedRole === deletingRole.name && data) {
      const firstAssignable = data.roles.find(r => !r.locked && r.id !== deletingRole.id) ?? data.roles[0];
      if (firstAssignable) setSelectedRole(firstAssignable.name);
    }
    setDeleteModalOpen(false);
    setDeletingRole(null);
  };

  if (hook.isError) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-3 text-muted-foreground">
        <AlertTriangle className="h-6 w-6" />
        <p className="text-sm">Could not load the access matrix.</p>
        <Button size="sm" variant="outline" onClick={() => hook.refetch()}>Retry</Button>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="w-full min-w-0 font-sidebar text-foreground space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-2xl font-semibold tracking-tight">Role permissions</h1><p className="mt-1 text-sm text-muted-foreground">Choose a role, then manage its access. Changes apply when saved.</p></div>
          <Button variant="outline" size="sm" className="rounded-none" onClick={() => hook.refetch()} disabled={hook.isFetching || hook.isSaving}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
        </header>
        {hook.isLoading ? <AppLoader variant="page" label="Loading role permissions…" /> : <>
        <div className="flex flex-col lg:flex-row gap-4 min-h-0 lg:h-[min(680px,calc(100dvh-240px))] lg:min-h-[440px]">
          <RoleSelector roles={data?.roles ?? []} selectedRole={selectedRole} onSelect={setSelectedRole} dirtyRoles={hook.dirtyRoles} search={roleSearch} onSearchChange={setRoleSearch} onCreateRole={() => setCreateModalOpen(true)} onEditRole={role => { setEditingRole(role); setEditModalOpen(true); }} onDeleteRole={role => { setDeletingRole(role); setDeleteModalOpen(true); }} />
          <section aria-label="Permission editor" className="flex flex-col min-w-0 flex-1 border border-border bg-background min-h-[440px]">
            <div className="p-4 border-b border-border flex flex-wrap gap-3 justify-between items-start">
              <div className="min-w-0"><h2 className="font-semibold text-base">{selectedRoleObj?.display_name ?? "Select a role"}</h2><p className="text-xs text-muted-foreground mt-1">{selectedRoleObj ? `${selectedRoleObj.users_count} users · ${allRows.reduce((n, row) => n + row.allPermissionNames.filter(p => hook.isEnabled(selectedRole, p)).length, 0)} permissions granted` : "Create a role to get started."}</p></div>
              {selectedRoleObj?.locked && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />Read only</span>}
            </div>
            <div className="p-3 border-b border-border flex flex-wrap items-center gap-3">
              <SearchableSelect aria-label="Module" icon={LayoutGrid} value={selectedModule} onChange={setSelectedModule} options={(data?.modules ?? []).map(m => ({value:m.module,label:m.label}))} allowAll allLabel="All modules" allValue="" placeholder="All modules" className="rounded-none h-9" widthClass="w-full sm:w-56" />
              <div className="relative flex-1 min-w-[180px]"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input aria-label="Search permissions" value={permSearch} onChange={e => setPermSearch(e.target.value)} placeholder="Search permissions…" className="h-9 rounded-none pl-9" /></div>
              <div className="flex items-center gap-2"><Switch id="show-changed" checked={showChangedOnly} onCheckedChange={setShowChangedOnly} disabled={!hook.isDirty} /><Label htmlFor="show-changed" className="text-xs">Changed only</Label></div>
            </div>
            <PermissionMatrix rows={filteredRows} columns={columns} selectedRole={selectedRole} isLocked={isLocked} isEnabled={hook.isEnabled} isChanged={hook.isChanged} onToggle={hook.toggle} isLoading={false} actionsCount={data?.actions.length ?? 0} />
            <div className="px-4 py-3 border-t border-border text-xs text-muted-foreground flex flex-wrap justify-between gap-2"><span>{filteredRows.length} permission groups</span><span>✓ Granted · — Not applicable · Highlighted border: unsaved</span></div>
          </section>
        </div>
        <footer className="border border-border bg-muted/30 p-4 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
          <div><p className="text-sm font-medium">{hook.isDirty ? `${hook.dirtyCount} unsaved changes across ${hook.dirtyRoles.length} roles` : "All changes saved"}</p><p className="text-xs text-muted-foreground mt-1">{hook.isDirty ? "You can switch roles without losing your draft." : "Permission changes are saved only when you confirm."}</p>{hook.saveError && <p role="alert" className="text-sm text-destructive mt-2">{hook.saveError}</p>}</div>
          <div className="flex gap-2"><Button variant="outline" className="rounded-none" disabled={!hook.isDirty || hook.isSaving} onClick={() => setDiscardModalOpen(true)}>Discard</Button><Button className="rounded-none" disabled={!hook.isDirty || hook.isSaving} onClick={() => hook.save()}>{hook.isSaving ? <AppLoader variant="inline" label="Saving…" className="text-inherit" /> : "Save changes"}</Button></div>
        </footer>
        </>}
      </div>

      {/* Discard confirmation */}
      <DiscardConfirmModal
        open={discardModalOpen}
        dirtyCount={hook.dirtyCount}
        onOpenChange={setDiscardModalOpen}
        onConfirm={handleDiscard}
      />

      {/* Role CRUD modals */}
      <CreateRoleModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onSave={handleCreateRole}
        isSaving={hook.createMutation.isPending}
      />

      <EditRoleModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        role={editingRole}
        onSave={handleEditRole}
        isSaving={hook.updateMutation.isPending}
      />

      <DeleteRoleConfirmModal
        open={deleteModalOpen}
        role={deletingRole}
        onOpenChange={setDeleteModalOpen}
        onConfirm={handleDeleteRole}
        isDeleting={hook.deleteMutation.isPending}
      />
    </TooltipProvider>
  );
}
