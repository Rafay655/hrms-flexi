import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SortHeader } from "./SortHeader";
import { initialSort, nextSort, sortDirection } from "@/lib/ams-sort";

describe("sort state", () => {
  it("steps ascending, then descending, then back to the default", () => {
    expect(nextSort("", "name")).toBe("name");
    expect(nextSort("name", "name")).toBe("-name");
    expect(nextSort("-name", "name")).toBe("");
  });

  it("clicking a different column starts that column ascending", () => {
    expect(nextSort("-name", "tag")).toBe("tag");
  });

  it("reports the direction for a column", () => {
    expect(sortDirection("name", "name")).toBe("ascending");
    expect(sortDirection("-name", "name")).toBe("descending");
    expect(sortDirection("-name", "tag")).toBe("none");
  });

  it("reads ?sort= only for a column the screen offers", () => {
    window.history.replaceState(null, "", "/x?sort=-tag");
    expect(initialSort(["tag", "name"])).toBe("-tag");
    window.history.replaceState(null, "", "/x?sort=password");
    expect(initialSort(["tag", "name"])).toBe("");
    window.history.replaceState(null, "", "/x");
    expect(initialSort(["tag"])).toBe("");
  });
});

describe("SortHeader", () => {
  const wrap = (sort: string, onSort = vi.fn()) => render(<table><thead><tr><SortHeader label="Name" sortKey="name" sort={sort} onSort={onSort} /></tr></thead></table>);

  it("announces the direction and offers the next one on click", async () => {
    const onSort = vi.fn();
    wrap("name", onSort);
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute("aria-sort", "ascending");
    await userEvent.click(screen.getByRole("button", { name: "Sort by Name, currently ascending" }));
    expect(onSort).toHaveBeenCalledWith("-name");
  });

  it("has no direction when the column is not the sorted one", () => {
    wrap("-tag");
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute("aria-sort", "none");
  });

  it("works from the keyboard", async () => {
    const onSort = vi.fn();
    wrap("", onSort);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(onSort).toHaveBeenCalledWith("name");
  });
});
