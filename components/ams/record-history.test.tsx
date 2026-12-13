import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RecordDates, RecordHistory } from "./RecordHistory";

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe("RecordHistory", () => {
  it("lists what happened, who did it and when, in the order given", async () => {
    const load = vi.fn().mockResolvedValue([
      { id: 3, label: "Returned by Sara", by: "Hira Admin", at: "2026-12-05T10:00:00Z" },
      { id: 1, label: "Asset registered", by: null, at: "2026-12-01T09:00:00Z" },
    ]);
    wrap(<RecordHistory queryKey={["h"]} load={load} />);
    const list = await screen.findByTestId("history-list");
    const items = list.querySelectorAll("li");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Returned by Sara");
    expect(items[0]).toHaveTextContent("Hira Admin");
    expect(items[1]).toHaveTextContent("Asset registered");
    expect(items[1]).not.toHaveTextContent(" · Hira");   // no author recorded: no dangling separator
  });

  it("says plainly when nothing has been recorded", async () => {
    wrap(<RecordHistory queryKey={["h2"]} load={vi.fn().mockResolvedValue([])} />);
    expect(await screen.findByTestId("history-empty")).toHaveTextContent("Nothing has been recorded");
  });

  it("explains a failure and can try again", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce([{ id: 1, label: "Asset registered", by: null, at: null }]);
    wrap(<RecordHistory queryKey={["h3"]} load={load} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the history");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Asset registered")).toBeInTheDocument();
  });
});

describe("RecordDates", () => {
  it("shows created and last updated, or nothing when neither is known", () => {
    const { rerender, container } = render(<RecordDates createdAt="2026-12-03T08:00:00Z" updatedAt="2026-12-05T08:00:00Z" />);
    expect(screen.getByTestId("record-dates")).toHaveTextContent(/Created .*Dec 2026.* · Last updated .*Dec 2026/);
    rerender(<RecordDates />);
    expect(container).toBeEmptyDOMElement();
  });
});
