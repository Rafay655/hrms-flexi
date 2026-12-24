"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Insight360Presentation } from "@/types/insight360";
import { sameParams, type GroupChoice, type RegisterParams } from "./params";

const field = "min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-300 disabled:bg-gray-50";
const label = "mb-1 block text-xs font-semibold text-gray-600";

interface Props {
  draft: RegisterParams;
  applied: RegisterParams;
  onChange: (next: RegisterParams) => void;
  onRun: () => void;
  onReset: () => void;
  busy: boolean;
  presentation: Insight360Presentation | undefined;
  departments: string[];
  hasDepartment: boolean;
  savedViews: Array<{ uuid: string; name: string }>;
  onApplySaved: (uuid: string) => void;
}

export function RegisterParameters({ draft, applied, onChange, onRun, onReset, busy, presentation, departments, hasDepartment, savedViews, onApplySaved }: Props) {
  const dirty = !sameParams(draft, applied);
  const invalidRange = Boolean(draft.from && draft.to && draft.from > draft.to);
  const [statusOpen, setStatusOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!statusOpen) return;
    const close = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as Node)) setStatusOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setStatusOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, [statusOpen]);

  const statuses = presentation?.statuses ?? [];
  const groups = presentation?.status_groups ?? [];
  const toggleStatus = (key: string) => onChange({ ...draft, statuses: draft.statuses.includes(key) ? draft.statuses.filter((value) => value !== key) : [...draft.statuses, key] });

  return (
    <section aria-label="Report parameters" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <form onSubmit={(event) => { event.preventDefault(); if (!invalidRange) onRun(); }} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="sm:col-span-2 lg:col-span-4">
            <span className={label} id="period-label">Period</span>
            <div role="group" aria-labelledby="period-label" className="flex items-center gap-2">
              <input aria-label="From date" type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => onChange({ ...draft, from: event.target.value })} className={field} />
              <span aria-hidden="true" className="text-sm text-gray-500">to</span>
              <input aria-label="To date" type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => onChange({ ...draft, to: event.target.value })} className={field} />
            </div>
            {invalidRange && <p role="alert" className="mt-1 text-xs text-rose-700">The start date must be on or before the end date.</p>}
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="reg-search" className={label}>Employee code or name</label>
            <input id="reg-search" type="search" value={draft.search} maxLength={80} placeholder="For example E-1042 or Khan" onChange={(event) => onChange({ ...draft, search: event.target.value })} className={field} />
          </div>
          {hasDepartment && (
            <div className="lg:col-span-2">
              <label htmlFor="reg-dept" className={label}>Department</label>
              <select id="reg-dept" value={draft.department} onChange={(event) => onChange({ ...draft, department: event.target.value })} className={field}>
                <option value="">All departments</option>
                {departments.map((department) => <option key={department} value={department}>{department}</option>)}
              </select>
            </div>
          )}
          <div className="relative lg:col-span-3" ref={menuRef}>
            <span className={label} id="status-label">Attendance status</span>
            <button type="button" aria-haspopup="true" aria-expanded={statusOpen} aria-labelledby="status-label" onClick={() => setStatusOpen((open) => !open)} className={`${field} flex items-center justify-between text-left`}>
              <span className="truncate">{draft.statuses.length ? `${draft.statuses.length} selected` : "All statuses"}</span>
              <ChevronDown aria-hidden="true" className="h-4 w-4 text-gray-500" />
            </button>
            {statusOpen && (
              <div role="group" aria-label="Attendance statuses" className="absolute z-30 mt-1 max-h-72 w-full min-w-64 overflow-auto rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
                {groups.map((group) => (
                  <fieldset key={group.key} className="mb-1">
                    <legend className="px-2 pt-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{group.label}</legend>
                    {statuses.filter((status) => status.group === group.key).map((status) => (
                      <label key={status.key} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-gray-800 hover:bg-brand-100">
                        <input type="checkbox" checked={draft.statuses.includes(status.key)} onChange={() => toggleStatus(status.key)} className="h-4 w-4 accent-brand-800" />
                        {status.label}
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button type="button" onClick={() => onChange({ ...draft, statuses: [] })} className="mt-1 min-h-10 w-full rounded-lg px-2 text-left text-sm font-semibold text-brand-800 hover:bg-brand-100">Clear selection</button>
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3">
            <label htmlFor="reg-group" className={label}>Group rows by</label>
            <select id="reg-group" value={draft.group} onChange={(event) => onChange({ ...draft, group: event.target.value as GroupChoice })} className={field}>
              <option value="none">No grouping</option>
              <option value="employee">Employee</option>
              <option value="date">Date</option>
              <option value="status">Status</option>
              {hasDepartment && <option value="department">Department</option>}
            </select>
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="reg-saved" className={label}>Saved views</label>
            <select id="reg-saved" value="" onChange={(event) => { if (event.target.value) onApplySaved(event.target.value); }} className={field} disabled={savedViews.length === 0}>
              <option value="">{savedViews.length ? "Open a saved view…" : "None saved yet"}</option>
              {savedViews.map((view) => <option key={view.uuid} value={view.uuid}>{view.name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:col-span-6 lg:justify-end">
            {dirty && <span role="status" className="text-sm text-amber-800">Parameters changed. Run the report to apply them.</span>}
            <button type="button" onClick={onReset} className="transition-colors min-h-11 rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700">Reset</button>
            <button type="submit" disabled={busy || invalidRange} className="transition-colors min-h-11 rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:ring-offset-2 disabled:opacity-60">{busy ? "Running…" : "Run report"}</button>
          </div>
        </div>
      </form>
    </section>
  );
}
