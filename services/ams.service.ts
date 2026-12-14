import { api } from '@/lib/api';
import type {
  AmsHistoryEvent,
  AlertsResponse, AmsSettings, DepreciationPreview, AmsActivityItem, AgingReport, AmsAssetDocument, PlacementOptions, RegisterReportResult, AmsAsset, AmsAssetBundle, AmsAssetType, AmsAssignment, AmsBundleApplication, AmsCategory, AmsDashboardSummary,
  AmsDisposal, AmsHandoverNote, AmsLicenseAssignment, AmsMaintenanceRecord, AmsSoftwareLicense, AmsVendor,
  DepreciationByCategoryReport, DepreciationScheduleResponse, MySoftwareSeat, Paginated, UtilizationReport, WarrantyReport,
} from '@/types/ams.types';

const BASE = '/ams';

function saveBlob(blob: Blob, disposition: string | undefined, fallback: string): void {
  const match = (disposition ?? "").match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i);
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = match ? decodeURIComponent(match[1]) : fallback;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// The server never returns more than 100 rows per page. A picker that must offer every record (vendors, categories, bundles)
// passes `all: true` and this walks the pages, so a company with 101+ of them does not silently lose the rest.
const MAX_ALL_PAGES = 50;
async function getAllPages<T>(load: (page: number) => Promise<Paginated<T>>): Promise<Paginated<T>> {
  const first = await load(1);
  const rows = [...first.data];
  const last = Math.min(first.meta?.last_page ?? 1, MAX_ALL_PAGES);
  for (let page = 2; page <= last; page++) rows.push(...(await load(page)).data);
  return { ...first, data: rows, meta: { ...first.meta, current_page: 1, last_page: 1, per_page: rows.length, from: rows.length ? 1 : null, to: rows.length || null } };
}

export const amsService = {
  // ── Categories ────────────────────────────────────────────
  getCategories: async (params?: { search?: string; active_only?: boolean; sort?: string; page?: number; per_page?: number; all?: boolean }, signal?: AbortSignal) => {
    const { all, ...query } = params ?? {};
    if (all) return getAllPages((page) => api.get<Paginated<AmsCategory>>(`${BASE}/categories`, { params: { ...query, page, per_page: 100 }, signal }).then((r) => r.data));
    const { data } = await api.get<Paginated<AmsCategory>>(`${BASE}/categories`, { params: query, signal });
    return data;
  },
  createCategory: async (payload: Partial<AmsCategory>) => {
    const { data } = await api.post(`${BASE}/categories`, payload);
    return data.data as AmsCategory;
  },
  updateCategory: async (uuid: string, payload: Partial<AmsCategory>) => {
    const { data } = await api.put(`${BASE}/categories/${uuid}`, payload);
    return data.data as AmsCategory;
  },
  deleteCategory: async (uuid: string) => {
    await api.delete(`${BASE}/categories/${uuid}`);
  },
  getAssetTypesForCategory: async (categoryUuid: string) => {
    const { data } = await api.get(`${BASE}/categories/${categoryUuid}/types`);
    return data.data as AmsAssetType[];
  },
  createAssetType: async (payload: { category_uuid: string; name: string; brand_make?: string }) => {
    const { data } = await api.post(`${BASE}/asset-types`, payload);
    return data.data as AmsAssetType;
  },

  // ── Vendors ───────────────────────────────────────────────
  getVendors: async (params?: { search?: string; sort?: string; page?: number; per_page?: number; all?: boolean }, signal?: AbortSignal) => {
    const { all, ...query } = params ?? {};
    if (all) return getAllPages((page) => api.get<Paginated<AmsVendor>>(`${BASE}/vendors`, { params: { ...query, page, per_page: 100 }, signal }).then((r) => r.data));
    const { data } = await api.get<Paginated<AmsVendor>>(`${BASE}/vendors`, { params: query, signal });
    return data;
  },
  createVendor: async (payload: Partial<AmsVendor>) => {
    const { data } = await api.post(`${BASE}/vendors`, payload);
    return data.data as AmsVendor;
  },
  updateVendor: async (uuid: string, payload: Partial<AmsVendor>) => {
    const { data } = await api.put(`${BASE}/vendors/${uuid}`, payload);
    return data.data as AmsVendor;
  },
  deleteVendor: async (uuid: string) => {
    await api.delete(`${BASE}/vendors/${uuid}`);
  },

  // ── Assets ────────────────────────────────────────────────
  getAssets: async (params?: { search?: string; status?: string; on_register?: '1'; category_id?: string; vendor_id?: string; category_ids?: string[]; location_uuid?: string; department_id?: string; warranty?: string; from?: string; to?: string; sort?: string; page?: number; per_page?: number }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsAsset>>(`${BASE}/assets`, { params, signal });
    return data;
  },
  getAsset: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/assets/${uuid}`);
    return data.data as AmsAsset;
  },
  getAssetDepreciationSchedule: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/assets/${uuid}/depreciation-schedule`);
    return data.data as DepreciationScheduleResponse;
  },
  createAsset: async (payload: Record<string, unknown>) => {
    const { data } = await api.post(`${BASE}/assets`, payload);
    return data.data as AmsAsset;
  },
  getSettings: async () => {
    const { data } = await api.get(`${BASE}/settings`);
    return data.data as AmsSettings;
  },
  updateSettings: async (payload: Record<string, unknown>) => {
    const { data } = await api.put(`${BASE}/settings`, payload);
    return data.data as AmsSettings;
  },
  previewDepreciation: async (payload: Record<string, unknown>) => {
    const { data } = await api.post(`${BASE}/assets/depreciation-preview`, payload);
    return data.data as DepreciationPreview;
  },
  updateAsset: async (uuid: string, payload: Record<string, unknown>) => {
    const { data } = await api.put(`${BASE}/assets/${uuid}`, payload);
    return data.data as AmsAsset;
  },
  deleteAsset: async (uuid: string) => {
    await api.delete(`${BASE}/assets/${uuid}`);
  },

  // ── Assignments ───────────────────────────────────────────
  getAssignments: async (params?: { active_only?: boolean; returned_only?: boolean; overdue_only?: boolean; sort?: string; page?: number; per_page?: number }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsAssignment>>(`${BASE}/assignments`, { params, signal });
    return data;
  },
  createAssignment: async (payload: {
    asset_uuid: string; employee_uuid: string; assigned_date: string;
    expected_return_date?: string; assignment_type?: string; condition_at_issue: string; remarks?: string;
  }) => {
    const { data } = await api.post(`${BASE}/assignments`, payload);
    return data.data as AmsAssignment;
  },
  returnAssignment: async (uuid: string, payload: { condition_at_return: string; returned_date?: string }) => {
    const { data } = await api.put(`${BASE}/assignments/${uuid}/return`, payload);
    return data.data as AmsAssignment;
  },
  transferAssignment: async (uuid: string, payload: { new_employee_uuid: string; assigned_date: string; condition_at_issue: string; condition_at_return?: string }) => {
    const { data } = await api.put(`${BASE}/assignments/${uuid}/transfer`, payload);
    return data.data as AmsAssignment;
  },
  getEmployeeAssets: async (employeeUuid: string) => {
    const { data } = await api.get(`${BASE}/employees/${employeeUuid}/assets`);
    return data.data as AmsAssignment[];
  },
  getPendingReturns: async (employeeUuid: string) => {
    const { data } = await api.get(`${BASE}/employees/${employeeUuid}/assets/pending-return`);
    return data.data as AmsAssignment[];
  },

  // ── Handover notes ────────────────────────────────────────
  getHandoverNotes: async (params?: { sort?: string; page?: number; per_page?: number; search?: string; status?: 'pending' | 'acknowledged'; type?: 'issue' | 'return' }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsHandoverNote>>(`${BASE}/handover-notes`, { params, signal });
    return data;
  },
  getHandoverNote: async (uuid: string, signal?: AbortSignal) => {
    const { data } = await api.get(`${BASE}/handover-notes/${uuid}`, {signal});
    return data.data as AmsHandoverNote;
  },
  signHandoverNote: async (uuid: string, signature: string) => {
    const { data } = await api.post(`${BASE}/handover-notes/${uuid}/sign`, { signature });
    return data.data as AmsHandoverNote;
  },
  hrSignHandoverNote: async (uuid: string) => {
    const { data } = await api.post(`${BASE}/handover-notes/${uuid}/hr-sign`);
    return data.data as AmsHandoverNote;
  },
  /**
   * The PDF endpoint requires auth:sanctum, and the frontend authenticates via a
   * bearer token injected by an axios interceptor (lib/api.ts) — a plain <a href>
   * navigation carries none of that and 401s. Fetch the file as a blob through the
   * authenticated axios instance and trigger a client-side save instead, matching
   * downloadDocument()'s established pattern in services/dms.service.ts.
   */
  downloadHandoverNotePdf: async (uuid: string): Promise<void> => {
    const response = await api.get(`${BASE}/handover-notes/${uuid}/pdf`, { responseType: 'blob' });

    const disposition = (response.headers['content-disposition'] as string | undefined) ?? '';
    const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i);
    const filename = match ? decodeURIComponent(match[1]) : `handover-note-${uuid}.pdf`;

    const blobUrl = window.URL.createObjectURL(response.data as Blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  // ── Dashboard & ESS ───────────────────────────────────────
  getDashboardSummary: async (signal?: AbortSignal) => {
    const { data } = await api.get(`${BASE}/dashboard/summary`, { signal });
    return data.data as AmsDashboardSummary;
  },
  getMySoftwareSeats: async () => {
    const { data } = await api.get(`${BASE}/my-software-seats`);
    return data.data as MySoftwareSeat[];
  },
  reportAssetIssue: async (assignmentUuid: string, description: string) => {
    const { data } = await api.post(`${BASE}/my-assets/${assignmentUuid}/report-issue`, { description });
    return data.data as { uuid: string; status: string };
  },
  getMyAssets: async () => {
    const { data } = await api.get(`${BASE}/my-assets`);
    return data.data as AmsAssignment[];
  },

  // ── Reports (Phase 2D) ───────────────────────────────────
  getUtilizationReport: async (categoryId?: string) => {
    const { data } = await api.get(`${BASE}/reports/utilization`, { params: { category_id: categoryId } });
    return data.data as UtilizationReport;
  },
  getAgingReport: async (categoryId?: string) => {
    const { data } = await api.get(`${BASE}/reports/aging`, { params: { category_id: categoryId } });
    return data.data as AgingReport;
  },
  getWarrantyExpiryReport: async (categoryId?: string, daysAhead?: number) => {
    const { data } = await api.get(`${BASE}/reports/warranty-expiry`, { params: { category_id: categoryId, days_ahead: daysAhead } });
    return data.data as WarrantyReport;
  },
  getDepreciationByCategoryReport: async (categoryId?: string) => {
    const { data } = await api.get(`${BASE}/reports/depreciation-by-category`, { params: { category_id: categoryId } });
    return data.data as DepreciationByCategoryReport;
  },
  getDashboardActivity: async (signal?: AbortSignal) => {
    const { data } = await api.get(`${BASE}/dashboard/activity`, { signal });
    return data.data as AmsActivityItem[];
  },
  getDashboardAlerts: async (signal?: AbortSignal) => {
    const { data } = await api.get(`${BASE}/dashboard/alerts`, { signal });
    return data.data as AlertsResponse;
  },

  /**
   * Same reasoning as downloadHandoverNotePdf() above: lib/api.ts attaches
   * auth as an Authorization: Bearer header, not a cookie, so a plain <a>
   * navigation carries no credential and 401s. Blob-download through the
   * authenticated api instance instead.
   */
  downloadReportCsv: async (
    slug: 'utilization' | 'aging' | 'warranty-expiry' | 'depreciation-by-category',
    categoryId?: string,
    daysAhead?: number,
  ): Promise<void> => {
    const response = await api.get(`${BASE}/reports/${slug}`, {
      params: { category_id: categoryId, days_ahead: daysAhead, format: 'csv' },
      responseType: 'blob',
    });

    const disposition = (response.headers['content-disposition'] as string | undefined) ?? '';
    const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)/i);
    const filename = match ? decodeURIComponent(match[1]) : `ams-${slug}.csv`;

    const blobUrl = window.URL.createObjectURL(response.data as Blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  },


  // ── Register reports, export, asset photo (Bible section 9, 3.3) ──────────
  getRegisterReport: async (slug: string, params?: Record<string, string>) => {
    const { data } = await api.get(`${BASE}/reports/${slug}`, { params });
    return data.data as RegisterReportResult;
  },
  /** Blob download through the authenticated client (auth is a Bearer header, so a plain link would 401). */
  downloadRegisterReport: async (slug: string, format: "csv" | "xlsx" | "pdf", params?: Record<string, string>): Promise<void> => {
    const response = await api.get(`${BASE}/reports/${slug}`, { params: { ...params, format }, responseType: "blob" });
    saveBlob(response.data as Blob, response.headers["content-disposition"] as string | undefined, `ams-${slug}.${format}`);
  },
  downloadAssetRegister: async (format: "csv" | "xlsx" | "pdf", params?: Record<string, string | string[]>): Promise<void> => {
    const response = await api.get(`${BASE}/assets/export`, { params: { ...params, format }, responseType: "blob" });
    saveBlob(response.data as Blob, response.headers["content-disposition"] as string | undefined, `ams-asset-register.${format}`);
  },
  uploadAssetImage: async (uuid: string, file: File) => {
    const form = new FormData();
    form.append("image", file);
    const { data } = await api.post(`${BASE}/assets/${uuid}/image`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return data.data as { has_image: boolean };
  },
  deleteAssetImage: async (uuid: string) => {
    const { data } = await api.delete(`${BASE}/assets/${uuid}/image`);
    return data.data as { has_image: boolean };
  },
  /** Object URL for the photo (the route needs the Bearer header, so <img src> cannot fetch it directly). Caller revokes it. */
  getAssetImageObjectUrl: async (uuid: string): Promise<string> => {
    const response = await api.get(`${BASE}/assets/${uuid}/image`, { responseType: "blob" });
    return window.URL.createObjectURL(response.data as Blob);
  },

  /** Branches and departments THIS company may use (the general FlexiMeta lists are not company-scoped). */
  getPlacementOptions: async () => {
    const { data } = await api.get(`${BASE}/placement-options`);
    return data.data as PlacementOptions;
  },

  // ── Documents tab, bulk actions (Bible 3.3, 3.4, section 5) ───────────────
  getAssetHistory: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/assets/${uuid}/history`);
    return data.data as AmsHistoryEvent[];
  },
  getLicenseHistory: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/licenses/${uuid}/history`);
    return data.data as AmsHistoryEvent[];
  },
  getAssetDocuments: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/assets/${uuid}/documents`);
    return data.data as AmsAssetDocument[];
  },
  uploadAssetDocument: async (uuid: string, payload: { file: File; doc_type: string; title?: string }) => {
    const form = new FormData();
    form.append("file", payload.file);
    form.append("doc_type", payload.doc_type);
    if (payload.title) form.append("title", payload.title);
    const { data } = await api.post(`${BASE}/assets/${uuid}/documents`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return data.data as AmsAssetDocument;
  },
  downloadAssetDocument: async (uuid: string, docUuid: string, fallbackName: string): Promise<void> => {
    const response = await api.get(`${BASE}/assets/${uuid}/documents/${docUuid}`, { responseType: "blob" });
    saveBlob(response.data as Blob, response.headers["content-disposition"] as string | undefined, fallbackName);
  },
  deleteAssetDocument: async (uuid: string, docUuid: string) => {
    await api.delete(`${BASE}/assets/${uuid}/documents/${docUuid}`);
  },
  bulkAssign: async (payload: { employee_uuid: string; asset_uuids: string[]; assigned_date: string; condition_at_issue: string; assignment_type?: string; expected_return_date?: string; remarks?: string }) => {
    const { data } = await api.post(`${BASE}/assignments/bulk`, payload);
    return data.data as AmsAssignment[];
  },
  downloadQrLabels: async (assetUuids: string[]): Promise<void> => {
    const response = await api.post(`${BASE}/assets/qr-labels`, { asset_uuids: assetUuids }, { responseType: "blob" });
    saveBlob(response.data as Blob, response.headers["content-disposition"] as string | undefined, "ams-qr-labels.pdf");
  },

  // ── Maintenance ───────────────────────────────────────────
  getAssetMaintenance: async (assetUuid: string, params?: { page?: number; per_page?: number }) => {
    const { data } = await api.get<Paginated<AmsMaintenanceRecord>>(`${BASE}/assets/${assetUuid}/maintenance`, { params });
    return data;
  },
  createMaintenance: async (assetUuid: string, payload: { maintenance_type?: string; vendor_uuid?: string; description: string; started_date: string; ended_date?: string; cost?: number; notes?: string }) => {
    const { data } = await api.post(`${BASE}/assets/${assetUuid}/maintenance`, payload);
    return data.data as AmsMaintenanceRecord;
  },
  /** Company-wide tracker (Bible 3.6 GET /maintenance). */
  getMaintenanceList: async (params?: { sort?: string; status?: string; type?: string; search?: string; vendor_id?: string; asset_id?: string; from?: string; to?: string; page?: number; per_page?: number }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsMaintenanceRecord>>(`${BASE}/maintenance`, { params, signal });
    return data;
  },
  getMaintenanceRecord: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/maintenance/${uuid}`);
    return data.data as AmsMaintenanceRecord;
  },
  logMaintenance: async (payload: { asset_uuid: string; maintenance_type?: string; vendor_uuid?: string; description: string; started_date: string; ended_date?: string; cost?: number; notes?: string }) => {
    const { data } = await api.post(`${BASE}/maintenance`, payload);
    return data.data as AmsMaintenanceRecord;
  },
  /** Edit an open record and/or move its status (open -> in_progress -> completed | cancelled). */
  updateMaintenance: async (uuid: string, payload: { description?: string; vendor_uuid?: string | null; cost?: number | null; notes?: string | null; resolution_notes?: string | null; status?: string }) => {
    const { data } = await api.put(`${BASE}/maintenance/${uuid}`, payload);
    return data.data as AmsMaintenanceRecord;
  },
  completeMaintenance: async (uuid: string, payload?: { cost?: number; notes?: string }) => {
    const { data } = await api.put(`${BASE}/maintenance/${uuid}/complete`, payload ?? {});
    return data.data as AmsMaintenanceRecord;
  },
  cancelMaintenance: async (uuid: string, payload?: { cost?: number; notes?: string }) => {
    const { data } = await api.put(`${BASE}/maintenance/${uuid}/cancel`, payload ?? {});
    return data.data as AmsMaintenanceRecord;
  },

  // ── Disposals ─────────────────────────────────────────────
  getAssetDisposals: async (assetUuid: string, params?: { page?: number; per_page?: number }) => {
    const { data } = await api.get<Paginated<AmsDisposal>>(`${BASE}/assets/${assetUuid}/disposals`, { params });
    return data;
  },
  initiateDisposal: async (assetUuid: string, payload: { disposal_method: string; reason: string; disposed_at: string; sale_proceeds?: number; fir_number?: string; remarks?: string; supporting_doc_uuids?: string[] }) => {
    const { data } = await api.post(`${BASE}/assets/${assetUuid}/disposals`, payload);
    return data.data as AmsDisposal;
  },
  getDisposalQueue: async (params?: { sort?: string; status?: string; page?: number; per_page?: number }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsDisposal>>(`${BASE}/disposals`, { params, signal });
    return data;
  },
  approveDisposal: async (uuid: string) => {
    const { data } = await api.put(`${BASE}/disposals/${uuid}/approve`);
    return data.data as { disposal: AmsDisposal; asset: AmsAsset };
  },
  rejectDisposal: async (uuid: string, rejection_reason: string) => {
    const { data } = await api.put(`${BASE}/disposals/${uuid}/reject`, { rejection_reason });
    return data.data as { disposal: AmsDisposal; asset: AmsAsset };
  },

  // ── Software Licenses (Phase 2C) ───────────────────────────
  getLicenses: async (params?: {
    search?: string; vendor_id?: string; billing_term?: string;
    expiry_state?: 'active' | 'expired'; has_available_seats?: boolean; sort?: string;
    page?: number; per_page?: number;
  }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsSoftwareLicense>>(`${BASE}/licenses`, { params, signal });
    return data;
  },
  revealLicenseKey: async (uuid: string) => {
    const { data } = await api.get(BASE + '/licenses/' + uuid + '/key');
    return data.data.license_key as string | null;
  },
  getLicense: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/licenses/${uuid}`);
    return data.data as AmsSoftwareLicense;
  },
  createLicense: async (payload: Record<string, unknown>) => {
    const { data } = await api.post(`${BASE}/licenses`, payload);
    return data.data as AmsSoftwareLicense;
  },
  updateLicense: async (uuid: string, payload: Record<string, unknown>) => {
    const { data } = await api.patch(`${BASE}/licenses/${uuid}`, payload);
    return data.data as AmsSoftwareLicense;
  },
  deleteLicense: async (uuid: string) => {
    await api.delete(`${BASE}/licenses/${uuid}`);
  },
  getLicenseAssignments: async (licenseUuid: string, params?: { active_only?: boolean; page?: number; per_page?: number }) => {
    const { data } = await api.get<Paginated<AmsLicenseAssignment>>(`${BASE}/licenses/${licenseUuid}/assignments`, { params });
    return data;
  },
  assignLicense: async (licenseUuid: string, payload: { employee_uuid?: string; asset_uuid?: string; assigned_date: string }) => {
    const { data } = await api.post(`${BASE}/licenses/${licenseUuid}/assignments`, payload);
    return data.data as { assignment: AmsLicenseAssignment; license: AmsSoftwareLicense };
  },
  revokeLicenseAssignment: async (uuid: string, revoked_date: string) => {
    const { data } = await api.patch(`${BASE}/license-assignments/${uuid}/revoke`, { revoked_date });
    return data.data as { assignment: AmsLicenseAssignment; license: AmsSoftwareLicense };
  },

  // ── Onboarding Asset Bundles (Phase 3B) ────────────────────
  getBundles: async (params?: { search?: string; active_only?: boolean; page?: number; per_page?: number; all?: boolean }) => {
    const { all, ...query } = params ?? {};
    if (all) return getAllPages((page) => api.get<Paginated<AmsAssetBundle>>(`${BASE}/bundles`, { params: { ...query, page, per_page: 100 } }).then((r) => r.data));
    const { data } = await api.get<Paginated<AmsAssetBundle>>(`${BASE}/bundles`, { params: query });
    return data;
  },
  getBundle: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/bundles/${uuid}`);
    return data.data as AmsAssetBundle;
  },
  createBundle: async (payload: { name: string; description?: string; active: boolean; items: { asset_type_uuid: string; quantity: number }[]; designation_ids?: number[] }) => {
    const { data } = await api.post(`${BASE}/bundles`, payload);
    return data.data as AmsAssetBundle;
  },
  updateBundle: async (uuid: string, payload: { name: string; description?: string; active: boolean; items: { asset_type_uuid: string; quantity: number }[]; designation_ids?: number[] }) => {
    const { data } = await api.put(`${BASE}/bundles/${uuid}`, payload);
    return data.data as AmsAssetBundle;
  },
  deactivateBundle: async (uuid: string) => {
    await api.delete(`${BASE}/bundles/${uuid}`);
  },
  getBundleApplications: async (params?: { status?: string; page?: number; per_page?: number }, signal?: AbortSignal) => {
    const { data } = await api.get<Paginated<AmsBundleApplication>>(`${BASE}/bundle-applications`, { params, signal });
    return data;
  },
  applyBundle: async (payload: { bundle_uuid: string; employee_uuid: string }) => {
    const { data } = await api.post(`${BASE}/bundle-applications`, payload);
    return data.data as AmsBundleApplication;
  },
  getBundleApplication: async (uuid: string) => {
    const { data } = await api.get(`${BASE}/bundle-applications/${uuid}`);
    return data.data as AmsBundleApplication;
  },
  confirmFulfillment: async (applicationUuid: string, itemUuid: string, payload: { asset_uuid: string; condition_at_issue: string; assigned_date?: string }) => {
    const { data } = await api.post(`${BASE}/bundle-applications/${applicationUuid}/items/${itemUuid}/confirm`, payload);
    return data.data as AmsBundleApplication;
  },
  cancelApplication: async (uuid: string, reason?: string) => {
    const { data } = await api.post(`${BASE}/bundle-applications/${uuid}/cancel`, { reason });
    return data.data as AmsBundleApplication;
  },
};
