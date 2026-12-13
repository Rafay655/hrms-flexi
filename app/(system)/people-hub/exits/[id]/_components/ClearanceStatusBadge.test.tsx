import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ClearanceStatusBadge } from "./ClearanceStatusBadge";
import type { AssetClearanceResult } from "@/types/people-hub-exit.types";

describe("ClearanceStatusBadge", () => {
  it("renders 'clear' distinctly with a zero count", () => {
    const result: AssetClearanceResult = { status: "clear", outstanding_count: 0, outstanding_assets: [] };
    render(<ClearanceStatusBadge result={result} />);

    expect(screen.getByText(/clear/i)).toBeInTheDocument();
    expect(screen.queryByText(/could not verify/i)).not.toBeInTheDocument();
  });

  it("renders 'blocked' with the real outstanding count", () => {
    const result: AssetClearanceResult = {
      status: "blocked",
      outstanding_count: 2,
      outstanding_assets: [
        { assignment_uuid: "a1", asset_tag: "IT-001", asset_name: "Laptop", assigned_date: "2026-01-01" },
      ],
    };
    render(<ClearanceStatusBadge result={result} />);

    expect(screen.getByText(/2/)).toBeInTheDocument();
    expect(screen.getByText(/blocked|outstanding/i)).toBeInTheDocument();
  });

  it("renders 'unavailable' distinctly, never as zero assets or clear", () => {
    const result: AssetClearanceResult = { status: "unavailable", outstanding_count: null, outstanding_assets: [] };
    render(<ClearanceStatusBadge result={result} />);

    expect(screen.getByText(/could not verify|unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText(/^0$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^clear$/i)).not.toBeInTheDocument();
  });

  it("never renders the literal string '0' for a null outstanding_count", () => {
    const result: AssetClearanceResult = { status: "unavailable", outstanding_count: null, outstanding_assets: [] };
    const { container } = render(<ClearanceStatusBadge result={result} />);

    expect(container.textContent).not.toMatch(/\b0 assets?\b/i);
  });

  it("counts software seats with assets and says so", () => {
    const result: AssetClearanceResult = {
      status: "blocked",
      outstanding_count: 2,
      outstanding_assets: [{ assignment_uuid: "a1", asset_tag: "IT-001", asset_name: "Laptop", assigned_date: "2026-01-01" }],
      outstanding_software_seats: [{ assignment_uuid: "s1", license_name: "Microsoft 365", assigned_date: "2026-01-01" }],
    };
    render(<ClearanceStatusBadge result={result} />);

    expect(screen.getByText(/2 items outstanding \(assets and software seats\)/i)).toBeInTheDocument();
  });

  it("keeps the original asset wording when no seats are held", () => {
    const result: AssetClearanceResult = { status: "blocked", outstanding_count: 1, outstanding_assets: [], outstanding_software_seats: [] };
    render(<ClearanceStatusBadge result={result} />);

    expect(screen.getByText(/1 asset outstanding/i)).toBeInTheDocument();
  });
});
