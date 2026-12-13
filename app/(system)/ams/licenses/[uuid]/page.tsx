'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AssignSeatDialog, type AssignSeatValues } from '@/components/ams/RecordDialogs';
import { RecordHistory, RecordDates } from '@/components/ams/RecordHistory';
import { amsService } from '@/services/ams.service';
import { LicenseDialog, type LicenseValues } from '@/components/ams/LicenseDialog';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { formatDate, formatMoney } from '@/lib/ams-format';
import { employeeService } from '@/services/employee.service';
import { useAppSelector } from '@/store/hooks';

const EXPIRY_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  expired: 'bg-red-100 text-red-800',
};

// License detail: capacity summary + combined active/revoked roster (design
// spec §8) — no separate reporting screen, no dashboard cards (§11).
export default function LicenseDetailPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  // Permission-driven UI (design spec §8, final-review fix #5) — same pattern as
  // the list page and app/(system)/ams/handover-notes/[uuid]/page.tsx: view-only
  // permission renders the read-only detail/roster with no mutation controls.
  const permissions = useAppSelector((s) => s.auth.permissions);
  const canManage = permissions.includes('ams.license.manage');

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignError, setAssignError] = useState<ParsedApiError | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<ParsedApiError | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [assignmentsPage, setAssignmentsPage] = useState(1);

  const { data: license, isLoading } = useQuery({
    queryKey: ['ams', 'licenses', uuid],
    queryFn: () => amsService.getLicense(uuid),
  });

  const { data: assignmentsRes } = useQuery({
    queryKey: ['ams', 'licenses', uuid, 'assignments', assignmentsPage],
    queryFn: () => amsService.getLicenseAssignments(uuid, { page: assignmentsPage, per_page: 15 }),
  });
  const assignments = assignmentsRes?.data ?? [];
  const assignmentsMeta = assignmentsRes?.meta;

  const { data: employees, isLoading: employeesLoading } = useQuery({
    queryKey: ['people-hub', 'employees', 'all'],
    queryFn: () => employeeService.getAll({ per_page: 500, detailed: 0 }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['ams', 'licenses', uuid] });
    queryClient.invalidateQueries({ queryKey: ['ams', 'licenses', uuid, 'assignments'] });
    queryClient.invalidateQueries({ queryKey: ['ams', 'licenses'] });
  };

  const assign = useMutation({
    mutationFn: (v: AssignSeatValues) => amsService.assignLicense(uuid, v),
    onSuccess: () => {
      toast.success('Seat assigned.');
      setAssignOpen(false); setAssignError(null);
      invalidate();
    },
    onError: (e: unknown) => setAssignError(parseApiError(e)),   // stays in the open dialog
  });

  const revoke = useMutation({
    mutationFn: (assignmentUuid: string) => amsService.revokeLicenseAssignment(assignmentUuid, new Date().toISOString().slice(0, 10)),
    onSuccess: () => {
      toast.success('Seat revoked.');
      invalidate();
    },
    onError: (e: { response?: { data?: { message?: string } } }) => toast.error(e?.response?.data?.message ?? 'Could not revoke seat.'),
  });

  // The dialog hands back clean values (a blank key is left out so the stored key is kept; only an explicit new key or "remove" changes it).
  const update = useMutation({
    mutationFn: (values: LicenseValues) => amsService.updateLicense(uuid, { ...values }),
    onSuccess: () => {
      toast.success('License updated.');
      setEditOpen(false);
      setEditError(null);
      invalidate();
    },
    // Server 422s (e.g. downsize-below-active-count, purchase date past assignment history) stay in the open dialog,
    // under the field where there is one, with everything typed kept: the invariants are only usable if their rejection is visible.
    onError: (e: unknown) => setEditError(parseApiError(e)),
  });

  const remove = useMutation({
    mutationFn: () => amsService.deleteLicense(uuid),
    onSuccess: () => {
      toast.success('License deleted.');
      queryClient.invalidateQueries({ queryKey: ['ams', 'licenses'] });
      router.push('/ams/licenses');
    },
    // e.g. delete-with-active-assignments 422 — surfaced verbatim, matching
    // vendors/page.tsx's deleteMutation.onError convention.
    onError: (e: { response?: { data?: { message?: string } } }) => toast.error(e?.response?.data?.message ?? 'Could not delete license.'),
  });

  const openEdit = () => { setEditError(null); setEditOpen(true); };

  if (isLoading || !license) {
    return <div className="p-6 text-center text-gray-500">Loading license...</div>;
  }

  const canAssign = canManage && license.available_seats > 0 && license.expiry_state === 'active';

  return (
    <div className="p-3">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-2xl">{license.name}</CardTitle>
            <p className="text-sm text-gray-500">{license.publisher_name ?? '—'}</p>
            <RecordDates createdAt={license.created_at} updatedAt={license.updated_at} />
            <p className="text-xs text-gray-500" data-testid="license-meta">
              {license.license_type ? license.license_type.charAt(0).toUpperCase() + license.license_type.slice(1) : 'Type not set'}
              {license.is_active === false && <span className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-gray-700">Inactive</span>}
              {license.has_license_key && (
                <span className="ml-2" data-testid="license-key">
                  Key: <span className="font-mono">{revealedKey ?? license.license_key_masked}</span>
                  {canManage && (revealedKey === null
                    ? <button type="button" className="ml-2 text-blue-700 underline" onClick={() => amsService.revealLicenseKey(uuid).then(setRevealedKey).catch(() => toast.error('Could not reveal the key.'))}>Reveal</button>
                    : <button type="button" className="ml-2 text-blue-700 underline" onClick={() => setRevealedKey(null)}>Hide</button>)}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={EXPIRY_COLORS[license.expiry_state]}>{license.expiry_date ? formatDate(license.expiry_date) : 'Perpetual'}</Badge>
            {canManage && (
              <>
                <Button size="sm" variant="outline" onClick={openEdit}>Edit</Button>
                <Button size="sm" variant="outline" className="text-red-600 hover:text-red-700" onClick={() => setDeleteOpen(true)}>Delete</Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-4 gap-4">
            <div><p className="text-sm text-gray-500">Seats Purchased</p><p className="text-xl font-semibold">{license.seats_purchased}</p></div>
            <div><p className="text-sm text-gray-500">Active Assignments</p><p className="text-xl font-semibold">{license.active_assignments}</p></div>
            <div><p className="text-sm text-gray-500">Available</p><p className="text-xl font-semibold">{license.available_seats}</p></div>
            <div><p className="text-sm text-gray-500">Cost / Seat</p><p className="text-xl font-semibold">{formatMoney(license.cost_per_seat)}</p></div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-medium">Assignment Roster</h3>
              {canManage && (
                <Button size="sm" disabled={!canAssign} onClick={() => { setAssignError(null); setAssignOpen(true); }}>Assign Seat</Button>
              )}
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="py-2 px-3 text-left">Target</th>
                    <th className="py-2 px-3 text-left">Assigned</th>
                    <th className="py-2 px-3 text-left">Revoked</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {assignments.length === 0 ? (
                    <tr><td colSpan={4} className="py-6 text-center text-gray-500">No assignments.</td></tr>
                  ) : (
                    assignments.map((a) => (
                      <tr key={a.uuid}>
                        <td className="py-2 px-3">{a.employee ? (a.employee.name || a.employee.employee_code || `Employee ${a.employee.uuid.slice(0, 8)}`) : `${a.asset?.asset_tag} — ${a.asset?.name}`}</td>
                        <td className="py-2 px-3">{formatDate(a.assigned_date)}</td>
                        <td className="py-2 px-3">{formatDate(a.revoked_date)}</td>
                        <td className="py-2 px-3 text-right">
                          {canManage && !a.revoked_date && (
                            <Button size="sm" variant="outline" onClick={() => revoke.mutate(a.uuid)} disabled={revoke.isPending}>Revoke</Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {assignmentsMeta && assignmentsMeta.last_page > 1 && (
              <div className="flex justify-between items-center mt-4 text-sm text-gray-600">
                <span>Page {assignmentsMeta.current_page} of {assignmentsMeta.last_page}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={assignmentsPage === 1} onClick={() => setAssignmentsPage(assignmentsPage - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={assignmentsPage === assignmentsMeta.last_page} onClick={() => setAssignmentsPage(assignmentsPage + 1)}>Next</Button>
                </div>
              </div>
            )}
          </div>
          <div>
            <h3 className="font-medium mb-3">History</h3>
            <RecordHistory queryKey={['ams', 'licenses', uuid, 'history']} load={() => amsService.getLicenseHistory(uuid)} />
          </div>
        </CardContent>
      </Card>

      {assignOpen && (
        <AssignSeatDialog licenseName={license.name} availableSeats={license.available_seats}
          employees={(employees ?? []).map((e) => ({ value: e.uuid, label: e.name && e.employee_code && e.name !== e.employee_code ? `${e.name} · ${e.employee_code}` : (e.name ?? e.employee_code ?? '') }))}
          employeesLoading={employeesLoading} saving={assign.isPending} error={assignError}
          onClose={() => { setAssignOpen(false); setAssignError(null); }} onSubmit={(v) => assign.mutate(v)} />
      )}

      {editOpen && license && (
        <LicenseDialog
          license={license}
          saving={update.isPending}
          error={editError}
          onClose={() => { setEditOpen(false); setEditError(null); }}
          onSubmit={(values) => update.mutate(values)}
        />
      )}


      {/* ── Delete confirmation (final-review fix #6) ── */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete License?</AlertDialogTitle>
            <AlertDialogDescription>
              {license.name} will be permanently removed. This is only possible while the license has no active assignments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {remove.isPending ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
