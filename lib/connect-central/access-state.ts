type Permissions = Map<string, Set<string>>;
type ServerRole = { name: string; permissions: string[] };

// Rebase only the user's additions/removals; keep newly fetched server grants.
export function reconcilePermissionDraft(current: Permissions, baseline: Permissions, roles: ServerRole[]) {
  const next = new Map<string, Set<string>>();
  const original = new Map<string, Set<string>>();
  for (const role of roles) {
    const server = new Set(role.permissions);
    const previous = baseline.get(role.name);
    const draft = current.get(role.name);
    const merged = new Set(server);
    if (previous && draft) {
      for (const permission of draft) if (!previous.has(permission)) merged.add(permission);
      for (const permission of previous) if (!draft.has(permission)) merged.delete(permission);
    }
    original.set(role.name, server);
    next.set(role.name, merged);
  }
  return { current: next, baseline: original };
}

export async function savePermissionDrafts(drafts: ServerRole[], save: (draft: { role: string; permissions: string[] }) => Promise<{ permissions: string[] }>) {
  const outcomes = await Promise.allSettled(drafts.map(async (draft) => {
    const response = await save({ role: draft.name, permissions: draft.permissions });
    if (!Array.isArray(response.permissions) || !response.permissions.every((permission) => typeof permission === "string")) throw new Error("Saved permission details were not returned. Refresh to confirm the result.");
    return { role: draft.name, permissions: response.permissions };
  }));
  const saved: { role: string; permissions: string[] }[] = [];
  const failed: { role: string; error: unknown }[] = [];
  outcomes.forEach((outcome, index) => { if (outcome.status === "fulfilled") saved.push(outcome.value); else failed.push({ role: drafts[index].name, error: outcome.reason }); });
  return { saved, failed };
}
