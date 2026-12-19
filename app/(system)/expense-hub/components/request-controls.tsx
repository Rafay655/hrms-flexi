"use client";

import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import SearchableSelect from "@/components/ui/searchable-select";
import { Label } from "@/components/ui/label";
import { expenseHubService } from "@/services/expense-hub";
import { useDebouncedValue } from "@/lib/use-expense-list";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";

export function useExpenseRequestAccess(createPermission: "expense.claim" | "travel.request") {
  const { can } = usePermissions();
  const onBehalf = can("expense.claim-on-behalf");
  return {
    onBehalf,
    self: can(createPermission),
    create: onBehalf || can(createPermission),
    team: can("expense.view-team") || can("expense.view-all"),
    approve: can("expense.approve"),
    verify: can("expense.verify"),
    reimburse: can("expense.reimburse"),
  };
}

export function ExpenseRequestTabs({ team, value, onChange }: {
  team: boolean; value: "mine" | "team"; onChange: (value: "mine" | "team") => void;
}) {
  return <nav aria-label="Request views" className="flex gap-1 border-b border-border bg-background">
    {([{ value: "mine", label: "New request" }, { value: "team", label: "Team" }] as const)
      .filter(tab => tab.value === "mine" || team)
      .map(tab => <button key={tab.value} type="button" aria-pressed={tab.value === value}
        className="border-b-2 border-transparent px-4 py-2.5 text-sm text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary/5 aria-pressed:font-semibold aria-pressed:text-primary"
        onClick={() => onChange(tab.value)}>{tab.label}</button>)}
  </nav>;
}

export function ExpenseApplicant({ scope, enabled, value, onChange }: {
  scope: string; enabled: boolean; value: string; onChange: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ value: string; label: string }>();
  const term = useDebouncedValue(search.trim());
  const ready = term === search.trim();
  const employees = useInfiniteQuery({
    queryKey: ["expense-hub", "eligible-employees", scope, term],
    queryFn: ({ signal, pageParam }) => expenseHubService.eligibleEmployees(
      { search: term || undefined, page: pageParam, per_page: 20 }, signal,
    ),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) => meta.current_page < meta.last_page ? meta.current_page + 1 : undefined,
    enabled: enabled && ready,
    retry: false,
  });
  const options = new Map<string, { value: string; label: string }>();
  if (selected?.value === value && selected) options.set(value, selected);
  if (ready) {
    for (const page of employees.data?.pages ?? []) {
      for (const employee of page.items) {
        options.set(employee.uuid, { value: employee.uuid, label: [employee.name, employee.employee_code].filter(Boolean).join(" · ") });
      }
    }
  }

  return <div className="space-y-2">
    <Label htmlFor="expense-applicant">Request for</Label>
    {enabled ? <>
      <SearchableSelect id="expense-applicant" widthClass="w-full" icon={Users} allLabel="Myself"
        value={value} onChange={uuid => { setSelected(options.get(uuid)); onChange(uuid); }}
        searchPlaceholder="Search by name or employee code…" onSearchChange={setSearch}
        options={[...options.values()]}
        emptyText={!ready || employees.isPending ? "Loading employees…" : "No employees found."}
        footer={ready && employees.hasNextPage ? <Button type="button" variant="ghost" className="w-full rounded-none border-t border-border"
          disabled={employees.isFetching} onClick={() => void employees.fetchNextPage()}>
          {employees.isFetchingNextPage ? "Loading more…" : "Load more employees"}
        </Button> : undefined} />
      {employees.isError && <p role="alert" className="text-xs text-destructive">
        Employee list unavailable. <button type="button" className="underline" onClick={() => void employees.refetch()}>Retry employee lookup</button>
      </p>}
    </> : <p id="expense-applicant" className="border border-border bg-muted/30 px-3 py-2 text-sm">Myself</p>}
  </div>;
}
