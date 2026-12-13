/** AMS Bible section 9 reports: what the Reports Hub shows and which filters each report takes. */

export type ReportFormat = 'csv' | 'xlsx' | 'pdf';
export type FilterType = 'date' | 'text' | 'number' | 'select' | 'category' | 'vendor' | 'location' | 'department' | 'designation' | 'branch';
export interface ReportFilter {
  key: string;
  label: string;
  type: FilterType;
  options?: { value: string; label: string }[];
  placeholder?: string;
}
export interface ReportDef {
  slug: string;
  title: string;
  description: string;
  filters: ReportFilter[];
}

const STATUS = [
  { value: 'available', label: 'Available' }, { value: 'assigned', label: 'Assigned' }, { value: 'in_repair', label: 'In repair' },
  { value: 'disposed', label: 'Disposed' }, { value: 'lost', label: 'Lost' },
];
const CATEGORY: ReportFilter = { key: 'category_id', label: 'Category', type: 'category' };
const VENDOR: ReportFilter = { key: 'vendor_id', label: 'Vendor', type: 'vendor' };
// asset-side filters (where the asset sits) and employee-side filters (where the holder works) are different things
const ASSET_LOCATION: ReportFilter = { key: 'location_uuid', label: 'Asset location', type: 'location' };
const ASSET_DEPARTMENT: ReportFilter = { key: 'department_id', label: 'Asset department', type: 'department' };
const EMP_DEPARTMENT: ReportFilter = { key: 'department_id', label: 'Employee department', type: 'department' };
const EMP_DESIGNATION: ReportFilter = { key: 'designation_id', label: 'Employee designation', type: 'designation' };
const EMP_BRANCH: ReportFilter = { key: 'branch_uuid', label: 'Employee branch', type: 'branch' };
const ASSET_TAG: ReportFilter = { key: 'asset_tag', label: 'Asset tag', type: 'text', placeholder: 'e.g. LAP-2026-001' };
const FROM: ReportFilter = { key: 'from', label: 'From', type: 'date' };
const TO: ReportFilter = { key: 'to', label: 'To', type: 'date' };

export const REGISTER_REPORTS: ReportDef[] = [
  { slug: 'asset-register', title: 'Asset Register', description: 'All assets with status, current holder and net book value.',
    filters: [{ key: 'status', label: 'Status', type: 'select', options: STATUS }, { key: 'search', label: 'Search', type: 'text', placeholder: 'tag, name or serial' }, CATEGORY, VENDOR, ASSET_LOCATION, ASSET_DEPARTMENT, { key: 'warranty', label: 'Warranty', type: 'select', options: [{ value: 'valid', label: 'In warranty' }, { value: 'expiring', label: 'Expiring in 30 days' }, { value: 'expired', label: 'Expired' }, { value: 'none', label: 'No warranty date' }] }, { ...FROM, label: 'Purchased from' }, { ...TO, label: 'Purchased to' }] },
  { slug: 'employee-assets', title: 'Employee Asset Summary', description: 'What each employee currently holds, with total value.', filters: [EMP_DEPARTMENT, EMP_DESIGNATION, EMP_BRANCH] },
  { slug: 'movement', title: 'Asset Movement Log', description: 'Every issue and return in a date range.',
    filters: [FROM, TO, ASSET_TAG, { key: 'employee_code', label: 'Employee code', type: 'text' }, { key: 'type', label: 'Type', type: 'select', options: [{ value: 'issue', label: 'Issue' }, { value: 'return', label: 'Return' }] }] },
  { slug: 'depreciation-schedule', title: 'Depreciation Schedule', description: 'Year-wise depreciation per asset.',
    filters: [{ key: 'year', label: 'Year', type: 'number' }, CATEGORY, ASSET_TAG] },
  { slug: 'cost-summary', title: 'Cost Summary', description: 'Procurement cost, depreciation and net book value.',
    filters: [{ key: 'group_by', label: 'Group by', type: 'select', options: [{ value: 'category', label: 'Category' }, { value: 'department', label: 'Department' }] }, CATEGORY, { ...FROM, label: 'Purchased from' }, { ...TO, label: 'Purchased to' }] },
  { slug: 'maintenance-cost', title: 'Maintenance Cost', description: 'Repair and service spend.',
    filters: [{ key: 'group_by', label: 'Group by', type: 'select', options: [{ value: 'asset', label: 'Asset' }, { value: 'category', label: 'Category' }, { value: 'vendor', label: 'Vendor' }, { value: 'month', label: 'Month' }] }, CATEGORY, VENDOR, ASSET_TAG, FROM, TO] },
  { slug: 'unassigned', title: 'Unassigned Assets', description: 'Assets sitting available for too long.', filters: [{ key: 'min_days', label: 'Idle for more than (days)', type: 'number', placeholder: '30' }] },
  { slug: 'overdue-returns', title: 'Overdue Returns', description: 'Past-due assignments with employee and manager.', filters: [{ key: 'min_days', label: 'At least (days overdue)', type: 'number', placeholder: '1' }, EMP_DEPARTMENT, EMP_DESIGNATION, EMP_BRANCH] },
  { slug: 'disposal-register', title: 'Disposal Register', description: 'Approved disposals with gain or loss.',
    filters: [FROM, TO, { key: 'disposal_method', label: 'Method', type: 'select', options: ['sold', 'scrapped', 'donated', 'lost', 'other'].map((v) => ({ value: v, label: v })) }] },
  { slug: 'license-utilization', title: 'Software Licence Utilization', description: 'Seat usage, expiry and who holds each seat.', filters: [VENDOR, { key: 'expiry_within', label: 'Expiring within (days)', type: 'number' }] },
];

/** The four reports that already had their own pages. */
export const LEGACY_REPORTS = [
  { href: '/ams/reports/utilization', title: 'Utilization', description: 'Assets by status per category.' },
  { href: '/ams/reports/aging', title: 'Aging', description: 'How much of each asset’s useful life is used.' },
  { href: '/ams/reports/warranty-expiry', title: 'Warranty Tracker', description: 'Assets whose warranty is ending.' },
  { href: '/ams/reports/depreciation-by-category', title: 'Depreciation by Category', description: 'Valuation and depreciation per category.' },
];

export const FORMAT_LABEL: Record<ReportFormat, string> = { csv: 'CSV', xlsx: 'Excel', pdf: 'PDF' };

/** Drops blank filters so the query string only carries what the user set. */
export function cleanParams(values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v.trim() !== ''));
}
