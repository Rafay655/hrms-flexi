"use client";

/** Shared pieces of the FlexiDesk settings screens (flexidesk.settings.manage). */

import React from "react";
import Link from "next/link";
import SearchableSelect from "@/components/ui/searchable-select";
import { ListFilter } from "lucide-react";
import { usePathname } from "next/navigation";

export const fieldInput = "h-9 w-full rounded-none border border-border bg-background px-3 text-sm text-foreground outline-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
export const primaryButton = "rounded-none bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const secondaryButton = "rounded-none border border-border px-3 py-1.5 text-sm text-foreground disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const TABS = [
  { href: "/flexi-desk/settings", label: "Overview" },
  { href: "/flexi-desk/settings/categories", label: "Categories" },
  { href: "/flexi-desk/settings/routing", label: "Routing rules" },
  { href: "/flexi-desk/settings/sla", label: "SLA" },
];

export function SettingsTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings" className="flex w-full gap-1 overflow-x-auto border-b border-border bg-background font-sidebar">
      {TABS.map((t) => {
        const active = t.label === "Overview" ? pathname === t.href : pathname?.startsWith(t.href);

        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={`inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap border-b-2 px-4 text-[length:var(--ui-control-size)] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none ${active ? "border-primary bg-gradient-to-b from-primary/[0.035] to-accent/15 text-primary" : "border-transparent text-muted-foreground hover:bg-muted/30 hover:text-primary"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} role="alert" className="mt-1 text-xs text-destructive">{message}</p> : null;
}

/** A labelled control with linked hint/error text and shared invalid styling. */
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  const id = React.useId();
  return <div className="min-w-0 space-y-1.5"><label htmlFor={id} className="block text-sm font-medium text-foreground">{label}</label><div>{React.Children.map(children, child => React.isValidElement<Record<string, unknown>>(child) ? React.cloneElement(child, { id, "aria-invalid": !!error, "aria-describedby": error || hint ? `${id}-help` : undefined }) : child)}</div>{error ? <p id={`${id}-help`} role="alert" className="text-xs text-destructive">{error}</p> : hint ? <p id={`${id}-help`} className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}</div>;
}

/** Keeps existing option values while using the product searchable select. */
export function SettingsSelect({value,onChange,children,disabled,id,"aria-invalid":invalid,"aria-describedby":described}: {value: string | number; onChange:(event:{target:{value:string}})=>void; children:React.ReactNode; disabled?:boolean; className?:string; id?:string; "aria-invalid"?:boolean; "aria-describedby"?:string}) {
 const options = React.Children.toArray(children).filter(React.isValidElement).map(child => {const option=child as React.ReactElement<{value:string | number; children:React.ReactNode}>;return {value:String(option.props.value),label:React.Children.toArray(option.props.children).join("")};});
 return <SearchableSelect id={id} aria-invalid={invalid} aria-describedby={described} value={String(value)} onChange={value=>onChange({target:{value}})} options={options} disabled={disabled} allowAll={false} icon={ListFilter} widthClass="w-full" className="h-9 rounded-none" contentClassName="rounded-none font-sidebar" />;
}

export function SettingsShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-primary">{title}</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{intro}</p>
      </header>
      <SettingsTabs />
      {children}
    </div>
  );
}
