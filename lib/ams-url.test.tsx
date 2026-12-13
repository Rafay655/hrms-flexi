import { describe, expect, it, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { urlNumber, urlText, useUrlSync } from "./ams-url";

beforeEach(() => window.history.replaceState(null, "", "/ams/licenses"));

describe("urlText / urlNumber", () => {
  it("read a value from the address, or fall back", () => {
    window.history.replaceState(null, "", "/x?q=figma&page=3&per=50&bad=-4");
    expect(urlText("q")).toBe("figma");
    expect(urlText("missing", "dflt")).toBe("dflt");
    expect(urlNumber("page", 1)).toBe(3);
    expect(urlNumber("bad", 1)).toBe(1);          // not a positive whole number
    expect(urlNumber("missing", 7)).toBe(7);
  });

  it("only accept a number the screen offers", () => {
    window.history.replaceState(null, "", "/x?per=37");
    expect(urlNumber("per", 15, [15, 25, 50])).toBe(15);
    window.history.replaceState(null, "", "/x?per=25");
    expect(urlNumber("per", 15, [15, 25, 50])).toBe(25);
  });
});

describe("useUrlSync", () => {
  it("writes only what differs from the default, so a plain list keeps a clean address", () => {
    renderHook(() => useUrlSync({ q: "", sort: "", page: 1, per: 15 }, { q: "", sort: "", page: 1, per: 15 }));
    expect(window.location.search).toBe("");
  });

  it("writes filters, sort and page, and drops them again when they go back to the default", () => {
    const { rerender } = renderHook(({ v }) => useUrlSync(v, { q: "", sort: "", page: 1 }), { initialProps: { v: { q: "fig", sort: "-seats", page: 2 } as Record<string, string | number> } });
    expect(new URLSearchParams(window.location.search).get("q")).toBe("fig");
    expect(new URLSearchParams(window.location.search).get("sort")).toBe("-seats");
    expect(new URLSearchParams(window.location.search).get("page")).toBe("2");
    rerender({ v: { q: "", sort: "", page: 1 } });
    expect(window.location.search).toBe("");
  });

  it("replaces the history entry instead of adding one, so Back still leaves the page", () => {
    const before = window.history.length;
    renderHook(() => useUrlSync({ q: "x" }, { q: "" }));
    expect(window.history.length).toBe(before);
  });
});
