"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppDispatch } from "@/store/hooks";
import { setActiveModuleId } from "@/store/sidebarSlice";
import { moduleRoute } from "@/lib/module-navigation";
import { ModuleVisibilityBoundary } from "@/components/shared/ModuleVisibilityBoundary";
import { useModuleVisibility } from "@/hooks/use-module-visibility";
import { PermissionBoundary } from "@/components/shared/PermissionBoundary";
import DashboardHeader from "@/components/ui/DashboardHeader";
import { Sidebar } from "@/components/ui/Sidebar";
import { Breadcrumb } from "@/components/shared/Breadcrumb";
import { HrmsShiftProvider } from "./time-sync/shifts/context";
import RealtimeProvider from "@/components/RealtimeProvider";

function subscribeToViewport(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const isDesktopViewport = () => window.matchMedia("(min-width: 768px)").matches;
const serverViewport = () => true;

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const visibility=useModuleVisibility();
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDesktop = useSyncExternalStore(subscribeToViewport, isDesktopViewport, serverViewport);
  const sidebarOpen = isDesktop ? desktopOpen : mobileOpen;
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Escape belongs to whatever is on top: a dialog, menu or option list closes first (and returns focus to its own trigger).
        // Without this the same keypress also collapsed the sidebar and stole focus from the dialog.
        if (event.defaultPrevented || document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]')) return;
        if (isDesktop) setDesktopOpen(false);
        else setMobileOpen(false);
        document.getElementById("sidebar-toggle")?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen, isDesktop]);
  useEffect(() => {
    const route = moduleRoute(pathname);
    if (!route) return;
    dispatch(setActiveModuleId(route.id));
    if (route.redirect) router.replace(route.redirect);
  }, [pathname, dispatch, router]);

  return (
    <div className="flex min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-[#1E1B4B] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-white"
      >
        Skip to main content
      </a>
      {/* Keep navigation mounted so both opening and closing can animate. */}
      <div
        id="dashboard-sidebar"
        inert={!isDesktop && !mobileOpen}
        aria-hidden={!isDesktop && !mobileOpen}
        className={`fixed inset-y-0 left-0 z-40 w-64 transition-[width,transform] duration-300 ease-in-out motion-reduce:transition-none md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"} ${desktopOpen ? "md:w-64" : "md:w-20"}`}
        onClick={(event) => {
          if (!isDesktop && (event.target as HTMLElement).closest("a")) setMobileOpen(false);
        }}
      >
        {visibility.ready&&visibility.visible.length>0?<Sidebar collapsed={isDesktop && !desktopOpen} />:<div className="h-full border-r border-border bg-primary"/>}
      </div>

      <button
        type="button"
        aria-label="Close sidebar"
        tabIndex={-1}
        aria-hidden={!mobileOpen || isDesktop}
        className={`fixed inset-0 z-30 bg-black/50 transition-opacity duration-300 ease-in-out motion-reduce:transition-none md:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Main content */}
       <RealtimeProvider>

      <main data-table-theme="professional" className={`min-w-0 flex-1 overflow-x-hidden min-h-screen pt-16 transition-[margin-left] duration-300 ease-in-out motion-reduce:transition-none ${desktopOpen ? "md:ml-64" : "md:ml-20"}`}>
        <DashboardHeader
          sidebarOpen={sidebarOpen}
          onMenuClick={() => isDesktop ? setDesktopOpen((open) => !open) : setMobileOpen((open) => !open)}
          />
        <div id="main-content" tabIndex={-1} className="max-w-7xl mx-auto px-4 md:px-6 py-5 outline-none">
          <Breadcrumb />
          <ModuleVisibilityBoundary><PermissionBoundary><HrmsShiftProvider>{children}</HrmsShiftProvider></PermissionBoundary></ModuleVisibilityBoundary>
        </div>
      </main>
          </RealtimeProvider>
    </div>
  );
}
