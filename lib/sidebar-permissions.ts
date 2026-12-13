/**
 * Opt-in permission filtering for sidebar menus. A menu entry with a `permissions` list is shown only when the user holds at
 * least one of them (a super_admin always passes, as on the backend); an entry without one is shown to everybody, exactly as
 * before, so no module's menu changes until it opts in. The backend remains the real gate for every request.
 */
export type PermissionedItem<T> = { permissions?: string[]; subMenu?: T[] };

export function isVisible(item: { permissions?: string[] }, permissions: readonly string[] | undefined, roles: readonly string[] | undefined): boolean {
  if (!item.permissions || item.permissions.length === 0) return true;
  if ((roles ?? []).includes('super_admin')) return true;
  const have = permissions ?? [];
  return item.permissions.some((p) => have.includes(p));
}

export function filterMenu<T extends PermissionedItem<T> & { pathname?: string }>(items: readonly T[], permissions: readonly string[] | undefined, roles: readonly string[] | undefined): T[] {
  const out: T[] = [];
  for (const item of items) {
    if (!isVisible(item, permissions, roles)) continue;
    if (item.subMenu && item.subMenu.length > 0) {
      const sub = filterMenu(item.subMenu, permissions, roles);
      // A group whose children were all hidden has nothing to open, unless it is itself a link.
      if (sub.length === 0 && !item.pathname) continue;
      out.push({ ...item, subMenu: sub });
    } else {
      out.push(item);
    }
  }
  return out;
}

/** Filter, but never return an empty menu: a module the user has no listed permission for keeps its full menu (the pages explain themselves), rather than an empty sidebar. */
export function filterMenuOrAll<T extends PermissionedItem<T> & { pathname?: string }>(items: readonly T[], permissions: readonly string[] | undefined, roles: readonly string[] | undefined): T[] {
  const filtered = filterMenu(items, permissions, roles);
  return filtered.length > 0 ? filtered : [...items];
}
