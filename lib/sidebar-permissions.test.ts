import { describe, expect, it } from "vitest";
import { filterMenu, filterMenuOrAll, isVisible } from "./sidebar-permissions";
import { modules } from "./sidebarData";

type Item = { title: string; pathname?: string; permissions?: string[]; subMenu?: Item[] };

describe("isVisible", () => {
  it("shows an entry that did not opt in to everybody, exactly as before", () => {
    expect(isVisible({}, [], [])).toBe(true);
    expect(isVisible({ permissions: [] }, undefined, undefined)).toBe(true);
  });

  it("needs at least one of the listed permissions", () => {
    expect(isVisible({ permissions: ["a", "b"] }, ["b"], [])).toBe(true);
    expect(isVisible({ permissions: ["a", "b"] }, ["c"], [])).toBe(false);
    expect(isVisible({ permissions: ["a"] }, undefined, undefined)).toBe(false);
  });

  it("lets a super_admin through, as the backend does", () => {
    expect(isVisible({ permissions: ["a"] }, [], ["super_admin"])).toBe(true);
  });
});

describe("filterMenu", () => {
  const menu: Item[] = [
    { title: "Open to all", pathname: "/x" },
    { title: "Needs a", pathname: "/a", permissions: ["a"] },
    { title: "Group", subMenu: [{ title: "Child a", pathname: "/g/a", permissions: ["a"] }, { title: "Child b", pathname: "/g/b", permissions: ["b"] }] },
  ];

  it("keeps open entries and drops ones the user has no permission for", () => {
    expect(filterMenu(menu, ["b"], []).map((i) => i.title)).toEqual(["Open to all", "Group"]);
  });

  it("filters inside a group, and drops a group whose children are all hidden", () => {
    const out = filterMenu(menu, ["b"], []);
    expect(out[1].subMenu?.map((c) => c.title)).toEqual(["Child b"]);
    expect(filterMenu(menu, ["z"], []).map((i) => i.title)).toEqual(["Open to all"]);
  });

  it("does not mutate the data it was given", () => {
    const before = JSON.stringify(menu);
    filterMenu(menu, [], []);
    expect(JSON.stringify(menu)).toBe(before);
  });
});

describe("filterMenuOrAll", () => {
  it("never leaves a module with an empty menu", () => {
    const menu: Item[] = [{ title: "Only", pathname: "/o", permissions: ["a"] }];
    expect(filterMenuOrAll(menu, [], []).map((i) => i.title)).toEqual(["Only"]);
    expect(filterMenuOrAll(menu, ["a"], []).map((i) => i.title)).toEqual(["Only"]);
  });
});

describe("the real menus", () => {
  const all = modules as unknown as { name: string; Menu: Item[] }[];
  const amsModule = all.find((m) => m.Menu.some((i) => i.pathname?.startsWith("/ams/")));

  it("AMS is found and every one of its entries has a permission list", () => {
    expect(amsModule).toBeTruthy();
    const items = amsModule!.Menu.filter((i) => i.pathname?.startsWith("/ams/"));
    expect(items.length).toBe(13);
    items.forEach((i) => expect(i.permissions?.length, i.title).toBeGreaterThan(0));
  });

  it("preserves menus outside AMS and Insight360", () => {
    const others = all.filter((m) => m !== amsModule && m.name !== "Insight360");
    const withPerms = others.flatMap((m) => m.Menu.flatMap((i) => [i, ...(i.subMenu ?? [])])).filter((i) => i.permissions !== undefined);
    expect(withPerms.map((i) => i.title)).toEqual([]);
    others.forEach((m) => expect(filterMenu(m.Menu, [], []).length, m.name).toBe(m.Menu.length));
  });

  it("a view-only assignments user sees Assignments and Handover Notes, not Disposals, Bundles or Settings", () => {
    const titles = filterMenu(amsModule!.Menu, ["ams.assignment.view"], []).map((i) => i.title);
    expect(titles).toEqual(["Assignments", "Handover Notes"]);
  });

  it("an AMS admin and a super_admin see everything", () => {
    const every = ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.disposal.approve", "ams.license.manage", "ams.bundle.manage", "ams.settings.manage", "ams.maintenance.manage", "ams.category.manage"];
    expect(filterMenu(amsModule!.Menu, every, []).length).toBe(amsModule!.Menu.length);
    expect(filterMenu(amsModule!.Menu, [], ["super_admin"]).length).toBe(amsModule!.Menu.length);
  });

  it("someone with no AMS permission at all keeps the full menu rather than an empty sidebar", () => {
    expect(filterMenuOrAll(amsModule!.Menu, ["unrelated.permission"], []).length).toBe(amsModule!.Menu.length);
  });
});
