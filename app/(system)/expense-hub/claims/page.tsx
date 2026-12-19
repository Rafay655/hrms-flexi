'use client';

import { showApiError } from "@/lib/error-toast";
import Link from 'next/link';
import { useModuleScope } from '@/hooks/use-module-visibility';
import { applicationDate } from '@/lib/loan-application-list';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import React, { useState, useEffect, useMemo } from 'react';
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
  Calendar,
  Receipt,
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
import { CLAIM_STATUS_LABEL, claimStatusTone, pkr } from '@/lib/expense-hub';
import { useExpenseList } from '@/lib/use-expense-list';
import type { ClaimType, ClaimLinePayload, ExpenseClaim } from '@/types/expense-hub';

// ── Status & Type option constants ──────────────────
const STATUS_OPTIONS = (Object.keys(CLAIM_STATUS_LABEL) as (keyof typeof CLAIM_STATUS_LABEL)[]).map((k) => ({
  value: k,
  label: CLAIM_STATUS_LABEL[k],
}));
const TYPE_OPTIONS = [
  { value: 'regular', label: 'Regular' },
  { value: 'travel', label: 'Travel' },
  { value: 'medical', label: 'Medical' },
  { value: 'project_based', label: 'Project-based' },
];

// ── Draft line type ──────────────────────────────────
interface DraftLine {
  category_id: string;
  expense_date: string;
  description: string;
  amount_claimed: string;
  payment_method: ClaimLinePayload['payment_method'];
}

const emptyLine = (): DraftLine => ({
  category_id: '',
  expense_date: new Date().toISOString().slice(0, 10),
  description: '',
  amount_claimed: '',
  payment_method: 'cash',
});

// Small helper for consistently-styled section labels inside the form
function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <Label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </Label>
  );
}

// ── Main Component ──────────────────────────────────
export default function ClaimsListPage() {
  const { scope } = useModuleScope();
  return <ClaimsContent key={scope} scope={scope} />;
}

function ClaimsContent({ scope }: { scope: string }) {
  const queryClient = useQueryClient();
  const access = useExpenseRequestAccess('expense.claim');
  const [tab, setTab] = useState<'mine' | 'team'>('mine');
  const team = access.team && tab === 'team';
  const [decision, setDecision] = useState<{ claim: ExpenseClaim; action: 'approve' | 'reject' } | null>(null);
  const [reason, setReason] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [perPage, setPerPage] = useState(20);

  const {
    items: claims,
    meta,
    isLoading,
    isFetching,
    isError,
    search,
    setSearch,
    setPage,
    resetPage,
  } = useExpenseList(['expense-hub', 'claims', scope, team ? 'team' : 'mine'], team ? expenseHubService.teamClaims : expenseHubService.myClaims, {
    perPage,
    keepPrevious: false,
    filters: {
      ...(statusFilter && { status: statusFilter }),
      ...(typeFilter && { claim_type: typeFilter }),
    },
  });

  // ── Categories ───────────────────────────────────
  const { data: catData } = useQuery({
    queryKey: ['expense-hub', 'categories', 'active'],
    queryFn: () => expenseHubService.getCategories({ active_only: 1, per_page: 200 }),
    staleTime: 60_000,
  });
  const categories = catData?.items ?? [];

  // ── Modal states ────────────────────────────────
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const [isVerifyDialogOpen, setIsVerifyDialogOpen] = useState(false);
  const [isReimburseDialogOpen, setIsReimburseDialogOpen] = useState(false);

  const [selectedClaim, setSelectedClaim] = useState<ExpenseClaim | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  // ── Form state ──────────────────────────────────
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<ClaimType>('regular');
  const [formEmployeeUuid, setFormEmployeeUuid] = useState<string>('');   // store selected employee UUID
  const [formLines, setFormLines] = useState<DraftLine[]>([emptyLine()]);

  // Schedule month state
  const [scheduleMonth, setScheduleMonth] = useState(new Date().toISOString().slice(0, 7));

  // Total claimed amount
  const totalClaimed = useMemo(
    () => formLines.reduce((sum, l) => sum + (parseFloat(l.amount_claimed) || 0), 0),
    [formLines],
  );

  // ── Fetch claim detail for edit/view ────────────
  const { data: editClaim, isError: detailError, refetch: retryDetails } = useQuery({
    queryKey: ['expense-hub', 'claim', selectedClaim?.uuid],
    queryFn: () => expenseHubService.getClaim(selectedClaim!.uuid),
    enabled: !!selectedClaim?.uuid && (isEditMode || isViewModalOpen),
  });

  // ── Populate form when editing ──────────────────
  useEffect(() => {
    if (editClaim && isEditMode) {
      setFormTitle(editClaim.title);
      setFormType(editClaim.claim_type);

      // Try to find matching employee by UUID (api returns employee?.uuid)
      if (editClaim.employee?.uuid) {
        setFormEmployeeUuid(editClaim.employee.uuid);
      } else {
        setFormEmployeeUuid(''); // fallback (should not happen)
      }

      setFormLines(
        editClaim.line_items?.map((li) => ({
          // The Select options use category UUIDs as their value, but
          // li.category_id is the numeric DB id — use li.category.uuid instead
          // so the dropdown can actually match and pre-select the category.
          category_id: li.category?.uuid ?? '',
          expense_date: li.expense_date,
          description: li.description ?? '',
          amount_claimed: li.amount_claimed?.toString() ?? '',
          payment_method: li.payment_method,
        })) ?? [],
      );
    }
  }, [editClaim, isEditMode]);

  // ── Reset form ──────────────────────────────────
  const resetForm = () => {
    setFormTitle('');
    setFormType('regular');
    setFormEmployeeUuid('');
    setFormLines([emptyLine()]);
    setIsEditMode(false);
    setSelectedClaim(null);
  };

  // ── Mutations ───────────────────────────────────
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['expense-hub', 'claims'] });

  const approvals = useQuery({
    queryKey: ['expense-hub', 'approvals', scope],
    queryFn: expenseHubService.pendingApprovals,
    enabled: team && access.approve,
    retry: false,
  });
  const decisionMutation = useMutation({
    mutationFn: ({ claim, action }: NonNullable<typeof decision>) =>
      action === 'approve' ? expenseHubService.approveClaim(claim.uuid) : expenseHubService.rejectClaim(claim.uuid, reason.trim()),
    onSuccess: (_, { action }) => {
      toast.success(action === 'approve' ? 'Claim approved.' : 'Claim rejected.');
      setDecision(null);
      void invalidate();
      void queryClient.invalidateQueries({ queryKey: ['expense-hub', 'approvals'] });
    },
    onError: error => showApiError(error, { fallbackMessage: 'Could not save the decision.' }),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: formTitle,
        claim_type: formType,
        ...(access.onBehalf && formEmployeeUuid ? { employee_id: formEmployeeUuid } : {}),
        line_items: formLines
          .filter((l) => l.category_id && l.amount_claimed)
          .map<ClaimLinePayload>((l) => ({
            category_id: l.category_id,
            line_type: 'expense',
            expense_date: l.expense_date,
            description: l.description || undefined,
            amount_claimed: parseFloat(l.amount_claimed),
            payment_method: l.payment_method,
          })),
      };
      return expenseHubService.createClaim(payload);
    },
    onSuccess: () => { toast.success('Draft created.'); invalidate(); setIsFormModalOpen(false); resetForm(); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not create claim.' }),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClaim) throw new Error('No claim selected');
      const payload = {
        title: formTitle,
        claim_type: formType,
        line_items: formLines
          .filter((l) => l.category_id && l.amount_claimed)
          .map<ClaimLinePayload>((l) => ({
            category_id: l.category_id,
            line_type: 'expense',
            expense_date: l.expense_date,
            description: l.description || undefined,
            amount_claimed: parseFloat(l.amount_claimed),
            payment_method: l.payment_method,
          })),
      };
      return expenseHubService.updateClaim(selectedClaim.uuid, payload);
    },
    onSuccess: () => { toast.success('Claim updated.'); invalidate(); setIsFormModalOpen(false); resetForm(); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not update claim.' }),
  });

  const submitMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.submitClaim(uuid),
    onSuccess: () => { toast.success('Claim submitted.'); invalidate(); setIsSubmitDialogOpen(false); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not submit claim.' }),
  });
  const cancelMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.cancelClaim(uuid),
    onSuccess: () => { toast.success('Claim cancelled.'); invalidate(); setIsDeleteDialogOpen(false); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not cancel claim.' }),
  });
  const verifyMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.verifyClaim(uuid),
    onSuccess: () => { toast.success('Claim verified.'); invalidate(); setIsVerifyDialogOpen(false); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not verify claim.' }),
  });
  const scheduleMutation = useMutation({
    mutationFn: ({ uuid, month }: { uuid: string; month: string }) => expenseHubService.scheduleClaim(uuid, month),
    onSuccess: () => { toast.success('Reimbursement scheduled.'); invalidate(); setIsScheduleModalOpen(false); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not schedule claim.' }),
  });
  const reimburseMutation = useMutation({
    mutationFn: (uuid: string) => expenseHubService.reimburseClaim(uuid),
    onSuccess: () => { toast.success('Reimbursed.'); invalidate(); setIsReimburseDialogOpen(false); },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: 'Could not mark as reimbursed.' }),
  });

  // ── Line item helpers ───────────────────────────
  const addLine = () => setFormLines((prev) => [...prev, emptyLine()]);
  const removeLine = (index: number) => setFormLines((prev) => prev.filter((_, i) => i !== index));
  const updateLine = (index: number, patch: Partial<DraftLine>) =>
    setFormLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));

  // ── Handlers ───────────────────────────────────
  const openCreate = () => { resetForm(); setIsFormModalOpen(true); };
  const openEdit = (claim: ExpenseClaim) => { setSelectedClaim(claim); setIsEditMode(true); setIsFormModalOpen(true); };
  const openView = (claim: ExpenseClaim) => { setSelectedClaim(claim); setIsViewModalOpen(true); };
  const openSchedule = (claim: ExpenseClaim) => { setSelectedClaim(claim); setIsScheduleModalOpen(true); };

  const handleSave = () => {
    if (!isEditMode && !access.create) return;
    if (!formTitle.trim()) { toast.error('Title is required.'); return; }
    if (isEditMode) updateMutation.mutate();
    else createMutation.mutate();
  };

  const page = meta?.current_page ?? 1;
  const total = meta?.total ?? claims.length;
  const refresh = () => void invalidate();
  const pendingIds = new Set((approvals.data ?? []).map(claim => claim.uuid));
  const activeFilters = Number(Boolean(statusFilter)) + Number(Boolean(typeFilter));
  const numberStyle = 'whitespace-nowrap text-right tabular-nums';
  const detailState = detailError ? (
    <div role="alert" className="space-y-3 py-4 text-sm">
      <p className="text-destructive">Could not load claim details.</p>
      <Button variant="outline" className={listingButton} onClick={() => void retryDetails()}>Retry</Button>
    </div>
  ) : <AppLoader label="Loading claim details…" />;

  const claimActions = (claim: ExpenseClaim) => {
    const actions = [{ label: 'View details', icon: <Eye className="size-4" />, onSelect: () => openView(claim) }];
    if (team) {
      for (const action of access.approve && pendingIds.has(claim.uuid) ? (['approve', 'reject'] as const) : []) {
        actions.push({
          label: action === 'approve' ? 'Approve' : 'Reject',
          icon: action === 'approve' ? <CheckCircle className="size-4" /> : <Ban className="size-4" />,
          onSelect: () => { decisionMutation.reset(); setReason(''); setDecision({ claim, action }); },
        });
      }
    }
    if (!team && (claim.status === 'draft' || claim.status === 'revision_requested')) {
      actions.push(
        { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => openEdit(claim) },
        { label: 'Submit for approval', icon: <Send className="size-4" />, onSelect: () => { setSelectedClaim(claim); setIsSubmitDialogOpen(true); } },
        { label: 'Cancel claim', icon: <Ban className="size-4 text-destructive" />, onSelect: () => { setSelectedClaim(claim); setIsDeleteDialogOpen(true); } },
      );
    }
    if (access.verify && claim.status === 'approved') {
      actions.push({ label: 'Verify', icon: <CheckCircle className="size-4" />, onSelect: () => { setSelectedClaim(claim); setIsVerifyDialogOpen(true); } });
    }
    if (access.reimburse && claim.status === 'finance_verified') {
      actions.push({ label: 'Schedule reimbursement', icon: <Calendar className="size-4" />, onSelect: () => openSchedule(claim) });
    }
    if (access.reimburse && claim.status === 'reimbursement_scheduled') {
      actions.push({ label: 'Mark as reimbursed', icon: <CheckCircle className="size-4" />, onSelect: () => { setSelectedClaim(claim); setIsReimburseDialogOpen(true); } });
    }
    return actions;
  };

  return (
    <ListingPage title="Expense Claims" search={search} onSearch={setSearch} searchPlaceholder="Search expense claims…">
      <p className="text-sm text-muted-foreground">Manage expense submissions, approvals and reimbursements.</p>
      <ExpenseRequestTabs team={access.team} value={team ? 'team' : 'mine'} onChange={value => {
        setTab(value); setSearch(''); setStatusFilter(''); setTypeFilter('');
      }} />
      <section aria-label="Expense claims" className="min-w-0 border border-border bg-background">
        <ListingToolbar
          filters={<>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={listingButton + ' border-brand-500 bg-brand-500/30'}>
                  <SlidersHorizontal className="size-3.5" /> Filter{activeFilters ? ` (${activeFilters})` : ''}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
                <h2 className="text-sm font-semibold text-primary">Filter claims</h2>
                <div className="space-y-1.5">
                  <Label htmlFor="expense-status-filter">Status</Label>
                  <SearchableSelect id="expense-status-filter" widthClass="w-full" allLabel="All statuses" value={statusFilter}
                    options={STATUS_OPTIONS} onChange={value => { setStatusFilter(value); resetPage(); }} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="expense-type-filter">Type</Label>
                  <SearchableSelect id="expense-type-filter" widthClass="w-full" allLabel="All types" value={typeFilter}
                    options={TYPE_OPTIONS} onChange={value => { setTypeFilter(value); resetPage(); }} />
                </div>
                <Button variant="outline" className={listingButton} onClick={() => { setStatusFilter(''); setTypeFilter(''); resetPage(); }}>Clear filters</Button>
              </PopoverContent>
            </Popover>
            <Button variant="outline" size="icon" aria-label="Refresh claims" className={listingButton} disabled={isFetching}
              onClick={refresh}><RefreshCw className="size-3.5" /></Button>
          </>}
          actions={!access.create ? null : <Button className={listingButton} onClick={openCreate}><Plus className="size-4" /> New claim</Button>}
        />
        <ListingTable
          rows={isError ? [] : claims}
          rowKey={claim => claim.uuid}
          loading={isLoading ? <AppLoader label="Loading claims…" /> : undefined}
          empty={isError ? <div role="alert" className="space-y-3">
            <p className="text-destructive">{team ? 'Could not load team claims. This view requires team support on the server.' : 'Could not load expense claims.'}</p>
            <Button variant="outline" className={listingButton} onClick={refresh} disabled={isFetching}>Retry</Button>
          </div> : search || activeFilters ? 'No claims match your search or filters.' : 'No expense claims yet.'}
          columns={[
            { key: 'serial', label: 'Sr.', className: 'w-14', render: (_, index) => (meta?.from ?? ((page - 1) * perPage + 1)) + index },
            { key: 'reference', label: 'Claim reference', className: 'whitespace-nowrap', render: claim => <Link href={`/expense-hub/claims/${claim.uuid}`} className="font-medium text-primary underline-offset-4 hover:underline">{claim.claim_number || 'Draft claim'}</Link> },
            { key: 'title', label: 'Title', render: claim => <span className="block max-w-64 truncate" title={claim.title}>{claim.title}</span> },
            { key: 'employee', label: 'Employee', render: claim => {
              const code = claim.employee?.employee_code || claim.employee?.code;
              return <div className="max-w-44">
                <p className="truncate font-medium" title={claim.employee?.name}>{claim.employee?.name || code || `Employee #${claim.employee_id}`}</p>
                {claim.employee?.name && code && <p className="text-xs text-muted-foreground">{code}</p>}
              </div>;
            } },
            { key: 'created', label: 'Created', className: 'whitespace-nowrap', render: claim => applicationDate(claim.created_at) },
            { key: 'type', label: 'Type', className: 'whitespace-nowrap', render: claim => TYPE_OPTIONS.find(type => type.value === claim.claim_type)?.label ?? claim.claim_type },
            { key: 'claimed', label: 'Claimed', className: numberStyle, render: claim => pkr(claim.total_amount_pkr) },
            { key: 'approved', label: 'Approved', className: numberStyle, render: claim => claim.total_amount_approved == null ? '—' : pkr(claim.total_amount_approved) },
            { key: 'status', label: 'Status', render: claim => {
              const label = CLAIM_STATUS_LABEL[claim.status] ?? claim.status;
              return <span title={label} className={`inline-block max-w-36 truncate whitespace-nowrap px-2 py-0.5 align-middle text-xs font-medium ring-1 ring-inset ${claimStatusTone(claim.status)}`}>{label}</span>;
            } },
            { key: 'actions', label: 'Actions', className: 'w-16 text-right', render: claim => <ListingActions label={claim.claim_number || claim.title} actions={claimActions(claim)} /> },
          ]}
        />
        {!isLoading && !isError && <ListingPagination page={page} pages={Math.max(meta?.last_page ?? 1, page)}
          total={total} count={claims.length} size={perPage} onPage={setPage}
          onSize={size => { setPerPage(size); resetPage(); }} disabled={isFetching} />}
      </section>

      {decision && <Modal title={decision.action === 'approve' ? 'Approve claim' : 'Reject claim'}
        description={decision.claim.claim_number || decision.claim.title}
        busy={decisionMutation.isPending} onClose={() => setDecision(null)}
        footer={<>
          <Button type="button" variant="outline" disabled={decisionMutation.isPending} onClick={() => setDecision(null)}>Cancel</Button>
          <Button type="button" variant={decision.action === 'reject' ? 'destructive' : 'default'}
            disabled={decisionMutation.isPending || (decision.action === 'reject' && !reason.trim())}
            onClick={() => decisionMutation.mutate(decision)}>
            {decisionMutation.isPending ? 'Saving…' : decision.action === 'approve' ? 'Approve claim' : 'Reject claim'}
          </Button>
        </>}>
        {decision.action === 'reject' ? <div className="space-y-2">
          <Label htmlFor="claim-rejection-reason">Reason for rejection</Label>
          <Input id="claim-rejection-reason" value={reason} onChange={event => setReason(event.target.value)} disabled={decisionMutation.isPending} />
        </div> : <p className="text-sm">Confirm approval of this expense claim.</p>}
      </Modal>}

      {/* ── Create/Edit Claim Modal ──────────────────────── */}
      <Dialog open={isFormModalOpen} onOpenChange={(open) => { if (!open) { resetForm(); setIsFormModalOpen(false); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-none font-sidebar sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">{isEditMode ? 'Edit Claim' : 'New Expense Claim'}</DialogTitle>
            <DialogDescription>{isEditMode ? 'Update claim details and line items.' : 'Build a new expense claim.'}</DialogDescription>
          </DialogHeader>

          {isEditMode && !editClaim ? detailState : <div className="space-y-6 py-2">
            {/* Title & Type */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Title *</FieldLabel>
                <Input
                  id="claim-title"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Karachi client visit"
                  className="rounded-none border-border"
                />
              </div>
              <div>
                <FieldLabel>Type</FieldLabel>
                <Select value={formType} onValueChange={(v) => setFormType(v as ClaimType)}>
                  <SelectTrigger id="claim-type" className="rounded-none border-border"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TYPE_OPTIONS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {!isEditMode && isFormModalOpen && <ExpenseApplicant scope={scope} enabled={access.onBehalf}
              value={formEmployeeUuid} onChange={setFormEmployeeUuid} />}

            {/* Line items */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <FieldLabel>Line Items</FieldLabel>
                <Button type="button" variant="outline" size="sm" onClick={addLine} className="gap-1 rounded-none border-border">
                  <Plus className="h-3.5 w-3.5" /> Add line
                </Button>
              </div>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {formLines.map((line, idx) => (
                  <div key={idx} className="grid items-center gap-2 rounded-none border border-border bg-gray-50/40 p-3 transition-colors hover:border-gray-300 sm:grid-cols-12">
                    <div className="sm:col-span-3">
                      <Select value={line.category_id} onValueChange={(val) => updateLine(idx, { category_id: val })}>
                        <SelectTrigger className="w-full rounded-none border-border bg-background"><SelectValue placeholder="Category…" /></SelectTrigger>
                        <SelectContent>
                          {categories.map(cat => (
                            <SelectItem key={cat.uuid} value={cat.uuid}>{cat.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <input
                      type="date"
                      value={line.expense_date}
                      onChange={(e) => updateLine(idx, { expense_date: e.target.value })}
                      className="col-span-2 rounded-none border border-border bg-background px-2 py-1.5 text-sm"
                    />
                    <input
                      value={line.description}
                      onChange={(e) => updateLine(idx, { description: e.target.value })}
                      placeholder="Description"
                      className="col-span-3 rounded-none border border-border bg-background px-2 py-1.5 text-sm"
                    />
                    <div className="sm:col-span-2">
                      <Select value={line.payment_method} onValueChange={(val) => updateLine(idx, { payment_method: val as DraftLine["payment_method"] })}>
                        <SelectTrigger className="w-full rounded-none border-border bg-background"><SelectValue placeholder="Method" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">Cash</SelectItem>
                          <SelectItem value="corporate_card">Corporate card</SelectItem>
                          <SelectItem value="personal_card">Personal card</SelectItem>
                          <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.amount_claimed}
                        onChange={(e) => updateLine(idx, { amount_claimed: e.target.value })}
                        placeholder="Amount"
                        className="w-full rounded-none border border-border bg-background px-2 py-1.5 text-right text-sm tabular-nums"
                      />
                      {formLines.length > 1 && (
                        <button
                          onClick={() => removeLine(idx)}
                          className="shrink-0 rounded-md p-1 text-gray-300 transition-colors hover:bg-red-50 hover:text-red-500"
                          aria-label="Remove line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-none bg-primary/5 px-4 py-2.5">
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Receipt className="h-4 w-4 text-primary" /> Total claimed
                </span>
                <span className="text-lg font-semibold text-foreground">{pkr(totalClaimed)}</span>
              </div>
            </div>
          </div>}

          <DialogFooter>
            <Button variant="outline" onClick={() => { resetForm(); setIsFormModalOpen(false); }} className="rounded-none border-border">
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={(isEditMode && !editClaim) || (!isEditMode && !access.create) || !formTitle.trim() || createMutation.isPending || updateMutation.isPending}
              className="rounded-none bg-primary hover:bg-primary/90"
            >
              {createMutation.isPending || updateMutation.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</>
              ) : (
                isEditMode ? 'Update Claim' : 'Save Draft'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── View Claim Modal ──────────────────── */}
      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
        <DialogContent className="rounded-none font-sidebar sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Claim Details</DialogTitle>
          </DialogHeader>
          {selectedClaim && editClaim ? (
            <div className="space-y-5">
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${claimStatusTone(editClaim.status)}`}>
                {CLAIM_STATUS_LABEL[editClaim.status]}
              </span>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel>Claim #</FieldLabel>
                  <p className="font-medium text-foreground">{editClaim.claim_number || '—'}</p>
                </div>
                <div>
                  <FieldLabel>Title</FieldLabel>
                  <p className="font-medium text-foreground">{editClaim.title}</p>
                </div>
                <div>
                  <FieldLabel>Type</FieldLabel>
                  <p className="capitalize text-foreground">{editClaim.claim_type.replace('_', ' ')}</p>
                </div>
                <div>
                  <FieldLabel>Employee ID</FieldLabel>
                  <p className="text-foreground">{editClaim.employee_id}</p>
                </div>
                <div>
                  <FieldLabel>Claimed</FieldLabel>
                  <p className="font-semibold text-foreground">{pkr(editClaim.total_amount_claimed)}</p>
                </div>
                <div>
                  <FieldLabel>Approved</FieldLabel>
                  <p className="font-semibold text-foreground">{pkr(editClaim.total_amount_approved)}</p>
                </div>
              </div>

              {editClaim.line_items && editClaim.line_items.length > 0 && (
                <div className="overflow-hidden rounded-none border border-border">
                  <div className="overflow-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-gray-50/80 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          <th className="px-3 py-2.5 text-left">Category</th>
                          <th className="px-3 py-2.5 text-left">Date</th>
                          <th className="px-3 py-2.5 text-left">Description</th>
                          <th className="px-3 py-2.5 text-right">Claimed</th>
                          <th className="px-3 py-2.5 text-right">Approved</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {editClaim.line_items.map((li) => (
                          <tr key={li.uuid}>
                            <td className="px-3 py-2.5 text-foreground">{li.category?.name || '—'}</td>
                            <td className="px-3 py-2.5 text-muted-foreground">{li.expense_date}</td>
                            <td className="px-3 py-2.5 text-muted-foreground">{li.description || '—'}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-foreground">{pkr(li.amount_pkr)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                              {li.amount_approved ? pkr(li.amount_approved) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            detailState
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsViewModalOpen(false)} className="rounded-none border-border">
              Close
            </Button>
            {!team && (selectedClaim?.status === 'draft' || selectedClaim?.status === 'revision_requested') && (
              <Button
                onClick={() => { setIsViewModalOpen(false); openEdit(selectedClaim); }}
                className="rounded-none bg-primary hover:bg-primary/90"
              >
                <Pencil className="mr-2 h-4 w-4" /> Edit
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Schedule Modal ────────────────────────────────── */}
      <Dialog open={isScheduleModalOpen} onOpenChange={setIsScheduleModalOpen}>
        <DialogContent className="rounded-none font-sidebar sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Schedule Reimbursement</DialogTitle>
            <DialogDescription>Choose a payroll month.</DialogDescription>
          </DialogHeader>
          <div className="py-3">
            <FieldLabel>Payroll Month</FieldLabel>
            <Input
              id="schedule-month"
              type="month"
              value={scheduleMonth}
              onChange={(e) => setScheduleMonth(e.target.value)}
              className="rounded-none border-border"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsScheduleModalOpen(false)} className="rounded-none border-border">
              Cancel
            </Button>
            <Button
              onClick={() => selectedClaim && scheduleMutation.mutate({ uuid: selectedClaim.uuid, month: scheduleMonth })}
              disabled={scheduleMutation.isPending}
              className="rounded-none bg-primary hover:bg-primary/90"
            >
              {scheduleMutation.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Scheduling...</>
              ) : (
                'Schedule'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Confirmation Dialogs (Submit, Cancel, Verify, Reimburse) ── */}
      <AlertDialog open={isSubmitDialogOpen} onOpenChange={setIsSubmitDialogOpen}>
        <AlertDialogContent className="rounded-none font-sidebar">
          <AlertDialogHeader>
            <AlertDialogTitle>Submit Claim?</AlertDialogTitle>
            <AlertDialogDescription>{selectedClaim?.claim_number} will be submitted for approval.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedClaim && submitMutation.mutate(selectedClaim.uuid)}
              className="rounded-none bg-primary hover:bg-primary/90"
            >
              {submitMutation.isPending ? 'Submitting...' : 'Submit'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="rounded-none font-sidebar">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Claim?</AlertDialogTitle>
            <AlertDialogDescription>{selectedClaim?.claim_number} will be cancelled. This can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none">Keep claim</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedClaim && cancelMutation.mutate(selectedClaim.uuid)}
              className="rounded-none bg-red-600 hover:bg-red-700"
            >
              Cancel Claim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isVerifyDialogOpen} onOpenChange={setIsVerifyDialogOpen}>
        <AlertDialogContent className="rounded-none font-sidebar">
          <AlertDialogHeader>
            <AlertDialogTitle>Verify Claim?</AlertDialogTitle>
            <AlertDialogDescription>{selectedClaim?.claim_number} will be marked as finance verified.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedClaim && verifyMutation.mutate(selectedClaim.uuid)}
              className="rounded-none bg-primary hover:bg-primary/90"
            >
              Verify
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isReimburseDialogOpen} onOpenChange={setIsReimburseDialogOpen}>
        <AlertDialogContent className="rounded-none font-sidebar">
          <AlertDialogHeader>
            <AlertDialogTitle>Mark as Reimbursed?</AlertDialogTitle>
            <AlertDialogDescription>{selectedClaim?.claim_number} will be marked reimbursed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedClaim && reimburseMutation.mutate(selectedClaim.uuid)}
              className="rounded-none bg-green-600 hover:bg-green-700"
            >
              Mark Reimbursed
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>
  );
}
