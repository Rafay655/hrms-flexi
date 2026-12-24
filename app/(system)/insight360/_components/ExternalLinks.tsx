"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Share2 } from "lucide-react";
import { insight360Service } from "@/services/insight360";

const button = "min-h-11 rounded-lg border border-brand-700 bg-white px-4 text-sm font-semibold text-brand-900 focus-visible:ring-2 focus-visible:ring-brand-700 disabled:opacity-50";

export function ExternalLinks({ uuid, canExport }: { uuid: string; canExport: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [download, setDownload] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState("");
  const links = useQuery({
    queryKey: ["insight360", "external-links", uuid],
    queryFn: () => insight360Service.externalLinks(uuid),
    enabled: open,
    gcTime: 0,
  });
  const create = useMutation({
    mutationFn: () => insight360Service.shareExternally(uuid, {
      email: email.trim() || undefined, can_export: canExport && download,
    }),
    onSuccess: () => {
      setEmail("");
      setDownload(false);
      setNotice("Link created. Copy it now. The address is only shown once.");
      void links.refetch();
    },
  });
  const revoke = useMutation({
    mutationFn: (id: string) => insight360Service.revokeExternalLink(id),
    onSuccess: async (_, id) => {
      if (create.data?.uuid === id) create.reset();
      setConfirm("");
      setNotice("Link revoked.");
      await links.refetch();
    },
  });
  const busy = create.isPending || revoke.isPending;
  const copy = async () => {
    if (!create.data) return;
    try {
      await navigator.clipboard.writeText(create.data.public_url);
      setNotice("Link copied.");
    } catch {
      setNotice("Select the link and copy it manually.");
    }
  };

  return (
    <details onToggle={event => setOpen(event.currentTarget.open)} className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <summary className="flex min-h-12 cursor-pointer items-center gap-3 px-4 text-sm font-semibold text-brand-800 focus-visible:ring-2 focus-visible:ring-brand-700">
        <Share2 aria-hidden="true" className="h-4 w-4" /> Share outside Flexi HRMS
      </summary>
      {open && <div className="space-y-4 border-t border-gray-200 p-4 text-sm text-gray-800">
        {links.isLoading && <p role="status">Checking public links…</p>}
        {links.isError && <p role="alert">Cannot load links. <button className={button} onClick={() => links.refetch()}>Retry</button></p>}
        {links.data && !links.data.eligible && <p>This report is ineligible for public sharing.</p>}
        {links.data?.eligible && !links.isError && (
          <form className="space-y-3" onSubmit={event => { event.preventDefault(); setNotice(""); create.mutate(); }}>
            <p>Anyone with this link can view the report for seven days. The optional email is for your records only. It does not restrict access or send an invitation.</p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="w-full max-w-md font-semibold">Recipient email (optional)
                <input type="email" maxLength={160} value={email} onChange={event => setEmail(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-gray-400 px-3 font-normal" />
              </label>
              {canExport && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={download} onChange={event => setDownload(event.target.checked)} />Allow CSV download</label>}
              <button disabled={busy} className={button}>{create.isPending ? "Creating…" : "Create link"}</button>
            </div>
          </form>
        )}
        <p role="status">{notice}</p>
        {create.error && <p role="alert">Could not create the link. Check your sharing permissions.</p>}
        {create.data && <div className="flex gap-2">
          <input aria-label="New public link" readOnly value={create.data.public_url} onFocus={event => event.target.select()} className="min-w-0 flex-1 rounded-lg border border-gray-400 px-3" />
          <button className={button} onClick={copy}>Copy</button>
        </div>}
        {!!links.data?.links.length && <>
          <h2 className="font-semibold">Your unexpired links</h2>
          <ul className="divide-y divide-gray-200">
            {links.data.links.map(link => (
              <li key={link.uuid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p>Created {new Date(link.created_at).toLocaleString()} · {link.can_export ? "CSV requested" : "View only"}</p>
                  <p>{link.expires_at ? "Expires " + new Date(link.expires_at).toLocaleString() : "No expiry"} · {link.view_count} accesses</p>
                </div>
                {confirm === link.uuid ? <div className="flex flex-wrap gap-2">
                  <button className={button} disabled={busy} onClick={() => revoke.mutate(link.uuid)}>Confirm revocation</button>
                  <button className={button} disabled={busy} onClick={() => setConfirm("")}>Cancel</button>
                </div> : <button className={button} disabled={busy} onClick={() => { revoke.reset(); setConfirm(link.uuid); }}>Revoke</button>}
              </li>
            ))}
          </ul>
        </>}
        {revoke.error && <p role="alert">Could not revoke this link. Refresh the list and try again.</p>}
      </div>}
    </details>
  );
}
