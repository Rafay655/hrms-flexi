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
import type { MileageRate, VehicleType, Paginated } from '@/types/expense-hub';
import { cn } from '@/lib/utils';

// ── Debounce hook ─────────────────────────────────────
// ── Types ──────────────────────────────────────────────
type Form = Partial<MileageRate>;
const blank: Form = {
  vehicle_type: 'car',
  label: '',
  rate_per_km: '',
  fuel_card_offset: false,
  is_active: true,
  currency_id: undefined,
};

const VEHICLES: VehicleType[] = ['car', 'motorcycle', 'suv', 'van', 'other'];

// ── Helpers ────────────────────────────────────────────
const getStatusBadge = (isActive: boolean) => {
  return isActive ? (
    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  );
};

const getVehicleLabel = (vehicle: string) => {
  return vehicle.charAt(0).toUpperCase() + vehicle.slice(1);
};

// ── Main Component ────────────────────────────────────
export default function MileageRatesPage() {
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
  const [vehicleFilter, setVehicleFilter] = useState('');

  // ── Fetch currencies ────────────────────────────────
  const { data: currenciesData } = useQuery({
    queryKey: ['currencies', 'all'],
    queryFn: () => currencyService.getAll({ per_page: 200 }),
  });
  const currencies = (currenciesData as any)?.data ?? [];

  // ── Fetch mileage rates ─────────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery<Paginated<MileageRate>>({
    queryKey: ['expense-hub', 'mileage-rates', scope, { page, perPage, search: debouncedSearch, vehicle: vehicleFilter }],
    queryFn: () =>
      expenseHubService.getMileageRates({
        page,
        per_page: perPage,
        search: debouncedSearch || undefined,
        vehicle_type: vehicleFilter || undefined,
      }),
  });

  const rates = data?.items ?? [];
  const meta = data?.meta;
  const totalEntries = meta?.total ?? 0;
  const totalPages = meta?.last_page ?? 1;
  const currentPage = meta?.current_page ?? 1;

  // ── Mutations ───────────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expense-hub', 'mileage-rates'] });

  const createMutation = useMutation({
    mutationFn: (payload: Form) => expenseHubService.createMileageRate(payload),
    onSuccess: () => { toast.success('Rate created.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not create rate.' }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: Form }) =>
      expenseHubService.updateMileageRate(uuid, payload),
    onSuccess: () => { toast.success('Rate updated.'); invalidate(); resetForm(); },
    onError: (e: any) => showApiError(e, { fallbackMessage: e?.response?.data?.message ?? 'Could not update rate.' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.deleteMileageRate(uuid),
    onSuccess: () => { toast.success('Rate deleted.'); invalidate(); setDeleteItem(null); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not delete rate.' }),
  });

  // ── Modal state ─────────────────────────────────────
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<MileageRate | null>(null);

  const [selectedRate, setSelectedRate] = useState<MileageRate | null>(null);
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

  const openEdit = (rate: MileageRate) => {
    setSelectedRate(rate);
    setForm({ ...rate });
    setEditUuid(rate.uuid);
    setIsEditModalOpen(true);
  };

  const openView = (rate: MileageRate) => {
    setSelectedRate(rate);
    setIsViewModalOpen(true);
  };

  const handleSave = () => {
    if (!form.rate_per_km || !form.currency_id) {
      toast.error('Rate per km and currency are required.');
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
    <ConfigListing title="Mileage Rates" description="Manage vehicle reimbursement rates and fuel-card offsets." addLabel="Add rate"
      search={search} onSearch={value => { setSearch(value); setPage(1); }}
      filter={{ label: 'Vehicle', value: vehicleFilter, options: VEHICLES.map(value => ({ value, label: getVehicleLabel(value) })), onChange: value => { setVehicleFilter(value); setPage(1); } }}
      rows={rates} rowLabel={row => row.label || getVehicleLabel(row.vehicle_type)}
      columns={[
        { key: 'vehicle', label: 'Vehicle', render: row => getVehicleLabel(row.vehicle_type) },
        { key: 'label', label: 'Label', render: row => row.label || '—' },
        { key: 'rate', label: 'Rate per km', className: 'whitespace-nowrap text-right tabular-nums', render: row => getCurrencyIso(row.currency_id) + ' ' + row.rate_per_km },
        { key: 'fuel', label: 'Fuel-card offset', render: row => row.fuel_card_offset ? 'Yes' : 'No' },
        { key: 'status', label: 'Status', render: row => getStatusBadge(row.is_active) },
      ]}
      page={currentPage} pages={totalPages} total={totalEntries} size={perPage} onPage={setPage}
      onSize={size => { setPerPage(size); setPage(1); }}
      loading={isLoading} fetching={isFetching} failed={isError} refresh={() => void refetch()}
      onCreate={openCreate} onView={openView} onEdit={openEdit} onDelete={setDeleteItem}>
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none font-sidebar sm:max-w-2xl [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
          <DialogHeader>
            <DialogTitle>Add Mileage Rate</DialogTitle>
            <DialogDescription>Create a new mileage rate.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="create-vehicle" className="mb-2 block">Vehicle Type</Label>
                <Select
                  value={form.vehicle_type || 'car'}
                  onValueChange={(val) => setForm({ ...form, vehicle_type: val as VehicleType })}
                >
                  <SelectTrigger id="create-vehicle" className="w-full">
                    <SelectValue placeholder="Select vehicle" />
                  </SelectTrigger>
                  <SelectContent>
                    {VEHICLES.map((v) => (
                      <SelectItem key={v} value={v}>
                        {getVehicleLabel(v)}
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
            <div>
              <Label htmlFor="create-label" className="mb-2 block">Label (optional)</Label>
              <Input
                id="create-label"
                value={form.label || ''}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="e.g. Standard Car Rate"
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="create-rate" className="mb-2 block">Rate per km</Label>
              <Input
                id="create-rate"
                type="number"
                step="0.01"
                value={form.rate_per_km || ''}
                onChange={(e) => setForm({ ...form, rate_per_km: e.target.value })}
                placeholder="e.g. 15.50"
                className="w-full"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="create-fuel" className="mb-0">Fuel-card offset</Label>
              <Switch
                id="create-fuel"
                checked={!!form.fuel_card_offset}
                onCheckedChange={(v) => setForm({ ...form, fuel_card_offset: v })}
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
              disabled={!form.rate_per_km || !form.currency_id || createMutation.isPending}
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
            <DialogTitle>Edit Mileage Rate</DialogTitle>
            <DialogDescription>Update the rate details.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-vehicle" className="mb-2 block">Vehicle Type</Label>
                <Select
                  value={form.vehicle_type || 'car'}
                  onValueChange={(val) => setForm({ ...form, vehicle_type: val as VehicleType })}
                >
                  <SelectTrigger id="edit-vehicle" className="w-full">
                    <SelectValue placeholder="Select vehicle" />
                  </SelectTrigger>
                  <SelectContent>
                    {VEHICLES.map((v) => (
                      <SelectItem key={v} value={v}>
                        {getVehicleLabel(v)}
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
            <div>
              <Label htmlFor="edit-label" className="mb-2 block">Label (optional)</Label>
              <Input
                id="edit-label"
                value={form.label || ''}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="edit-rate" className="mb-2 block">Rate per km</Label>
              <Input
                id="edit-rate"
                type="number"
                step="0.01"
                value={form.rate_per_km || ''}
                onChange={(e) => setForm({ ...form, rate_per_km: e.target.value })}
                className="w-full"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
              <Label htmlFor="edit-fuel" className="mb-0">Fuel-card offset</Label>
              <Switch
                id="edit-fuel"
                checked={!!form.fuel_card_offset}
                onCheckedChange={(v) => setForm({ ...form, fuel_card_offset: v })}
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
              disabled={!form.rate_per_km || !form.currency_id || updateMutation.isPending}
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
            <DialogDescription>Read-only view of the mileage rate.</DialogDescription>
          </DialogHeader>
          {selectedRate && (
            <div className="grid gap-3 py-4">
              <div>
                <Label className="text-muted-foreground mb-2 block">Vehicle Type</Label>
                <p className="font-medium">{getVehicleLabel(selectedRate.vehicle_type)}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Currency</Label>
                <p className="font-medium">{getCurrencyIso(selectedRate.currency_id)}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Label</Label>
                <p className="font-medium">{selectedRate.label || '—'}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Rate per km</Label>
                <p className="font-medium">{getCurrencyIso(selectedRate.currency_id)} {selectedRate.rate_per_km}</p>
              </div>
              <div>
                <Label className="text-muted-foreground mb-2 block">Fuel-card offset</Label>
                <p className="font-medium">{selectedRate.fuel_card_offset ? 'Yes' : 'No'}</p>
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
              {deleteItem?.label || deleteItem?.vehicle_type} will be permanently removed.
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
