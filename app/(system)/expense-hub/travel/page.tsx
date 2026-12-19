'use client';

import { showApiError } from "@/lib/error-toast";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useModuleScope } from '@/hooks/use-module-visibility';
import { useDebouncedValue } from '@/lib/use-expense-list';
import { applicationDate } from '@/lib/loan-application-list';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  RefreshCw,
  SlidersHorizontal,
  Send,
  Ban,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AppLoader } from '@/components/ui/app-loader';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton } from '@/components/shared/listing-ui';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { expenseHubService } from '@/services/expense-hub';
import { ExpenseApplicant, ExpenseRequestTabs, useExpenseRequestAccess } from '../components/request-controls';
import { useCountries } from '@/hooks/useCountries';
import { useCities } from '@/hooks/useCities';
import type { Paginated, TravelRequest, TravelStatus, SettleTravelPayload } from '@/types/expense-hub';
import { cn } from '@/lib/utils';
import { pkr } from '@/lib/expense-hub';

// ── Status helpers ────────────────────────────────────
const TONE: Record<TravelStatus, string> = {
  draft: 'bg-gray-100 text-muted-foreground ring-gray-200',
  submitted: 'bg-amber-50 text-amber-700 ring-amber-200',
  under_review: 'bg-amber-50 text-amber-700 ring-amber-200',
  approved: 'bg-blue-50 text-blue-700 ring-blue-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
  settled: 'bg-green-50 text-green-700 ring-green-200',
};

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'settled', label: 'Settled' },
];

const TRIP_OPTIONS = [
  { value: 'domestic', label: 'Domestic' },
  { value: 'international', label: 'International' },
];

// ── Main Component ────────────────────────────────────
export default function TravelListPage() {
  const { scope } = useModuleScope();
  return <TravelListing key={scope} scope={scope} />;
}

function TravelListing({ scope }: { scope: string }) {
  const queryClient = useQueryClient();
  const access = useExpenseRequestAccess('travel.request');
  const [tab, setTab] = useState<'mine' | 'team'>('mine');
  const team = access.team && tab === 'team';

  // ── Query params ────────────────────────────────────
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [statusFilter, setStatusFilter] = useState('');
  const [tripTypeFilter, setTripTypeFilter] = useState('');

  // ── Fetch travel requests ──────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery<Paginated<TravelRequest>>({
    queryKey: ['expense-hub', 'travel', scope, team ? 'team' : 'mine', { page, perPage, search: debouncedSearch, status: statusFilter, tripType: tripTypeFilter }],
    queryFn: () =>
      expenseHubService.scopedTravelRequests(team ? "team" : "mine", {
        page,
        per_page: perPage,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        trip_type: tripTypeFilter || undefined,
      }),
    retry: false,
  });

  const items = data?.items ?? [];
  const meta = data?.meta;
  const totalEntries = meta?.total ?? 0;
  const totalPages = meta?.last_page ?? 1;
  const currentPage = meta?.current_page ?? page;

  // ── Fetch countries & cities for destination ────────
  const { data: countriesResponse } = useCountries({ per_page: 500 });
  const countries = countriesResponse?.data ?? [];

  const [selectedCountryName, setSelectedCountryName] = useState('');
  const selectedCountry = countries.find((c: any) => c.name === selectedCountryName);
  const { data: citiesResponse } = useCities(
    selectedCountry ? { country_id: selectedCountry.id, per_page: 500 } : undefined
  );
  const cities = citiesResponse?.data ?? [];

  // ── Modal states ────────────────────────────────────
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<TravelRequest | null>(null);
  const [deleteItem, setDeleteItem] = useState<TravelRequest | null>(null);
  const [submitItem, setSubmitItem] = useState<TravelRequest | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  // ── Form state (no state field, country + city) ─────
  const [form, setForm] = useState({
    employee_id: '',
    trip_type: 'domestic' as 'domestic' | 'international',
    country: '',             // selected country name
    destination_city: '',    // selected city name (from city dropdown)
    purpose: '',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    estimated_amount: '',
    advance_amount: '',
    itinerary: [] as { date: string; plan: string }[],
  });

  // ── Settle form state ──────────────────────────────
  const [settleForm, setSettleForm] = useState<SettleTravelPayload>({
    settlement_claim_id: '',
    advance_used: 0,
    shortfall_recovered: 0,
    surplus_payable: 0,
  });

  // ── Fetch request details for edit ──────────────────
  const { data: editRequest, isError: detailError, refetch: retryDetails } = useQuery({
    queryKey: ['expense-hub', 'travel', scope, selectedRequest?.uuid],
    queryFn: () => expenseHubService.getTravelRequest(selectedRequest!.uuid).then(res => res.data.data),
    enabled: !!selectedRequest?.uuid && isEditMode && isFormModalOpen,
  });

  // ── Populate form on edit ────────────────────────────
  useEffect(() => {
    if (editRequest) {
      setForm({
        employee_id: '',
        trip_type: editRequest.trip_type,
        country: editRequest.destination_country || '',
        destination_city: editRequest.destination_city || '',
        purpose: editRequest.purpose,
        start_date: editRequest.start_date,
        end_date: editRequest.end_date,
        estimated_amount: editRequest.estimated_amount || '',
        advance_amount: editRequest.advance_amount || '',
        itinerary: Array.isArray(editRequest.itinerary) ? editRequest.itinerary : [],
      });
      setSelectedCountryName(editRequest.destination_country || '');
    }
  }, [editRequest]);

  // ── Reset form ──────────────────────────────────────
  const resetForm = () => {
    setForm({
      employee_id: '',
      trip_type: 'domestic',
      country: '',
      destination_city: '',
      purpose: '',
      start_date: new Date().toISOString().slice(0, 10),
      end_date: new Date().toISOString().slice(0, 10),
      estimated_amount: '',
      advance_amount: '',
      itinerary: [],
    });
    setIsEditMode(false);
    setSelectedRequest(null);
    setSelectedCountryName('');
  };

  // ── Mutations ───────────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expense-hub', 'travel'] });

  const submitMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.submitTravel(uuid),
    onSuccess: () => {
      toast.success('Travel request submitted.');
      invalidate();
      setIsSubmitDialogOpen(false);
    },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not submit request.' }),
  });

  const cancelMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.cancelTravel(uuid),
    onSuccess: () => {
      toast.success('Travel request cancelled.');
      invalidate();
      setIsDeleteDialogOpen(false);
    },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not cancel request.' }),
  });

  const settleMutation = useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: SettleTravelPayload }) =>
      expenseHubService.settleTravel(uuid, payload),
    onSuccess: () => {
      toast.success('Travel request settled.');
      invalidate();
      setIsSettleModalOpen(false);
    },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not settle request.' }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!isEditMode && !access.create) throw new Error('You do not have permission to create a travel request.');
      const payload = {
        ...(!isEditMode && access.onBehalf && form.employee_id ? { employee_id: form.employee_id } : {}),
        trip_type: form.trip_type,
        destination_country: form.country || undefined,
        destination_city: form.destination_city || undefined,
        purpose: form.purpose,
        start_date: form.start_date,
        end_date: form.end_date,
        estimated_amount: form.estimated_amount ? parseFloat(form.estimated_amount) : undefined,
        advance_amount: form.advance_amount ? parseFloat(form.advance_amount) : undefined,
        itinerary: form.itinerary.length > 0 ? form.itinerary : undefined,
      };

      if (isEditMode && selectedRequest) {
        await expenseHubService.updateTravelRequest(selectedRequest.uuid, payload);
      } else {
        await expenseHubService.createTravelRequest(payload);
      }
    },
    onSuccess: () => {
      toast.success(isEditMode ? 'Travel request updated.' : 'Travel request created.');
      invalidate();
      setIsFormModalOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      showApiError(error, { fallbackMessage: error?.response?.data?.message || 'Could not save the travel request.' });
    },
  });

  // ── Handlers ────────────────────────────────────────
  const openCreate = () => {
    resetForm();
    setIsEditMode(false);
    setSelectedRequest(null);
    setIsFormModalOpen(true);
  };

  const openEdit = (request: TravelRequest) => {
    setSelectedRequest(request);
    setIsEditMode(true);
    setIsFormModalOpen(true);
  };

  const openView = (request: TravelRequest) => {
    setSelectedRequest(request);
    setIsViewModalOpen(true);
  };

  const openSettle = (request: TravelRequest) => {
    setSelectedRequest(request);
    setSettleForm({
      settlement_claim_id: '',
      advance_used: parseFloat(request.advance_amount || '0'),
      shortfall_recovered: 0,
      surplus_payable: 0,
    });
    setIsSettleModalOpen(true);
  };

  const handleSubmitClick = (request: TravelRequest) => {
    setSubmitItem(request);
    setIsSubmitDialogOpen(true);
  };

  const confirmSubmit = () => {
    if (submitItem) submitMutation.mutate(submitItem.uuid);
  };

  const handleCancel = (request: TravelRequest) => {
    setDeleteItem(request);
    setIsDeleteDialogOpen(true);
  };

  const confirmCancel = () => {
    if (deleteItem) cancelMutation.mutate(deleteItem.uuid);
  };

  const handleSave = () => {
    if (!isEditMode && !access.create) return;
    if (!form.purpose.trim()) {
      toast.error('Purpose is required.');
      return;
    }
    saveMutation.mutate();
  };

  const handleSettle = () => {
    if (!selectedRequest) return;
    if (!settleForm.settlement_claim_id) {
      toast.error('Settlement claim ID is required.');
      return;
    }
    settleMutation.mutate({ uuid: selectedRequest.uuid, payload: settleForm });
  };

  // ── Itinerary helpers ───────────────────────────────
  const addItineraryItem = () => {
    setForm(prev => ({
      ...prev,
      itinerary: [...prev.itinerary, { date: '', plan: '' }],
    }));
  };

  const removeItineraryItem = (index: number) => {
    setForm(prev => ({
      ...prev,
      itinerary: prev.itinerary.filter((_, i) => i !== index),
    }));
  };

  const updateItineraryItem = (index: number, field: 'date' | 'plan', value: string) => {
    setForm(prev => {
      const updated = [...prev.itinerary];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, itinerary: updated };
    });
  };

  const activeFilters = Number(Boolean(statusFilter)) + Number(Boolean(tripTypeFilter));
  const requestActions = (request: TravelRequest) => {
    const actions = [{ label: 'Quick view', icon: <Eye className="size-4" />, onSelect: () => openView(request) }];
    if (!team && request.status === 'draft') {
      actions.push(
        { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => openEdit(request) },
        { label: 'Submit for approval', icon: <Send className="size-4" />, onSelect: () => handleSubmitClick(request) },
      );
    }
    if (!team && ['draft', 'submitted', 'under_review'].includes(request.status)) {
      actions.push({ label: 'Cancel request', icon: <Ban className="size-4 text-destructive" />, onSelect: () => handleCancel(request) });
    }
    if (access.reimburse && (request.status === 'approved' || request.status === 'settled')) {
      actions.push({ label: 'Settle', icon: <CheckCircle className="size-4" />, onSelect: () => openSettle(request) });
    }
    return actions;
  };

  return (
    <ListingPage title="Travel Requests" search={search} searchPlaceholder="Search travel requests…"
      onSearch={value => { setSearch(value); setPage(1); }}>
      <p className="text-sm leading-6 text-muted-foreground">Manage business trips, travel advances and settlements.</p>
      <ExpenseRequestTabs team={access.team} value={team ? 'team' : 'mine'} onChange={value => {
        setTab(value); setSearch(''); setStatusFilter(''); setTripTypeFilter(''); setPage(1);
      }} />
      <section aria-label="Travel requests" className="min-w-0 border border-border bg-background">
        <ListingToolbar filters={<>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={listingButton + ' border-brand-500 bg-brand-500/30'}>
                <SlidersHorizontal className="size-3.5" /> Filter{activeFilters ? ` (${activeFilters})` : ''}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
              <h2 className="text-sm font-semibold text-primary">Filter travel requests</h2>
              <div className="space-y-1.5">
                <Label htmlFor="travel-status-filter">Status</Label>
                <SearchableSelect id="travel-status-filter" widthClass="w-full" allLabel="All statuses" value={statusFilter}
                  options={STATUS_OPTIONS} onChange={value => { setStatusFilter(value); setPage(1); }} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="travel-type-filter">Trip type</Label>
                <SearchableSelect id="travel-type-filter" widthClass="w-full" allLabel="All trip types" value={tripTypeFilter}
                  options={TRIP_OPTIONS} onChange={value => { setTripTypeFilter(value); setPage(1); }} />
              </div>
              <Button variant="outline" className={listingButton} onClick={() => { setStatusFilter(''); setTripTypeFilter(''); setPage(1); }}>Clear filters</Button>
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" aria-label="Refresh travel requests" className={listingButton} disabled={isFetching}
            onClick={() => void refetch()}><RefreshCw className="size-3.5" /></Button>
        </>} actions={access.create && <Button className={listingButton} onClick={openCreate}><Plus className="size-4" /> New request</Button>} />
        <ListingTable rows={isError ? [] : items} rowKey={request => request.uuid}
          loading={isLoading ? <AppLoader label="Loading travel requests…" /> : undefined}
          empty={isError ? <div role="alert" className="space-y-3">
            <p className="text-destructive">Could not load travel requests. The selected view requires scoped travel support on the server.</p>
            <Button variant="outline" className={listingButton} disabled={isFetching} onClick={() => void refetch()}>Retry</Button>
          </div> : search || activeFilters ? 'No travel requests match your search or filters.' : 'No travel requests yet.'}
          columns={[
            { key: 'serial', label: 'Sr.', className: 'w-14', render: (_, index) => (meta?.from ?? ((currentPage - 1) * perPage + 1)) + index },
            { key: 'reference', label: 'Request reference', className: 'whitespace-nowrap', render: request => <Link href={`/expense-hub/travel/${request.uuid}`}
              className="font-medium text-primary underline-offset-4 hover:underline">{request.request_number || 'Draft request'}</Link> },
            { key: 'destination', label: 'Destination', render: request => <span className="block max-w-52 truncate" title={[request.destination_city, request.destination_country].filter(Boolean).join(', ')}>
              {[request.destination_city, request.destination_country].filter(Boolean).join(', ') || '—'}
            </span> },
            { key: 'type', label: 'Trip type', className: 'whitespace-nowrap', render: request => TRIP_OPTIONS.find(option => option.value === request.trip_type)?.label ?? request.trip_type },
            { key: 'dates', label: 'Travel dates', className: 'whitespace-nowrap', render: request => <span className="text-muted-foreground">{applicationDate(request.start_date)} – {applicationDate(request.end_date)}</span> },
            { key: 'advance', label: 'Advance', className: 'whitespace-nowrap text-right tabular-nums', render: request => request.advance_amount == null ? '—' : pkr(request.advance_amount) },
            { key: 'status', label: 'Status', render: request => {
              const label = STATUS_OPTIONS.find(option => option.value === request.status)?.label ?? request.status;
              return <span title={label} className={cn('inline-block max-w-36 truncate whitespace-nowrap px-2 py-0.5 align-middle text-xs font-medium ring-1 ring-inset', TONE[request.status])}>{label}</span>;
            } },
            { key: 'actions', label: 'Actions', className: 'w-20 text-center', render: request => <ListingActions label={request.request_number || 'draft request'} actions={requestActions(request)} /> },
          ]}
        />
        {!isLoading && !isError && <ListingPagination page={currentPage} pages={Math.max(totalPages, currentPage)} total={totalEntries}
          count={items.length} size={perPage} onPage={setPage} onSize={size => { setPerPage(size); setPage(1); }} disabled={isFetching} />}
      </section>

      {/* ── View Modal (unchanged) ─────────────────────── */}
      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
        <DialogContent className="rounded-none font-sidebar sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Travel Request Details</DialogTitle>
            <DialogDescription>Read-only view of the travel request.</DialogDescription>
          </DialogHeader>
          {selectedRequest && (
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Request #</Label>
                  <p className="font-medium">{selectedRequest.request_number || '—'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <p>
                    <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONE[selectedRequest.status])}>
                      {selectedRequest.status.replace('_', ' ')}
                    </span>
                  </p>
                </div>
              </div>
              <div>
                <Label className="text-muted-foreground">Purpose</Label>
                <p className="font-medium">{selectedRequest.purpose}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Trip Type</Label>
                  <p className="font-medium capitalize">{selectedRequest.trip_type}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Destination</Label>
                  <p className="font-medium">{selectedRequest.destination_city || selectedRequest.destination_country || '—'}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Start Date</Label>
                  <p className="font-medium">{selectedRequest.start_date}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">End Date</Label>
                  <p className="font-medium">{selectedRequest.end_date}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Estimated Amount</Label>
                  <p className="font-medium">{pkr(selectedRequest.estimated_amount)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Advance Amount</Label>
                  <p className="font-medium">{pkr(selectedRequest.advance_amount)}</p>
                </div>
              </div>
              {selectedRequest.rejection_reason && (
                <div>
                  <Label className="text-muted-foreground">Rejection Reason</Label>
                  <p className="font-medium text-red-600">{selectedRequest.rejection_reason}</p>
                </div>
              )}
              {selectedRequest.created_at && (
                <div>
                  <Label className="text-muted-foreground">Created At</Label>
                  <p className="font-medium">{new Date(selectedRequest.created_at).toLocaleString()}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsViewModalOpen(false)}>Close</Button>
            {!team && selectedRequest && selectedRequest.status === 'draft' && (
              <Button
                onClick={() => { setIsViewModalOpen(false); openEdit(selectedRequest); }}
                className="bg-primary hover:bg-primary/90"
              >
                <Pencil className="mr-2 h-4 w-4" /> Edit
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Create/Edit Modal (with country & city only) ── */}
      <Dialog open={isFormModalOpen} onOpenChange={(open) => { if (!open) { resetForm(); setIsFormModalOpen(false); } }}>
        <DialogContent className="rounded-none font-sidebar sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Travel Request' : 'New Travel Request'}</DialogTitle>
            <DialogDescription>
              {isEditMode ? 'Update the travel request details.' : 'Create a new travel request.'}
            </DialogDescription>
          </DialogHeader>

          {isEditMode && !editRequest && (detailError ? <div role="alert" className="space-y-2">
            <p className="text-sm text-destructive">Could not load travel request details.</p>
            <Button variant="outline" className={listingButton} onClick={() => void retryDetails()}>Retry</Button>
          </div> : <AppLoader label="Loading travel request details…" />)}
          <div className="space-y-4 py-4">
            {!isEditMode && isFormModalOpen && <ExpenseApplicant scope={scope} enabled={access.onBehalf}
              value={form.employee_id} onChange={employee_id => setForm(previous => ({ ...previous, employee_id }))} />}

            {/* Trip Type */}
            <div>
              <Label htmlFor="modal-trip_type" className="mb-2 block">Trip Type *</Label>
              <Select
                value={form.trip_type}
                onValueChange={(val) => setForm({ ...form, trip_type: val as 'domestic' | 'international' })}
              >
                <SelectTrigger id="modal-trip_type" className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="domestic">Domestic</SelectItem>
                  <SelectItem value="international">International</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Country / City (no state) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="modal-country" className="mb-2 block">Country</Label>
                <Select
                  value={form.country}
                  onValueChange={(val) => {
                    setForm(prev => ({ ...prev, country: val, destination_city: '' }));
                    setSelectedCountryName(val);
                  }}
                >
                  <SelectTrigger id="modal-country" className="w-full">
                    <SelectValue placeholder="Select country" />
                  </SelectTrigger>
                  <SelectContent>
                    {countries.map((c: any) => (
                      <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="modal-city" className="mb-2 block">City</Label>
                <Select
                  value={form.destination_city}
                  onValueChange={(val) => setForm(prev => ({ ...prev, destination_city: val }))}
                  disabled={!form.country}
                >
                  <SelectTrigger id="modal-city" className="w-full">
                    <SelectValue placeholder={form.country ? 'Select city' : 'Choose country first'} />
                  </SelectTrigger>
                  <SelectContent>
                    {cities.map((c: any) => (
                      <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Purpose */}
            <div>
              <Label htmlFor="modal-purpose" className="mb-2 block">Purpose *</Label>
              <Input
                id="modal-purpose"
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="e.g. Client meeting"
                className="w-full"
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="modal-start_date" className="mb-2 block">Start Date *</Label>
                <Input
                  id="modal-start_date"
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="modal-end_date" className="mb-2 block">End Date *</Label>
                <Input
                  id="modal-end_date"
                  type="date"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  className="w-full"
                />
              </div>
            </div>

            {/* Amounts */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="modal-estimated" className="mb-2 block">Estimated Amount</Label>
                <Input
                  id="modal-estimated"
                  type="number"
                  step="0.01"
                  value={form.estimated_amount}
                  onChange={(e) => setForm({ ...form, estimated_amount: e.target.value })}
                  placeholder="e.g. 50000"
                  className="w-full"
                />
              </div>
              <div>
                <Label htmlFor="modal-advance" className="mb-2 block">Advance Requested</Label>
                <Input
                  id="modal-advance"
                  type="number"
                  step="0.01"
                  value={form.advance_amount}
                  onChange={(e) => setForm({ ...form, advance_amount: e.target.value })}
                  placeholder="e.g. 20000"
                  className="w-full"
                />
              </div>
            </div>

            {/* Itinerary Builder (unchanged) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Itinerary</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItineraryItem} className="gap-1 border-gray-300 text-foreground hover:bg-gray-100">
                  <Plus className="h-3.5 w-3.5" /> Add Item
                </Button>
              </div>
              {form.itinerary.length === 0 && (
                <p className="text-sm text-gray-400 italic">No itinerary items added yet.</p>
              )}
              <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
                {form.itinerary.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <div className="flex-1 grid grid-cols-5 gap-2">
                      <div className="col-span-2">
                        <Label htmlFor={`itin-date-${idx}`} className="sr-only">Date</Label>
                        <Input
                          id={`itin-date-${idx}`}
                          type="date"
                          value={item.date}
                          onChange={(e) => updateItineraryItem(idx, 'date', e.target.value)}
                          className="h-9 text-sm"
                        />
                      </div>
                      <div className="col-span-3">
                        <Label htmlFor={`itin-plan-${idx}`} className="sr-only">Plan</Label>
                        <Input
                          id={`itin-plan-${idx}`}
                          value={item.plan}
                          onChange={(e) => updateItineraryItem(idx, 'plan', e.target.value)}
                          placeholder="e.g. Travel to Lahore"
                          className="h-9 text-sm"
                        />
                      </div>
                    </div>
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeItineraryItem(idx)} className="h-9 w-9 text-red-500 hover:text-red-700 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { resetForm(); setIsFormModalOpen(false); }}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={(isEditMode && !editRequest) || (!isEditMode && !access.create) || !form.purpose.trim() || saveMutation.isPending}
              className="bg-primary hover:bg-primary/90 text-white"
            >
              {saveMutation.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {isEditMode ? 'Saving...' : 'Creating...'}</>
              ) : (
                isEditMode ? 'Save Changes' : 'Create Request'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Settle Modal (unchanged) ──────────────────── */}
      <Dialog open={isSettleModalOpen} onOpenChange={setIsSettleModalOpen}>
        <DialogContent className="rounded-none font-sidebar sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Settle Travel Request</DialogTitle>
            <DialogDescription>Enter settlement details for this trip.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="settle-claim" className="mb-2 block">Settlement Claim ID *</Label>
              <Input id="settle-claim" value={settleForm.settlement_claim_id} onChange={(e) => setSettleForm({ ...settleForm, settlement_claim_id: e.target.value })} placeholder="e.g. CLM-001" className="w-full" />
            </div>
            <div>
              <Label htmlFor="settle-used" className="mb-2 block">Advance Used</Label>
              <Input id="settle-used" type="number" step="0.01" value={settleForm.advance_used} onChange={(e) => setSettleForm({ ...settleForm, advance_used: parseFloat(e.target.value) || 0 })} className="w-full" />
            </div>
            <div>
              <Label htmlFor="settle-shortfall" className="mb-2 block">Shortfall Recovered</Label>
              <Input id="settle-shortfall" type="number" step="0.01" value={settleForm.shortfall_recovered} onChange={(e) => setSettleForm({ ...settleForm, shortfall_recovered: parseFloat(e.target.value) || 0 })} className="w-full" />
            </div>
            <div>
              <Label htmlFor="settle-surplus" className="mb-2 block">Surplus Payable</Label>
              <Input id="settle-surplus" type="number" step="0.01" value={settleForm.surplus_payable} onChange={(e) => setSettleForm({ ...settleForm, surplus_payable: parseFloat(e.target.value) || 0 })} className="w-full" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSettleModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSettle} disabled={!settleForm.settlement_claim_id || settleMutation.isPending} className="bg-primary hover:bg-primary/90 text-white">
              {settleMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Settling...</> : 'Settle'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Submit Confirmation Modal (new) ──────────── */}
      <AlertDialog open={isSubmitDialogOpen} onOpenChange={setIsSubmitDialogOpen}>
        <AlertDialogContent className="rounded-none font-sidebar">
          <AlertDialogHeader>
            <AlertDialogTitle>Submit Travel Request?</AlertDialogTitle>
            <AlertDialogDescription>
              {submitItem?.request_number} will be submitted for approval. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmSubmit} className="bg-primary hover:bg-primary/90">
              {submitMutation.isPending ? 'Submitting...' : 'Submit'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Cancel Confirmation Modal (unchanged) ────── */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="rounded-none font-sidebar">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Request?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteItem?.request_number} will be cancelled. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCancel} className="bg-red-600 hover:bg-red-700">
              {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Request'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>
  );
}
