'use client';

import { showApiError } from "@/lib/error-toast";
import { useState } from 'react';
import { useDebouncedValue } from '@/lib/use-expense-list';
import { useModuleScope } from '@/hooks/use-module-visibility';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfigListing } from '../components/config-listing';
import { expenseHubService } from '@/services/expense-hub';
import type { ExpenseCategory, PageMeta } from '@/types/expense-hub';
import { cn } from '@/lib/utils';

// ── Response type for categories endpoint ─────────────
interface CategoriesResponse {
  data: ExpenseCategory[];
  meta: PageMeta;
}

// ── Debounce hook ─────────────────────────────────────
// ── Types ──────────────────────────────────────────────
type Form = Partial<ExpenseCategory>;
const blank: Form = { code: '', name: '', receipt_required: false, is_blackout: false, status: 'active' };

// ── Helpers ────────────────────────────────────────────
const getStatusBadge = (status: string) => {
  if (status === 'active') {
    return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>;
  }
  return <Badge variant="secondary">Inactive</Badge>;
};

// ── Main Component ────────────────────────────────────
export default function CategoriesPage() {
  const { scope } = useModuleScope();
  return <CompanyListing key={scope} scope={scope} />;
}

function CompanyListing({ scope }: { scope: string }) {
  const queryClient = useQueryClient();

  // ── Query params ────────────────────────────────────
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [statusFilter, setStatusFilter] = useState('');

  // ── Fetch data ──────────────────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery<CategoriesResponse>({
    queryKey: ['expense-hub', 'categories', scope, { page, perPage, search: debouncedSearch, status: statusFilter }],
    queryFn: async () => {
      const response = await expenseHubService.getCategories({
        page,
        per_page: perPage,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
      });
      // If response is Paginated<ExpenseCategory> (items, meta), map to {data, meta}
      if (response && 'items' in response) {
        return {
          data: response.items,
          meta: response.meta,
        };
      }
      // If response already has data and meta, return as is
      return response as CategoriesResponse;
    },
  });

  const categories = data?.data ?? [];
  const meta = data?.meta;
  const totalEntries = meta?.total ?? 0;
  const totalPages = meta?.last_page ?? 1;
  const currentPage = meta?.current_page ?? 1;

  // ── Mutations ───────────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expense-hub', 'categories'] });

  const createMutation = useMutation({
    mutationFn: (payload: Form) => expenseHubService.createCategory(payload),
    onSuccess: () => { toast.success('Category created.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not create category.' }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: Form }) =>
      expenseHubService.updateCategory(uuid, payload),
    onSuccess: () => { toast.success('Category updated.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not update category.' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.deleteCategory(uuid),
    onSuccess: () => { toast.success('Category deleted.'); invalidate(); setDeleteItem(null); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not delete category.' }),
  });

  // ── Modal state ─────────────────────────────────────
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<ExpenseCategory | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | null>(null);
  const [form, setForm] = useState<Form>({ ...blank });
  const [editUuid, setEditUuid] = useState<string | null>(null);

  const resetForm = () => {
    setForm({ ...blank });
    setEditUuid(null);
    setSelectedCategory(null);
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
    setIsViewModalOpen(false);
  };

  const openCreate = () => {
    setForm({ ...blank });
    setEditUuid(null);
    setIsCreateModalOpen(true);
  };

  const openEdit = (category: ExpenseCategory) => {
    setSelectedCategory(category);
    setForm({ ...category });
    setEditUuid(category.uuid);
    setIsEditModalOpen(true);
  };

  const openView = (category: ExpenseCategory) => {
    setSelectedCategory(category);
    setIsViewModalOpen(true);
  };

  const handleSave = () => {
    if (!form.code || !form.name) {
      toast.error('Code and name are required.');
      return;
    }
    if (editUuid) {
      updateMutation.mutate({ uuid: editUuid, payload: form });
    } else {
      createMutation.mutate(form);
    }
  };

  return (
    <ConfigListing title="Expense Categories" description="Set up expense codes, receipt requirements and blackout rules." addLabel="Add category"
      search={search} onSearch={value => { setSearch(value); setPage(1); }}
      filter={{ label: 'Status', value: statusFilter, options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }], onChange: value => { setStatusFilter(value); setPage(1); } }}
      rows={categories} rowLabel={row => row.name}
      columns={[
        { key: 'code', label: 'Code', render: row => row.code },
        { key: 'name', label: 'Name', render: row => row.name },
        { key: 'receipt', label: 'Receipt', render: row => row.receipt_required ? 'Required' : 'Optional' },
        { key: 'blackout', label: 'Blackout', render: row => row.is_blackout ? 'Yes' : '—' },
        { key: 'status', label: 'Status', render: row => getStatusBadge(row.status) },
      ]}
      page={currentPage} pages={totalPages} total={totalEntries} size={perPage} onPage={setPage}
      onSize={size => { setPerPage(size); setPage(1); }}
      loading={isLoading} fetching={isFetching} failed={isError} refresh={() => void refetch()}
      onCreate={openCreate} onView={openView} onEdit={openEdit} onDelete={setDeleteItem}>
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-2xl [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
          <DialogHeader>
            <DialogTitle>Add Expense Category</DialogTitle>
            <DialogDescription>Create a new expense category.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="create-code" className="mb-2">Code</Label>
                <Input
                  id="create-code"
                  value={form.code || ''}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="e.g. TRAVEL"
                />
              </div>
              <div>
                <Label htmlFor="create-name " className="mb-2">Name</Label>
                <Input
                  id="create-name"
                  value={form.name || ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Travel Expenses"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="create-receipt">Receipt Required</Label>
              <Switch
                id="create-receipt"
                checked={!!form.receipt_required}
                onCheckedChange={(v) => setForm({ ...form, receipt_required: v })}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="create-blackout">Blackout (not claimable)</Label>
              <Switch
                id="create-blackout"
                checked={!!form.is_blackout}
                onCheckedChange={(v) => setForm({ ...form, is_blackout: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={!form.code || !form.name || createMutation.isPending}
              className="bg-primary hover:bg-primary/90"
            >
              {createMutation.isPending ? 'Creating...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Modal ────────────────────────────────────── */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-2xl [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
          <DialogHeader>
            <DialogTitle>Edit Category</DialogTitle>
            <DialogDescription>Update the category details.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-code" className="mb-2">Code</Label>
                <Input
                  id="edit-code"
                  value={form.code || ''}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="edit-name" className="mb-2">Name</Label>
                <Input
                  id="edit-name"
                  value={form.name || ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="edit-receipt" className="mb-2">Receipt Required</Label>
              <Switch
                id="edit-receipt"
                checked={!!form.receipt_required}
                onCheckedChange={(v) => setForm({ ...form, receipt_required: v })}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="edit-blackout" className="mb-2">Blackout (not claimable)</Label>
              <Switch
                id="edit-blackout"
                checked={!!form.is_blackout}
                onCheckedChange={(v) => setForm({ ...form, is_blackout: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={!form.code || !form.name || updateMutation.isPending}
              className="bg-primary hover:bg-primary/90"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── View Modal ────────────────────────────────────── */}
      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-2xl [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
          <DialogHeader>
            <DialogTitle>Category Details</DialogTitle>
            <DialogDescription>Read-only view of the category.</DialogDescription>
          </DialogHeader>
          {selectedCategory && (
            <div className="grid gap-3 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-muted-foreground">Code</Label>
                  <p className="font-medium">{selectedCategory.code}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Name</Label>
                  <p className="font-medium">{selectedCategory.name}</p>
                </div>
              </div>
              <div>
                <Label className="text-muted-foreground">Description</Label>
                <p className="font-medium">{selectedCategory.description || '—'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Receipt Required</Label>
                <p className="font-medium">{selectedCategory.receipt_required ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Blackout</Label>
                <p className="font-medium">{selectedCategory.is_blackout ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Status</Label>
                <p className="font-medium">{getStatusBadge(selectedCategory.status)}</p>
              </div>
              {selectedCategory.created_at && (
                <div>
                  <Label className="text-muted-foreground">Created At</Label>
                  <p className="font-medium">{new Date(selectedCategory.created_at).toLocaleString()}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation ──────────────────────────── */}
      <AlertDialog open={deleteItem !== null} onOpenChange={(open) => !open && setDeleteItem(null)}>
        <AlertDialogContent className="rounded-none font-sidebar [&_button]:rounded-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Category?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteItem?.name} will be permanently removed. Claims already using this category are unaffected.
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
    </ConfigListing>
  );
}
