'use client';

import { useState } from 'react';
import { useAppSelector } from '@/store/hooks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { AppLoader } from '@/components/ui/app-loader';
import { Modal } from '../../../connect-central/access/permissions/permission-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SignaturePad } from '@/components/ams/SignaturePad';
import { useAmsCan } from '@/lib/ams-permissions';
import { parseApiError } from '@/lib/api-error';
import { amsService } from '@/services/ams.service';
import { formatDate, formatDateTime } from '@/lib/ams-format';

export default function HandoverNoteDetailPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <HandoverDetail key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function HandoverDetail({scope}:{scope:string}) {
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
  const [hrError,setHrError]=useState('');
  const [feedback,setFeedback]=useState<{error:boolean;message:string}|null>(null);
  const can = useAmsCan();
  const canHrSign = can.manageAssignments;

  const { data: note, isLoading, isError, refetch } = useQuery({
    queryKey: ['ams', 'handover-notes', uuid, scope],
    queryFn: ({signal}) => amsService.getHandoverNote(uuid,signal),
  });

  const signMutation = useMutation({
    mutationFn: (signature: string) => amsService.signHandoverNote(uuid, signature),
    onSuccess: () => {
      setFeedback({error:false,message:'Signature recorded.'});
      setSignError(null);
      queryClient.invalidateQueries({ queryKey: ['ams', 'handover-notes', uuid] });
    },
    onError: (e: unknown) => setSignError(parseApiError(e).message),   // shown under the pad, which keeps the drawn signature
  });

  const hrSignMutation = useMutation({
    mutationFn: () => amsService.hrSignHandoverNote(uuid),
    onSuccess: () => {
      setConfirmHr(false);setHrError('');setFeedback({error:false,message:'Countersigned as HR/Admin.'});
      queryClient.invalidateQueries({ queryKey: ['ams', 'handover-notes', uuid] });
    },
    onError: (e: unknown) => setHrError(parseApiError(e).message),
  });

  // The PDF route requires auth:sanctum, so it must go through the authenticated
  // axios instance (blob fetch + client-side save) rather than a plain <a href> —
  // see amsService.downloadHandoverNotePdf.
  const downloadPdfMutation = useMutation({
    mutationFn: () => amsService.downloadHandoverNotePdf(uuid),
    onError: (e: unknown) => setFeedback({error:true,message:parseApiError(e).message}),
  });

  if(isError)return <div role="alert" className="space-y-3 p-6 font-sidebar text-sm"><p className="text-destructive">Could not load handover note.</p><Button variant="outline" onClick={()=>refetch()}>Try again</Button></div>;
  if (isLoading || !note) return <AppLoader label="Loading handover note…"/>;

  return (
    <div className="space-y-4 py-2 font-sidebar [&_button]:rounded-none">
      <Card className="rounded-none border-border shadow-none">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-2xl font-semibold capitalize">{note.note_type} Handover Note</CardTitle>
          <Badge className={note.is_acknowledged ? 'rounded-none border-primary/15 bg-primary/5 text-primary' : 'rounded-none border-accent bg-accent/30 text-accent-foreground'}>
            {note.is_acknowledged ? 'Acknowledged' : 'Pending signature'}
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="text-sm text-muted-foreground" data-testid="note-summary">
            {note.employee?.name && <p>For <span className="font-medium text-foreground">{note.employee.name}</span>{note.employee.employee_code ? ` (${note.employee.employee_code})` : ''}, dated {formatDate(note.note_date)}.</p>}
            {!note.employee?.name && <p>Dated {formatDate(note.note_date)}.</p>}
            {(note.assets ?? []).length > 0
              ? <ul className="mt-2 list-disc pl-5">{(note.assets ?? []).map((a) => <li key={a.uuid}><span className="font-medium text-foreground">{a.asset_tag}</span> — {a.name}</li>)}</ul>
              : <p className="mt-1">{note.asset_ids.length} asset(s) covered by this note.</p>}
          </div>

          {note.is_acknowledged && note.pdf_path && (
            <button
              type="button"
              onClick={() => downloadPdfMutation.mutate()}
              disabled={downloadPdfMutation.isPending}
              className="text-primary underline text-sm text-left w-fit disabled:opacity-50"
            >
              {downloadPdfMutation.isPending ? 'Downloading...' : 'Download signed PDF'}
            </button>
          )}

          {!note.employee_signed_at && !can.signHandover && (
            <p className="text-sm text-muted-foreground" data-testid="cannot-sign">Waiting for the employee to sign. Only the employee named on this note can sign it.</p>
          )}
          {!note.employee_signed_at && can.signHandover && (
            <div>
              <p className="text-sm font-medium mb-2">Employee Signature</p>
              <SignaturePad onSave={(dataUrl) => { setSignError(null); signMutation.mutate(dataUrl); }} disabled={signMutation.isPending} error={signError} />
            </div>
          )}
          {note.employee_signed_at && <p className="text-sm text-primary">✓ Employee signed on {formatDateTime(note.employee_signed_at)}</p>}

          {!note.hr_signed_at && canHrSign && (
            <Button
              className="bg-primary text-primary-foreground hover:bg-primary/90 w-fit"
              disabled={hrSignMutation.isPending}
              onClick={() => {setHrError('');setConfirmHr(true);}}
            >
              {hrSignMutation.isPending ? 'Signing...' : 'Countersign as HR/Admin'}
            </Button>
          )}
          {note.hr_signed_at && <p className="text-sm text-primary">✓ HR/Admin signed on {formatDateTime(note.hr_signed_at)}</p>}
        </CardContent>
      </Card>

      {confirmHr&&<Modal title="Countersign this handover note?" description="This records your HR/Admin countersignature on this note." busy={hrSignMutation.isPending} onClose={()=>setConfirmHr(false)} footer={<><Button variant="outline" disabled={hrSignMutation.isPending} onClick={()=>setConfirmHr(false)}>Back</Button><Button disabled={hrSignMutation.isPending} onClick={()=>{if(!hrSignMutation.isPending)hrSignMutation.mutate();}}>{hrSignMutation.isPending?'Signing…':'Countersign'}</Button></>}><p className="bg-primary/5 p-4 text-sm text-muted-foreground">Confirm that you have reviewed the assets and handover details before signing.</p>{hrError&&<p role="alert" className="text-sm text-destructive">{hrError}</p>}</Modal>}
      {feedback&&<Modal title={feedback.error?'Action could not be completed':'Signature saved'} description={feedback.message} onClose={()=>setFeedback(null)} footer={<Button onClick={()=>setFeedback(null)}>Done</Button>}><p className={`border p-4 text-sm ${feedback.error?'border-destructive/20 bg-destructive/5 text-destructive':'border-primary/15 bg-primary/5 text-primary'}`}>{feedback.message}</p></Modal>}

    </div>
  );
}
