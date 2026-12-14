import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {AssignmentCreateForm as Page} from "@/components/ams/AssignmentCreateForm";

vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { roles: [], permissions: ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.maintenance.manage", "ams.category.manage", "ams.disposal.initiate", "ams.handovernote.sign"] } }) }));
const svc = vi.hoisted(() => ({ getAssets: vi.fn(), createAssignment: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/employee.service", () => ({ employeeService: { getAll: vi.fn().mockResolvedValue([{ uuid: "e1", name: "Sara Khan", employee_code: "E001" }]) } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const asset = (n: number) => ({ uuid: `u${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, status: "available" });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Assign Asset: asset picker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getAssets.mockResolvedValue({ data: [asset(1), asset(2)], meta: { total: 2, current_page: 1, last_page: 1 } });
  });

  it("never asks for more than the server's page cap and only for available assets", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    for (const [params] of svc.getAssets.mock.calls) {
      expect(params.status).toBe("available");
      expect(params.per_page).toBeLessThanOrEqual(100);
    }
  });

  it("searches on the server as you type instead of filtering a truncated list", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    await userEvent.type(screen.getByLabelText(/^Asset/), "dell");
    await waitFor(() => expect(svc.getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ status: "available", search: "dell" })));
  });

  it("says when more assets match than are listed, so nothing is silently missing", async () => {
    svc.getAssets.mockResolvedValue({ data: [asset(1), asset(2)], meta: { total: 140, current_page: 1, last_page: 7 } });
    wrap();
    await waitFor(() => expect(screen.getByTestId("asset-picker-hint")).toHaveTextContent("Showing the first 2 of 140 available assets. Type to narrow the list."));
  });

  it("explains an empty search and keeps the chosen asset visible", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-2/ });
    await userEvent.selectOptions(screen.getByLabelText("Available assets"), "u2");
    expect(screen.getByTestId("picked-asset")).toHaveTextContent("Selected: LAP-2 — Laptop 2");
    svc.getAssets.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    await userEvent.type(screen.getByLabelText(/^Asset/), "zzz");
    await waitFor(() => expect(screen.getByTestId("asset-picker-hint")).toHaveTextContent("No available asset matches that search."));
    expect(screen.getByTestId("picked-asset")).toHaveTextContent("LAP-2");
  });
});
