import { describe, expect, it } from "vitest";
import { canWith } from "./ams-permissions";

describe("canWith", () => {
  it("grants only what the permission list holds", () => {
    const can = canWith(["ams.asset.view", "ams.assignment.manage"], []);
    expect(can.manageAssignments).toBe(true);
    expect(can.manageAssets).toBe(false);
    expect(can.approveDisposal).toBe(false);
  });

  it("super_admin can do everything, as the backend's Gate::before allows", () => {
    const can = canWith([], ["super_admin"]);
    expect(can.manageAssets && can.manageCategories && can.approveDisposal && can.signHandover).toBe(true);
  });

  it("copes with a missing list instead of throwing", () => {
    expect(canWith(undefined, undefined).manageAssets).toBe(false);
  });
});
