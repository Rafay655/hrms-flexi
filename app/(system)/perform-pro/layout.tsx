"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { hasSkillWorkspaceAccess } from "@/lib/performpro-skill-access";
import { hasLearningWorkspaceAccess } from "@/lib/performpro-learning-access";
import { useAppSelector } from "@/store/hooks";

export default function PerformProLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const permissions = useAppSelector((state) => state.auth.permissions);
  const loaded = permissions.length > 0;
  const hasAccess = permissions.some((permission) => permission.startsWith("performpro."));

  if (loaded && !hasAccess) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <section className="max-w-lg rounded-3xl border border-brand-300 bg-white p-8 text-center shadow-sm">
          <ShieldAlert aria-hidden="true" className="mx-auto mb-4 h-10 w-10 text-brand-700" />
          <h1 className="text-xl font-semibold text-brand-900">PerformPro access required</h1>
          <p className="mt-2 text-sm leading-6 text-gray-600">
            Ask an administrator to grant the appropriate PerformPro permissions, then sign in again.
          </p>
        </section>
      </div>
    );
  }

  return (
    <>
      {hasSkillWorkspaceAccess(permissions) && (
        <nav aria-label="PerformPro skills" className="px-4 pt-3 sm:px-6">
          <Link
            href="/perform-pro/skills"
            aria-current={pathname === "/perform-pro/skills" ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-brand-900 underline-offset-4 hover:underline focus-visible:outline-2"
          >
            Skills evidence
          </Link>
        </nav>
      )}
      {hasLearningWorkspaceAccess(permissions) && (
        <nav aria-label="PerformPro learning" className="px-4 pt-3 sm:px-6">
          <Link href="/perform-pro/learning" aria-current={pathname === "/perform-pro/learning" ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-brand-900 underline-offset-4 hover:underline focus-visible:outline-2">
            Learning enrollment
          </Link>
        </nav>
      )}
      {children}
    </>
  );
}
