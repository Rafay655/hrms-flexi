import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AssetDocuments } from "./AssetDocuments";

const svc = vi.hoisted(() => ({ getAssetDocuments: vi.fn(), uploadAssetDocument: vi.fn(), downloadAssetDocument: vi.fn(), deleteAssetDocument: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("sonner", () => ({ toast }));

const doc = { uuid: "d1", doc_type: "invoice", title: "Purchase invoice", original_name: "INV-1.pdf", mime: "application/pdf", size_bytes: 2048, uploaded_at: "2026-12-03T10:00:00Z" };
const wrap = (canManage: boolean) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AssetDocuments uuid="a1" canManage={canManage} /></QueryClientProvider>);
const file = (name: string, type: string, size = 1000) => { const f = new File(["x"], name, { type }); Object.defineProperty(f, "size", { value: size }); return f; };

describe("AssetDocuments", () => {
  beforeEach(() => { vi.clearAllMocks(); svc.getAssetDocuments.mockResolvedValue([doc]); svc.uploadAssetDocument.mockResolvedValue(doc); svc.deleteAssetDocument.mockResolvedValue(undefined); svc.downloadAssetDocument.mockResolvedValue(undefined); });

  it("lists documents and lets a viewer download but not upload or remove", async () => {
    wrap(false);
    expect(await screen.findByText("Purchase invoice")).toBeInTheDocument();
    expect(screen.queryByText("Attach file")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(svc.downloadAssetDocument).toHaveBeenCalledWith("a1", "d1", "INV-1.pdf"));
  });

  it("uploads with the chosen type and title", async () => {
    wrap(true);
    await screen.findByText("Purchase invoice");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "warranty_card");
    await userEvent.type(screen.getByLabelText(/title/i), "3 year card");
    fireEvent.change(screen.getByTestId("asset-doc-input"), { target: { files: [file("card.pdf", "application/pdf")] } });
    await waitFor(() => expect(svc.uploadAssetDocument).toHaveBeenCalledWith("a1", expect.objectContaining({ doc_type: "warranty_card", title: "3 year card" })));
  });

  it("refuses a wrong type or oversize file before any request", async () => {
    wrap(true);
    await screen.findByText("Purchase invoice");
    fireEvent.change(screen.getByTestId("asset-doc-input"), { target: { files: [file("x.exe", "application/octet-stream")] } });
    fireEvent.change(screen.getByTestId("asset-doc-input"), { target: { files: [file("big.pdf", "application/pdf", 11 * 1024 * 1024)] } });
    expect(svc.uploadAssetDocument).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  it("removes a document", async () => {
    wrap(true);
    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => expect(svc.deleteAssetDocument).toHaveBeenCalledWith("a1", "d1"));
  });

  it("says when there are none, and when loading failed", async () => {
    svc.getAssetDocuments.mockResolvedValueOnce([]);
    const { unmount } = wrap(false);
    expect(await screen.findByText(/no documents attached yet/i)).toBeInTheDocument();
    unmount();
    svc.getAssetDocuments.mockRejectedValue(new Error("x"));
    wrap(false);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load/i);
  });
});
