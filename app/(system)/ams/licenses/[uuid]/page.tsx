'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { AppLoader } from '@/components/ui/app-loader';
import { ListingTable, ListingPagination } from '@/components/shared/listing-ui';
import { Modal } from '../../../connect-central/access/permissions/permission-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { AssignSeatDialog, type AssignSeatValues } from '@/components/ams/RecordDialogs';
import { RecordHistory, RecordDates } from '@/components/ams/RecordHistory';
import { amsService } from '@/services/ams.service';
import { LicenseDialog, type LicenseValues } from '@/components/ams/LicenseDialog';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { formatDate, formatMoney } from '@/lib/ams-format';
import { employeeService } from '@/services/employee.service';
import { useAppSelector } from '@/store/hooks';

const EXPIRY_COLORS: Record<string, string> = {
  active: 'border-primary/15 bg-primary/5 text-primary',
  expired: 'border-destructive/20 bg-destructive/5 text-destructive',
};

// License detail: capacity summary + combined active/revoked roster (design
// spec §8) — no separate reporting screen, no dashboard cards (§11).
export default function LicenseDetailPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <LicenseDetail key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function LicenseDetail({scope}:{scope:string}) {
  const { uuid } = useParams<{ uuid: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  // Permission-driven UI (design spec §8, final-review fix #5) — same pattern as
  // the list page and app/(system)/ams/handover-notes/[uuid]/page.tsx: view-only
  // permission renders the read-only detail/roster with no mutation controls.
  const permissions = useAppSelector((s) => s.auth.permissions);
  const canManage = permissions.includes('ams.license.manage');

  const [feedback,setFeedback]=useState<{error:boolean;message:string}|null>(null);const [deleteError,setDeleteError]=useState('');
  const [rosterSize,setRosterSize]=useState(15);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignError, setAssignError] = useState<ParsedApiError | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<ParsedApiError | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [assignmentsPage, setAssignmentsPage] = useState(1);

  const { data: license, isLoading, isError, refetch } = useQuery({
    queryKey: ['ams', 'licenses', uuid, scope],
    queryFn: () => amsService.getLicense(uuid),
  });

  const { data: assignmentsRes,isLoading:rosterLoading,isError:rosterError,refetch:refreshRoster } = useQuery({
    queryKey: ['ams', 'licenses', uuid, 'assignments', scope, assignmentsPage,rosterSize],
    queryFn: () => amsService.getLicenseAssignments(uuid, { page: assignmentsPage, per_page: rosterSize }),
  });
  const assignments = assignmentsRes?.data ?? [];
  const assignmentsMeta = assignmentsRes?.meta;

  const { data: employees, isLoading: employeesLoading } = useQuery({
    queryKey: ['people-hub', 'employees', 'all',scope],
    queryFn: () => employeeService.getAll({ per_page: 500, detailed: 0 }),
    enabled:canManage&&assignOpen,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['ams', 'licenses', uuid] });
    queryClient.invalidateQueries({ queryKey: ['ams', 'licenses', uuid, 'assignments'] });
    queryClient.invalidateQueries({ queryKey: ['ams', 'licenses'] });
  };

  const assign = useMutation({
    mutationFn: (v: AssignSeatValues) => amsService.assignLicense(uuid, v),
    onSuccess: () => {
      setFeedback({error:false,message:'Seat assigned.'});
      setAssignOpen(false); setAssignError(null);
      invalidate();
    },
    onError: (e: unknown) => setAssignError(parseApiError(e)),   // stays in the open dialog
  });

  const revoke = useMutation({
    mutationFn: (assignmentUuid: string) => amsService.revokeLicenseAssignment(assignmentUuid, new Date().toISOString().slice(0, 10)),
    onSuccess: () => {
      setFeedback({error:false,message:'Seat revoked.'});
      invalidate();
    },
    onError: (e:unknown) => setFeedback({error:true,message:parseApiError(e).message}),
  });

  // The dialog hands back clean values (a blank key is left out so the stored key is kept; only an explicit new key or "remove" changes it).
  const update = useMutation({
    mutationFn: (values: LicenseValues) => amsService.updateLicense(uuid, { ...values }),
    onSuccess: () => {
      setFeedback({error:false,message:'License updated.'});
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
      queryClient.invalidateQueries({ queryKey: ['ams', 'licenses'] });
      router.push('/ams/licenses');
    },
    // e.g. delete-with-active-assignments 422 — surfaced verbatim, matching
    // vendors/page.tsx's deleteMutation.onError convention.
    onError: (e:unknown) => setDeleteError(parseApiError(e).message),
  });

  const openEdit = () => { setEditError(null); setEditOpen(true); };

  if(isError)return <div role="alert" className="p-6 font-sidebar text-sm"><p className="text-destructive">Could not load license.</p><Button variant="outline" onClick={()=>refetch()}>Try again</Button></div>;
  if (isLoading || !license) return <AppLoader label="Loading license…"/>;

  const canAssign = canManage && license.available_seats > 0 && license.expiry_state === 'active';

  return (
    <div className="space-y-4 py-2 font-sidebar [&_button]:rounded-none">
      <Card className="rounded-none border-border shadow-none">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-2xl font-semibold">{license.name}</CardTitle>
            <p className="text-sm text-muted-foreground">{license.publisher_name ?? '—'}</p>
            <RecordDates createdAt={license.created_at} updatedAt={license.updated_at} />
            <p className="text-xs text-muted-foreground" data-testid="license-meta">
              {license.license_type ? license.license_type.charAt(0).toUpperCase() + license.license_type.slice(1) : 'Type not set'}
              {license.is_active === false && <span className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-gray-700">Inactive</span>}
              {license.has_license_key && (
                <span className="ml-2" data-testid="license-key">
                  Key: <span className="font-mono">{revealedKey ?? license.license_key_masked}</span>
                  {canManage && (revealedKey === null
                    ? <button type="button" className="ml-2 text-primary underline" onClick={() => amsService.revealLicenseKey(uuid).then(setRevealedKey).catch(() => setFeedback({error:true,message:'Could not reveal the key.'}))}>Reveal</button>
                    : <button type="button" className="ml-2 text-primary underline" onClick={() => setRevealedKey(null)}>Hide</button>)}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={EXPIRY_COLORS[license.expiry_state]}>{license.expiry_date ? formatDate(license.expiry_date) : 'Perpetual'}</Badge>
            {canManage && (
              <>
                <Button size="sm" variant="outline" onClick={openEdit}>Edit</Button>
                <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => {setDeleteError('');setDeleteOpen(true);}}>Delete</Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-2 gap-4 rounded-sm border border-border bg-primary/5 p-4 lg:grid-cols-4">
            <div><p className="text-sm text-muted-foreground">Seats Purchased</p><p className="text-xl font-semibold">{license.seats_purchased}</p></div>
            <div><p className="text-sm text-muted-foreground">Active Assignments</p><p className="text-xl font-semibold">{license.active_assignments}</p></div>
            <div><p className="text-sm text-muted-foreground">Available</p><p className="text-xl font-semibold">{license.available_seats}</p></div>
            <div><p className="text-sm text-muted-foreground">Cost / Seat</p><p className="text-xl font-semibold">{formatMoney(license.cost_per_seat)}</p></div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-medium">Assignment Roster</h3>
              {canManage && (
                <Button size="sm" disabled={!canAssign} onClick={() => { setAssignError(null); setAssignOpen(true); }}>Assign Seat</Button>
              )}
            </div>
            <div className="overflow-hidden border border-border">{rosterError?<div role="alert" className="p-4 text-sm text-destructive">Could not load assignments. <button className="underline" onClick={()=>refreshRoster()}>Try again</button></div>:<ListingTable rows={assignments} rowKey={row=>row.uuid} loading={rosterLoading?<AppLoader label="Loading seat assignments…"/>:undefined} empty="No assignments." columns={[
              {key:'sr',label:'Sr.',className:'w-14',render:(_,i)=>((assignmentsMeta?.current_page??assignmentsPage)-1)*rosterSize+i+1},
              {key:'target',label:'Target',render:row=>row.employee?(row.employee.name||row.employee.employee_code||`Employee ${row.employee.uuid.slice(0,8)}`):row.asset?`${row.asset.asset_tag} — ${row.asset.name}`:'—'},
              {key:'assigned',label:'Assigned',render:row=>formatDate(row.assigned_date)},
              {key:'revoked',label:'Revoked',render:row=>formatDate(row.revoked_date)},
              {key:'actions',label:'Actions',render:row=>canManage&&!row.revoked_date?<Button size="sm" variant="outline" disabled={revoke.isPending} onClick={()=>revoke.mutate(row.uuid)}>Revoke</Button>:'—'}
            ]}/>}<ListingPagination page={assignmentsMeta?.current_page??assignmentsPage} pages={Math.max(1,assignmentsMeta?.last_page??1)} total={assignmentsMeta?.total} count={assignments.length} size={assignmentsMeta?.per_page??rosterSize} onPage={setAssignmentsPage} onSize={value=>{setRosterSize(value);setAssignmentsPage(1);}} disabled={rosterLoading||rosterError}/></div>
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


      {deleteOpen&&<Modal title="Delete License?" description={license.name} busy={remove.isPending} onClose={()=>setDeleteOpen(false)} footer={<><Button variant="outline" disabled={remove.isPending} onClick={()=>setDeleteOpen(false)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={()=>{if(!remove.isPending){setDeleteError('');remove.mutate();}}}>{remove.isPending?'Deleting…':'Delete'}</Button></>}><p className="border border-destructive/15 bg-destructive/5 p-4 text-sm text-muted-foreground">This permanently removes the license. The backend may prevent deletion when active assignments exist.</p>{deleteError&&<p role="alert" className="text-sm text-destructive">{deleteError}</p>}</Modal>}
      {feedback&&<Modal title={feedback.error?'Action could not be completed':'Changes saved'} description={feedback.message} onClose={()=>setFeedback(null)} footer={<Button onClick={()=>setFeedback(null)}>Done</Button>}><p className={`p-4 text-sm ${feedback.error?'bg-destructive/5 text-destructive':'bg-primary/5 text-primary'}`}>{feedback.message}</p></Modal>}

    </div>
  );
}
