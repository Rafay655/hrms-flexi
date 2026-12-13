import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getHandoverNotes: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }) }));

const note = (n: number, over: Record<string, unknown> = {}) => ({
  uuid: `n${n}`, note_type: "issue", note_date: "2026-12-04", asset_ids: [n], is_acknowledged: false,
  employee: { name: `Employee ${n}`, employee_code: `E00${n}` },
  assets: [{ uuid: `a${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}` }], ...over,
});
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Handover notes list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getHandoverNotes.mockResolvedValue({ data: [note(1), note(2, { note_type: "return", is_acknowledged: true })], meta: { total: 2, current_page: 1, last_page: 1, from: 1, to: 2 } });
  });

  it("says who each note is for and which assets it covers, with a readable date", async () => {
    wrap();
    await screen.findByText("Employee 1");
    expect(screen.getByText("E001")).toBeInTheDocument();
    expect(screen.getByText("LAP-1")).toBeInTheDocument();
    expect(screen.getAllByText("4 Dec 2026")).toHaveLength(2);
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Acknowledged")).toBeInTheDocument();
    expect(table.getByText("Pending signature")).toBeInTheDocument();
  });

  it("shows the first two asset tags and counts the rest, with every asset in the tooltip", async () => {
    const assets = [1, 2, 3, 4].map((i) => ({ uuid: `a${i}`, asset_tag: `LAP-${i}`, name: `Laptop ${i}` }));
    svc.getHandoverNotes.mockResolvedValue({ data: [note(1, { assets, asset_ids: [1, 2, 3, 4] })], meta: { total: 1, current_page: 1, last_page: 1 } });
    wrap();
    const cell = await screen.findByText("LAP-1, LAP-2 +2");
    expect(cell).toHaveAttribute("title", expect.stringContaining("LAP-4 — Laptop 4"));
  });

  it("searches by employee on the server, and filters by status and type, each shown as a removable chip", async () => {
    wrap();
    await screen.findByText("Employee 1");
    await userEvent.type(screen.getByLabelText("Search notes"), "sara");
    await waitFor(() => expect(svc.getHandoverNotes).toHaveBeenLastCalledWith(expect.objectContaining({ search: "sara", page: 1 })));
    await userEvent.selectOptions(screen.getByLabelText("Status"), "pending");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "return");
    await waitFor(() => expect(svc.getHandoverNotes).toHaveBeenLastCalledWith(expect.objectContaining({ search: "sara", status: "pending", type: "return" })));
    const chips = screen.getByTestId("active-filters");
    expect(chips).toHaveTextContent("Status: Pending signature");
    await userEvent.click(within(chips).getByLabelText("Remove filter Status: Pending signature"));
    await waitFor(() => expect(svc.getHandoverNotes).toHaveBeenLastCalledWith(expect.not.objectContaining({ status: expect.anything() })));
    await userEvent.click(within(screen.getByTestId("active-filters")).getByRole("button", { name: "Clear all" }));
    expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument();
  });

  it("numbers rows across pages and opens a note on click", async () => {
    svc.getHandoverNotes.mockResolvedValue({ data: [note(16)], meta: { total: 16, current_page: 2, last_page: 2, from: 16, to: 16 } });
    wrap();
    await screen.findByText("Employee 16");
    expect(screen.getByTestId("serial-no")).toHaveTextContent("16");
    // The whole row opens the note for a mouse user; the employee name is a real link for keyboard and screen-reader users.
    expect(screen.getByRole("link", { name: "Employee 16" })).toHaveAttribute("href", "/ams/handover-notes/n16");
    await userEvent.click(screen.getByText("E0016"));
    expect(nav.push).toHaveBeenCalledWith("/ams/handover-notes/n16");
  });

  it("explains the empty list, and the empty search, and retries a failed load", async () => {
    svc.getHandoverNotes.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("notes-empty")).toHaveTextContent("created automatically each time an asset is assigned or returned");
    await userEvent.selectOptions(screen.getByLabelText("Status"), "acknowledged");
    await waitFor(() => expect(screen.getByTestId("notes-empty")).toHaveTextContent("No handover notes match"));
  });

  it("offers Try again when loading fails", async () => {
    svc.getHandoverNotes.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText("Employee 1");
  });
});

describe("Handover notes opened from the dashboard", () => {
  it("opens on pending notes for ?status=pending, with the chip shown", async () => {
    vi.clearAllMocks();
    svc.getHandoverNotes.mockResolvedValue({ data: [note(1)], meta: { total: 1, current_page: 1, last_page: 1, from: 1, to: 1 } });
    window.history.replaceState({}, "", "/?status=pending");
    wrap();
    await screen.findByText("Employee 1");
    expect(svc.getHandoverNotes).toHaveBeenCalledWith(expect.objectContaining({ status: "pending" }));
    expect(screen.getByTestId("active-filters")).toHaveTextContent("Status: Pending signature");
    window.history.replaceState({}, "", "/");
  });
});
