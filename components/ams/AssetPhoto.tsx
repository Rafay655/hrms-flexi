'use client';

import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { amsService } from '@/services/ams.service';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };

/**
 * Asset photo for the detail header. The image route needs the Bearer header, so the photo is fetched as a blob
 * and shown through an object URL. Upload/replace/remove appear only for users who can manage assets; the file
 * type and size are pre-checked here for fast feedback, but the server is the authority (it sniffs the content).
 */
export function AssetPhoto({ uuid, hasImage, canManage }: { uuid: string; hasImage: boolean; canManage: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);

  const photo = useQuery({ queryKey: ['ams', 'assets', uuid, 'image'], queryFn: () => amsService.getAssetImageObjectUrl(uuid), enabled: hasImage, retry: false, staleTime: 60_000 });

  const url = hasImage ? (photo.data ?? null) : null;
  // Free the blob when it is replaced or the component goes away.
  useEffect(() => () => { if (photo.data) window.URL.revokeObjectURL(photo.data); }, [photo.data]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['ams', 'assets', uuid] });
  };
  const message = (e: ApiError, fallback: string) => e?.response?.data?.errors ? Object.values(e.response.data.errors).flat().join(' ') : (e?.response?.data?.message ?? fallback);

  const upload = useMutation({
    mutationFn: (file: File) => amsService.uploadAssetImage(uuid, file),
    onSuccess: () => { toast.success('Photo saved.'); refresh(); },
    onError: (e: ApiError) => toast.error(message(e, 'Could not upload the photo.')),
  });
  const remove = useMutation({
    mutationFn: () => amsService.deleteAssetImage(uuid),
    onSuccess: () => { toast.success('Photo removed.'); refresh(); },
    onError: (e: ApiError) => toast.error(message(e, 'Could not remove the photo.')),
  });

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) { toast.error('Choose a JPEG, PNG or WebP image.'); return; }
    if (file.size > MAX_BYTES) { toast.error('The photo must be 5 MB or smaller.'); return; }
    upload.mutate(file);
  };

  return (
    <div className="flex items-center gap-3" data-testid="asset-photo">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob: object URL from an authenticated fetch; next/image cannot load it */}
        {url ? <img src={url} alt="Asset" className="h-full w-full object-cover" /> : hasImage && photo.isLoading ? 'Loading…' : hasImage && photo.isError ? 'Unavailable' : 'No photo'}
      </div>
      {canManage && (
        <div className="flex flex-col gap-1">
          <input ref={input} type="file" accept={ACCEPTED.join(',')} className="hidden" data-testid="asset-photo-input" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          <Button type="button" variant="outline" size="sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
            {upload.isPending ? 'Uploading…' : hasImage ? 'Replace photo' : 'Upload photo'}
          </Button>
          {hasImage && <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => remove.mutate()}>Remove</Button>}
        </div>
      )}
    </div>
  );
}
