"use client";

import { showApiError } from "@/lib/error-toast";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BellOff,
  Calendar,
  Check,
  CheckSquare2,
  Clock,
  DollarSign,
  Globe,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  Smartphone,
  Bell,
  Users,
} from "lucide-react";

import { preferencesService } from "@/services/preferences.service";
import {
  preferencesKeys,
  usePreferences,
  useUpdatePreference,
  useUpdateQuietHours,
} from "@/hooks/usePreferences";
import type {
  ChannelKey,
  ChannelPrefs,
  PreferencesApiResponse,
  NotificationPreferenceItem,
  PrefsGrouped,
} from "@/types/preferences";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { AppLoader } from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import { parseApiError } from "@/lib/api-error";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// ── Local UI types ─────────────────────────────────────────────────────────────

interface QuietHoursLocal {
  enabled: boolean;
  start: string;
  end: string;
  timezone: string;
}

// ── Design tokens ─────────────────────────────────────────────────────────────
// FIX: Replaced near-black #1E1B4B (indigo-950) with #4338CA (indigo-700)
// so buttons, active tabs, and focus rings read as indigo — not black.


type Accent = { chip: string; iconOn: string; ring: string; dot: string };

const ACCENTS: Record<string, Accent> = Object.fromEntries(['leave','payroll','hr','approvals','security','system'].map(key=>[key,{chip:'bg-primary/5 text-primary',iconOn:'bg-primary',ring:'ring-ring',dot:'bg-primary'}]));
const DEFAULT_ACCENT = ACCENTS.system;

// ── Constants ─────────────────────────────────────────────────────────────────

const MODULE_TABS: Array<{
  key: string;
  label: string;
  Icon: React.ElementType;
}> = [
  { key: "leave",     label: "Leave",     Icon: Calendar },
  { key: "payroll",   label: "Payroll",   Icon: DollarSign },
  { key: "hr",        label: "HR",        Icon: Users },
  { key: "approvals", label: "Approvals", Icon: CheckSquare2 },
  { key: "security",  label: "Security",  Icon: Shield },
  { key: "system",    label: "System",    Icon: Settings2 },
];

const MODULE_ALIASES: Record<string, string> = {
  auth: "security",
};

interface ChannelConfig {
  key: ChannelKey;
  label: string;
  shortLabel: string;
  Icon: React.ElementType;
  alwaysOn?: boolean;
  optIn?: boolean;
}

const CHANNELS: ChannelConfig[] = [
  { key: "in_app_enabled",    label: "In-App",   shortLabel: "App",   Icon: Bell,         alwaysOn: true },
  { key: "email_enabled",     label: "Email",    shortLabel: "Email", Icon: Mail },
  { key: "push_enabled",      label: "Push",     shortLabel: "Push",  Icon: Smartphone },
  { key: "sms_enabled",       label: "SMS",      shortLabel: "SMS",   Icon: Phone,        optIn: true },
  { key: "whatsapp_enabled",  label: "WhatsApp", shortLabel: "WA",    Icon: MessageSquare, optIn: true },
];

// FIX: Slightly wider channel columns (48 px) so the switch + optional
// "opt-in" label never clips; status column widened to 24 px so the
// check-spinner doesn't get cut off. Gap tightened to avoid stray space
// that pushed headers and data out of register.
const ROW_GRID =
  "grid grid-cols-[minmax(260px,1fr)_repeat(5,84px)_40px] items-center gap-2 sm:gap-3";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
];

const isSecurityModule = (m: string) => m === "security";
const isSecurityKey     = (k: string) => k.startsWith("auth.") || k.startsWith("security.");

const IN_APP_REASON_ID = "np-inapp-reason";

// ── Helpers ────────────────────────────────────────────────────────────────────

const extractQuietHours = (data: PreferencesApiResponse|undefined): QuietHoursLocal => ({enabled:data?.quiet_hours?.enabled??false,start:data?.quiet_hours?.start?.slice(0,5)??'22:00',end:data?.quiet_hours?.end?.slice(0,5)??'07:00',timezone:data?.quiet_hours?.timezone??'Asia/Karachi'});

const normalizeTemplates = (templates: PreferencesApiResponse["templates"]): NotificationPreferenceItem[] => {
  return templates.map((t) => {
    const name = t.template_key
      .split(/[._]/)
      .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");

    const preferences: ChannelPrefs = {
      in_app_enabled:    t.in_app_enabled ?? true,
      email_enabled:     t.email_enabled ?? false,
      push_enabled:      t.push_enabled ?? false,
      sms_enabled:       t.sms_enabled ?? false,
      whatsapp_enabled:  t.whatsapp_enabled ?? false,
      quiet_hours_start: null,
      quiet_hours_end: null,
      quiet_hours_timezone: null,
    };

    return { template_key: t.template_key, name, preferences };
  });
};

const groupByModule = (items: NotificationPreferenceItem[]): PrefsGrouped => {
  const grouped: PrefsGrouped = {};
  for (const item of items) {
    const rawModule = item.template_key.split(".")[0] || "other";
    const moduleKey = MODULE_ALIASES[rawModule] ?? rawModule;
    if (!grouped[moduleKey]) grouped[moduleKey] = [];
    grouped[moduleKey].push(item);
  }
  return grouped;
};

const slugify = (key: string) => key.replace(/[^a-zA-Z0-9-]/g, "-");

// ══════════════════════════════════════════════════════════════════════════════
// QuietHoursCard
// ══════════════════════════════════════════════════════════════════════════════

const QuietHoursCard: React.FC<{ initialState: QuietHoursLocal }> = ({ initialState }) => {
  const [local, setLocal] = useState<QuietHoursLocal>({
    enabled:  initialState.enabled ?? false,
    start:    initialState.start ?? "22:00",
    end:      initialState.end ?? "07:00",
    timezone: initialState.timezone ?? "Asia/Karachi",
  });
  const [dirty, setDirty] = useState(false);
  const prevRef = useRef(initialState);

  useEffect(() => {
    if (prevRef.current !== initialState) {
      setLocal({
        enabled:  initialState.enabled ?? false,
        start:    initialState.start ?? "22:00",
        end:      initialState.end ?? "07:00",
        timezone: initialState.timezone ?? "Asia/Karachi",
      });
      setDirty(false);
      prevRef.current = initialState;
    }
  }, [initialState]);

  const patch = useCallback(<K extends keyof QuietHoursLocal>(key: K, val: QuietHoursLocal[K]) => {
    setLocal((p) => ({ ...p, [key]: val }));
    setDirty(true);
  }, []);

  const { mutate: saveQuietHours, isPending } = useUpdateQuietHours();
  const timeRangeInvalid = local.enabled && local.start && local.end && local.start === local.end;

  const handleSave = () => {
    const payload = local.enabled
      ? { enabled: true, quiet_hours_start: local.start, quiet_hours_end: local.end, quiet_hours_timezone: local.timezone }
      : { enabled: false, quiet_hours_start: null, quiet_hours_end: null, quiet_hours_timezone: local.timezone };

    saveQuietHours(payload, {
      onSuccess: () => {
        setDirty(false);
        toast.success(local.enabled ? "Quiet hours saved." : "Quiet hours turned off.");
      },
      onError: (apiFailure) => showApiError(apiFailure, { fallbackMessage: "Couldn't save quiet hours. Please try again." }),
    });
  };

  return (
    <section
      aria-labelledby="qh-heading"
      className="overflow-hidden rounded-sm bg-background border border-border shadow-none"
    >
      <div className="flex items-start justify-between gap-4 p-6">
        <div className="flex items-center gap-3.5">
          
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-primary-foreground shadow-sm"
            style={{ background: `linear-gradient(135deg, var(--brand-800), var(--brand-700))` }}
          >
            <BellOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="qh-heading" className="text-[15px] font-semibold tracking-tight text-foreground">
              Do Not Disturb
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pause non‑critical notifications during specific hours.
            </p>
          </div>
        </div>
        <Switch
          id="dnd-toggle"
          checked={local.enabled}
          disabled={isPending}
          onCheckedChange={(v) => patch("enabled", v)}
          aria-label={local.enabled ? "Disable quiet hours" : "Enable quiet hours"}
          className="cursor-pointer"
        />
      </div>

      {local.enabled && (
        <div className="space-y-4 border-t border-border bg-muted/60 px-6 py-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            
            <div className="space-y-1.5">
              <label htmlFor="qh-start" className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Start time
              </label>
              <input
                id="qh-start"
                disabled={isPending}
                type="time"
                value={local.start ?? ""}
                onChange={(e) => patch("start", e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="qh-end" className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                End time
              </label>
              <input
                id="qh-end"
                disabled={isPending}
                type="time"
                value={local.end ?? ""}
                onChange={(e) => patch("end", e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="qh-tz" className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Globe className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Timezone
              </label>
              <SearchableSelect id="qh-tz" aria-label="Quiet hours timezone" icon={Globe} value={local.timezone} onChange={value=>patch('timezone',value)} options={Array.from(new Set([...COMMON_TIMEZONES,local.timezone])).map(value=>({value,label:value}))} allowAll={false} widthClass="w-full" className="rounded-none h-9" disabled={isPending}/>

            </div>
          </div>

          {timeRangeInvalid && (
            <p className="text-xs text-destructive">
              Start and end time are the same — quiet hours would cover the full day. That is fine if intentional.
            </p>
          )}


        </div>
      )}
      <div className="border-t border-border px-6 py-4">          <div className="flex justify-end pt-1">
            
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={!dirty || isPending}
              className="cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? (
                <AppLoader variant="inline" label="Saving…" className="text-inherit"/>
              ) : (
                <><Save className="mr-2 h-3.5 w-3.5" aria-hidden="true" />Save quiet hours</>
              )}
            </Button>
          </div></div>
    </section>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// LockedToggle  (FIX: completely reworked)
// ─────────────────────────────────────────────────────────────────────────────
// Old version stacked a <Lock> icon below the switch which added ~10 px of
// height and pushed the switch upward inside its grid cell — the single
// biggest source of vertical misalignment between locked / always-on /
// normal rows.
//
// New version renders *only* a disabled Switch wrapped in a Tooltip.
// The tooltip alone communicates the "locked" reason; the security row
// already prints a "Security — cannot be disabled" line below the
// notification name, and the in-app reason is available via SR-only text.
// ══════════════════════════════════════════════════════════════════════════════

const LockedToggle: React.FC<{
  checked: boolean;
  label: string;
  reasonId: string;
  tooltipText: string;
}> = ({ checked, label, reasonId, tooltipText }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Switch
        checked={checked}
        aria-label={`${label} — locked`}
        aria-describedby={reasonId}
        disabled
        className="cursor-not-allowed opacity-50"
      />
    </TooltipTrigger>
    <TooltipContent side="top" className="max-w-[200px] text-center text-xs">
      {tooltipText}
    </TooltipContent>
  </Tooltip>
);

// ══════════════════════════════════════════════════════════════════════════════
// NotificationRow  (FIX: alignment & colour)
// ══════════════════════════════════════════════════════════════════════════════

interface NotificationRowProps {
  item: NotificationPreferenceItem;
  moduleKey: string;
}

const NotificationRow: React.FC<NotificationRowProps> = ({ item, moduleKey }) => {
  const [localPrefs, setLocalPrefs] = useState<ChannelPrefs>(item.preferences);
  const [saved, setSaved] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevValueRef = useRef<Partial<Record<ChannelKey, boolean>>>({});

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reconcile the row with server preference updates.
    setLocalPrefs(item.preferences);
  }, [item.preferences]);

  const isSecure = isSecurityModule(moduleKey) || isSecurityKey(item.template_key);
  const { mutate: updatePref, isPending } = useUpdatePreference();
  const rowSecurityReasonId = `np-security-reason-${slugify(item.template_key)}`;

  const applyUpdate = useCallback(
    (channelKey: ChannelKey, value: boolean) => {
      updatePref(
        { templateKey: item.template_key, updates: { [channelKey]: value } },
        {
          onSuccess: () => {
            setSaved(true);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setSaved(false), 2000);
          },
          onError: () => {
            const prevValue = prevValueRef.current[channelKey];
            if (prevValue !== undefined) {
              setLocalPrefs((p) => ({ ...p, [channelKey]: prevValue }));
            }
            toast.error(`Couldn't update "${item.name}".`, {
              action: {
                label: "Retry",
                onClick: () => {
                  setLocalPrefs((p) => ({ ...p, [channelKey]: value }));
                  updatePref({templateKey:item.template_key,updates:{[channelKey]:value}}, {onSuccess:()=>setSaved(true),onError:()=>{setLocalPrefs(p=>({...p,[channelKey]:prevValueRef.current[channelKey]??!value}));toast.error(`Could not update ${item.name}.`);}});
                },
              },
            });
          },
        },
      );
    },
    [item.template_key, item.name, updatePref],
  );

  const handleToggle = useCallback(
    (channelKey: ChannelKey, value: boolean) => {
      if (isSecure) return;
      if (channelKey === "in_app_enabled") return;

      prevValueRef.current[channelKey] = localPrefs[channelKey];
      setLocalPrefs((p) => ({ ...p, [channelKey]: value }));
      applyUpdate(channelKey, value);
    },
    [isSecure, localPrefs, applyUpdate],
  );

  useEffect(()=>()=>{if(timerRef.current)clearTimeout(timerRef.current);},[]);
  return <li className={cn(ROW_GRID,'px-4 py-4 border-b border-border last:border-b-0',saved?'bg-primary/5':'hover:bg-muted/30')} aria-label={item.name}><div className="min-w-0"><p className="truncate text-sm font-medium" title={item.name}>{item.name}</p>{isSecure&&<p id={rowSecurityReasonId} className="mt-1 text-xs text-muted-foreground">Security notification · required</p>}</div>{CHANNELS.map(ch=>{const isOn=localPrefs[ch.key];const locked=isSecure||!!ch.alwaysOn;return <div key={ch.key} className="flex items-center justify-center">{locked?<LockedToggle checked={ch.alwaysOn?true:isOn} label={ch.label} reasonId={isSecure?rowSecurityReasonId:IN_APP_REASON_ID} tooltipText={isSecure?'Security notifications cannot be disabled.':'In-app notifications cannot be disabled.'}/>:<Switch checked={isOn} onCheckedChange={value=>handleToggle(ch.key,value)} disabled={isPending} aria-label={`${ch.label} for ${item.name}`}/>}</div>;})}<div className="flex justify-center" aria-live="polite">{isPending?<AppLoader variant="inline" label=""/>:saved?<Check className="size-4 text-primary" aria-label="Saved"/>:null}</div></li>;
};
function ModulePanel({moduleKey,items}:{moduleKey:string;items:NotificationPreferenceItem[]}){return <section className="overflow-hidden rounded-sm border border-border bg-background">{isSecurityModule(moduleKey)&&<p className="border-b border-border bg-accent/20 px-4 py-3 text-xs text-accent-foreground">Security notifications are mandatory and cannot be disabled.</p>}<div className="overflow-x-auto"><div className="min-w-[840px]"><div className={cn(ROW_GRID,'border-b border-border bg-muted/50 px-4 py-3 text-xs font-medium text-muted-foreground')}><span>Notification type</span>{CHANNELS.map(channel=><span key={channel.key} className="text-center">{channel.label}{channel.optIn&&<span className="block text-[11px] font-normal">Opt-in</span>}</span>)}<span className="sr-only">Save status</span></div><ul>{items.map(item=><NotificationRow key={item.template_key} item={item} moduleKey={moduleKey}/>)}</ul></div></div></section>;}

export default function NotificationPreferencesPage() {
  const qc = useQueryClient();
  const [resetOpen, setResetOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError,setResetError]=useState<string|null>(null);

  const { data: apiResponse, isLoading, isError } = usePreferences();
  const responseData = apiResponse;

  const grouped = useMemo<PrefsGrouped>(() => {
    if (!responseData || !responseData.templates) return {};
    const normalized = normalizeTemplates(responseData.templates);
    return groupByModule(normalized);
  }, [responseData]);

  const quietHoursInitial = useMemo<QuietHoursLocal>(() => extractQuietHours(responseData), [responseData]);

  const activeTabs = useMemo(
    () => MODULE_TABS.filter((tab) => (grouped[tab.key]?.length ?? 0) > 0),
    [grouped],
  );

  const allTemplateKeys = useMemo(
    () => Object.values(grouped).flat().map((item) => item.template_key),
    [grouped],
  );

  const handleResetAll = useCallback(async () => {
    setIsResetting(true);setResetError(null);
    try {
      const results = await Promise.allSettled(
        allTemplateKeys.map((key) => preferencesService.resetPreference(key)),
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed === 0) {
        toast.success("All preferences reset to company defaults.");setResetOpen(false);
      } else {
        setResetError(`${failed} preferences could not be reset. Successful resets were kept. Close and review before trying again.`);
      }
      await qc.invalidateQueries({ queryKey: preferencesKeys.list() });
    } catch (apiFailure) {
      setResetError(parseApiError(apiFailure).message);
    } finally {
      setIsResetting(false);
    }
  }, [allTemplateKeys, qc]);

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-center justify-center py-24 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive">
          <BellOff className="h-5 w-5 text-destructive" aria-hidden="true" />
        </div>
        <p className="mt-4 text-sm font-medium text-foreground">Failed to load your notification preferences.</p>
        
        <button
          type="button"
          onClick={() => qc.invalidateQueries({ queryKey: preferencesKeys.list() })}
          className="mt-3 cursor-pointer text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={100}>
      <span id={IN_APP_REASON_ID} className="sr-only">
        In-app notifications cannot be disabled — they power your notification bell.
      </span>

      <div className="w-full min-w-0 space-y-5 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
        <div>
          
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Notification Preferences</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Choose how and when you receive notifications.</p>
        </div>

        {isLoading ? (
          <AppLoader variant="page" label="Loading notification preferences…" />
        ) : (
          <>
            <QuietHoursCard initialState={quietHoursInitial} />

            {activeTabs.length === 0 ? (
              <div className="rounded-sm bg-background py-20 text-center border border-border">
                <Bell className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm text-muted-foreground">No notification templates are configured.</p>
              </div>
            ) : (
              <Tabs defaultValue={activeTabs[0]?.key ?? ""}>
                
                <TabsList className="mb-4 h-auto flex-wrap gap-1.5 rounded-none bg-transparent p-0">
                  {activeTabs.map((tab) => {
                    const accent = ACCENTS[tab.key] ?? DEFAULT_ACCENT;
                    return (
                      <TabsTrigger
                        key={tab.key}
                        value={tab.key}
                        className={cn(
                          // FIX: added `group` so children can style on
                          //     data-[state=active] via group-data variant.
                          // FIX: active bg changed from #1E1B4B → #4338CA.
                          "group flex cursor-pointer items-center gap-1.5 rounded-none border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground shadow-none transition-all",
                          "data-[state=active]:border-transparent data-[state=active]:bg-primary data-[state=active]:text-primary-foreground",
                        )}
                      >
                        
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded-full text-primary-foreground transition-colors",
                            accent.iconOn,
                            "group-data-[state=active]:bg-background/20",
                          )}
                        >
                          <tab.Icon className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                        {tab.label}
                        {isSecurityModule(tab.key) && <Lock className="h-2.5 w-2.5 opacity-50" aria-hidden="true" />}
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                {activeTabs.map((tab) => (
                  <TabsContent key={tab.key} value={tab.key}>
                    <ModulePanel moduleKey={tab.key} items={grouped[tab.key] ?? []} />
                  </TabsContent>
                ))}
              </Tabs>
            )}

            {allTemplateKeys.length > 0 && (
              <div className="flex items-center justify-end pt-1">
                <AlertDialog open={resetOpen} onOpenChange={value=>{if(!isResetting)setResetOpen(value);}}>
                  <AlertDialogTrigger asChild>
                    <button
                      type="button"
                      className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset all preferences to company defaults
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="font-sidebar rounded-sm data-[state=open]:animate-none data-[state=closed]:animate-none">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Reset all notification preferences?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will delete all your custom channel preferences for{" "}
                        <strong>{allTemplateKeys.length}</strong> notification
                        type{allTemplateKeys.length !== 1 ? "s" : ""}, restoring
                        your account to the company defaults. This action cannot
                        be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {resetError&&<p role="alert" className="text-sm text-destructive">{resetError}</p>}
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={isResetting}>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={(e) => {
                          e.preventDefault();
                          handleResetAll();
                        }}
                        disabled={isResetting}
                        className="bg-destructive text-primary-foreground hover:bg-destructive transition-colors"
                      >
                        {isResetting ? (
                          <AppLoader variant="inline" label="Resetting…" className="text-inherit"/>
                        ) : (
                          "Reset all preferences"
                        )}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </>
        )}
      </div>
    </TooltipProvider>
  );
}