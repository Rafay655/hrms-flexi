import { Badge } from '@/components/ui/badge';
import type { MaintenanceStatus, MaintenanceType } from '@/types/ams.types';

export const MAINTENANCE_TYPE_LABEL: Record<MaintenanceType, string> = {
  repair: 'Repair', scheduled: 'Scheduled service', inspection: 'Inspection', amc: 'AMC visit',
};

const STATUS: Record<MaintenanceStatus, { label: string; cls: string }> = {
  open: { label: 'Open', cls: 'border-accent bg-accent/30 text-accent-foreground' },
  in_progress: { label: 'In progress', cls: 'border-primary/20 bg-primary/10 text-primary' },
  completed: { label: 'Completed', cls: 'border-primary/15 bg-primary/5 text-primary' },
  cancelled: { label: 'Cancelled', cls: 'border-border bg-muted text-muted-foreground' },
};

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  const s = STATUS[status] ?? { label: status, cls: '' };
  return <Badge className={`whitespace-nowrap rounded-none border shadow-none ${s.cls}`}>{s.label}</Badge>;
}

export function MaintenanceTypeLabel({ type }: { type: MaintenanceType }) {
  return <span>{MAINTENANCE_TYPE_LABEL[type] ?? type}</span>;
}
