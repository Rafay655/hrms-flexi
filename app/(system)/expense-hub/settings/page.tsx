"use client";

/**
 * app/(system)/expense-hub/settings/page.tsx — module settings.
 * Data: /expense-hub/settings. Gate: expense.settings.manage (backend-enforced).
 */

import { showApiError } from "@/lib/error-toast";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppLoader } from "@/components/ui/app-loader";
import { listingButton } from "@/components/shared/listing-ui";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { expenseHubService } from "@/services/expense-hub";
import type { ExpenseSetting } from "@/types/expense-hub";

/** The known settings the approval engine reads (see ExpenseApprovalService). */
const KNOWN = [
  { key: "auto_approve_below", label: "Auto-approve below (PKR)", type: "decimal" as const, group: "approval", help: "Claims at or below this total skip approval (0 = always require approval)." },
  { key: "l2_approval_threshold", label: "Level-2 approval threshold (PKR)", type: "decimal" as const, group: "approval", help: "Claims above this total need a second (senior) approval (0 = single level)." },
  { key: "block_duplicate_receipts", label: "Block duplicate receipts", type: "boolean" as const, group: "receipts", help: "Reject a receipt with the same number, date and amount." },
];

export default function SettingsPage() {
  const { scope } = useModuleScope();
  return <CompanySettings key={scope} scope={scope} />;
}

function CompanySettings({ scope }: { scope: string }) {
  const qc = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["expense-hub", "settings", scope], queryFn: () => expenseHubService.getSettings() });

  // User edits override the server-derived defaults — no effect needed.
  const [edits, setEdits] = useState<Record<string, string | boolean>>({});

  const serverValues = useMemo(() => {
    const map: Record<string, string | boolean> = {};
    for (const k of KNOWN) {
      const found = data?.find((s: ExpenseSetting) => s.key === k.key);
      map[k.key] = k.type === "boolean" ? ["true", "1"].includes(String(found?.value).trim().toLowerCase()) : String(found?.value ?? "");
    }
    return map;
  }, [data]);

  const valueOf = (key: string): string | boolean =>
    key in edits ? edits[key] : serverValues[key] ?? "";
  const setValue = (key: string, v: string | boolean) => setEdits((p) => ({ ...p, [key]: v }));

  const save = useMutation({
    mutationFn: () =>
      expenseHubService.saveSettings(
        KNOWN.map((k) => ({
          key: k.key,
          value: k.type === "boolean" ? (valueOf(k.key) ? "1" : "0") : valueOf(k.key),
          data_type: k.type,
          group: k.group,
        })),
      ),
    onSuccess: () => {
      toast.success("Settings saved.");
      qc.invalidateQueries({ queryKey: ["expense-hub", "settings"] });
    },
    onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: "Could not save settings." }),
  });

  return (
    <div className="space-y-4 py-2 font-sidebar">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-900">Expense Settings</h1>
        <p className="text-sm text-muted-foreground">Manage approval thresholds and receipt controls for the selected company.</p>
      </header>

      {isPending ? <div className="border border-border p-6"><AppLoader label="Loading expense settings…" /></div>
        : isError && !data ? <div role="alert" className="space-y-3 border border-border p-5 text-sm">
          <p className="text-destructive">Could not load expense settings.</p>
          <Button variant="outline" className={listingButton} onClick={() => void refetch()}>Retry</Button>
        </div> : (
          <form className="border border-border bg-background" onSubmit={event => { event.preventDefault(); if (!save.isPending) save.mutate(); }}>
            <fieldset disabled={save.isPending}>
              {([{ key: "approval", label: "Approval rules" }, { key: "receipts", label: "Receipt validation" }] as const).map(group => (
                <section key={group.key} aria-labelledby={`settings-${group.key}`}>
                  <h2 id={`settings-${group.key}`} className="border-b border-border bg-muted/40 px-4 py-3 text-sm font-semibold text-primary">{group.label}</h2>
                  {KNOWN.filter(setting => setting.group === group.key).map(setting => (
                    <div key={setting.key} className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4">
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor={`set-${setting.key}`}>{setting.label}</Label>
                        <p id={`help-${setting.key}`} className="text-xs text-muted-foreground">{setting.help}</p>
                      </div>
                      {setting.type === "boolean" ? (
                        <Switch id={`set-${setting.key}`} aria-describedby={`help-${setting.key}`}
                          checked={valueOf(setting.key) === true} onCheckedChange={value => setValue(setting.key, value)} />
                      ) : (
                        <Input id={`set-${setting.key}`} aria-describedby={`help-${setting.key}`} type="number" min="0" step="0.01"
                          value={String(valueOf(setting.key))} onChange={event => setValue(setting.key, event.target.value)}
                          className="w-40 rounded-none text-right tabular-nums" />
                      )}
                    </div>
                  ))}
                </section>
              ))}
              <div className="flex justify-end px-4 py-3">
                <Button type="submit" className={listingButton} disabled={save.isPending}>
                  <Save className="size-4" /> {save.isPending ? "Saving…" : "Save settings"}
                </Button>
              </div>
            </fieldset>
          </form>
        )}
    </div>
  );
}
