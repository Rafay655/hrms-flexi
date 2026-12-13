'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { amsService } from '@/services/ams.service';
import type { AssetDocType } from '@/types/ams.types';

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const TYPE_LABEL: Record<AssetDocType, string> = { invoice: 'Invoice', warranty_card: 'Warranty card', photo: 'Photo', other: 'Other' };

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
const message = (e: ApiError, fallback: string) => e?.response?.data?.errors ? Object.values(e.response.data.errors).flat().join(' ') : (e?.response?.data?.message ?? fallback);
const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/**
 * Documents tab on the asset detail page: invoices, warranty cards and other files. Anyone who can view the asset
 * can list and download; only asset managers see the upload form and the delete buttons (the server enforces both).
 * Files are fetched through the authenticated client and saved as downloads, never opened as a page.
 */
export function AssetDocuments({ uuid, canManage }: { uuid: string; canManage: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<AssetDocType>('invoice');
  const [title, setTitle] = useState('');
  const key = ['ams', 'assets', uuid, 'documents'];

  const docs = useQuery({ queryKey: key, queryFn: () => amsService.getAssetDocuments(uuid), retry: false });

  const upload = useMutation({
    mutationFn: (file: File) => amsService.uploadAssetDocument(uuid, { file, doc_type: docType, title: title.trim() || undefined }),
    onSuccess: () => { toast.success('Document attached.'); setTitle(''); qc.invalidateQueries({ queryKey: key }); },
    onError: (e: ApiError) => toast.error(message(e, 'Could not attach the document.')),
  });
  const remove = useMutation({
    mutationFn: (docUuid: string) => amsService.deleteAssetDocument(uuid, docUuid),
    onSuccess: () => { toast.success('Document removed.'); qc.invalidateQueries({ queryKey: key }); },
    onError: (e: ApiError) => toast.error(message(e, 'Could not remove the document.')),
  });
  const download = useMutation({
    mutationFn: (d: { uuid: string; original_name: string }) => amsService.downloadAssetDocument(uuid, d.uuid, d.original_name),
    onError: (e: ApiError) => toast.error(message(e, 'Could not download the document.')),
  });

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) { toast.error('Attach a PDF, JPEG, PNG or WebP file.'); return; }
    if (file.size > MAX_BYTES) { toast.error('The file must be 10 MB or smaller.'); return; }
    upload.mutate(file);
  };

  return (
    <div className="space-y-4" data-testid="asset-documents">
      {canManage && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 p-3">
          <div className="grid gap-1">
            <label htmlFor="doc-type" className="text-xs text-gray-600">Type</label>
            <select id="doc-type" className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm" value={docType} onChange={(e) => setDocType(e.target.value as AssetDocType)}>
              {(Object.keys(TYPE_LABEL) as AssetDocType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </div>
          <div className="grid gap-1">
            <label htmlFor="doc-title" className="text-xs text-gray-600">Title (optional)</label>
            <Input id="doc-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className="w-56" />
          </div>
          <input ref={input} type="file" accept={ACCEPTED.join(',')} className="hidden" data-testid="asset-doc-input" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          <Button type="button" variant="outline" disabled={upload.isPending} onClick={() => input.current?.click()}>{upload.isPending ? 'Uploading…' : 'Attach file'}</Button>
        </div>
      )}

      {docs.isLoading ? <p className="text-sm text-gray-500">Loading…</p>
        : docs.isError ? <p className="text-sm text-red-700" role="alert">Could not load documents.</p>
        : (docs.data ?? []).length === 0 ? <p className="text-sm text-gray-500">No documents attached yet.</p>
        : (
          <ul className="divide-y divide-gray-100">
            {docs.data!.map((d) => (
              <li key={d.uuid} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid="asset-doc">
                <div>
                  <p className="font-medium text-gray-900">{d.title}</p>
                  <p className="text-xs text-gray-500">{TYPE_LABEL[d.doc_type]} · {d.original_name} · {size(d.size_bytes)}{d.uploaded_at ? ` · ${new Date(d.uploaded_at).toLocaleDateString()}` : ''}</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={download.isPending} onClick={() => download.mutate(d)}>Download</Button>
                  {canManage && <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(d.uuid)}>Remove</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
