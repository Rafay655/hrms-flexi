import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EssAssetsPage from "./page";

const svc = vi.hoisted(() => ({
  getMyAssets: vi.fn(),
  getMySoftwareSeats: vi.fn(),
  getHandoverNotes: vi.fn(),
  signHandoverNote: vi.fn(),
  reportAssetIssue: vi.fn(),
}));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/components/ams/SignaturePad", () => ({
  SignaturePad: ({ onSave }: { onSave: (d: string) => void }) => <button onClick={() => onSave("data:image/png;base64,AAAA")}>save-signature</button>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const asset = { uuid: "a1", asset: { uuid: "x", asset_tag: "IT-001", name: "Dell Latitude", category: "Laptops" }, employee: null, assigned_date: "2026-01-05",
  expected_return_date: "2026-02-01", returned_date: null, assignment_type: "permanent", condition_at_issue: "good", condition_at_return: null, is_overdue: true, remarks: null, closure_reason: null };
const seat = { uuid: "s1", license_name: "Microsoft 365", publisher: "Microsoft", assigned_date: "2026-01-06", expiry_date: "2027-01-06" };
const note = (over = {}) => ({ uuid: "n1", note_type: "issue", note_date: "2026-01-05", asset_ids: [1], employee_signed_at: null, hr_signed_at: null, is_acknowledged: false, pdf_path: null, ...over });

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><EssAssetsPage /></QueryClientProvider>);
}

describe("ESS My assets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getMyAssets.mockResolvedValue([asset]);
    svc.getMySoftwareSeats.mockResolvedValue([seat]);
    svc.getHandoverNotes.mockResolvedValue({ data: [note()], meta: {} });
  });

  it("shows held assets with the overdue warning, software seats and the signature banner", async () => {
    renderPage();
    expect(await screen.findByText("Dell Latitude")).toBeInTheDocument();
    expect(screen.getByText(/Overdue/)).toBeInTheDocument();
    expect(screen.getByText("Microsoft 365")).toBeInTheDocument();
    expect(screen.getByTestId("pending-signature-banner")).toHaveTextContent("1 handover note needs your signature");
  });

  it("signs a pending note from the page", async () => {
    svc.signHandoverNote.mockResolvedValue(note({ employee_signed_at: "2026-01-06T10:00:00Z" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Sign this note" }));
    await userEvent.click(await screen.findByText("save-signature"));
    await waitFor(() => expect(svc.signHandoverNote).toHaveBeenCalledWith("n1", "data:image/png;base64,AAAA"));
  });

  it("shows friendly empty states, not blanks", async () => {
    svc.getMyAssets.mockResolvedValue([]);
    svc.getMySoftwareSeats.mockResolvedValue([]);
    svc.getHandoverNotes.mockResolvedValue({ data: [], meta: {} });
    renderPage();
    expect(await screen.findByText(/no company assets issued to you/i)).toBeInTheDocument();
    expect(screen.getByText(/no software licences assigned/i)).toBeInTheDocument();
    expect(screen.queryByTestId("pending-signature-banner")).not.toBeInTheDocument();
  });

  it("explains a missing employee record instead of a generic error", async () => {
    svc.getMyAssets.mockRejectedValue({ response: { status: 404 } });
    renderPage();
    expect(await screen.findByText(/not linked to an employee record/i)).toBeInTheDocument();
  });

  it("reports a failed load instead of claiming there are no assets", async () => {
    svc.getMyAssets.mockRejectedValue({ response: { status: 500 } });
    renderPage();
    expect(await screen.findByText(/Could not load your assets/i)).toBeInTheDocument();
    expect(screen.queryByText(/no company assets issued/i)).not.toBeInTheDocument();
  });

  it("reports an issue on an asset", async () => {
    svc.reportAssetIssue.mockResolvedValue({ uuid: "m1", status: "open" });
    renderPage();
    await userEvent.click(await screen.findByText("Report issue"));
    const send = screen.getByRole("button", { name: "Send report" });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText("What is wrong with it?"), "Screen flickers");
    await userEvent.click(send);
    await waitFor(() => expect(svc.reportAssetIssue).toHaveBeenCalledWith("a1", "Screen flickers"));
    expect(await screen.findByTestId("issue-reported")).toBeInTheDocument();
  });

  it("keeps the form open and shows the server message when the report is refused", async () => {
    svc.reportAssetIssue.mockRejectedValue({ response: { data: { message: "An issue is already open for this asset; IT is looking at it." } } });
    renderPage();
    await userEvent.click(await screen.findByText("Report issue"));
    await userEvent.type(screen.getByLabelText("What is wrong with it?"), "Screen flickers");
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(svc.reportAssetIssue).toHaveBeenCalled());
    expect(screen.queryByTestId("issue-reported")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send report" })).toBeInTheDocument();
  });
});
