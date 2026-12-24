import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Breadcrumb } from "@/components/shared/Breadcrumb";

vi.mock("next/navigation", () => ({
  usePathname: () => "/insight360/overview",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/components/CompanySwitcher", () => ({ default: () => null }));
vi.mock("@/components/AnnouncementBell", () => ({ default: () => null }));
vi.mock("@/lib/api", () => ({ api: {} }));
vi.mock("@/store/hooks", () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (selector: (state: unknown) => unknown) =>
    selector({ sidebar: { activeModuleId: 1 }, auth: { user: null, roles: [] } }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("names the home link and marks the current Insight 360 page", async () => {
  render(<Breadcrumb />);
  const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
  expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  expect(within(nav).getByText("Overview")).toHaveAttribute("aria-current", "page");
});
