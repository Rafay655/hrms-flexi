import { CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AssetClearanceResult } from "@/types/people-hub-exit.types";

export function ClearanceStatusBadge({ result }: { result: AssetClearanceResult }) {
  if (result.status === "clear") {
    return (
      <Badge className="gap-1.5 bg-brand-700 text-white border-transparent hover:bg-brand-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Clear — no outstanding assets
      </Badge>
    );
  }

  if (result.status === "blocked") {
    const count = result.outstanding_count;
    const hasSeats = (result.outstanding_software_seats?.length ?? 0) > 0;
    return (
      <Badge className="gap-1.5 bg-brand-600 text-white border-transparent hover:bg-brand-600">
        <AlertTriangle className="h-3.5 w-3.5" />
        {count === null
          ? "Blocked — assets outstanding"
          : hasSeats
            ? `Blocked — ${count} item${count === 1 ? "" : "s"} outstanding (assets and software seats)`
            : `Blocked — ${count} asset${count === 1 ? "" : "s"} outstanding`}
      </Badge>
    );
  }

  // status === 'unavailable' — outstanding_count is always null here and must
  // never be rendered as if it were 0 (design spec §6).
  return (
    <Badge className="gap-1.5 bg-brand-300 text-brand-900 border-transparent hover:bg-brand-300">
      <HelpCircle className="h-3.5 w-3.5" />
      Could not verify — try again
    </Badge>
  );
}
