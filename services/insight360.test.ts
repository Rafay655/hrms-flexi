import { expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { insight360Service as service } from "./insight360";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

it("lists, refreshes and signs off Wave 4 using the correct report and approval note", async () => {
  const base = "/insight360/catalogue/wave-4";
  const key = "payroll_payroll_matrix_report";
  const note = "Totals checked against payroll";
  const data = { reports: [{ key }] };
  vi.mocked(api.get).mockResolvedValue({ data: { data } });
  vi.mocked(api.post).mockResolvedValue({ data: { data: { status: "queued" } } });
  expect(await service.catalogueWaveFour()).toEqual(data);
  expect(api.get).toHaveBeenCalledWith(base);
  await service.refreshCatalogueWaveFour();
  await service.refreshCatalogueWaveFour(key);
  await service.signOffCatalogueWaveFourReport(key, note, "review-1");
  expect(api.post).toHaveBeenNthCalledWith(1, base + "/refresh", {});
  expect(api.post).toHaveBeenNthCalledWith(2, base + "/refresh", { report_key: key });
  expect(api.post).toHaveBeenNthCalledWith(3, base + "/" + key + "/sign-off", { note, reconciliation_uuid: "review-1" });
});
