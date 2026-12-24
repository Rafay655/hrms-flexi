import Layout from "../layout";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { checkAccessibility } from "../checkAccessibility";
import Page from "./page";

const auth = vi.hoisted(() => ({ company: { id: 633, name: "QA" }, user: { id: 1, tenant: { id: 1 } }, roles: ["admin"], permissions: ["insight360.view", "insight360.export"] }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (select: (state: unknown) => unknown) => select({ auth }) }));
vi.mock("@/lib/api", () => ({ api: { get: vi.fn() } }));

function openDownloads(expires: number, notification?: string) {
  vi.mocked(api.get).mockImplementation(async () => ({ data: { data: [{
    uuid: "export", report_name: "Attendance", file_name: `file-${auth.company.id}-${auth.user.id}.csv`,
    status: "complete", notification_status: notification, format: "csv", created_at: new Date().toISOString(),
    expires_at: new Date(expires).toISOString(), download_url: "/local-test",
  }] } }));
  const view = () => <Layout><Page /></Layout>;
  const result = render(view());
  return () => result.rerender(view());
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  auth.company.id = 633;
  auth.user.id = 1;
  auth.permissions = ["insight360.view", "insight360.export"];
});

it("does not reuse a different company or user's cached downloads", async () => {
  const refresh = openDownloads(Date.now() + 86400000);
  await screen.findByText("file-633-1.csv");
  auth.company.id = 634;
  refresh();
  expect(screen.queryByText("file-633-1.csv")).toBeNull();
  await screen.findByText("file-634-1.csv");
  auth.user.id = 2;
  refresh();
  expect(screen.queryByText("file-634-1.csv")).toBeNull();
  await screen.findByText("file-634-2.csv");
  expect(screen.getByRole("region", { name: "Generated files" }).tabIndex).toBe(0);
  await checkAccessibility();
});

it("drops the old workspace immediately when permissions change within the same account", async () => {
  const refresh = openDownloads(Date.now() + 86400000);
  await screen.findByText("file-633-1.csv");
  vi.mocked(api.get).mockResolvedValue({ data: { data: [] } });
  auth.permissions = ["insight360.view"];
  refresh();
  expect(screen.queryByText("file-633-1.csv")).toBeNull();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
});

it("keeps completed files downloadable after notification failure", async () => {
  openDownloads(Date.now() + 86400000, "failed");
  expect(await screen.findByText(/File ready. Notification failed/)).toBeTruthy();
  expect(screen.getByText("export", { selector: "code" })).toBeTruthy();
  expect((screen.getByRole("button", { name: "Download file-633-1.csv" }) as HTMLButtonElement).disabled).toBe(false);
  await checkAccessibility();
});

it("removes download access at expiry without reopening the page", async () => {
  vi.useFakeTimers();
  openDownloads(Date.now() + 5000);
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  const button = screen.getByRole("button", { name: "Download file-633-1.csv" }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(4900); });
  expect(button.disabled).toBe(true);
  vi.useRealTimers();
  await waitFor(() => expect(screen.getByText("File expired after seven days")).toBeTruthy());
});
