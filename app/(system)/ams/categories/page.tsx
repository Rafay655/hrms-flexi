'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Plus,
  Pencil,
  Trash2,
  MoreVertical,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { FilterChips, type FilterChip } from '@/components/ams/FilterChips';
import { CategoryDialog, type CategoryValues } from '@/components/ams/CategoryDialog';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { SortHeader } from '@/components/ams/SortHeader';
import type { SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { initialSort } from '@/lib/ams-sort';
import { amsService } from '@/services/ams.service';
import type { AmsCategory, PageMeta } from '@/types/ams.types';

// ── Response type for categories endpoint ─────────────
interface CategoriesResponse {
  data: AmsCategory[];
  meta: PageMeta;
}

// ── Debounce hook ─────────────────────────────────────
function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}


const DEPRECIATION_LABELS: Record<string, string> = {
  straight_line: 'Straight Line',
  wdv: 'Written Down Value',
  none: 'None',
};

// ── Helpers ────────────────────────────────────────────
const getStatusBadge = (isActive: boolean) => {
  if (isActive) {
    return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>;
  }
  return <Badge variant="secondary">Inactive</Badge>;
};

// ── Main Component ────────────────────────────────────
export default function AmsCategoriesPage() {
  const queryClient = useQueryClient();
  const can = useAmsCan();

  // ── Query params ────────────────────────────────────
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 10, [10, 15, 25, 50, 100]));
  const [search, setSearch] = useState(() => urlText('q'));
  const [sort, setSort] = useState<SortState>(() => initialSort(['code', 'name']));
  const debouncedSearch = useDebounced(search, 400);
  const [statusFilter, setStatusFilter] = useState(() => urlText('status'));
  useUrlSync({ q: debouncedSearch, status: statusFilter, sort, page, per: perPage }, { q: '', status: '', sort: '', page: 1, per: 10 });

  // ── Fetch data ──────────────────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery<CategoriesResponse>({
    queryKey: ['ams', 'categories', { page, perPage, search: debouncedSearch, status: statusFilter, sort }],
    queryFn: async () => {
      const response = await amsService.getCategories({
        page,
        per_page: perPage,
        search: debouncedSearch || undefined,
        active_only: statusFilter === 'active' ? true : undefined,
        sort: sort || undefined,
      });
      return response as CategoriesResponse;
    },
  });

  const categories = data?.data ?? [];
  const meta = data?.meta;
  const totalEntries = meta?.total ?? 0;
  const totalPages = meta?.last_page ?? 1;
  const currentPage = meta?.current_page ?? 1;

  // ── Mutations ───────────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['ams', 'categories'] });

  // One dialog serves create and edit. A server complaint stays in the open dialog, under its field, with everything typed kept.
  const [dialog, setDialog] = useState<{ category?: AmsCategory } | null>(null);
  const [dialogError, setDialogError] = useState<ParsedApiError | null>(null);
  const closeDialog = () => { setDialog(null); setDialogError(null); };

  const createMutation = useMutation({
    mutationFn: (payload: CategoryValues) => amsService.createCategory(payload),
    onSuccess: () => { toast.success('Category created.'); invalidate(); closeDialog(); },
    onError: (e: unknown) => setDialogError(parseApiError(e)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: CategoryValues }) =>
      amsService.updateCategory(uuid, payload),
    onSuccess: () => { toast.success('Category updated.'); invalidate(); closeDialog(); },
    onError: (e: unknown) => setDialogError(parseApiError(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => amsService.deleteCategory(uuid),
    onSuccess: () => { toast.success('Category deleted.'); invalidate(); setDeleteItem(null); },
    onError: () => toast.error('Could not delete category.'),
  });

  // ── Modal state ─────────────────────────────────────
  const [deleteItem, setDeleteItem] = useState<AmsCategory | null>(null);
  const openCreate = () => { setDialogError(null); setDialog({}); };
  const openEdit = (category: AmsCategory) => { setDialogError(null); setDialog({ category }); };

  const chips: FilterChip[] = [
    ...(debouncedSearch ? [{ key: 'q', label: `Search: “${debouncedSearch}”`, clear: () => setSearch('') }] : []),
    ...(statusFilter ? [{ key: 'status', label: 'Status: Active only', clear: () => setStatusFilter('') }] : []),
  ];
  const clearAllFilters = () => { setSearch(''); setStatusFilter(''); setPage(1); };

  const showingFrom = totalEntries > 0 ? (currentPage - 1) * perPage + 1 : 0;
  const showingTo = totalEntries > 0 ? Math.min(currentPage * perPage, totalEntries) : 0;

  return (
    <div className="p-3">
      <Card className="border border-gray-100 shadow-sm">
        <CardHeader className="border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900">
                Asset Categories
              </CardTitle>
              <p className="text-sm text-gray-500 mt-1">
                {totalEntries.toLocaleString()} categories • Depreciation rules and asset classification
              </p>
              {!can.manageCategories && <p className="text-xs text-gray-500 mt-1" data-testid="read-only-note">You can view categories but not change them.</p>}
            </div>
            {can.manageCategories && (
              <Button
                className="bg-[#1E1B4B] hover:bg-[#2A2675] gap-2"
                onClick={openCreate}
                disabled={createMutation.isPending}
              >
                <Plus className="h-4 w-4" /> New Category
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search by code or name..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="pl-10 border-gray-300 focus:border-[#1E1B4B] focus:ring-[#1E1B4B]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">Status</span>
              <Select value={statusFilter || 'all'} onValueChange={(val) => { setStatusFilter(val === 'all' ? '' : val); setPage(1); }}>
                <SelectTrigger className="w-36 border-gray-300">
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="active">Active only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-sm text-gray-600">Show</span>
              <Select
                value={perPage.toString()}
                onValueChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-20 border-gray-300">
                  <SelectValue placeholder="10" />
                </SelectTrigger>
                <SelectContent>
                  {[10, 25, 50, 100].map((size) => (
                    <SelectItem key={size} value={size.toString()}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-gray-600">entries</span>
            </div>
          </div>

          <FilterChips chips={chips} onClearAll={clearAllFilters} onChange={() => setPage(1)} />

          {/* Stats Bar */}
          <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="text-sm">
                <span className="text-gray-600">Showing</span>
                <span className="font-semibold mx-1 text-gray-900">
                  {showingFrom.toLocaleString()}
                </span>
                <span className="text-gray-600">to</span>
                <span className="font-semibold mx-1 text-gray-900">
                  {showingTo.toLocaleString()}
                </span>
                <span className="text-gray-600">of</span>
                <span className="font-semibold mx-1 text-gray-900">
                  {totalEntries.toLocaleString()}
                </span>
                <span className="text-gray-600">entries</span>
              </div>
              {(isLoading || isFetching) && (
                <Badge variant="outline" className="gap-1 border-blue-200 bg-blue-50">
                  <div className="h-3 w-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  Loading...
                </Badge>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider w-12">SR. NO.</th>
                    <SortHeader label="Code" sortKey="code" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                    <SortHeader label="Name" sortKey="name" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                    <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">DEPRECIATION</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">USEFUL LIFE</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">REQUIRES SERIAL</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">STATUS</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {isLoading ? (
                    <tr><td colSpan={8} className="p-0" data-testid="categories-loading"><LoadingSkeleton rows={6} /></td></tr>
                  ) : isError ? (
                    <tr><td colSpan={8} className="py-10 text-center text-sm text-red-700" role="alert">
                      Could not load categories. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
                    </td></tr>
                  ) : categories.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-gray-600" data-testid="categories-empty">
                        {chips.length > 0
                          ? <>No categories match. <button type="button" className="text-blue-700 underline" onClick={clearAllFilters}>Clear all filters</button></>
                          : <>No categories yet. A category sets the depreciation rules for the assets in it. {can.manageCategories && <button type="button" className="text-blue-700 underline" onClick={openCreate}>Create the first category</button>}</>}
                      </td>
                    </tr>
                  ) : (
                    categories.map((category, index) => {
                      const sr = (currentPage - 1) * perPage + index + 1;
                      return (
                        <tr key={category.uuid} className="hover:bg-gray-50 transition-colors group">
                          <td className="py-4 px-6 text-sm text-gray-500">{sr}</td>
                          <td className="py-4 px-6 text-sm font-mono font-medium text-[#1E1B4B]">
                            {category.code}
                          </td>
                          <td className="py-4 px-6 text-sm font-medium text-gray-900">
                            {category.name}
                          </td>
                          <td className="py-4 px-6 text-sm text-gray-700">
                            {DEPRECIATION_LABELS[category.depreciation_method] ?? category.depreciation_method}
                          </td>
                          <td className="py-4 px-6 text-sm text-gray-700">
                            {category.useful_life_years} yrs
                          </td>
                          <td className="py-4 px-6 text-sm">
                            <Badge variant={category.requires_serial ? 'default' : 'secondary'}>
                              {category.requires_serial ? 'Required' : 'Optional'}
                            </Badge>
                          </td>
                          <td className="py-4 px-6 text-sm">{getStatusBadge(category.is_active)}</td>
                          <td className="py-4 px-6 text-right">
                            {can.manageCategories && (
<DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${category.name}`}>
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => openEdit(category)}>
                                  <Pencil className="mr-2 h-3.5 w-3.5" /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setDeleteItem(category)}
                                  className="text-red-600"
                                >
                                  <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {!isLoading && categories.length > 0 && (
              <div className="border-t border-gray-200 bg-gray-50 px-6 py-4">
                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="text-sm text-gray-600">
                    Page <span className="font-semibold text-gray-900">{currentPage}</span> of{' '}
                    <span className="font-semibold text-gray-900">{totalPages}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(1)}
                      disabled={currentPage === 1}
                      className="border-gray-300"
                    >
                      <ChevronsLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(Math.max(1, currentPage - 1))}
                      disabled={currentPage === 1}
                      className="border-gray-300"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>

                    <div className="flex items-center space-x-1 mx-2">
                      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum;
                        if (totalPages <= 5) pageNum = i + 1;
                        else if (currentPage <= 3) pageNum = i + 1;
                        else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                        else pageNum = currentPage - 2 + i;

                        return (
                          <Button
                            key={pageNum}
                            variant={currentPage === pageNum ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setPage(pageNum)}
                            className={
                              currentPage === pageNum
                                ? 'bg-[#1E1B4B] hover:bg-[#2A2675] border-[#1E1B4B]'
                                : 'border-gray-300 hover:bg-gray-100'
                            }
                          >
                            {pageNum}
                          </Button>
                        );
                      })}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                      disabled={currentPage === totalPages}
                      className="border-gray-300"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="border-gray-300"
                    >
                      <ChevronsRight className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="text-sm text-gray-600">
                    <span className="font-semibold text-gray-900">{showingFrom.toLocaleString()}</span>
                    {' - '}
                    <span className="font-semibold text-gray-900">{showingTo.toLocaleString()}</span>
                    {' of '}
                    <span className="font-semibold text-gray-900">{totalEntries.toLocaleString()}</span>
                    {' entries'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {dialog && (
        <CategoryDialog
          key={dialog.category?.uuid ?? "new"}
          category={dialog.category}
          saving={createMutation.isPending || updateMutation.isPending}
          error={dialogError}
          onClose={closeDialog}
          onSubmit={(values) => (dialog.category ? updateMutation.mutate({ uuid: dialog.category.uuid, payload: values }) : createMutation.mutate(values))}
        />
      )}

      {/* ── Delete Confirmation ──────────────────────────── */}
      <AlertDialog open={deleteItem !== null} onOpenChange={(open) => !open && setDeleteItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Category?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteItem?.name} will be permanently removed. Existing assets keep their category reference.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteItem && deleteMutation.mutate(deleteItem.uuid)}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
