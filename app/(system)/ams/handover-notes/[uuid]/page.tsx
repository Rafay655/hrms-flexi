'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { SignaturePad } from '@/components/ams/SignaturePad';
import { useAmsCan } from '@/lib/ams-permissions';
import { parseApiError } from '@/lib/api-error';
import { amsService } from '@/services/ams.service';
import { formatDate, formatDateTime } from '@/lib/ams-format';

export default function HandoverNoteDetailPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const queryClient = useQueryClient();

  // Adaptation (disclosed): the HandoverNoteResource does not expose which employee
  // the note belongs to, so the frontend cannot tell whether the current viewer is
  // the assigned employee — the employee-signature panel is shown to any viewer per
  // the brief, and the backend's HandoverNotePolicy::sign() (requires
  // note.employee.user_id === current user + ams.handovernote.sign) is the real
  // gate; a mismatched signer gets a toasted 403. The HR countersign button, however,
  // CAN be soft-gated client-side: HandoverNotePolicy::hrSign() requires the
  // 'ams.assignment.manage' permission, which is already available in Redux auth
  // state and already used this same way elsewhere in the app (e.g.
  // frontend/app/(system)/flexi-import/new/page.tsx). Hiding the button for users who
  // lack that permission avoids showing a control that would always 403, with no
  // security implication either way since the backend enforces it regardless.
  const [signError, setSignError] = useState<string | null>(null);
  const [confirmHr, setConfirmHr] = useState(false);
  const can = useAmsCan();
  const canHrSign = can.manageAssignments;

  const { data: note, isLoading } = useQuery({
    queryKey: ['ams', 'handover-notes', uuid],
    queryFn: () => amsService.getHandoverNote(uuid),
  });

  const signMutation = useMutation({
    mutationFn: (signature: string) => amsService.signHandoverNote(uuid, signature),
    onSuccess: () => {
      toast.success('Signature recorded.');
      setSignError(null);
      queryClient.invalidateQueries({ queryKey: ['ams', 'handover-notes', uuid] });
    },
    onError: (e: unknown) => setSignError(parseApiError(e).message),   // shown under the pad, which keeps the drawn signature
  });

  const hrSignMutation = useMutation({
    mutationFn: () => amsService.hrSignHandoverNote(uuid),
    onSuccess: () => {
      toast.success('Countersigned as HR/Admin.');
      queryClient.invalidateQueries({ queryKey: ['ams', 'handover-notes', uuid] });
    },
    onError: (e: unknown) => toast.error(parseApiError(e).message),
  });

  // The PDF route requires auth:sanctum, so it must go through the authenticated
  // axios instance (blob fetch + client-side save) rather than a plain <a href> —
  // see amsService.downloadHandoverNotePdf.
  const downloadPdfMutation = useMutation({
    mutationFn: () => amsService.downloadHandoverNotePdf(uuid),
    onError: (e: unknown) => toast.error(parseApiError(e).message),
  });

  if (isLoading || !note) {
    return <div className="p-6 text-center text-gray-500">Loading handover note...</div>;
  }

  return (
    <div className="p-3 max-w-2xl">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="capitalize">{note.note_type} Handover Note</CardTitle>
          <Badge className={note.is_acknowledged ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}>
            {note.is_acknowledged ? 'Acknowledged' : 'Pending signature'}
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="text-sm text-gray-600" data-testid="note-summary">
            {note.employee?.name && <p>For <span className="font-medium text-gray-900">{note.employee.name}</span>{note.employee.employee_code ? ` (${note.employee.employee_code})` : ''}, dated {formatDate(note.note_date)}.</p>}
            {!note.employee?.name && <p>Dated {formatDate(note.note_date)}.</p>}
            {(note.assets ?? []).length > 0
              ? <ul className="mt-2 list-disc pl-5">{(note.assets ?? []).map((a) => <li key={a.uuid}><span className="font-mono text-gray-900">{a.asset_tag}</span> — {a.name}</li>)}</ul>
              : <p className="mt-1">{note.asset_ids.length} asset(s) covered by this note.</p>}
          </div>

          {note.is_acknowledged && note.pdf_path && (
            <button
              type="button"
              onClick={() => downloadPdfMutation.mutate()}
              disabled={downloadPdfMutation.isPending}
              className="text-[#1E1B4B] underline text-sm text-left w-fit disabled:opacity-50"
            >
              {downloadPdfMutation.isPending ? 'Downloading...' : 'Download signed PDF'}
            </button>
          )}

          {!note.employee_signed_at && !can.signHandover && (
            <p className="text-sm text-gray-600" data-testid="cannot-sign">Waiting for the employee to sign. Only the employee named on this note can sign it.</p>
          )}
          {!note.employee_signed_at && can.signHandover && (
            <div>
              <p className="text-sm font-medium mb-2">Employee Signature</p>
              <SignaturePad onSave={(dataUrl) => { setSignError(null); signMutation.mutate(dataUrl); }} disabled={signMutation.isPending} error={signError} />
            </div>
          )}
          {note.employee_signed_at && <p className="text-sm text-green-700">✓ Employee signed on {formatDateTime(note.employee_signed_at)}</p>}

          {!note.hr_signed_at && canHrSign && (
            <Button
              className="bg-[#1E1B4B] hover:bg-[#2A2675] w-fit"
              disabled={hrSignMutation.isPending}
              onClick={() => setConfirmHr(true)}
            >
              {hrSignMutation.isPending ? 'Signing...' : 'Countersign as HR/Admin'}
            </Button>
          )}
          {note.hr_signed_at && <p className="text-sm text-green-700">✓ HR/Admin signed on {formatDateTime(note.hr_signed_at)}</p>}
        </CardContent>
      </Card>

      <AlertDialog open={confirmHr} onOpenChange={setConfirmHr}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Countersign this handover note?</AlertDialogTitle>
            <AlertDialogDescription>This records your HR/Admin countersignature on this note.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction className="bg-[#1E1B4B] hover:bg-[#2A2675]" onClick={() => hrSignMutation.mutate()}>Countersign</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
