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
import { currencyService } from '@/services/currency.service';
import type { PerDiemRate, PerDiemTier, Paginated } from '@/types/expense-hub';
import { cn } from '@/lib/utils';

// ── Debounce hook ─────────────────────────────────────
// ── Types ──────────────────────────────────────────────
type Form = Partial<PerDiemRate>;
const blank: Form = {
  name: '',
  tier: 'tier_1',
  meal_rate: '',
  lodging_rate: '',
  incidental_rate: '',
  is_active: true,
  currency_id: undefined,
};

const TIERS: { value: PerDiemTier; label: string }[] = [
  { value: 'tier_1', label: 'Tier 1 (metro)' },
  { value: 'tier_2', label: 'Tier 2 (city)' },
  { value: 'tier_3', label: 'Tier 3 (town)' },
  { value: 'international', label: 'International' },
];

// ── Helpers ────────────────────────────────────────────
const getStatusBadge = (isActive: boolean) => {
  return isActive ? (
    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  );
};

const getTierLabel = (tier: string) => {
  const found = TIERS.find((t) => t.value === tier);
  return found?.label || tier.replace('_', ' ');
};

// ── Main Component ────────────────────────────────────
export default function PerDiemRatesPage() {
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
  const [tierFilter, setTierFilter] = useState('');

  // ── Fetch currencies ────────────────────────────────
  const { data: currenciesData } = useQuery({
    queryKey: ['currencies', 'all'],
    queryFn: () => currencyService.getAll({ per_page: 200 }),
  });
  const currencies = (currenciesData as any)?.data ?? [];

  // ── Fetch per-diem rates ────────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery<Paginated<PerDiemRate>>({
    queryKey: ['expense-hub', 'per-diem-rates', scope, { page, perPage, search: debouncedSearch, tier: tierFilter }],
    queryFn: () =>
      expenseHubService.getPerDiemRates({
        page,
        per_page: perPage,
        search: debouncedSearch || undefined,
        tier: tierFilter || undefined,
      }),
  });

  const rates = data?.items ?? [];
  const meta = data?.meta;
  const totalEntries = meta?.total ?? 0;
  const totalPages = meta?.last_page ?? 1;
  const currentPage = meta?.current_page ?? 1;

  // ── Mutations ───────────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expense-hub', 'per-diem-rates'] });

  const createMutation = useMutation({
    mutationFn: (payload: Form) => expenseHubService.createPerDiemRate(payload),
    onSuccess: () => { toast.success('Rate created.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not create rate.' }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: Form }) =>
      expenseHubService.updatePerDiemRate(uuid, payload),
    onSuccess: () => { toast.success('Rate updated.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not update rate.' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.deletePerDiemRate(uuid),
    onSuccess: () => { toast.success('Rate deleted.'); invalidate(); setDeleteItem(null); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not delete rate.' }),
  });

  // ── Modal state ─────────────────────────────────────
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<PerDiemRate | null>(null);

  const [selectedRate, setSelectedRate] = useState<PerDiemRate | null>(null);
  const [form, setForm] = useState<Form>({ ...blank });
  const [editUuid, setEditUuid] = useState<string | null>(null);

  const resetForm = () => {
    setForm({ ...blank, currency_id: currencies[0]?.id });
    setEditUuid(null);
    setSelectedRate(null);
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
    setIsViewModalOpen(false);
  };

  const openCreate = () => {
    setForm({ ...blank, currency_id: currencies[0]?.id });
    setEditUuid(null);
    setIsCreateModalOpen(true);
  };

  const openEdit = (rate: PerDiemRate) => {
    setSelectedRate(rate);
    setForm({ ...rate });
    setEditUuid(rate.uuid);
    setIsEditModalOpen(true);
  };

  const openView = (rate: PerDiemRate) => {
    setSelectedRate(rate);
    setIsViewModalOpen(true);
  };

  const handleSave = () => {
    if (!form.name || !form.currency_id) {
      toast.error('Name and currency are required.');
      return;
    }
    if (editUuid) {
      updateMutation.mutate({ uuid: editUuid, payload: form });
    } else {
      createMutation.mutate(form);
    }
  };

  // Helper to get currency ISO code
  const getCurrencyIso = (id: number) => {
    const found = currencies.find((c: any) => c.id === id);
    return found?.iso_code || '';
  };

  return (
    <ConfigListing title="Per-diem Rates" description="Configure meal, lodging and incidental allowances for business travel." addLabel="Add rate"
      search={search} onSearch={value => { setSearch(value); setPage(1); }}
      filter={{ label: 'Tier', value: tierFilter, options: TIERS, onChange: value => { setTierFilter(value); setPage(1); } }}
      rows={rates} rowLabel={row => row.name}
      columns={[
        { key: 'name', label: 'Name', render: row => row.name },
        { key: 'tier', label: 'Tier', render: row => getTierLabel(row.tier) },
        { key: 'meal', label: 'Meal', className: 'whitespace-nowrap text-right tabular-nums', render: row => row.meal_rate },
        { key: 'lodging', label: 'Lodging', className: 'whitespace-nowrap text-right tabular-nums', render: row => row.lodging_rate },
        { key: 'incidental', label: 'Incidental', className: 'whitespace-nowrap text-right tabular-nums', render: row => row.incidental_rate },
        { key: 'daily', label: 'Daily total', className: 'whitespace-nowrap text-right tabular-nums', render: row => getCurrencyIso(row.currency_id) + ' ' + (Number(row.meal_rate || 0) + Number(row.lodging_rate || 0) + Number(row.incidental_rate || 0)).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
        { key: 'status', label: 'Status', render: row => getStatusBadge(row.is_active) },
      ]}
      page={currentPage} pages={totalPages} total={totalEntries} size={perPage} onPage={setPage}
      onSize={size => { setPerPage(size); setPage(1); }}
      loading={isLoading} fetching={isFetching} failed={isError} refresh={() => void refetch()}
      onCreate={openCreate} onView={openView} onEdit={openEdit} onDelete={setDeleteItem}>
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-2xl [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
          <DialogHeader>
            <DialogTitle>Add Per-Diem Rate</DialogTitle>
            <DialogDescription>Create a new per-diem rate.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label htmlFor="create-name" className="mb-2 block">Name</Label>
              <Input
                id="create-name"
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Tier 1 - Karachi"
                className="w-full"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="create-tier" className="mb-2 block">Tier</Label>
                <Select
                  value={form.tier || 'tier_1'}
                  onValueChange={(val) => setForm({ ...form, tier: val as PerDiemTier })}
                >
                  <SelectTrigger id="create-tier" className="w-full">
                    <SelectValue placeholder="Select tier" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIERS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="create-currency" className="mb-2 block">Currency</Label>
                <Select
                  value={form.currency_id ? String(form.currency_id) : ''}
                  onValueChange={(val) => setForm({ ...form, currency_id: parseInt(val) })}
                >
                  <SelectTrigger id="create-currency" className="w-full">
                    <SelectValue placeholder="Select currency" />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((c: any) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.iso_code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="create-meal" className="mb-2 block">Meal Rate</Label>
                <Input
                  id="create-meal"
                  type="number"
                  step="0.01"
                  value={form.meal_rate || ''}
                  onChange={(e) => setForm({ ...form, meal_rate: e.target.value })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="create-lodge" className="mb-2 block">Lodging Rate</Label>
                <Input
                  id="create-lodge"
                  type="number"
                  step="0.01"
                  value={form.lodging_rate || ''}
                  onChange={(e) => setForm({ ...form, lodging_rate: e.target.value })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="create-incid" className="mb-2 block">Incidental Rate</Label>
                <Input
                  id="create-incid"
                  type="number"
                  step="0.01"
                  value={form.incidental_rate || ''}
                  onChange={(e) => setForm({ ...form, incidental_rate: e.target.value })}
                  className="w-full"
                />
              </div>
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
              disabled={!form.name || !form.currency_id || createMutation.isPending}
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
            <DialogTitle>Edit Per-Diem Rate</DialogTitle>
            <DialogDescription>Update the rate details.</DialogDescription>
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-tier" className="mb-2 block">Tier</Label>
                <Select
                  value={form.tier || 'tier_1'}
                  onValueChange={(val) => setForm({ ...form, tier: val as PerDiemTier })}
                >
                  <SelectTrigger id="edit-tier" className="w-full">
                    <SelectValue placeholder="Select tier" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIERS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="edit-currency" className="mb-2 block">Currency</Label>
                <Select
                  value={form.currency_id ? String(form.currency_id) : ''}
                  onValueChange={(val) => setForm({ ...form, currency_id: parseInt(val) })}
                >
                  <SelectTrigger id="edit-currency" className="w-full">
                    <SelectValue placeholder="Select currency" />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((c: any) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.iso_code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="edit-meal" className="mb-2 block">Meal Rate</Label>
                <Input
                  id="edit-meal"
                  type="number"
                  step="0.01"
                  value={form.meal_rate || ''}
                  onChange={(e) => setForm({ ...form, meal_rate: e.target.value })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="edit-lodge" className="mb-2 block">Lodging Rate</Label>
                <Input
                  id="edit-lodge"
                  type="number"
                  step="0.01"
                  value={form.lodging_rate || ''}
                  onChange={(e) => setForm({ ...form, lodging_rate: e.target.value })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="edit-incid" className="mb-2 block">Incidental Rate</Label>
                <Input
                  id="edit-incid"
                  type="number"
                  step="0.01"
                  value={form.incidental_rate || ''}
                  onChange={(e) => setForm({ ...form, incidental_rate: e.target.value })}
                  className="w-full"
                />
              </div>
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
              disabled={!form.name || !form.currency_id || updateMutation.isPending}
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
            <DialogTitle>Rate Details</DialogTitle>
            <DialogDescription>Read-only view of the per-diem rate.</DialogDescription>
          </DialogHeader>
          {selectedRate && (
            <div className="grid gap-3 py-4">
              <div>
                <Label className="text-muted-foreground mb-2 block">Name</Label>
                <p className="font-medium">{selectedRate.name}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Tier</Label>
                <p className="font-medium">{getTierLabel(selectedRate.tier)}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Currency</Label>
                <p className="font-medium">{getCurrencyIso(selectedRate.currency_id)}</p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-muted-foreground mb-2 block">Meal Rate</Label>
                  <p className="font-medium">{selectedRate.meal_rate}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground mb-2 block">Lodging Rate</Label>
                  <p className="font-medium">{selectedRate.lodging_rate}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground mb-2 block">Incidental Rate</Label>
                  <p className="font-medium">{selectedRate.incidental_rate}</p>
                </div>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Daily Total</Label>
                <p className="font-medium">
                  {getCurrencyIso(selectedRate.currency_id)} {(
                    parseFloat(selectedRate.meal_rate || '0') +
                    parseFloat(selectedRate.lodging_rate || '0') +
                    parseFloat(selectedRate.incidental_rate || '0')
                  ).toFixed(2)}
                </p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Status</Label>
                <p className="font-medium">{getStatusBadge(selectedRate.is_active)}</p>
              </div>
              {selectedRate.valid_from && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Valid From</Label>
                  <p className="font-medium">{new Date(selectedRate.valid_from).toLocaleDateString()}</p>
                </div>
              )}
              {selectedRate.valid_to && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Valid To</Label>
                  <p className="font-medium">{new Date(selectedRate.valid_to).toLocaleDateString()}</p>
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
            <AlertDialogTitle>Delete Rate?</AlertDialogTitle>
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
