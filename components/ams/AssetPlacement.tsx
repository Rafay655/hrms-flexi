'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { amsService } from '@/services/ams.service';
import type { AmsAsset } from '@/types/ams.types';

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
const message = (e: ApiError, fallback: string) => e?.response?.data?.errors ? Object.values(e.response.data.errors).flat().join(' ') : (e?.response?.data?.message ?? fallback);

/**
 * Where an asset physically sits (branch) and which department it belongs to, with a Change action for asset
 * managers. Both are optional and clearable. Only the two fields are sent (a partial PUT), so nothing else on the
 * asset can be altered from here; the server validates that the branch and department belong to the company.
 */
export function AssetPlacement({ asset, canManage }: { asset: AmsAsset; canManage: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState(asset.location?.uuid ?? '');
  const [department, setDepartment] = useState(asset.department ? String(asset.department.id) : '');

  const options = useQuery({ queryKey: ['ams', 'placement-options'], queryFn: () => amsService.getPlacementOptions(), enabled: open });

  const save = useMutation({
    mutationFn: () => amsService.updateAsset(asset.uuid, { location_uuid: location || null, department_id: department ? Number(department) : null }),
    onSuccess: () => { toast.success('Placement updated.'); setOpen(false); qc.invalidateQueries({ queryKey: ['ams', 'assets'] }); },
    onError: (e: ApiError) => toast.error(message(e, 'Could not update the placement.')),
  });

  return (
    <>
      <div data-testid="asset-location"><p className="text-sm text-gray-500">Location</p><p className="font-medium">{asset.location?.name ?? '—'}</p></div>
      <div data-testid="asset-department">
        <p className="text-sm text-gray-500">Department</p>
        <p className="font-medium">{asset.department?.name ?? '—'}</p>
        {canManage && <button type="button" className="mt-1 text-xs text-blue-700 underline" onClick={() => { setLocation(asset.location?.uuid ?? ''); setDepartment(asset.department ? String(asset.department.id) : ''); setOpen(true); }}>Change location / department</button>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-3xl sm:max-w-3xl">
          <DialogHeader><DialogTitle>Location and department</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor="placement-location">Location (branch)</Label>
              <select id="placement-location" className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm" value={location} onChange={(e) => setLocation(e.target.value)}>
                <option value="">None</option>
                {(options.data?.branches ?? []).map((b) => <option key={b.uuid} value={b.uuid}>{b.name}</option>)}
              </select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="placement-department">Department</Label>
              <select id="placement-department" className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm" value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="">None</option>
                {(options.data?.departments ?? []).map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button className="bg-[#1E1B4B] hover:bg-[#2A2675]" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
