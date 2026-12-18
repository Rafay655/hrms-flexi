"use client";

import React from "react";
import { SettingsTabs } from "@/components/flexi-desk/SettingsParts";
import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Layers3, Route, Timer, RefreshCw, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppLoader } from "@/components/ui/app-loader";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { flexiDeskService, flexiDeskKeys } from "@/services/flexi-desk.service";
import { parseApiError } from "@/lib/flexi-desk";
import { listingButton } from "@/components/shared/listing-ui";

const sections = [
  { key: "categories", title: "Categories", icon: Layers3, description: "Organize the topics employees can raise tickets about.", features: ["Categories and sub-categories", "Default priority and resolver", "Active and inactive topics"], action: "Manage categories", tone: "border-t-brand-600", iconTone: "bg-primary/10 text-primary" },
  { key: "routing", title: "Routing rules", icon: Route, description: "Send new tickets to the right person or department.", features: ["Category and keyword conditions", "Person or department assignment", "Ordered rule evaluation"], action: "Manage routing", tone: "border-t-brand-500", iconTone: "bg-brand-500/25 text-brand-900" },
  { key: "sla", title: "SLA targets", icon: Timer, description: "Define response times, resolution targets and escalation.", features: ["Category and priority targets", "Working hours and holidays", "Warnings and auto-escalation"], action: "Manage SLA targets", tone: "border-t-brand-400", iconTone: "bg-brand-400/25 text-brand-900" },
] as const;

export default function SettingsIndex() {
  const { scope } = useModuleScope();
  return <SettingsOverview key={scope} scope={scope} />;
}

function SettingsOverview({ scope }: { scope: string }) {
  const reduced = useReducedMotion();
  const queries = useQueries({ queries: [
    { queryKey: [...flexiDeskKeys.adminCategories(), scope], queryFn: flexiDeskService.listAdminCategories, retry: false, gcTime: 0 },
    { queryKey: [...flexiDeskKeys.adminRules(), scope], queryFn: flexiDeskService.listRoutingRules, retry: false, gcTime: 0 },
    { queryKey: [...flexiDeskKeys.adminSla(), scope], queryFn: flexiDeskService.listSlaConfigs, retry: false, gcTime: 0 },
  ] });
  const fetching = queries.some(query => query.isFetching);
  return <div className="space-y-5 py-2 font-sidebar">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight text-primary">FlexiDesk settings</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">Configure how tickets are categorized, assigned and resolved across your company.</p></div>
      <Button variant="outline" className={listingButton} disabled={fetching} onClick={() => queries.forEach(query => void query.refetch())}><RefreshCw className="size-3.5" />Refresh</Button>
    </header>

    <SettingsTabs />
    <section aria-labelledby="configuration-heading" className="border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-5 py-4"><div><h2 id="configuration-heading" className="text-base font-semibold text-primary">Ticket configuration</h2><p className="mt-1 text-xs text-muted-foreground">Choose a section to review or update its settings.</p></div><span className="border border-primary/15 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">Company settings</span></div>
      <div className="grid gap-4 p-4 lg:grid-cols-3">
        {sections.map((section, index) => {
          const query = queries[index];
          const data = query.data;
          const active = data?.filter(item => item.is_active).length;
          return <motion.article key={section.key} initial={reduced ? false : {opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.2,delay:index*.04}} className={`flex min-w-0 flex-col border border-border border-t-2 bg-background ${section.tone}`}>
            <div className="flex-1 space-y-5 p-5">
              <div className="flex items-start justify-between gap-3"><div className={`flex size-10 items-center justify-center rounded-sm ${section.iconTone}`}><section.icon className="size-5" /></div><span className="text-xs text-muted-foreground">0{index+1}</span></div>
              <div><h3 className="text-lg font-semibold text-primary">{section.title}</h3><p className="mt-2 min-h-12 text-sm leading-6 text-muted-foreground">{section.description}</p></div>
              <div className="min-h-20 border-y border-border py-3">{query.isPending ? <AppLoader label={`Loading ${section.title.toLowerCase()}…`} /> : query.isError ? <div role="alert" className="space-y-2 text-xs"><p className="text-destructive">{parseApiError(query.error)?.message ?? "Configuration could not be loaded."}</p><button type="button" onClick={() => void query.refetch()} className="font-medium text-primary underline underline-offset-4">Try again</button></div> : <div className="grid grid-cols-2 divide-x divide-border"><div><p className="text-2xl font-semibold tabular-nums text-primary">{data?.length.toLocaleString() ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Configured</p></div><div className="pl-4"><p className="text-2xl font-semibold tabular-nums text-primary">{active?.toLocaleString() ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Active</p></div></div>}</div>
              <ul className="space-y-3">{section.features.map(feature => <li key={feature} className="flex items-start gap-2 text-sm text-muted-foreground"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary/60" /><span>{feature}</span></li>)}</ul>
            </div>
            <Link href={`/flexi-desk/settings/${section.key}`} className="flex items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">{section.action}<ArrowRight className="size-4" /></Link>
          </motion.article>;
        })}
      </div>
    </section>

    <section aria-labelledby="setup-order" className="border border-border bg-muted/15 p-5">
      <h2 id="setup-order" className="text-sm font-semibold text-primary">Recommended setup order</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">{[
        ["Create ticket topics", "Start with categories and sub-categories employees recognize."],
        ["Set assignment rules", "Arrange routing rules in priority order. The first active matching rule applies."],
        ["Define service targets", "Set response and resolution times for each priority or category."],
      ].map(([title, note], index) => <div key={title} className="flex gap-3"><span className="flex size-7 shrink-0 items-center justify-center border border-primary/15 bg-primary/5 text-xs font-medium text-primary">{index+1}</span><div><h3 className="text-sm font-medium text-primary">{title}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{note}</p></div></div>)}</div>
    </section>
  </div>;
}
