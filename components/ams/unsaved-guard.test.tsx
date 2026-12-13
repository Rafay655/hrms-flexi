import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UnsavedChangesGuard } from "./UnsavedChangesGuard";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }) }));

describe("UnsavedChangesGuard and the browser Back button", () => {
  let back: ReturnType<typeof vi.spyOn>;
  let go: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/ams/assets/new");
    back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    go = vi.spyOn(window.history, "go").mockImplementation(() => {});
  });
  afterEach(() => { back.mockRestore(); go.mockRestore(); });

  const pressBack = () => act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });

  it("adds nothing to the history while there is nothing to lose", () => {
    const before = window.history.length;
    render(<UnsavedChangesGuard dirty={false} />);
    expect(window.history.length).toBe(before);
  });

  it("keeps one extra entry while the form is dirty, and asks before Back goes anywhere", async () => {
    const before = window.history.length;
    render(<UnsavedChangesGuard dirty />);
    expect(window.history.length).toBe(before + 1);
    pressBack();
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Leave without saving?");
    expect(go).not.toHaveBeenCalled();
  });

  it("Keep editing puts the entry back, so pressing Back again asks again", async () => {
    render(<UnsavedChangesGuard dirty />);
    pressBack();
    const before = window.history.length;
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(window.history.length).toBe(before + 1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    pressBack();
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  });

  it("Leave without saving goes back one real page", async () => {
    render(<UnsavedChangesGuard dirty />);
    pressBack();
    await userEvent.click(await screen.findByRole("button", { name: "Leave without saving" }));
    expect(go).toHaveBeenCalledWith(-1);
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("Escape on the dialog means keep editing, not leave", async () => {
    render(<UnsavedChangesGuard dirty />);
    pressBack();
    await screen.findByRole("alertdialog");
    await userEvent.keyboard("{Escape}");
    expect(go).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("drops its extra entry when the form becomes clean again on the same page, so Back is not a dead press", () => {
    const { rerender } = render(<UnsavedChangesGuard dirty />);
    rerender(<UnsavedChangesGuard dirty={false} />);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("does not undo a navigation: after leaving the page it does not call back", () => {
    const { unmount } = render(<UnsavedChangesGuard dirty />);
    window.history.pushState(null, "", "/ams/assets/abc");   // the save moved us to another URL
    unmount();
    expect(back).not.toHaveBeenCalled();
  });
});
