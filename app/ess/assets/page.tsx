"use client";

/**
 * ESS "My assets" — what the employee currently holds and what needs their signature.
 *
 * Three sections, all the caller's OWN data (the API resolves the employee from the login, never from the
 * request): company assets, software seats, and handover notes. A note still waiting for the employee's
 * signature can be signed right here. Nothing on this page can return an asset or release a seat: that is
 * done by HR/IT in AMS, so the employee is told to contact them instead.
 */

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { amsService } from "@/services/ams.service";
import { SignaturePad } from "@/components/ams/SignaturePad";
import type { AmsAssignment, AmsHandoverNote, MySoftwareSeat } from "@/types/ams.types";

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—");

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-[var(--brand-800)]">
        {title}
        {count !== undefined && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function AssetRow({ a }: { a: AmsAssignment }) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [reported, setReported] = React.useState(false);
  const report = useMutation({
    mutationFn: () => amsService.reportAssetIssue(a.uuid, text.trim()),
    onSuccess: () => {
      toast.success("Issue reported. IT has been notified.");
      setReported(true);
      setOpen(false);
      setText("");
    },
    onError: (e: { response?: { data?: { message?: string } } }) => toast.error(e?.response?.data?.message ?? "Could not report the issue."),
  });

  return (
    <li className="border-t border-gray-100 py-3 first:border-t-0" data-testid="my-asset">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">{a.asset?.name ?? "Asset"}</p>
          <p className="text-sm text-gray-500">
            {a.asset?.asset_tag}
            {a.asset?.category ? ` · ${a.asset.category}` : ""} · issued {fmt(a.assigned_date)}
          </p>
        </div>
        <div className="text-right text-sm">
          {a.expected_return_date ? <p className="text-gray-600">Return by {fmt(a.expected_return_date)}</p> : <p className="text-gray-400">No return date</p>}
          {a.is_overdue && <p className="font-medium text-red-700">Overdue — please return it to IT/HR</p>}
        </div>
      </div>
      <div className="mt-2">
        {reported ? (
          <p className="text-sm text-green-700" data-testid="issue-reported">Issue reported — IT will follow up.</p>
        ) : !open ? (
          <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-[var(--brand-700)] underline">Report issue</button>
        ) : (
          <div className="max-w-md space-y-2">
            <label className="block text-sm font-medium" htmlFor={`issue-${a.uuid}`}>What is wrong with it?</label>
            <textarea id={`issue-${a.uuid}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3}
              className="w-full rounded-md border border-gray-300 p-2 text-sm" placeholder="e.g. The screen flickers when I plug in the charger" />
            <div className="flex gap-2">
              <button type="button" disabled={text.trim().length < 5 || report.isPending} onClick={() => report.mutate()}
                className="rounded-md bg-[var(--brand-800)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">Send report</button>
              <button type="button" onClick={() => { setOpen(false); setText(""); }} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">Cancel</button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

function SeatRow({ s }: { s: MySoftwareSeat }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 py-3 first:border-t-0" data-testid="my-seat">
      <div>
        <p className="font-medium text-gray-900">{s.license_name ?? "Software"}</p>
        <p className="text-sm text-gray-500">
          {s.publisher ? `${s.publisher} · ` : ""}assigned {fmt(s.assigned_date)}
        </p>
      </div>
      {s.expiry_date && <p className="text-sm text-gray-600">Licence valid until {fmt(s.expiry_date)}</p>}
    </li>
  );
}

function NoteRow({ n }: { n: AmsHandoverNote }) {
  const qc = useQueryClient();
  const [signing, setSigning] = React.useState(false);          // one pad opens at a time, not one per unsigned note
  const [signError, setSignError] = React.useState<string | null>(null);
  const sign = useMutation({
    mutationFn: (signature: string) => amsService.signHandoverNote(n.uuid, signature),
    onSuccess: () => {
      toast.success("Signature recorded.");
      setSignError(null);
      qc.invalidateQueries({ queryKey: ["ess", "my-handover-notes"] });
    },
    // Shown under the pad, which keeps what was drawn, instead of only flashing a toast.
    onError: (e: { response?: { data?: { message?: string } } }) => setSignError(e?.response?.data?.message ?? "Could not save your signature."),
  });
  const waiting = !n.employee_signed_at;

  return (
    <li className="border-t border-gray-100 py-3 first:border-t-0" data-testid="my-note">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium capitalize text-gray-900">
          {n.note_type} handover note · {fmt(n.note_date)}
        </p>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${n.is_acknowledged ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
          {n.is_acknowledged ? "Signed by both" : waiting ? "Needs your signature" : "Waiting for HR to countersign"}
        </span>
      </div>
      <p className="text-sm text-gray-500">{n.assets && n.assets.length > 0 ? n.assets.map((a) => a.asset_tag).join(", ") : `${n.asset_ids.length} asset(s) covered`}</p>
      {waiting && !signing && (
        <button type="button" className="mt-2 rounded-md bg-[#1E1B4B] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#2A2675]" onClick={() => setSigning(true)}>Sign this note</button>
      )}
      {waiting && signing && (
        <div className="mt-3 max-w-md">
          <p className="mb-1 text-sm font-medium">Sign below to acknowledge</p>
          <SignaturePad onSave={(dataUrl) => { setSignError(null); sign.mutate(dataUrl); }} disabled={sign.isPending} error={signError} />
          <button type="button" className="mt-2 text-sm text-gray-600 underline" onClick={() => { setSigning(false); setSignError(null); }}>Cancel</button>
        </div>
      )}
    </li>
  );
}

const noProfile = (e: unknown) => (e as { response?: { status?: number } } | null)?.response?.status === 404;

export default function EssAssetsPage() {
  const assets = useQuery({ queryKey: ["ess", "my-assets"], queryFn: () => amsService.getMyAssets(), retry: false });
  const seats = useQuery({ queryKey: ["ess", "my-seats"], queryFn: () => amsService.getMySoftwareSeats(), retry: false });
  const notes = useQuery({ queryKey: ["ess", "my-handover-notes"], queryFn: () => amsService.getHandoverNotes({ per_page: 50 }), retry: false });

  if (noProfile(assets.error) || noProfile(seats.error)) {
    return (
      <div className="mx-auto max-w-4xl p-4 sm:p-6">
        <h1 className="text-2xl font-semibold text-[var(--brand-800)]">My assets</h1>
        <p className="mt-4 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">Your login is not linked to an employee record yet, so there are no assets to show. Please contact HR.</p>
      </div>
    );
  }

  const noteRows = notes.data?.data ?? [];
  const pending = noteRows.filter((n) => !n.employee_signed_at).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--brand-800)]">My assets</h1>
        <p className="text-sm text-gray-600">What the company has issued to you. To return something or release a software seat, contact IT or HR. If something is broken, use Report issue.</p>
      </header>

      {pending > 0 && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="pending-signature-banner">
          {pending} handover note{pending === 1 ? " needs" : "s need"} your signature.
        </div>
      )}

      <Section title="Company assets" count={assets.data?.length}>
        {assets.isLoading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : assets.isError ? (
          <p className="text-sm text-red-700">Could not load your assets. Please try again.</p>
        ) : assets.data && assets.data.length > 0 ? (
          <ul>{assets.data.map((a) => <AssetRow key={a.uuid} a={a} />)}</ul>
        ) : (
          <p className="text-sm text-gray-500">You have no company assets issued to you.</p>
        )}
      </Section>

      <Section title="Software" count={seats.data?.length}>
        {seats.isLoading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : seats.isError ? (
          <p className="text-sm text-red-700">Could not load your software. Please try again.</p>
        ) : seats.data && seats.data.length > 0 ? (
          <ul>{seats.data.map((s) => <SeatRow key={s.uuid} s={s} />)}</ul>
        ) : (
          <p className="text-sm text-gray-500">You have no software licences assigned to you.</p>
        )}
      </Section>

      <Section title="Handover notes" count={noteRows.length}>
        {notes.isLoading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : notes.isError ? (
          <p className="text-sm text-red-700">Could not load your handover notes. Please try again.</p>
        ) : noteRows.length > 0 ? (
          <ul>{noteRows.map((n) => <NoteRow key={n.uuid} n={n} />)}</ul>
        ) : (
          <p className="text-sm text-gray-500">No handover notes yet.</p>
        )}
      </Section>
    </div>
  );
}
