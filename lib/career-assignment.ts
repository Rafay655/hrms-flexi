export type AssignmentRecord = {
  id?: string | number | null;
  uuid?: string | null;
  code?: string | null;
};

function identifiers(record: AssignmentRecord): string[] {
  return [record.id, record.uuid].flatMap(value => {
    if (value == null || String(value).trim() === "") return [];
    const key = String(value).trim();
    return [/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key) ? key.toLowerCase() : key];
  });
}

/** Resolve aliases only within the lookup for a single assignment kind and company. */
export function sameAssignment(
  selected: string | number,
  saved: AssignmentRecord | null | undefined,
  records: readonly AssignmentRecord[],
): boolean {
  if (!saved) return false;
  const selectedKeys = new Set(identifiers({ id: selected }));
  const savedKeys = new Set(identifiers(saved));
  if (!selectedKeys.size || !savedKeys.size) return false;
  const codes = new Set<string>();
  const connected = new Set<AssignmentRecord>();
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const row of records) {
      if (connected.has(row)) continue;
      const keys = identifiers(row);
      const code = row.code?.trim();
      if (!keys.some(key => selectedKeys.has(key)) && !(code && codes.has(code))) continue;
      connected.add(row);
      for (const key of keys) selectedKeys.add(key);
      if (code) codes.add(code);
      expanded = true;
    }
  }
  if ([...savedKeys].some(key => selectedKeys.has(key))) return true;
  // Codes are scoped to this entity lookup; display names never establish identity.
  if (saved.code?.trim() && codes.has(saved.code.trim())) return true;
  return records.some(row =>
    identifiers(row).some(key => savedKeys.has(key)) &&
    Boolean(row.code?.trim() && codes.has(row.code.trim())),
  );
}

export async function verifyAssignment(
  selected: string | number,
  saved: AssignmentRecord | null | undefined,
  records: readonly AssignmentRecord[],
  load: (identifier: string | number) => Promise<AssignmentRecord>,
): Promise<boolean> {
  if (sameAssignment(selected, saved, records)) return true;
  if (!saved || !identifiers(saved).length) return false;
  const resolved = [...records];
  for (const identifier of [selected, saved.uuid ?? saved.id]) {
    if (identifier == null) continue;
    try {
      const detail = await load(identifier);
      // An unrelated lookup response must never establish an identity bridge.
      if (!sameAssignment(identifier, detail, [])) continue;
      resolved.push(detail);
      if (sameAssignment(selected, saved, resolved)) return true;
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status !== 404 && status !== 422) throw error;
    }
  }
  return false;
}
