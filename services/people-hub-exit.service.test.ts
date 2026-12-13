import { describe, expect, it, vi, beforeEach } from "vitest";
import { api } from "@/lib/api";
import { peopleHubExitService } from "./people-hub-exit.service";

vi.mock("@/lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

describe("peopleHubExitService", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("getExit unwraps the data envelope", async () => {
    (api.get as any).mockResolvedValue({ data: { success: true, message: "ok", data: { id: "exit-uuid", status: "clearance_in_progress" } } });

    const result = await peopleHubExitService.getExit("exit-uuid");

    expect(api.get).toHaveBeenCalledWith("people-hub/exits/exit-uuid");
    expect(result.id).toBe("exit-uuid");
  });

  it("getClearance unwraps the data envelope", async () => {
    (api.get as any).mockResolvedValue({
      data: {
        success: true,
        message: "ok",
        data: {
          clearance_percentage: 50,
          all_blocking_resolved: false,
          asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] },
          items: [],
        },
      },
    });

    const result = await peopleHubExitService.getClearance("exit-uuid");

    expect(api.get).toHaveBeenCalledWith("people-hub/exits/exit-uuid/clearance");
    expect(result.asset_clearance.status).toBe("clear");
  });

  it("signOffClearance posts remarks and unwraps the updated item", async () => {
    (api.post as any).mockResolvedValue({ data: { success: true, message: "ok", data: { id: "clearance-uuid", status: "cleared" } } });

    const result = await peopleHubExitService.signOffClearance("exit-uuid", "clearance-uuid", "done");

    expect(api.post).toHaveBeenCalledWith(
      "people-hub/exits/exit-uuid/clearance/clearance-uuid/sign-off",
      { remarks: "done" }
    );
    expect(result.status).toBe("cleared");
  });

  it("waiveClearance requires and posts a reason", async () => {
    (api.post as any).mockResolvedValue({ data: { success: true, message: "ok", data: { id: "clearance-uuid", status: "waived" } } });

    const result = await peopleHubExitService.waiveClearance("exit-uuid", "clearance-uuid", "Not applicable");

    expect(api.post).toHaveBeenCalledWith(
      "people-hub/exits/exit-uuid/clearance/clearance-uuid/waive",
      { waive_reason: "Not applicable" }
    );
    expect(result.status).toBe("waived");
  });

  it("recheckClearance unwraps a 200 success envelope's data key", async () => {
    (api.post as any).mockResolvedValue({
      data: { success: true, message: "ok", data: { exit: { id: "exit-uuid" }, outcome: "cleared", asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] } } },
    });

    const result = await peopleHubExitService.recheckClearance("exit-uuid");

    expect(api.post).toHaveBeenCalledWith("people-hub/exits/exit-uuid/recheck-clearance");
    expect(result.outcome).toBe("cleared");
  });

  it("parseRecheckErrorResponse reads outcome/asset_clearance from the errors key on a 503", () => {
    const axiosErrorResponse = {
      data: {
        success: false,
        message: "Could not verify asset-return status. Please try again shortly.",
        errors: { exit: { id: "exit-uuid" }, outcome: "asset_check_unavailable", asset_clearance: { status: "unavailable", outstanding_count: null, outstanding_assets: [] } },
      },
    };

    const parsed = peopleHubExitService.parseRecheckErrorResponse(axiosErrorResponse);

    expect(parsed?.outcome).toBe("asset_check_unavailable");
    expect(parsed?.asset_clearance?.outstanding_count).toBeNull();
  });
});
