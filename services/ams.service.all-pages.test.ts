import { describe, expect, it, vi, beforeEach } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));

import { amsService } from "./ams.service";

const page = (rows: number[], current: number, last: number, total: number) => ({ data: { data: rows.map((n) => ({ uuid: `v${n}`, name: `Vendor ${n}` })), meta: { current_page: current, last_page: last, per_page: 100, total, from: 1, to: rows.length } } });

describe("amsService list methods with all: true", () => {
  beforeEach(() => vi.clearAllMocks());

  it("walks every page so a vendor past the server's 100-row cap is still offered", async () => {
    api.get
      .mockResolvedValueOnce(page(Array.from({ length: 100 }, (_, i) => i + 1), 1, 3, 230))
      .mockResolvedValueOnce(page(Array.from({ length: 100 }, (_, i) => i + 101), 2, 3, 230))
      .mockResolvedValueOnce(page(Array.from({ length: 30 }, (_, i) => i + 201), 3, 3, 230));
    const res = await amsService.getVendors({ all: true });
    expect(res.data).toHaveLength(230);
    expect(res.data.at(-1)?.uuid).toBe("v230");
    expect(api.get.mock.calls.map((c) => c[1].params.page)).toEqual([1, 2, 3]);
    expect(api.get.mock.calls.every((c) => c[1].params.per_page === 100)).toBe(true);
    expect(api.get.mock.calls.every((c) => !("all" in c[1].params))).toBe(true);   // the flag is ours, never sent to the server
    expect(res.meta.total).toBe(230);
  });

  it("makes a single request when everything fits on one page", async () => {
    api.get.mockResolvedValueOnce(page([1, 2, 3], 1, 1, 3));
    const res = await amsService.getCategories({ active_only: true, all: true });
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get.mock.calls[0][1].params).toEqual({ active_only: true, page: 1, per_page: 100 });
    expect(res.data).toHaveLength(3);
  });

  it("without all it is the plain one-page request, unchanged", async () => {
    api.get.mockResolvedValueOnce(page([1], 1, 5, 450));
    await amsService.getBundles({ search: "kit", page: 2, per_page: 15 });
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get.mock.calls[0][1].params).toEqual({ search: "kit", page: 2, per_page: 15 });
  });
});
