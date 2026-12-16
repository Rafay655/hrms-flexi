import { afterEach, expect, it, vi } from "vitest";
import { activeModuleLink, moduleDestination, moduleRoute, savedModuleDestination, MODULE_STORAGE_KEY } from "./module-navigation";
import { getModuleIdForPath } from "./sidebarData";
import sidebar, { setActiveModuleId } from "@/store/sidebarSlice";

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
const letterForge = getModuleIdForPath("/letter-forge")!;
it("opens the existing Insight360 overview from its module tile", () => {
  expect(moduleDestination(10)).toEqual({ id: 10, path: "/insight360" });
  expect(moduleRoute("/insight360")?.id).toBe(10);
});
it("opens the existing learning workspace from the SkillForge tile", () => {
  expect(moduleDestination(27)).toEqual({ id: 27, path: "/perform-pro/learning" });
});
it("opens the recovered skills workspace from the PerformPro module tile", () => {
  expect(moduleDestination(4)).toEqual({ id: 4, path: "/perform-pro/skills" });
  expect(moduleRoute("/perform-pro/skills")?.id).toBe(4);
  expect(activeModuleLink("/perform-pro/skills", 4)).toBe("/perform-pro/skills");
});
it("keeps learning within PerformPro without changing the skills landing page", () => {
  expect(moduleDestination(4).path).toBe("/perform-pro/skills");
  expect(moduleRoute("/perform-pro/learning")?.id).toBe(4);
  expect(activeModuleLink("/perform-pro/learning", 4)).toBe("/perform-pro/learning");
});
it("restores the saved module and its dashboard for login", () => {
  localStorage.setItem(MODULE_STORAGE_KEY, String(letterForge));
  expect(savedModuleDestination()).toEqual({ id: letterForge, path: "/letter-forge" });
});
it.each([null, "bad", "10abc", "99999", "-1"])("falls back safely for invalid saved module %s", (value) => {
  expect(moduleDestination(value)).toEqual(moduleDestination(1));
});
it("uses dashboard when no Letter Forge link matches, and preserves detail links", () => {
  expect(moduleRoute("/letter-forge/unknown")?.redirect).toBe("/letter-forge");
  expect(moduleRoute("/letter-forge/templates/uuid/review")?.redirect).toBeUndefined();
  expect(activeModuleLink("/letter-forge/templates/uuid/review", letterForge)).toBe("/letter-forge/templates");
  expect(activeModuleLink("/letter-forge", letterForge)).toBe("/letter-forge");
  expect(moduleRoute("/auth/login")).toBeNull();
});
it("persists module changes without collapsing menus on same-module URL changes", () => {
  const state = sidebar({ activeModuleId: 1, openDropdowns: ["test"] }, setActiveModuleId(letterForge));
  expect(state).toEqual({ activeModuleId: letterForge, openDropdowns: [] });
  expect(localStorage.getItem(MODULE_STORAGE_KEY)).toBe(String(letterForge));
  expect(sidebar({ ...state, openDropdowns: ["open"] }, setActiveModuleId(letterForge)).openDropdowns).toEqual(["open"]);
});
it("continues navigation when local storage is unavailable", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  expect(savedModuleDestination()).toEqual(moduleDestination(1));
  expect(sidebar({ activeModuleId: 1, openDropdowns: [] }, setActiveModuleId(letterForge)).activeModuleId).toBe(letterForge);
});

it("opens Audit Trail on its dashboard while preserving the combined feed", () => {
  expect(moduleDestination(22)).toEqual({ id: 22, path: "/audit-trail/dashboard" });
  expect(moduleRoute("/audit-trail/dashboard")?.id).toBe(22);
  expect(activeModuleLink("/audit-trail/dashboard", 22)).toBe("/audit-trail/dashboard");
  expect(activeModuleLink("/audit-trail/combined-feed", 22)).toBe("/audit-trail/combined-feed");
  expect(activeModuleLink("/audit-trail/security", 22)).toBe("/audit-trail/security");
});

it("opens Notify Pro on its dashboard and keeps Inbox as a separate screen", () => {
  expect(moduleDestination(23)).toEqual({ id: 23, path: "/notify-pro" });
  expect(activeModuleLink("/notify-pro", 23)).toBe("/notify-pro");
  expect(activeModuleLink("/notify-pro/inbox", 23)).toBe("/notify-pro/inbox");
  expect(moduleRoute("/notify-pro/inbox")?.id).toBe(23);
});

it("opens My ESS and keeps employee section links in its workspace",()=>{expect(moduleDestination(40)).toEqual({id:40,path:"/my-ess"});expect(moduleRoute("/my-ess/documents")?.id).toBe(40);expect(activeModuleLink("/my-ess/documents",40)).toBe("/my-ess/documents");});

it("opens DMS on its explicit dashboard route",()=>{expect(moduleDestination(24)).toEqual({id:24,path:"/document-ms/dashboard"});expect(moduleRoute("/document-ms/documents")?.id).toBe(24);});

it("opens the FlexiDesk dashboard while retaining the existing admin overview",()=>{expect(moduleDestination(35)).toEqual({id:35,path:"/flexi-desk"});expect(moduleRoute("/flexi-desk/admin")?.id).toBe(35);expect(moduleRoute("/flexi-desk/tickets")?.id).toBe(35);});
