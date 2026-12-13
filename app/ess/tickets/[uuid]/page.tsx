"use client";

/**
 * FlexiDesk (ESS) — one of the employee's own tickets.
 *
 * Every button is rendered from the server-computed `abilities`; the page never re-derives who may close or
 * reopen. The conversation never contains internal notes (the API excludes them in SQL), and a resolved
 * ticket offers the one-off satisfaction survey, which is feedback only: it never closes or reopens anything.
 * This is the page the notification links point to (`/ess/tickets/{uuid}`).
 */

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { formatFileSize, formatTicketDate, parseApiError } from "@/lib/flexi-desk";
import { TicketPriorityLabel, TicketStatusBadge } from "@/components/flexi-desk/TicketStatusBadge";
import { TicketConversation } from "@/components/flexi-desk/TicketConversation";
import { CsatCard } from "@/components/flexi-desk/CsatCard";

export default function EssTicketPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [reopenOpen, setReopenOpen] = React.useState(false);
  const [reopenNote, setReopenNote] = React.useState("");

  const ticket = useQuery({
    queryKey: flexiDeskKeys.ticket(uuid),
    queryFn: () => flexiDeskService.getTicket(uuid),
    retry: false,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: flexiDeskKeys.all });

  const close = useMutation({
    mutationFn: () => flexiDeskService.changeStatus(uuid, "closed"),
    onSuccess: () => {
      setActionError(null);
      refresh();
    },
    onError: (err) => setActionError(parseApiError(err)?.message ?? "Could not close the ticket. Please try again."),
  });

  const reopen = useMutation({
    mutationFn: () => flexiDeskService.reopenTicket(uuid, reopenNote.trim() || undefined),
    onSuccess: () => {
      setActionError(null);
      setReopenOpen(false);
      setReopenNote("");
      refresh();
    },
    onError: (err) => setActionError(parseApiError(err)?.message ?? "Could not reopen the ticket. Please try again."),
  });

  const httpStatus = (ticket.error as { response?: { status?: number } } | null)?.response?.status;

  if (ticket.isLoading) {
    return <p className="p-6 text-sm text-gray-500">Loading your ticket…</p>;
  }

  if (ticket.isError || !ticket.data) {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-6">
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {httpStatus === 403 || httpStatus === 404
            ? "This ticket was not found, or it is not yours to view."
            : parseApiError(ticket.error)?.message ?? "Could not load this ticket. Please try again."}
        </p>
        <Link href="/ess/tickets" className="text-sm text-[var(--brand-800)] underline">Back to my tickets</Link>
      </div>
    );
  }

  const t = ticket.data;
  const locked = t.status === "resolved" || t.status === "closed";
  const resolved = t.status === "resolved" || t.status === "closed";
  // abilities say who MAY act; the state machine says WHEN. Close/reopen only make sense after resolution
  // (an open ticket cannot be closed, and nothing is there to reopen), so do not offer buttons that must fail.
  const canClose = Boolean(t.abilities?.close) && t.status === "resolved";
  const canReopen = Boolean(t.abilities?.reopen) && resolved;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <Link href="/ess/tickets" className="text-sm text-[var(--brand-800)] underline">← My tickets</Link>

      <header className="space-y-2">
        <p className="text-xs text-gray-500">{t.ticket_number}</p>
        <h1 className="text-2xl font-semibold text-gray-900">{t.subject}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
          <TicketStatusBadge status={t.status} audience="employee" />
          <TicketPriorityLabel priority={t.priority} />
          <span>{t.category?.name ?? "Uncategorised"}{t.sub_category ? ` · ${t.sub_category.name}` : ""}</span>
          <span>Raised {formatTicketDate(t.created_at)}</span>
          <span>{t.assignee ? `Handled by ${t.assignee.name}` : "Waiting to be picked up"}</span>
        </div>
      </header>

      <section aria-label="Your request" className="rounded-lg border border-gray-200 bg-white p-4">
        <p className="whitespace-pre-wrap text-sm text-gray-800">{t.description}</p>
        {t.attachments.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-gray-600">
            {t.attachments.map((a) => (
              <li key={a.uuid}>{a.original_filename} ({formatFileSize(a.file_size)})</li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {canClose && (
          <button
            type="button"
            disabled={close.isPending}
            onClick={() => close.mutate()}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            {close.isPending ? "Closing…" : "Close ticket"}
          </button>
        )}
        {canReopen && (
          <button
            type="button"
            onClick={() => setReopenOpen((v) => !v)}
            className="rounded-lg border border-amber-300 px-4 py-2 text-sm text-amber-900 hover:bg-amber-50"
          >
            This is not fixed — reopen
          </button>
        )}
      </div>

      {reopenOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reopen.isPending) reopen.mutate();
          }}
          className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4"
        >
          <label htmlFor="reopen-note" className="block text-sm font-medium text-amber-900">What is still wrong? (optional)</label>
          <textarea id="reopen-note" rows={3} value={reopenNote} onChange={(e) => setReopenNote(e.target.value)} className="w-full rounded border border-amber-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={reopen.isPending} className="rounded-lg bg-amber-600 px-4 py-2 text-sm text-white disabled:opacity-50">
            {reopen.isPending ? "Reopening…" : "Reopen ticket"}
          </button>
        </form>
      )}

      {actionError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{actionError}</p>
      )}

      <TicketConversation
        ticketUuid={uuid}
        audience="employee"
        canReply={Boolean(t.abilities?.comment_external)}
        canNote={false}
        locked={locked}
      />

      {resolved && <CsatCard ticketUuid={uuid} resolved={resolved} />}
    </div>
  );
}
