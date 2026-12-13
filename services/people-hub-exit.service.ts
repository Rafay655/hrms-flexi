import { api } from "@/lib/api";
import type {
  ClearanceReadResponse,
  EmployeeExit,
  ExitClearanceItem,
  RecheckErrorPayload,
  RecheckResponse,
} from "@/types/people-hub-exit.types";

const BASE = "people-hub/exits";

export const peopleHubExitService = {
  getExit: async (id: string): Promise<EmployeeExit> => {
    const { data } = await api.get(`${BASE}/${id}`);
    return data.data as EmployeeExit;
  },

  getClearance: async (id: string): Promise<ClearanceReadResponse> => {
    const { data } = await api.get(`${BASE}/${id}/clearance`);
    return data.data as ClearanceReadResponse;
  },

  signOffClearance: async (
    exitId: string,
    clearanceId: string,
    remarks?: string
  ): Promise<ExitClearanceItem> => {
    const { data } = await api.post(`${BASE}/${exitId}/clearance/${clearanceId}/sign-off`, {
      remarks: remarks || undefined,
    });
    return data.data as ExitClearanceItem;
  },

  waiveClearance: async (
    exitId: string,
    clearanceId: string,
    waiveReason: string
  ): Promise<ExitClearanceItem> => {
    const { data } = await api.post(`${BASE}/${exitId}/clearance/${clearanceId}/waive`, {
      waive_reason: waiveReason,
    });
    return data.data as ExitClearanceItem;
  },

  recheckClearance: async (id: string): Promise<RecheckResponse> => {
    const { data } = await api.post(`${BASE}/${id}/recheck-clearance`);
    return data.data as RecheckResponse;
  },

  /**
   * The 503 (asset_check_unavailable) response nests its body under `errors`,
   * not `data` — it goes through ApiResponse::error(), unlike every success
   * response in this feature, which goes through ApiResponse::success() and
   * uses `data`. Callers pass the raw axios error `.response` object here.
   * Returns null if the shape doesn't match (defensive — never throws).
   */
  parseRecheckErrorResponse: (response: any): RecheckErrorPayload | null => {
    const payload = response?.data?.errors;
    if (!payload || typeof payload !== "object" || !("outcome" in payload)) {
      return null;
    }
    return payload as RecheckErrorPayload;
  },
};
