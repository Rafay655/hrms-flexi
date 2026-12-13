"use client";

/**
 * FlexiDesk (ESS) — "My tickets": the employee's own tickets and the form to raise a new one.
 *
 * The API decides what the employee can see (own tickets only, never internal notes or SLA internals);
 * this page only renders it. Raising a ticket reuses the shared validators and the idempotency key
 * (`client_request_id`), so a double click or a retry returns the same ticket instead of a duplicate.
 */

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import {
  ATTACHMENT_LIMITS,
  FIELD_LIMITS,
  attachmentProblem,
  formatTicketDate,
  mapServerFieldErrors,
  newClientRequestId,
  parseApiError,
  validateTicketForm,
  type TicketFormErrors,
} from "@/lib/flexi-desk";
import { TicketPriorityLabel, TicketStatusBadge } from "@/components/flexi-desk/TicketStatusBadge";
import { KbSuggestions } from "@/components/flexi-desk/KbSuggestions";
import type { TicketStatus } from "@/types/flexi-desk.types";

const STATUS_FILTERS: { value: "" | TicketStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "pending_info", label: "Waiting for you" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

export default function EssTicketsPage() {
  const router = useRouter();
  const [status, setStatus] = React.useState<"" | TicketStatus>("");
  const [page, setPage] = React.useState(1);
  const [raising, setRaising] = React.useState(false);

  const tickets = useQuery({
    queryKey: flexiDeskKeys.myTickets({ status: status || undefined, page }),
    queryFn: () => flexiDeskService.getMyTickets({ ...(status ? { status } : {}), page }),
    retry: false,
  });

  const moduleOff = (tickets.error as { response?: { status?: number } } | null)?.response?.status === 404;
  const rows = tickets.data?.data ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--brand-800)]">Help desk</h1>
          <p className="text-sm text-gray-600">Raise a request to HR, IT or Admin and follow it here.</p>
        </div>
        {!moduleOff && (
          <button
            type="button"
            onClick={() => setRaising((v) => !v)}
            className="rounded-lg bg-[var(--brand-800)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            {raising ? "Close form" : "Raise a ticket"}
          </button>
        )}
      </header>

      {moduleOff && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          The help desk is not enabled for your company.
        </p>
      )}

      {raising && !moduleOff && <NewTicketForm onCreated={(uuid) => router.push(`/ess/tickets/${uuid}`)} />}

      {!moduleOff && (
        <section aria-label="My tickets" className="space-y-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value || "all"}
                role="tab"
                aria-selected={status === f.value}
                onClick={() => {
                  setStatus(f.value);
                  setPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-sm ${
                  status === f.value ? "border-[var(--brand-800)] bg-[var(--brand-800)] text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {tickets.isLoading && <p className="text-sm text-gray-500">Loading your tickets…</p>}
          {tickets.isError && !moduleOff && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {parseApiError(tickets.error)?.message ?? "Could not load your tickets. Please try again."}
            </p>
          )}
          {tickets.isSuccess && rows.length === 0 && (
            <p className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
              {status ? "No tickets with this status." : "You have not raised any tickets yet."}
            </p>
          )}

          <ul className="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white">
            {rows.map((t) => (
              <li key={t.uuid}>
                <Link href={`/ess/tickets/${t.uuid}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-gray-50">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{t.subject}</p>
                    <p className="text-xs text-gray-500">
                      {t.ticket_number} · {t.category?.name ?? "Uncategorised"} · raised {formatTicketDate(t.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <TicketPriorityLabel priority={t.priority} />
                    <TicketStatusBadge status={t.status} audience="employee" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {tickets.data && tickets.data.last_page > 1 && (
            <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 disabled:opacity-40">
                Previous
              </button>
              <span>
                Page {tickets.data.current_page} of {tickets.data.last_page}
              </span>
              <button disabled={page >= tickets.data.last_page} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 disabled:opacity-40">
                Next
              </button>
            </nav>
          )}
        </section>
      )}
    </div>
  );
}

function NewTicketForm({ onCreated }: { onCreated: (uuid: string) => void }) {
  // One idempotency key per opened form: replaying the POST (double click, retry) returns the same ticket.
  const [clientRequestId] = React.useState(() => newClientRequestId());
  const [categoryUuid, setCategoryUuid] = React.useState("");
  const [subCategoryUuid, setSubCategoryUuid] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [errors, setErrors] = React.useState<TicketFormErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);

  const categories = useQuery({
    queryKey: flexiDeskKeys.categories(),
    queryFn: () => flexiDeskService.getCategoryOptions(),
    retry: false,
  });
  const selected = categories.data?.find((c) => c.uuid === categoryUuid);

  const create = useMutation({
    mutationFn: () =>
      flexiDeskService.createTicket({
        category_uuid: categoryUuid,
        sub_category_uuid: subCategoryUuid || null,
        subject: subject.trim(),
        description: description.trim(),
        client_request_id: clientRequestId,
        attachments: files,
      }),
    onSuccess: ({ ticket }) => onCreated(ticket.uuid),
    onError: (err) => {
      const parsed = parseApiError(err);
      setErrors(mapServerFieldErrors(parsed?.field_errors));
      setFormError(parsed?.message ?? "Could not raise your ticket. Please try again.");
    },
  });

  const onFiles = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    const problem = picked.map((f) => attachmentProblem(f)).find(Boolean) ?? null;
    if (problem) {
      setErrors((e) => ({ ...e, files: problem }));
      return;
    }
    if (picked.length > ATTACHMENT_LIMITS.maxFiles) {
      setErrors((e) => ({ ...e, files: `You can attach up to ${ATTACHMENT_LIMITS.maxFiles} files.` }));
      return;
    }
    setErrors((e) => ({ ...e, files: undefined }));
    setFiles(picked);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (create.isPending) return;
    const found = validateTicketForm({ categoryUuid, subject, description, files });
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length === 0) create.mutate();
  };

  const field = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[var(--brand-800)] focus:outline-none";
  const fieldError = (msg?: string) => (msg ? <p role="alert" className="mt-1 text-xs text-red-700">{msg}</p> : null);

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-medium text-gray-900">New ticket</h2>

      <div>
        <label htmlFor="category" className="mb-1 block text-sm font-medium">Category</label>
        <select
          id="category"
          value={categoryUuid}
          onChange={(e) => {
            setCategoryUuid(e.target.value);
            setSubCategoryUuid("");
          }}
          className={field}
          aria-invalid={Boolean(errors.categoryUuid)}
        >
          <option value="">{categories.isLoading ? "Loading categories…" : "Choose a category"}</option>
          {(categories.data ?? []).map((c) => (
            <option key={c.uuid} value={c.uuid}>{c.name}</option>
          ))}
        </select>
        {fieldError(errors.categoryUuid)}
        {categories.isSuccess && (categories.data ?? []).length === 0 && (
          <p className="mt-1 text-xs text-amber-800">No categories are set up yet. Please contact HR.</p>
        )}
      </div>

      {selected?.sub_categories && selected.sub_categories.length > 0 && (
        <div>
          <label htmlFor="sub" className="mb-1 block text-sm font-medium">Type (optional)</label>
          <select id="sub" value={subCategoryUuid} onChange={(e) => setSubCategoryUuid(e.target.value)} className={field}>
            <option value="">Not sure</option>
            {selected.sub_categories.map((s) => (
              <option key={s.uuid} value={s.uuid}>{s.name}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="subject" className="mb-1 block text-sm font-medium">Subject</label>
        <input
          id="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          maxLength={FIELD_LIMITS.subjectMax}
          className={field}
          aria-invalid={Boolean(errors.subject)}
        />
        {fieldError(errors.subject)}
      </div>

      <div>
        <label htmlFor="description" className="mb-1 block text-sm font-medium">What do you need help with?</label>
        <textarea
          id="description"
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={FIELD_LIMITS.descriptionMax}
          className={field}
          aria-invalid={Boolean(errors.description)}
        />
        <p className="mt-1 text-xs text-gray-500">At least {FIELD_LIMITS.descriptionMin} characters.</p>
        {fieldError(errors.description)}
      </div>

      {categoryUuid && <KbSuggestions categoryUuid={categoryUuid} text={`${subject} ${description}`} clientRequestId={clientRequestId} />}

      <div>
        <label htmlFor="files" className="mb-1 block text-sm font-medium">Attachments (optional)</label>
        <input id="files" type="file" multiple onChange={(e) => onFiles(e.target.files)} className="block w-full text-sm" />
        <p className="mt-1 text-xs text-gray-500">
          Up to {ATTACHMENT_LIMITS.maxFiles} files, {ATTACHMENT_LIMITS.maxSizeKb / 1024} MB each ({ATTACHMENT_LIMITS.extensions.join(", ")}).
        </p>
        {fieldError(errors.files)}
      </div>

      {formError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{formError}</p>
      )}

      <button
        type="submit"
        disabled={create.isPending}
        className="rounded-lg bg-[var(--brand-800)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        {create.isPending ? "Submitting…" : "Submit ticket"}
      </button>
    </form>
  );
}
