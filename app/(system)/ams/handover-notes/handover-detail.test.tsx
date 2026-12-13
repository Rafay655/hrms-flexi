import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./[uuid]/page";

const svc = vi.hoisted(() => ({ getHandoverNote: vi.fn(), signHandoverNote: vi.fn(), hrSignHandoverNote: vi.fn(), downloadHandoverNotePdf: vi.fn() }));
const auth = vi.hoisted(() => ({ permissions: ["ams.assignment.manage", "ams.handovernote.sign"] as string[] }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useParams: () => ({ uuid: "n1" }) }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// The real pad needs a canvas; the pad itself is covered in SignaturePad.test.tsx.
vi.mock("@/components/ams/SignaturePad", () => ({
  SignaturePad: ({ onSave, error }: { onSave: (d: string) => void; error?: string | null }) => (
    <div><button onClick={() => onSave("data:image/png;base64,AAAA")}>save-signature</button>{error && <p role="alert">{error}</p>}</div>
  ),
}));

const note = (over = {}) => ({ uuid: "n1", note_type: "issue", note_date: "2026-12-04", asset_ids: [1], assets: [{ uuid: "a1", asset_tag: "LAP-1", name: "Laptop" }],
  employee: { name: "Sara Khan", employee_code: "E-1" }, is_acknowledged: false, employee_signed_at: null, hr_signed_at: null, pdf_path: null, ...over });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Handover note detail", () => {
  beforeEach(() => { vi.clearAllMocks(); auth.permissions = ["ams.assignment.manage", "ams.handovernote.sign"]; svc.getHandoverNote.mockResolvedValue(note()); });

  it("keeps a refused signature visible under the pad instead of only flashing a toast", async () => {
    svc.signHandoverNote.mockRejectedValue({ response: { status: 403, data: { message: "Only the assigned employee can sign this note." } } });
    wrap();
    await userEvent.click(await screen.findByText("save-signature"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the assigned employee can sign this note.");
  });

  it("asks before countersigning, and only then sends it", async () => {
    svc.hrSignHandoverNote.mockResolvedValue({});
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: /countersign as hr/i }));
    const dlg = await screen.findByRole("alertdialog");
    expect(svc.hrSignHandoverNote).not.toHaveBeenCalled();
    await userEvent.click(within(dlg).getByRole("button", { name: "Back" }));
    expect(svc.hrSignHandoverNote).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /countersign as hr/i }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Countersign" }));
    await waitFor(() => expect(svc.hrSignHandoverNote).toHaveBeenCalledTimes(1));
  });

  it("hides the countersign button from someone without the permission", async () => {
    auth.permissions = [];
    wrap();
    await screen.findByText(/Sara Khan/);
    expect(screen.queryByRole("button", { name: /countersign as hr/i })).not.toBeInTheDocument();
  });
});
