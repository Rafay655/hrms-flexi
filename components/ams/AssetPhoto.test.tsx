import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AssetPhoto } from "./AssetPhoto";

const svc = vi.hoisted(() => ({ getAssetImageObjectUrl: vi.fn(), uploadAssetImage: vi.fn(), deleteAssetImage: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("sonner", () => ({ toast }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const file = (name: string, type: string, size = 1000) => { const f = new File(["x"], name, { type }); Object.defineProperty(f, "size", { value: size }); return f; };

describe("AssetPhoto", () => {
  beforeEach(() => { vi.clearAllMocks(); svc.getAssetImageObjectUrl.mockResolvedValue("blob:photo"); svc.uploadAssetImage.mockResolvedValue({ has_image: true }); });

  it("shows no controls to a user who cannot manage assets, and says when there is no photo", () => {
    wrap(<AssetPhoto uuid="a" hasImage={false} canManage={false} />);
    expect(screen.getByText("No photo")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("loads and shows an existing photo, with replace and remove for managers", async () => {
    wrap(<AssetPhoto uuid="a" hasImage canManage />);
    expect(await screen.findByAltText("Asset")).toHaveAttribute("src", "blob:photo");
    expect(screen.getByRole("button", { name: /replace photo/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /remove/i })).toBeInTheDocument();
  });

  it("uploads a valid image", async () => {
    wrap(<AssetPhoto uuid="a" hasImage={false} canManage />);
    fireEvent.change(screen.getByTestId("asset-photo-input"), { target: { files: [file("p.png", "image/png")] } });
    await waitFor(() => expect(svc.uploadAssetImage).toHaveBeenCalledTimes(1));
  });

  it("refuses a wrong type or an oversize file before any request", async () => {
    wrap(<AssetPhoto uuid="a" hasImage={false} canManage />);
    fireEvent.change(screen.getByTestId("asset-photo-input"), { target: { files: [file("x.svg", "image/svg+xml")] } });
    fireEvent.change(screen.getByTestId("asset-photo-input"), { target: { files: [file("big.jpg", "image/jpeg", 6 * 1024 * 1024)] } });
    expect(svc.uploadAssetImage).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  it("shows the server's reason when an upload is rejected", async () => {
    svc.uploadAssetImage.mockRejectedValue({ response: { data: { message: "The file is not a valid JPEG, PNG or WebP image." } } });
    wrap(<AssetPhoto uuid="a" hasImage={false} canManage />);
    fireEvent.change(screen.getByTestId("asset-photo-input"), { target: { files: [file("p.png", "image/png")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The file is not a valid JPEG, PNG or WebP image."));
  });
});
