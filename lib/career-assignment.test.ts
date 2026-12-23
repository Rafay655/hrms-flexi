import { describe, expect, it, vi } from "vitest";
import { sameAssignment, verifyAssignment } from "./career-assignment";

const uuid = "877f0a7c-001a-4000-a000-000000000001";
describe("career assignment verification", () => {
  it("resolves a selected UUID and stored numeric ID through the same lookup record", () => {
    expect(sameAssignment(uuid, { id: 42 }, [{ id: 42, uuid }])).toBe(true);
    expect(sameAssignment(42, { id: uuid }, [{ id: "42", uuid }])).toBe(true);
  });
  it("handles UUID casing and numeric JSON representations without changing payload IDs", () => {
    expect(sameAssignment(uuid.toUpperCase(), { uuid }, [])).toBe(true);
    expect(sameAssignment("42", { id: 42 }, [])).toBe(true);
  });
  it("resolves separate response shapes through an entity's stable code", () => {
    expect(sameAssignment(uuid, { id: 42, code: "HQ" }, [{ id: uuid, code: "HQ" }])).toBe(true);
  });
  it("rejects different and missing records even when display labels match", () => {
    expect(sameAssignment(uuid, { id: 99 }, [{ id: 42, uuid }])).toBe(false);
    expect(sameAssignment(uuid, null, [{ id: 42, uuid }])).toBe(false);
    expect(sameAssignment(uuid, { id: 99 }, [{ id: uuid, code: "HQ" }, { id: 99, code: "OTHER" }])).toBe(false);
  });
  it("fetches lookup detail when the list only exposes the selected UUID", async () => {
    const load = vi.fn().mockResolvedValue({ id: 42, uuid });
    expect(await verifyAssignment(uuid, { id: 42 }, [{ id: uuid }], load)).toBe(true);
    expect(load).toHaveBeenCalledWith(uuid);
  });
  it("never verifies unrelated detail responses or unresolved UUID and numeric IDs", async () => {
    expect(await verifyAssignment(uuid, { id: 42 }, [], async () => ({ id: 99, uuid: "other" }))).toBe(false);
    expect(await verifyAssignment(uuid, { id: 42 }, [{ id: uuid }], async id => ({ id }))).toBe(false);
  });
  it("retains permission and temporary lookup failures", async () => {
    await expect(verifyAssignment(uuid, { id: 42 }, [], async () => { throw { response: { status: 403 } }; })).rejects.toEqual({ response: { status: 403 } });
  });
});
