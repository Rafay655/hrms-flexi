import { Badge } from '@/components/ui/badge';
import type { MaintenanceStatus, MaintenanceType } from '@/types/ams.types';

export const MAINTENANCE_TYPE_LABEL: Record<MaintenanceType, string> = {
  repair: 'Repair', scheduled: 'Scheduled service', inspection: 'Inspection', amc: 'AMC visit',
};

const STATUS: Record<MaintenanceStatus, { label: string; cls: string }> = {
  open: { label: 'Open', cls: 'bg-amber-100 text-amber-800 hover:bg-amber-100' },
  in_progress: { label: 'In progress', cls: 'bg-blue-100 text-blue-800 hover:bg-blue-100' },
  completed: { label: 'Completed', cls: 'bg-green-100 text-green-800 hover:bg-green-100' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-600 hover:bg-gray-100' },
};

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  const s = STATUS[status] ?? { label: status, cls: '' };
  return <Badge className={s.cls}>{s.label}</Badge>;
}

export function MaintenanceTypeLabel({ type }: { type: MaintenanceType }) {
  return <span>{MAINTENANCE_TYPE_LABEL[type] ?? type}</span>;
}
