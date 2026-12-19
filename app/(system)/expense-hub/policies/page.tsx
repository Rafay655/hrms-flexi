'use client';

import { showApiError } from "@/lib/error-toast";
import { useState, useMemo } from 'react';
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
import type { ExpensePolicy, ExpenseCategory, Paginated } from '@/types/expense-hub';
import { cn } from '@/lib/utils';

// ── Debounce hook ─────────────────────────────────────
// ── Types ──────────────────────────────────────────────
type Form = Partial<ExpensePolicy> & { category_uuid?: string | null };
const blank: Form = {
  name: '',
  is_active: true,
  is_blackout: false,
  max_amount_per_line: null,
  max_amount_per_claim: null,
  auto_approve_below: null,
  receipt_required_above: null,
  category_uuid: null,
};

const numField = (v: string | null | undefined): string => (v === null || v === undefined ? '' : String(v));

// ── Helpers ────────────────────────────────────────────
const getStatusBadge = (isActive: boolean) => {
  return isActive ? (
    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  );
};

const formatCurrency = (value: string | null) => {
  if (!value) return '—';
  return `PKR ${parseFloat(value).toLocaleString()}`;
};

// ── Main Component ────────────────────────────────────
export default function PoliciesPage() {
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

  // ── Fetch categories for dropdown ───────────────────
  const { data: catData } = useQuery<Paginated<ExpenseCategory>>({
    queryKey: ['expense-hub', 'categories', scope, 'active'],
    queryFn: () => expenseHubService.getCategories({ active_only: 1, per_page: 200 }),
  });
  const categories = catData?.items ?? [];

  // ── Build category map for name lookup by UUID ──────
  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((cat) => {
      map[cat.uuid] = cat.name;
    });
    return map;
  }, [categories]);

  const getCategoryName = (uuid: string | null) => {
    if (!uuid) return 'All categories';
    return categoryMap[uuid] || 'Unknown';
  };

  // ── Fetch policies ──────────────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery<Paginated<ExpensePolicy>>({
    queryKey: ['expense-hub', 'policies', scope, { page, perPage, search: debouncedSearch, status: statusFilter }],
    queryFn: () =>
      expenseHubService.getPolicies({
        page,
        per_page: perPage,
        search: debouncedSearch || undefined,
        is_active: statusFilter || undefined,
      }),
  });

  const policies = data?.items ?? [];
  const meta = data?.meta;
  const totalEntries = meta?.total ?? 0;
  const totalPages = meta?.last_page ?? 1;
  const currentPage = meta?.current_page ?? 1;

  // ── Mutations ───────────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expense-hub', 'policies'] });

  const createMutation = useMutation({
    mutationFn: (payload: Form) => {
      const body: Record<string, unknown> = {
        name: payload.name,
        category_id: payload.category_uuid || undefined, // service expects category_id as UUID
        max_amount_per_line: payload.max_amount_per_line || undefined,
        max_amount_per_claim: payload.max_amount_per_claim || undefined,
        auto_approve_below: payload.auto_approve_below || undefined,
        receipt_required_above: payload.receipt_required_above || undefined,
        is_blackout: payload.is_blackout,
        is_active: payload.is_active,
      };
      return expenseHubService.createPolicy(body);
    },
    onSuccess: () => { toast.success('Policy created.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not create policy.' }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: Form }) => {
      const body: Record<string, unknown> = {
        name: payload.name,
        category_id: payload.category_uuid || undefined,
        max_amount_per_line: payload.max_amount_per_line || undefined,
        max_amount_per_claim: payload.max_amount_per_claim || undefined,
        auto_approve_below: payload.auto_approve_below || undefined,
        receipt_required_above: payload.receipt_required_above || undefined,
        is_blackout: payload.is_blackout,
        is_active: payload.is_active,
      };
      return expenseHubService.updatePolicy(uuid, body);
    },
    onSuccess: () => { toast.success('Policy updated.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not update policy.' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.deletePolicy(uuid),
    onSuccess: () => { toast.success('Policy deleted.'); invalidate(); setDeleteItem(null); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not delete policy.' }),
  });

  // ── Modal state ─────────────────────────────────────
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<ExpensePolicy | null>(null);

  const [selectedPolicy, setSelectedPolicy] = useState<ExpensePolicy | null>(null);
  const [form, setForm] = useState<Form>({ ...blank });
  const [editUuid, setEditUuid] = useState<string | null>(null);

  const resetForm = () => {
    setForm({ ...blank });
    setEditUuid(null);
    setSelectedPolicy(null);
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
    setIsViewModalOpen(false);
  };

  const openCreate = () => {
    setForm({ ...blank });
    setEditUuid(null);
    setIsCreateModalOpen(true);
  };

  const openEdit = (policy: ExpensePolicy) => {
    setSelectedPolicy(policy);
    // For edit, we need to find the category UUID if there's a category_id.
    // Since we only have category_id (number) in the policy, we need to look it up.
    // But the policy type has category_id as number; we need to find the corresponding UUID.
    // We'll look up by the numeric id if available.
    // However, the categoryMap is by UUID, not by numeric id.
    // We'll build a map from numeric id to UUID if the API returns it.
    // The categories response may include 'id' as a numeric field.
    // We'll handle this by trying to find the category by matching the numeric id.
    // For simplicity, we'll store the category_uuid directly if we can find it.
    // We can search in categories for the matching id.
    const categoryId = policy.category_id;
    let categoryUuid: string | null = null;
    if (categoryId) {
      const found = categories.find((cat) => (cat as any).id === categoryId);
      if (found) categoryUuid = found.uuid;
    }
    setForm({
      ...policy,
      category_uuid: categoryUuid,
    });
    setEditUuid(policy.uuid);
    setIsEditModalOpen(true);
  };

  const openView = (policy: ExpensePolicy) => {
    setSelectedPolicy(policy);
    setIsViewModalOpen(true);
  };

  const handleSave = () => {
    if (!form.name) {
      toast.error('Policy name is required.');
      return;
    }
    if (editUuid) {
      updateMutation.mutate({ uuid: editUuid, payload: form });
    } else {
      createMutation.mutate(form);
    }
  };

  return (
    <ConfigListing title="Expense Policies" description="Manage claim limits and automatic approval thresholds." addLabel="Add policy"
      search={search} onSearch={value => { setSearch(value); setPage(1); }}
      filter={{ label: 'Status', value: statusFilter, options: [{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }], onChange: value => { setStatusFilter(value); setPage(1); } }}
      rows={policies} rowLabel={row => row.name}
      columns={[
        { key: 'name', label: 'Name', render: row => row.name },
        { key: 'line', label: 'Max per line', className: 'whitespace-nowrap text-right tabular-nums', render: row => formatCurrency(row.max_amount_per_line) },
        { key: 'claim', label: 'Max per claim', className: 'whitespace-nowrap text-right tabular-nums', render: row => formatCurrency(row.max_amount_per_claim) },
        { key: 'auto', label: 'Auto-approve below', className: 'whitespace-nowrap text-right tabular-nums', render: row => formatCurrency(row.auto_approve_below) },
        { key: 'status', label: 'Status', render: row => getStatusBadge(row.is_active) },
      ]}
      page={currentPage} pages={totalPages} total={totalEntries} size={perPage} onPage={setPage}
      onSize={size => { setPerPage(size); setPage(1); }}
      loading={isLoading} fetching={isFetching} failed={isError} refresh={() => void refetch()}
      onCreate={openCreate} onView={openView} onEdit={openEdit} onDelete={setDeleteItem}>
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-2xl [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
          <DialogHeader>
            <DialogTitle>Add Expense Policy</DialogTitle>
            <DialogDescription>Create a new expense policy.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label htmlFor="create-name" className="mb-2 block">Name</Label>
              <Input
                id="create-name"
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Travel Policy"
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="create-category" className="mb-2 block">Category (optional)</Label>
              <Select
                value={form.category_uuid || 'all'}
                onValueChange={(val) => {
                  setForm({
                    ...form,
                    category_uuid: val === 'all' ? null : val,
                  });
                }}
              >
                <SelectTrigger id="create-category" className="w-full">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.uuid} value={cat.uuid}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="create-line" className="mb-2 block">Max per line</Label>
                <Input
                  id="create-line"
                  type="number"
                  value={numField(form.max_amount_per_line)}
                  onChange={(e) => setForm({ ...form, max_amount_per_line: e.target.value || null })}
                  placeholder="e.g. 50000"
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="create-claim" className="mb-2 block">Max per claim</Label>
                <Input
                  id="create-claim"
                  type="number"
                  value={numField(form.max_amount_per_claim)}
                  onChange={(e) => setForm({ ...form, max_amount_per_claim: e.target.value || null })}
                  placeholder="e.g. 200000"
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="create-auto" className="mb-2 block">Auto-approve below</Label>
                <Input
                  id="create-auto"
                  type="number"
                  value={numField(form.auto_approve_below)}
                  onChange={(e) => setForm({ ...form, auto_approve_below: e.target.value || null })}
                  placeholder="e.g. 10000"
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="create-receipt" className="mb-2 block">Receipt required above</Label>
                <Input
                  id="create-receipt"
                  type="number"
                  value={numField(form.receipt_required_above)}
                  onChange={(e) => setForm({ ...form, receipt_required_above: e.target.value || null })}
                  placeholder="e.g. 5000"
                  className="w-full"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="create-blackout" className="mb-0">Blackout (not claimable)</Label>
              <Switch
                id="create-blackout"
                checked={!!form.is_blackout}
                onCheckedChange={(v) => setForm({ ...form, is_blackout: v })}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="create-active" className="mb-0">Active</Label>
              <Switch
                id="create-active"
                checked={!!form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={!form.name || createMutation.isPending}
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
            <DialogTitle>Edit Policy</DialogTitle>
            <DialogDescription>Update the policy details.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label htmlFor="edit-name" className="mb-2 block">Name</Label>
              <Input
                id="edit-name"
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="edit-category" className="mb-2 block">Category (optional)</Label>
              <Select
                value={form.category_uuid || 'all'}
                onValueChange={(val) => {
                  setForm({
                    ...form,
                    category_uuid: val === 'all' ? null : val,
                  });
                }}
              >
                <SelectTrigger id="edit-category" className="w-full">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.uuid} value={cat.uuid}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-line" className="mb-2 block">Max per line</Label>
                <Input
                  id="edit-line"
                  type="number"
                  value={numField(form.max_amount_per_line)}
                  onChange={(e) => setForm({ ...form, max_amount_per_line: e.target.value || null })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="edit-claim" className="mb-2 block">Max per claim</Label>
                <Input
                  id="edit-claim"
                  type="number"
                  value={numField(form.max_amount_per_claim)}
                  onChange={(e) => setForm({ ...form, max_amount_per_claim: e.target.value || null })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="edit-auto" className="mb-2 block">Auto-approve below</Label>
                <Input
                  id="edit-auto"
                  type="number"
                  value={numField(form.auto_approve_below)}
                  onChange={(e) => setForm({ ...form, auto_approve_below: e.target.value || null })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="edit-receipt" className="mb-2 block">Receipt required above</Label>
                <Input
                  id="edit-receipt"
                  type="number"
                  value={numField(form.receipt_required_above)}
                  onChange={(e) => setForm({ ...form, receipt_required_above: e.target.value || null })}
                  className="w-full"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="edit-blackout" className="mb-0">Blackout (not claimable)</Label>
              <Switch
                id="edit-blackout"
                checked={!!form.is_blackout}
                onCheckedChange={(v) => setForm({ ...form, is_blackout: v })}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="edit-active" className="mb-0">Active</Label>
              <Switch
                id="edit-active"
                checked={!!form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={!form.name || updateMutation.isPending}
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
            <DialogTitle>Policy Details</DialogTitle>
            <DialogDescription>Read-only view of the policy.</DialogDescription>
          </DialogHeader>
          {selectedPolicy && (
            <div className="grid gap-3 py-4">
              <div>
                <Label className="text-muted-foreground mb-2 block">Name</Label>
                <p className="font-medium">{selectedPolicy.name}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Category</Label>
                <p className="font-medium">{getCategoryName(selectedPolicy.uuid)}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-muted-foreground mb-2 block">Max per line</Label>
                  <p className="font-medium">{formatCurrency(selectedPolicy.max_amount_per_line)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground mb-2 block">Max per claim</Label>
                  <p className="font-medium">{formatCurrency(selectedPolicy.max_amount_per_claim)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground mb-2 block">Auto-approve below</Label>
                  <p className="font-medium">{formatCurrency(selectedPolicy.auto_approve_below)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground mb-2 block">Receipt required above</Label>
                  <p className="font-medium">{formatCurrency(selectedPolicy.receipt_required_above)}</p>
                </div>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Blackout</Label>
                <p className="font-medium">{selectedPolicy.is_blackout ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Status</Label>
                <p className="font-medium">{getStatusBadge(selectedPolicy.is_active)}</p>
              </div>
              {selectedPolicy.valid_from && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Valid From</Label>
                  <p className="font-medium">{new Date(selectedPolicy.valid_from).toLocaleDateString()}</p>
                </div>
              )}
              {selectedPolicy.valid_to && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Valid To</Label>
                  <p className="font-medium">{new Date(selectedPolicy.valid_to).toLocaleDateString()}</p>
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
            <AlertDialogTitle>Delete Policy?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteItem?.name} will be permanently removed.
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
