import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { ExternalLinks } from "./ExternalLinks";
import { checkAccessibility } from "../checkAccessibility";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function open(canExport: boolean, eligible = true) {
  vi.mocked(api.get).mockResolvedValue({ data: { data: { eligible, links: [] } } });
  render(<QueryClientProvider client={new QueryClient()}>
    <ExternalLinks uuid="report" canExport={canExport} />
  </QueryClientProvider>);
  fireEvent.click(screen.getByText("Share outside Flexi HRMS"));
}

it("explains ineligible reports and hides link creation", async () => {
  open(true, false);
  expect(await screen.findByText(/ineligible/)).toBeVisible();
  expect(screen.queryByText("Create link")).toBeNull();
});

it("allows view-only links without offering a download grant", async () => {
  open(false);
  const submit = await screen.findByText("Create link");
  expect(screen.queryByLabelText("Allow CSV download")).toBeNull();
  vi.mocked(api.post).mockRejectedValue(new Error("denied"));
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(api.post).toHaveBeenCalledWith("/insight360/definitions/report/external-shares", { can_export: false });
});

it("requires confirmation and removes the new address after revocation", async () => {
  open(true);
  fireEvent.click(await screen.findByLabelText("Allow CSV download"));
  const link = { uuid: "one", can_export: true, created_at: "2026-12-22T00:00:00Z", view_count: 0 };
  vi.mocked(api.get).mockResolvedValueOnce({ data: { data: { eligible: true, links: [link] } } });
  vi.mocked(api.post).mockResolvedValue({ data: { data: { ...link, public_url: "https://example.test/link" } } });
  vi.mocked(api.delete).mockResolvedValue({ data: {} });
  fireEvent.click(screen.getByText("Create link"));
  expect(await screen.findByLabelText("New public link")).toHaveValue("https://example.test/link");
  fireEvent.click(await screen.findByText("Revoke"));
  expect(api.delete).not.toHaveBeenCalled();
  await checkAccessibility();
  fireEvent.click(screen.getByText("Confirm revocation"));
  await waitFor(() => expect(screen.queryByLabelText("New public link")).toBeNull());
  expect(api.delete).toHaveBeenCalledWith("/insight360/external-shares/one");
  expect(await screen.findByText("Link revoked.")).toBeVisible();
});
