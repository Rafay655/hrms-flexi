import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignaturePad } from "./SignaturePad";

// getTrimmedCanvas throws in the real Next bundle ("trim_canvas is not a function"); the pad must never call it.
const canvas = vi.hoisted(() => ({
  getTrimmedCanvas: vi.fn(() => { throw new TypeError("trim_canvas is not a function"); }),
  getCanvas: vi.fn(() => ({ toDataURL: () => "data:image/png;base64,SIG" })),
  isEmpty: vi.fn(() => false),
  clear: vi.fn(),
}));
vi.mock("react-signature-canvas", async () => {
  const React = await import("react");
  const Fake = React.forwardRef(function FakeCanvas(_p: unknown, ref: React.Ref<unknown>) { React.useImperativeHandle(ref, () => canvas); return <canvas />; });
  return { default: Fake };
});

describe("SignaturePad", () => {
  it("saves a data URL without using the broken trimmed-canvas path", async () => {
    const onSave = vi.fn();
    render(<SignaturePad onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: /confirm signature/i }));
    expect(onSave).toHaveBeenCalledWith("data:image/png;base64,SIG");
    expect(canvas.getTrimmedCanvas).not.toHaveBeenCalled();
  });

  it("tells the user to sign first on an empty pad instead of doing nothing silently", async () => {
    canvas.isEmpty.mockReturnValueOnce(true);
    const onSave = vi.fn();
    render(<SignaturePad onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: /confirm signature/i }));
    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent("Draw your signature in the box first.");
  });

  it("shows a save error under the box and a saving state while it is in flight", () => {
    const { rerender } = render(<SignaturePad onSave={vi.fn()} error="Only the assigned employee can sign this note." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Only the assigned employee can sign this note.");
    rerender(<SignaturePad onSave={vi.fn()} disabled />);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });
});
