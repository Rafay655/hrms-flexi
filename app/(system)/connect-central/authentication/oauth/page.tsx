"use client";

/**
 * app/(system)/connect-central/authentication/oauth/page.tsx
 * OAuth / SSO Configuration — full management page.
 *
 * Layout:
 *   Header (title + desc + Add Provider button)
 *   → Horizontal-scroll provider card strip
 *   → Tabs: Providers | LDAP Sync | Testing | Advanced Settings | Audit Logs
 *       Providers tab:
 *         [ConnectionHealthPanel] [ProviderDetailPanel (slide-in)]
 *       Testing tab: OAuthTestingPanel
 *       Others: ComingSoon placeholder
 *   → AddProviderModal (Dialog)
 *   → DisconnectConfirmDialog (AlertDialog)
 *
 * Data wired via:
 *   useQuery(getOAuthConfigs)           → provider list
 *   useMutation(testOAuthConnection)    → connection test
 *   useMutation(activateOAuthConfig)    → activate after test
 *   useMutation(syncLdap)              → LDAP sync now
 *   useMutation(createOAuthConfig)     → add new provider
 *   useMutation(updateOAuthConfig)     → save detail-panel edits
 *   useMutation(deleteOAuthConfig)     → disconnect / delete
 */

import { showApiError } from "@/lib/error-toast";
import React, { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, MotionConfig, useReducedMotion }                from "framer-motion";
import {
  Globe,
  Plus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Circle,
  RefreshCw,
  PlayCircle,
  Eye,
  EyeOff,
  Copy,
  Check,
  Server,
  Activity,
  Unplug,
} from "lucide-react";
import {parseApiError} from "@/lib/api-error";
import {useAppSelector} from "@/store/hooks";
import {AppLoader} from "@/components/ui/app-loader";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from "@/components/shared/listing-ui";
import SearchableSelect from "@/components/ui/searchable-select";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {SlidersHorizontal,ChevronDown} from "lucide-react";
import { Button }   from "@/components/ui/button";
import { Input }    from "@/components/ui/input";
import { Label }    from "@/components/ui/label";
import { Switch }   from "@/components/ui/switch";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TooltipProvider,
} from "@/components/ui/tooltip";
import { toast } from "react-hot-toast";
import type {
  OAuthConfig,
  OAuthProvider,
  LdapSyncStatus,
  CreateOAuthConfigPayload,
  UpdateOAuthConfigPayload,
} from "@/lib/api/connect-central/oauth";
import {
  syncLdap,
  syncStatusLdap,
  getOAuthConfigs,
  createOAuthConfig,
  updateOAuthConfig,
  deleteOAuthConfig,
  testOAuthConnection,
  activateOAuthConfig,
} from "@/lib/api/connect-central/oauth";

// ── Design tokens ──────────────────────────────────────────────────────────────

const CC_ACCENT = "var(--primary)";

// ── Extended types ─────────────────────────────────────────────────────────────

type ProviderStatus = "connected" | "sync_warning" | "needs_review" | "not_configured";

/** Provider fields consumed by the existing cards and panels. */
type OAuthConfigEx = OAuthConfig & {
  status:          ProviderStatus;
  lastSync?:       string;
  syncedUsers?:    number;
  syncUsers?:      boolean;
  syncGroups?:     boolean;
  jitProvisioning?: boolean;
};

// ── Provider metadata ──────────────────────────────────────────────────────────

type ProviderMeta = { letter: string; color: string; bg: string; fullName: string };

const PROVIDER_META: Record<string, ProviderMeta> = {
  google:    { letter: "G", color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", fullName: "Google Workspace"    },
  microsoft: { letter: "M", color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", fullName: "Azure Active Directory" },
  okta:      { letter: "O", color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", fullName: "Okta SSO"            },
  ldap:      { letter: "L", color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", fullName: "LDAP Directory"      },
  saml:      { letter: "S", color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", fullName: "SAML 2.0"            },
  custom:    { letter: "C", color: "var(--muted-foreground)", bg: "var(--muted)", fullName: "Custom OAuth 2.0"    },
};

// ── Status config ──────────────────────────────────────────────────────────────

const STATUS_CFG: Record<ProviderStatus, { label: string; bg: string; text: string; Icon: React.ElementType }> = {
  connected:      { label: "Active",      bg: "color-mix(in srgb, var(--primary) 7%, transparent)", text: "var(--primary)", Icon: CheckCircle2  },
  sync_warning:   { label: "Sync Warning",   bg: "color-mix(in srgb, var(--accent) 20%, transparent)", text: "var(--accent-foreground)", Icon: AlertTriangle  },
  needs_review:   { label: "Inactive",   bg: "color-mix(in srgb, var(--destructive) 6%, transparent)", text: "var(--destructive)", Icon: XCircle        },
  not_configured: { label: "Inactive", bg: "var(--muted)", text: "var(--muted-foreground)", Icon: Circle         },
};

// ── API → UI mappers ─────────────────────────────────────────────────────────

function deriveStatus(c:OAuthConfig):ProviderStatus{return c.is_active?"connected":"needs_review";}

/** Map a server OAuthConfig into the UI-extended shape the cards/panels consume.
 *  The API returns null for unset URLs; coerce to "" so the string-typed UI is safe.
 *  Sync counters/toggles are UI-only — defaulted here, hydrated by LdapSyncCard. */
function toEx(c: OAuthConfig): OAuthConfigEx {
  return {
    ...c,
    client_id:         c.client_id ?? "",
    authorization_url: c.authorization_url ?? "",
    token_url:         c.token_url ?? "",
    userinfo_url:      c.userinfo_url ?? "",
    redirect_uri:      c.redirect_uri ?? "",
    scopes:            c.scopes ?? [],
    status:            deriveStatus(c),
    syncedUsers:       c.last_synced_users ?? 0,
    lastSync:          c.last_sync_at ?? undefined,
    syncUsers:         false,
    syncGroups:        false,
    jitProvisioning:   false,
  };
}

/** Pick only backend-writable keys out of a detail-panel edit set, dropping the
 *  UI-only fields (status, lastSync, sync* toggles) before PUT. */
function toUpdatePayload(c: Partial<OAuthConfigEx>): UpdateOAuthConfigPayload {
  const out: UpdateOAuthConfigPayload = {};
  const keys = [
    "provider", "display_name", "client_id", "authorization_url", "token_url",
    "userinfo_url", "redirect_uri", "scopes", "allowed_email_domains",
    "ldap_host", "ldap_port", "ldap_bind_dn", "ldap_base_dn", "ldap_use_tls",
    "saml_idp_metadata_url", "is_active", "is_default",
  ] as const;
  for (const k of keys) {
    if ((k === "is_active" || k === "is_default") && c[k] !== false) continue;
    if (c[k] !== undefined) (out as Record<string, unknown>)[k] = c[k];
  }
  return out;
}

// ── Spark bar (inline, no Recharts) ───────────────────────────────────────────

function CopyRow({
  label,
  value,
  masked = false,
  mono = true,
}: {
  label:   string;
  value:   string;
  masked?: boolean;
  mono?:   boolean;
}) {
  const [shown,  setShown]  = useState(false);
  const [copied, setCopied] = useState(false);

  const display = masked && !shown
    ? "••••••••" + value.slice(-4)
    : value;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-1">
      <Label className="text-xs font-medium text-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <div
          className="flex-1 px-3 py-2 rounded-lg border border-border bg-muted/40 text-xs truncate"
          style={{ fontFamily: mono ? "monospace" : undefined }}
        >
          {display || <span className="text-muted-foreground italic">Not set</span>}
        </div>
        {masked && (
          <button
            onClick={() => setShown((v) => !v)}
            className="h-8 w-8 rounded-lg border border-border flex items-center justify-center hover:bg-muted text-muted-foreground transition-colors"
            title={shown ? "Hide" : "Reveal"}
          >
            {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          onClick={handleCopy}
          disabled={!value}
          className="h-8 w-8 rounded-lg border border-border flex items-center justify-center hover:bg-muted text-muted-foreground transition-colors disabled:opacity-40"
          title="Copy"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}

// ── ProviderIcon ───────────────────────────────────────────────────────────────

function ProviderIcon({ provider, size = "md" }: { provider: string; size?: "sm" | "md" | "lg" }) {
  const meta  = PROVIDER_META[provider] ?? PROVIDER_META.custom;
  const dims  = { sm: "h-8 w-8 text-sm", md: "h-10 w-10 text-base", lg: "h-12 w-12 text-lg" };

  return (
    <div
      className={`${dims[size]} rounded-md flex items-center justify-center font-bold shrink-0`}
      style={{ backgroundColor: meta.bg, color: meta.color }}
    >
      {meta.letter}
    </div>
  );
}

// ── StatusBadge ────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: ProviderStatus }) {
  const cfg = STATUS_CFG[status];
  const Icon = cfg.Icon;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{ backgroundColor: cfg.bg, color: cfg.text }}
    >
      <Icon className="h-2.5 w-2.5" />
      {cfg.label}
    </span>
  );
}

// ── OAuthProviderCard ──────────────────────────────────────────────────────────

function ConnectionHealthPanel({config}:{config:OAuthConfigEx}){
 const timezone=useAppSelector(state=>state.auth.company?.timezone)||"Asia/Karachi";
 function date(value:string|undefined){if(!value)return "Not recorded";try{return new Intl.DateTimeFormat("en-GB",{timeZone:timezone,dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return "Not recorded";}}
 return <section className="h-fit rounded-lg border border-primary/10 bg-gradient-to-br from-card to-primary/5 p-5 shadow-sm"><div className="mb-5 flex items-center gap-3"><ProviderIcon provider={config.provider}/><div><h3 className="text-sm font-semibold text-brand-900">Provider overview</h3><p className="mt-1 text-xs text-muted-foreground">Saved configuration, not live uptime.</p></div></div><dl className="divide-y divide-border/60">{[{label:"Provider",value:PROVIDER_META[config.provider]?.fullName??config.provider},{label:"Status",value:config.is_active?"Active":"Inactive"},{label:"Default provider",value:config.is_default?"Yes":"No"},...(config.provider==="ldap"?[{label:"Last recorded sync",value:date(config.lastSync)},{label:"Users synced",value:config.last_synced_users==null?"Not recorded":String(config.last_synced_users)}]:[])].map(item=><div key={item.label} className="space-y-1 py-3"><dt className="text-xs text-muted-foreground">{item.label}</dt><dd className="break-words text-[13px] font-medium text-brand-900">{item.value}</dd></div>)}</dl></section>;
}

// ── ProviderDetailPanel ────────────────────────────────────────────────────────

type ProviderDetailPanelProps = {
  config:      OAuthConfigEx;
  onDisconnect: (uuid: string) => void;
  onSyncNow:   (uuid: string) => void;
  onSave:      (uuid: string, changes: Partial<OAuthConfigEx>) => Promise<void>;
  isSyncing:   boolean;
  isSaving:    boolean;
};

function ProviderDetailPanel({
  config,
  onDisconnect,
  onSyncNow,
  onSave,
  isSyncing,
  isSaving,
}: ProviderDetailPanelProps) {
  // Local editable state — reset via key={config.uuid} on parent
  const [saveFailure,setSaveFailure]=useState<string|null>(null);
  const [dirty, setDirty] = useState<Partial<OAuthConfigEx>>({});
  const local = { ...config, ...dirty };
  const isDirty = Object.keys(dirty).length > 0;

  const patch = useCallback(
    <K extends keyof OAuthConfigEx>(k: K, v: OAuthConfigEx[K]) => {
      setSaveFailure(null);
      setDirty((d) => ({ ...d, [k]: v }));
    },
    [],
  );

  const meta = PROVIDER_META[config.provider] ?? PROVIDER_META.custom;
  const isLdap = config.provider === "ldap";

  return (
    <motion.div
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 16 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="bg-card rounded-lg border border-border shadow-sm flex flex-col"
    >
      {/* ── Panel header ──────────────────────────────────────────────────── */}
      <div
        className="flex items-center gap-3 p-5 border-b border-border rounded-t-2xl"
        style={{ backgroundColor: meta.bg }}
      >
        <ProviderIcon provider={config.provider} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-brand-900 truncate">{config.display_name}</p>
          <p className="text-xs text-muted-foreground capitalize">{meta.fullName}</p>
        </div>
        <StatusBadge status={config.status} />
      </div>

      {/* ── Scrollable body ────────────────────────────────────────────────── */}
      <fieldset disabled={isSaving} className="min-w-0 flex-1 overflow-y-auto border-0 p-5 space-y-5">

        {/* Display name */}
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            Display Name
          </Label>
          <Input aria-label="Display Name"
            value={local.display_name}
            onChange={(e) => patch("display_name", e.target.value)}
            className="h-9 text-sm"
          />
        </div>

        {/* OAuth2 fields */}
        {!isLdap && (
          <>
            {config.client_id && (
              <CopyRow
                label="Client ID"
                value={local.client_id ?? ""}
                masked
              />
            )}
            <CopyRow
              label="Redirect URI"
              value={local.redirect_uri}
            />

            {/* Scopes */}
            {local.scopes && local.scopes.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Scopes
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {local.scopes.map((s) => (
                    <span
                      key={s}
                      className="px-2.5 py-0.5 rounded-full text-xs font-medium"
                      style={{ backgroundColor: "color-mix(in srgb, var(--primary) 7%, transparent)", color: CC_ACCENT }}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* LDAP-specific fields */}
        {isLdap && (
          <div className="space-y-3">
            <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5" /> LDAP Configuration
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Host</Label>
                <Input aria-label="Ldap Host"
                  value={local.ldap_host ?? ""}
                  onChange={(e) => patch("ldap_host", e.target.value)}
                  className="h-8 text-xs font-mono"
                  placeholder="ldap.example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Port</Label>
                <Input aria-label="Ldap Port"
                  type="number"
                  value={local.ldap_port ?? 389}
                  onChange={(e) => patch("ldap_port", Number(e.target.value))}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Base DN</Label>
              <Input aria-label="Ldap Base Dn"
                value={local.ldap_base_dn ?? ""}
                onChange={(e) => patch("ldap_base_dn", e.target.value)}
                className="h-8 text-xs font-mono"
                placeholder="dc=example,dc=com"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Bind DN</Label>
              <Input aria-label="Ldap Bind Dn"
                value={local.ldap_bind_dn ?? ""}
                onChange={(e) => patch("ldap_bind_dn", e.target.value)}
                className="h-8 text-xs font-mono"
                placeholder="cn=svc-account,dc=example,dc=com"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <Switch
                checked={local.ldap_use_tls ?? false}
                onCheckedChange={(v) => patch("ldap_use_tls", v)}
                size="sm"
              />
              <Label className="text-sm text-foreground cursor-pointer">
                Use TLS / LDAPS
              </Label>
            </div>
          </div>
        )}

        <p className="text-xs text-muted-foreground">Group mapping and just-in-time provisioning are not supported by this screen.</p>

        {/* Active status */}
        <div className="flex items-start justify-between gap-3 pt-1 border-t border-border">
          <div>
            <p className="text-sm text-foreground font-medium">Provider Active</p>
            <p className="text-xs text-muted-foreground">
              To enable, test and activate the saved configuration from its action menu.
            </p>
          </div>
          <Switch
            checked={local.is_active}
            disabled={!config.is_active}
            onCheckedChange={(v) => patch("is_active", v)}
            size="sm"
          />
        </div>
      </fieldset>

      {saveFailure&&<p role="alert" className="mx-5 mb-3 rounded-sm border border-destructive/25 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">{saveFailure}</p>}
      {/* ── Footer actions ─────────────────────────────────────────────────── */}
      <div className="p-5 border-t border-border flex flex-wrap gap-2">
        {isLdap && (
          <Button
            size="sm"
            variant="outline"
            className="text-xs gap-1.5"
            onClick={() => onSyncNow(config.uuid)}
            disabled={isSyncing}
          >
            {isSyncing ? (
              <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/>
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {isSyncing ? "Syncing…" : "Sync Now"}
          </Button>
        )}

        <Button
          size="sm"
          variant="outline"
          className="text-xs gap-1.5 text-destructive border-destructive/25 hover:bg-destructive/5"
          onClick={() => onDisconnect(config.uuid)}
        >
          <Unplug className="h-3.5 w-3.5" />
          Disconnect
        </Button>

        <Button
          size="sm"
          className="ml-auto text-xs gap-1.5"
          style={{
            backgroundColor: isDirty ? CC_ACCENT : "var(--border)",
            color:           isDirty ? "var(--primary-foreground)" : "var(--muted-foreground)",
            cursor:          isDirty ? "pointer" : "not-allowed",
          }}
          disabled={!isDirty || isSaving}
          onClick={async()=>{setSaveFailure(null);try{await onSave(config.uuid,dirty);setDirty({});}catch(error){setSaveFailure(parseApiError(error).message);}}}
        >
          {isSaving ? <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/> : <Check className="h-3.5 w-3.5" />}
          Save Configuration
        </Button>
      </div>
    </motion.div>
  );
}

// ── AddProviderModal ───────────────────────────────────────────────────────────

const ALL_PROVIDERS: OAuthProvider[] = ["google", "microsoft", "okta", "ldap", "saml", "custom"];

type AddFormState = {
  provider:             OAuthProvider | "";
  display_name:         string;
  client_id:            string;
  client_secret:        string;
  redirect_uri:         string;
  scopes:               string;
  ldap_host:            string;
  ldap_port:            string;
  ldap_base_dn:         string;
  ldap_bind_dn:         string;
  ldap_bind_password:   string;
  ldap_use_tls:         boolean;
  saml_idp_metadata_url: string;
};

const EMPTY_FORM: AddFormState = {
  provider: "",
  display_name: "",
  client_id: "",
  client_secret: "",
  redirect_uri: "https://app.flexihrms.com/auth/oauth/callback",
  scopes: "openid email profile",
  ldap_host: "",
  ldap_port: "389",
  ldap_base_dn: "",
  ldap_bind_dn: "",
  ldap_bind_password: "",
  ldap_use_tls: false,
  saml_idp_metadata_url: "",
};

function AddProviderModal({
  open,
  onOpenChange,
  onAdd,
}: {
  open:         boolean;
  onOpenChange: (v: boolean) => void;
  onAdd:        (payload: CreateOAuthConfigPayload) => Promise<void>;
}) {
  const [form,       setForm]       = useState<AddFormState>(EMPTY_FORM);
  const [testing,    setTesting]    = useState(false);
  const [testPassed, setTestPassed] = useState(false);
  const [testError,  setTestError]  = useState<string | null>(null);
  const [showPwd,    setShowPwd]    = useState(false);
  const [saveFailure,setSaveFailure]=useState<string|null>(null);
  const [saving,     setSaving]     = useState(false);

  const resetAndClose = () => {
    if(saving)return;
    setSaveFailure(null);
    setForm(EMPTY_FORM);
    setTesting(false);
    setTestPassed(false);
    setTestError(null);
    setSaving(false);
    onOpenChange(false);
  };

  const patchForm = <K extends keyof AddFormState>(k: K, v: AddFormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setTestPassed(false); // reset test when form changes
    setTestError(null);
    setSaveFailure(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestError(null);
    // Client-side completeness pre-check only; the authoritative connection test
    // runs against the saved provider (POST /oauth/{uuid}/test) from its card.
    const isLdap = form.provider === "ldap";
    const isSaml = form.provider === "saml";
    const valid  = isLdap
      ? !!form.ldap_host && !!form.ldap_base_dn
      : isSaml
      ? !!form.saml_idp_metadata_url
      : !!form.client_id;
    if (valid) {
      setTestPassed(true);
    } else {
      setTestError("Complete the required fields before saving. Test the saved provider from its action menu.");
    }
    setTesting(false);
  };

  const handleSave = async () => {
    if (!form.provider||saving) return;
    setSaving(true);setSaveFailure(null);
    const provider = form.provider as OAuthProvider;
    const meta = PROVIDER_META[provider];

    // Build the create payload, omitting empty fields (the backend's `url` rule
    // rejects ""). Created inactive — test + activate happen on the provider card.
    const payload: CreateOAuthConfigPayload = {
      provider,
      display_name: form.display_name || meta.fullName,
      is_active:    false,
      is_default:   false,
    };
    if (form.client_id)             payload.client_id             = form.client_id;
    if (form.client_secret)         payload.client_secret         = form.client_secret;
    if (form.redirect_uri)          payload.redirect_uri          = form.redirect_uri;
    if (form.scopes)                payload.scopes                = form.scopes.split(/[\s,]+/).filter(Boolean);
    if (form.ldap_host)             payload.ldap_host             = form.ldap_host;
    if (form.ldap_port)             payload.ldap_port             = Number(form.ldap_port);
    if (form.ldap_base_dn)          payload.ldap_base_dn          = form.ldap_base_dn;
    if (form.ldap_bind_dn)          payload.ldap_bind_dn          = form.ldap_bind_dn;
    if (form.ldap_bind_password)    payload.ldap_bind_password    = form.ldap_bind_password;
    if (provider === "ldap")        payload.ldap_use_tls          = form.ldap_use_tls;
    if (form.saml_idp_metadata_url) payload.saml_idp_metadata_url = form.saml_idp_metadata_url;

    try{await onAdd(payload);setForm(EMPTY_FORM);setTestPassed(false);setTestError(null);onOpenChange(false);}catch(error){setSaveFailure(parseApiError(error).message);}finally{setSaving(false);}
  };

  const isLdap  = form.provider === "ldap";
  const isSaml  = form.provider === "saml";
  const isOAuth = !isLdap && !isSaml && !!form.provider;

  const canSave = !!form.provider && testPassed;
  const canTest = !!form.provider && (
    isLdap ? !!form.ldap_host : isSaml ? !!form.saml_idp_metadata_url : !!form.client_id
  );

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="w-full max-h-[90dvh] overflow-y-auto rounded-sm border-border bg-background p-5 font-sidebar sm:max-w-2xl sm:p-6 [&[data-state]]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" style={{ color: CC_ACCENT }} />
            Add OAuth Provider
          </DialogTitle>
          <DialogDescription>
            Connect an external identity provider for single sign-on.
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={saving} className="min-w-0 space-y-5 border-0 py-2">
          {/* ── Step 1: Provider type ───────────────────────────────────── */}
          <div>
            <Label className="text-xs font-medium text-foreground mb-3 block">
              Provider Type
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {ALL_PROVIDERS.map((p) => {
                const meta = PROVIDER_META[p];
                return (
                  <button
                    key={p}
                    onClick={() => patchForm("provider", p)}
                    className="p-3 rounded-md border-2 flex flex-col items-center gap-2 transition-colors hover:bg-primary/5 hover:border-primary/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    style={{
                      borderColor:     form.provider === p ? CC_ACCENT : "var(--border)",
                      backgroundColor: form.provider === p ? "var(--muted)" : "var(--primary-foreground)",
                    }}
                  >
                    <ProviderIcon provider={p} size="sm" />
                    <span
                      className="text-xs font-medium"
                      style={{ color: form.provider === p ? CC_ACCENT : "var(--foreground)" }}
                    >
                      {meta.fullName.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Step 2: Form fields (shown after provider selected) ──────── */}
          {form.provider && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* Display name */}
              <div className="space-y-1.5">
                <Label htmlFor="dn" className="text-sm">Display Name</Label>
                <Input aria-label="Display Name"
                  id="dn"
                  placeholder={PROVIDER_META[form.provider].fullName}
                  value={form.display_name}
                  onChange={(e) => patchForm("display_name", e.target.value)}
                />
              </div>

              {/* OAuth2 fields */}
              {isOAuth && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="cid" className="text-sm">Client ID <span className="text-destructive">*</span></Label>
                    <Input aria-label="Client Id"
                      id="cid"
                      value={form.client_id}
                      onChange={(e) => patchForm("client_id", e.target.value)}
                      placeholder="Your OAuth client ID"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="csec" className="text-sm">Client Secret</Label>
                    <div className="relative">
                      <Input aria-label="Client Secret"
                        id="csec"
                        type={showPwd ? "text" : "password"}
                        value={form.client_secret}
                        onChange={(e) => patchForm("client_secret", e.target.value)}
                        placeholder="Your OAuth client secret"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        onClick={() => setShowPwd((v) => !v)}
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ruri" className="text-sm">Redirect URI</Label>
                    <Input aria-label="Redirect Uri"
                      id="ruri"
                      value={form.redirect_uri}
                      onChange={(e) => patchForm("redirect_uri", e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="scopes" className="text-sm">Scopes</Label>
                    <Input aria-label="Scopes"
                      id="scopes"
                      value={form.scopes}
                      onChange={(e) => patchForm("scopes", e.target.value)}
                      placeholder="openid email profile"
                    />
                    <p className="text-xs text-muted-foreground">Space or comma separated</p>
                  </div>
                </>
              )}

              {/* LDAP fields */}
              {isLdap && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm">LDAP Host <span className="text-destructive">*</span></Label>
                      <Input aria-label="Ldap Host"
                        value={form.ldap_host}
                        onChange={(e) => patchForm("ldap_host", e.target.value)}
                        placeholder="ldap.example.com"
                        className="font-mono text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm">Port</Label>
                      <Input aria-label="Ldap Port"
                        type="number"
                        value={form.ldap_port}
                        onChange={(e) => patchForm("ldap_port", e.target.value)}
                        className="font-mono text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-sm">Base DN</Label>
                    <Input aria-label="Ldap Base Dn"
                      value={form.ldap_base_dn}
                      onChange={(e) => patchForm("ldap_base_dn", e.target.value)}
                      placeholder="dc=example,dc=com"
                      className="font-mono text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-sm">Bind DN</Label>
                    <Input aria-label="Ldap Bind Dn"
                      value={form.ldap_bind_dn}
                      onChange={(e) => patchForm("ldap_bind_dn", e.target.value)}
                      placeholder="cn=svc-account,dc=example,dc=com"
                      className="font-mono text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-sm">Bind Password</Label>
                    <div className="relative">
                      <Input aria-label="Ldap Bind Password"
                        type={showPwd ? "text" : "password"}
                        value={form.ldap_bind_password}
                        onChange={(e) => patchForm("ldap_bind_password", e.target.value)}
                        placeholder="Service account password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        onClick={() => setShowPwd((v) => !v)}
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Switch
                      checked={form.ldap_use_tls}
                      onCheckedChange={(v) => patchForm("ldap_use_tls", v)}
                      size="sm"
                    />
                    <Label className="text-sm">Use TLS / LDAPS</Label>
                  </div>
                </>
              )}

              {/* SAML fields */}
              {isSaml && (
                <div className="space-y-1.5">
                  <Label className="text-sm">IDP Metadata URL <span className="text-destructive">*</span></Label>
                  <Input aria-label="Saml Idp Metadata Url"
                    value={form.saml_idp_metadata_url}
                    onChange={(e) => patchForm("saml_idp_metadata_url", e.target.value)}
                    placeholder="https://idp.example.com/metadata.xml"
                  />
                </div>
              )}

              {/* Test result */}
              <AnimatePresence>
                {testPassed && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm"
                    style={{ backgroundColor: "color-mix(in srgb, var(--primary) 7%, transparent)", color: "var(--primary)" }}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Required fields complete. Save, then test the saved provider.
                  </motion.div>
                )}
                {testError && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md text-sm"
                    style={{ backgroundColor: "color-mix(in srgb, var(--destructive) 6%, transparent)", color: "var(--destructive)" }}
                  >
                    <XCircle className="h-4 w-4 shrink-0" />
                    {testError}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </fieldset>

        {saveFailure&&<p role="alert" className="rounded-sm border border-destructive/25 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">{saveFailure}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={saving} onClick={resetAndClose}>Cancel</Button>

          <Button
            variant="outline"
            className="gap-1.5"
            onClick={handleTest}
            disabled={!canTest || testing || saving}
          >
            {testing ? (
              <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/>
            ) : (
              <PlayCircle className="h-4 w-4" />
            )}
            {testing ? "Checking…" : "Check Required Fields"}
          </Button>

          <Button
            onClick={handleSave}
            disabled={!canSave || saving}
            className="gap-1.5"
            style={{ backgroundColor: canSave ? CC_ACCENT : undefined, color: canSave ? "var(--primary-foreground)" : undefined }}
          >
            {saving ? <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/> : <Plus className="h-4 w-4" />}
            {saving ? "Adding…" : "Add Provider"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── OAuthTestingPanel ──────────────────────────────────────────────────────────

type TestResult = {
  connection: "healthy" | "failed";
  latencyMs:  number;
  usersFound: null;
  tokenValid: null;
};

function OAuthTestingPanel({ providers }: { providers: OAuthConfigEx[] }) {
  const [selectedUuid, setSelectedUuid] = useState<string>(providers[0]?.uuid ?? "");
  const [running,      setRunning]      = useState(false);
  const [result,       setResult]       = useState<TestResult | null>(null);

  const runTest = async () => {
    if (!selectedUuid) return;
    setRunning(true);
    setResult(null);
    const started = performance.now();
    try {
      const reply = await testOAuthConnection(selectedUuid);
      setResult({ connection: reply.success ? "healthy" : "failed", latencyMs: Math.round(performance.now() - started), usersFound: null, tokenValid: null });
    } catch (error) {
      showApiError(error, {fallbackMessage:"Connection could not be tested."});
      setResult({connection:"failed",latencyMs:Math.round(performance.now()-started),usersFound:null,tokenValid:null});
    }
    setRunning(false);
  };

  return (
    <div className="w-full space-y-4">
      <div className="bg-card rounded-lg border border-border shadow-sm p-5 space-y-4">
        <p className="text-sm font-semibold text-brand-900">Connection Testing</p>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Select provider to test</Label>
          <Select value={selectedUuid} onValueChange={setSelectedUuid}>
            <SelectTrigger className="h-9">
              <SelectValue placeholder="Choose a provider…" />
            </SelectTrigger>
            <SelectContent>
              {providers.map((p) => (
                <SelectItem key={p.uuid} value={p.uuid}>
                  {p.display_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          onClick={runTest}
          disabled={!selectedUuid || running}
          className="gap-2 w-full"
          style={{ backgroundColor: CC_ACCENT, color: "var(--primary-foreground)" }}
        >
          {running ? (
            <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/>
          ) : (
            <Activity className="h-4 w-4" />
          )}
          {running ? "Running test…" : "Run Test"}
        </Button>

        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-2.5 pt-3 border-t border-border"
            >
              <p className="text-xs font-medium text-foreground">
                Test Results
              </p>

              {[
                {
                  label: "Connection",
                  ok:    result.connection === "healthy",
                  value: result.connection === "healthy" ? "Healthy" : "Failed",
                },
                {
                  label: "Request duration",
                  ok:    result.latencyMs > 0,
                  value: result.latencyMs > 0 ? `${result.latencyMs}ms` : "—",
                },
                {
                  label: "Users accessible",
                  ok:    false,
                  value: "Not checked",
                },
                {
                  label: "Token validity",
                  ok:    false,
                  value: "Not checked",
                },
              ].map(({ label, ok, value }) => (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="text-foreground">{label}</span>
                  <span
                    className="flex items-center gap-1 font-medium"
                    style={{ color: value === "Not checked" ? "var(--muted-foreground)" : ok ? "var(--primary)" : "var(--destructive)" }}
                  >
                    {ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    {value}
                  </span>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── ComingSoon placeholder ─────────────────────────────────────────────────────

// ── LdapSyncPanel ─────────────────────────────────────────────────────────────

const SYNC_STATUS_CFG: Record<
  LdapSyncStatus["status"],
  { label: string; color: string; bg: string; dot: string }
> = {
  idle:      { label: "Idle",       color: "var(--muted-foreground)", bg: "var(--muted)", dot: "var(--muted-foreground)" },
  running:   { label: "Syncing…",   color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", dot: "var(--primary)" },
  completed: { label: "Completed",  color: "var(--primary)", bg: "color-mix(in srgb, var(--primary) 7%, transparent)", dot: "var(--primary)" },
  failed:    { label: "Failed",     color: "var(--destructive)", bg: "color-mix(in srgb, var(--destructive) 6%, transparent)", dot: "var(--destructive)" },
};

function LdapSyncCard({ config }: { config: OAuthConfigEx }) {
  const queryClient = useQueryClient();

  // Poll sync status; refetch every 5 s while the job is running
  const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);
  const { data: syncStatus, isPending:statusLoading,isError: statusError, refetch: refetchStatus } = useQuery<LdapSyncStatus>({
    queryKey: ["ldap-sync-status", user,company,config.uuid],
    queryFn:  ({signal}) => syncStatusLdap(config.uuid,signal),
    gcTime:0,placeholderData:undefined,retry:false,
    refetchInterval: (query) =>
      query.state.data?.status === "running" ? 5_000 : false,
  });

  const syncMutation = useMutation({
    mutationFn: () => syncLdap(config.uuid),
    onSuccess:  () => {
      toast.success("LDAP sync queued successfully.");
      queryClient.invalidateQueries({ queryKey: ["ldap-sync-status", user,company,config.uuid] });
    },
    onError: (apiFailure) =>
      showApiError(apiFailure, { fallbackMessage: "Failed to queue LDAP sync — check LDAP connectivity." }),
  });

  if(statusLoading)return <AppLoader label="Loading directory sync status…"/>;
  if (statusError) return <div role="alert" className="rounded-lg border bg-card p-5 text-sm text-destructive">{config.display_name}: sync status could not be loaded. <button onClick={() => void refetchStatus()} className="underline">Retry</button></div>;
  const isRunning = syncStatus?.status === "running";
  const isBusy    = syncMutation.isPending || isRunning;
  const scfg      = syncStatus ? SYNC_STATUS_CFG[syncStatus.status] : SYNC_STATUS_CFG.idle;

  return (
    <div className="bg-card rounded-lg border border-border shadow-sm p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <ProviderIcon provider="ldap" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-brand-900 truncate">{config.display_name}</p>
          <p className="text-xs text-muted-foreground font-mono truncate">
            {config.ldap_host ?? (config.has_ldap_host ? "Directory host stored privately" : "No host configured")}
          </p>
        </div>
        {syncStatus && (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0"
            style={{ backgroundColor: scfg.bg, color: scfg.color }}
          >
            {isRunning ? (
              <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/>
            ) : (
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: scfg.dot }} />
            )}
            {scfg.label}
          </span>
        )}
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md border border-border bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">Last completed</p>
          <p className="text-sm font-semibold text-brand-900 mt-0.5">
            {syncStatus?.completed_at
              ? new Date(syncStatus.completed_at).toLocaleString("en-US", {
                  month: "short",
                  day:   "numeric",
                  hour:  "2-digit",
                  minute:"2-digit",
                })
              : config.lastSync ?? "Never"}
          </p>
        </div>
        <div className="rounded-md border border-border bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">Users synced</p>
          <p className="text-sm font-semibold text-brand-900 mt-0.5">
            {syncStatus?.synced_users ?? config.syncedUsers ?? 0}
          </p>
        </div>
      </div>

      {/* Error */}
      {syncStatus?.status === "failed" && syncStatus.error_message && (
        <div className="flex items-start gap-2 rounded-md bg-destructive/5 px-3 py-2.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>{syncStatus.error_message}</span>
        </div>
      )}

      {/* Running progress bar */}
      {isRunning && (
        <div>
          <div className="flex items-center justify-between text-xs text-primary mb-1.5">
            <span>Sync in progress</span>
            <span className="font-medium">polling every 5 s</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-primary/10 overflow-hidden">
            <div role="progressbar" aria-label="Directory sync running" aria-valuetext="Percentage not available" className="h-full w-full rounded-full bg-primary animate-pulse" />
          </div>
        </div>
      )}

      {/* Action */}
      <Button
        size="sm"
        variant="outline"
        className="w-full gap-2 text-xs mt-auto"
        onClick={() => syncMutation.mutate()}
        disabled={isBusy || !config.is_active}
      >
        {isBusy ? (
          <AppLoader variant="inline" label="Working…" className="text-inherit [&>span]:sr-only"/>
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        {isBusy ? "Syncing…" : "Sync Now"}
      </Button>
      {!config.is_active && (
        <p className="text-center text-xs text-muted-foreground -mt-3">
          Activate this provider before syncing
        </p>
      )}
    </div>
  );
}

function LdapSyncPanel({ providers }: { providers: OAuthConfigEx[] }) {
  const ldapProviders = providers.filter((p) => p.provider === "ldap");

  if (ldapProviders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="h-16 w-16 rounded-lg flex items-center justify-center mb-4 bg-primary/5">
          <Server className="h-8 w-8 text-primary" />
        </div>
        <p className="text-base font-semibold text-brand-900">No LDAP providers configured</p>
        <p className="text-sm text-muted-foreground mt-1">
          Add an LDAP provider from the Providers tab to manage directory sync.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-brand-900">LDAP Directory Sync</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Trigger a manual sync or monitor an in-progress job. Status refreshes every 5 seconds
          while a sync is running.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ldapProviders.map((cfg) => (
          <LdapSyncCard key={cfg.uuid} config={cfg} />
        ))}
      </div>
    </div>
  );
}

// ── Tab bar config ─────────────────────────────────────────────────────────────

type TabId = "providers" | "ldap-sync" | "testing";

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: "providers",   label: "Providers",         icon: Globe       },
  { id: "ldap-sync",   label: "LDAP Sync",          icon: RefreshCw   },
  { id: "testing",     label: "Testing",            icon: Activity    },
];

// ── Page ───────────────────────────────────────────────────────────────────────

export default function OAuthConfigPage(){const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);return <MotionConfig reducedMotion="user"><Providers key={`${user}-${company}`}/></MotionConfig>;}
function Providers(){
 const reduced=useReducedMotion();
 const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);const qc=useQueryClient();
 const query=useQuery({queryKey:["cc-oauth",user,company],queryFn:({signal})=>getOAuthConfigs(signal),enabled:Boolean(user&&company),retry:false,gcTime:0,placeholderData:undefined});
 const providers=(query.data??[]).map(toEx);const [activeTab,setActiveTab]=useState<TabId>("providers");const [search,setSearch]=useState("");const [kind,setKind]=useState("all");const [status,setStatus]=useState("all");const [page,setPage]=useState(1);const [size,setSize]=useState(20);
 const [selected,setSelected]=useState<string|null>(null);const [addOpen,setAddOpen]=useState(false);const [disconnect,setDisconnect]=useState<string|null>(null);const [disconnectError,setDisconnectError]=useState<string|null>(null);const [deleting,setDeleting]=useState(false);
 const [testState,setTestState]=useState<Record<string,{testing:boolean;passed:boolean}>>({});const [activating,setActivating]=useState<string|null>(null);const [syncing,setSyncing]=useState<string|null>(null);const [saving,setSaving]=useState<string|null>(null);
 const filtered=providers.filter(row=>(kind==="all"||row.provider===kind)&&(status==="all"||(status==="active"?row.is_active:!row.is_active))&&`${row.display_name} ${row.provider}`.toLowerCase().includes(search.trim().toLowerCase()));
 const pages=Math.max(1,Math.ceil(filtered.length/size));const currentPage=Math.min(page,pages);const visible=filtered.slice((currentPage-1)*size,currentPage*size);const selectedConfig=providers.find(row=>row.uuid===selected);const disconnectTarget=providers.find(row=>row.uuid===disconnect);
 async function refresh(){await Promise.all([qc.invalidateQueries({queryKey:["cc-oauth",user,company]}),qc.invalidateQueries({queryKey:["cc-auth-provider-summary",user,company]})]);}
 async function test(uuid:string){if(testState[uuid]?.testing)return;setTestState(previous=>({...previous,[uuid]:{testing:true,passed:false}}));try{const result=await testOAuthConnection(uuid);setTestState(previous=>({...previous,[uuid]:{testing:false,passed:result.success}}));if(result.success)toast.success(result.message||"Provider test passed.");else toast.error(result.message||"Provider test failed.");}catch(error){setTestState(previous=>({...previous,[uuid]:{testing:false,passed:false}}));showApiError(error,{fallbackMessage:"Provider could not be tested."});}}
 async function activate(uuid:string){if(!testState[uuid]?.passed||activating)return;setActivating(uuid);try{await activateOAuthConfig(uuid);await refresh();toast.success("Provider activated.");}catch(error){showApiError(error);}finally{setActivating(null);}}
 async function sync(uuid:string){if(syncing)return;setSyncing(uuid);try{await syncLdap(uuid);void qc.invalidateQueries({queryKey:["ldap-sync-status"]});toast.success("Directory sync queued.");}catch(error){showApiError(error);}finally{setSyncing(null);}}
 async function save(uuid:string,changes:Partial<OAuthConfigEx>){setSaving(uuid);try{await updateOAuthConfig(uuid,toUpdatePayload(changes));setTestState(previous=>({...previous,[uuid]:{testing:false,passed:false}}));await refresh();toast.success("Provider configuration saved.");}finally{setSaving(null);}}
 async function add(payload:CreateOAuthConfigPayload){await createOAuthConfig(payload);await refresh();setActiveTab("providers");toast.success("Provider added. Test it before activation.");}
 async function remove(){if(!disconnect||deleting)return;setDeleting(true);setDisconnectError(null);try{await deleteOAuthConfig(disconnect);await refresh();if(selected===disconnect)setSelected(null);setDisconnect(null);toast.success("Provider disconnected.");}catch(error){setDisconnectError(parseApiError(error).message);}finally{setDeleting(false);}}
 if(!user||!company)return <p className="p-6 font-sidebar text-sm">Select your company to manage sign-in providers.</p>;
 return <TooltipProvider><ListingPage title="OAuth / SSO configuration" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search provider name or type…"><section className="relative isolate overflow-hidden rounded-lg border border-primary/10 bg-gradient-to-br from-primary/5 via-card to-accent/10 px-5 py-5 sm:px-6"><div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 -z-10 size-52 rounded-full border border-primary/5 bg-primary/[0.025]"/><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/10 bg-card text-primary shadow-sm"><Globe className="size-5"/></div><div><p className="text-sm font-semibold text-brand-900">One place for company sign-in</p><p className="mt-1 max-w-xl text-[13px] leading-6 text-muted-foreground">Configure identity providers, test saved connections and manage your directory sync.</p></div></div><div className="flex shrink-0 flex-wrap gap-2"><span className="rounded-md border border-border bg-card/80 px-3 py-2 text-xs text-muted-foreground"><strong className="mr-1.5 font-semibold tabular-nums text-brand-900">{query.isPending||query.isError?"—":providers.length}</strong>Providers</span><span className="rounded-md border border-primary/15 bg-primary/5 px-3 py-2 text-xs text-primary"><strong className="mr-1.5 font-semibold tabular-nums">{query.isPending||query.isError?"—":providers.filter(provider=>provider.is_active).length}</strong>Active</span></div></div></section>
 <Tabs value={activeTab} onValueChange={value=>setActiveTab(value as TabId)}><TabsList className="flex h-auto w-full flex-wrap justify-start gap-2 rounded-none border-b border-border bg-transparent p-0 pb-3">{TABS.map(item=><TabsTrigger key={item.id} value={item.id} className="relative isolate flex-none rounded-md border border-transparent px-4 py-2.5 text-[13px] transition-colors duration-150 hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none after:hidden motion-reduce:transition-none">{activeTab===item.id&&<motion.span aria-hidden="true" layoutId="oauth-active-tab" initial={false} className="absolute inset-0 -z-10 rounded-md border border-primary/15 bg-primary/5" transition={{type:"tween",duration:reduced?0:.22,ease:[.22,1,.36,1]}}/>}<span className="relative">{item.label}</span></TabsTrigger>)}</TabsList>
 <TabsContent value="providers" className="mt-4 animate-in fade-in-0 slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"><div className="overflow-hidden border border-border bg-background shadow-sm"><div aria-hidden="true" className="h-0.5 bg-gradient-to-r from-primary/40 via-accent/60 to-transparent"/><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none p-4 font-sidebar"><p className="text-[13px] font-semibold">Filter providers</p><label className="block text-xs">Provider type<div className="mt-2"><SearchableSelect aria-label="Filter provider type" widthClass="w-full" allowAll={false} value={kind} onChange={value=>{setKind(value);setPage(1);}} options={[{value:"all",label:"All providers"},...Object.entries(PROVIDER_META).map(([value,meta])=>({value,label:meta.fullName}))]}/></div></label><label className="block text-xs">Status<div className="mt-2"><SearchableSelect aria-label="Filter provider status" widthClass="w-full" allowAll={false} value={status} onChange={value=>{setStatus(value);setPage(1);}} options={[{value:"all",label:"All statuses"},{value:"active",label:"Active"},{value:"inactive",label:"Inactive"}]}/></div></label><Button variant="outline" className={listingButton} onClick={()=>{setKind("all");setStatus("all");setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8 rounded-none" aria-label="Refresh providers" disabled={query.isFetching} onClick={()=>void refresh()}><RefreshCw className={`size-3.5 ${query.isFetching?"animate-spin":""}`}/></Button></>} actions={<Button className={`${listingButton} bg-primary text-primary-foreground hover:bg-primary/90`} onClick={()=>setAddOpen(true)}><Plus className="size-3.5"/>Add provider</Button>}/>
 {query.isError?<div role="alert" className="space-y-3 p-6 text-sm"><p>{parseApiError(query.error).message}</p><Button variant="outline" className={listingButton} onClick={()=>void query.refetch()}>Try again</Button></div>:<ListingTable rows={visible} rowKey={row=>row.uuid} loading={query.isPending?<AppLoader label="Loading sign-in providers…"/>:undefined} empty="No providers match your company, search and filters." columns={[
 {key:"sr",label:"Sr.",className:"w-14 text-muted-foreground",render:(_,index)=>(currentPage-1)*size+index+1},
 {key:"name",label:"Provider",render:row=><span className="block max-w-64 truncate font-medium text-brand-900" title={row.display_name}>{row.display_name}</span>},
 {key:"type",label:"Type",render:row=>PROVIDER_META[row.provider]?.fullName??row.provider},
 {key:"status",label:"Status",render:row=><StatusBadge status={row.status}/>},
 {key:"default",label:"Default",render:row=>row.is_default?"Yes":"No"},
 {key:"test",label:"Session test",render:row=>testState[row.uuid]?.testing?<AppLoader variant="inline" label="Testing…"/>:testState[row.uuid]?.passed?"Passed":"Not tested"},
 {key:"actions",label:"Actions",className:"w-20 text-right",render:row=><ListingActions label={row.display_name} actions={[{label:"Configure provider",onSelect:()=>setSelected(row.uuid)},{label:"Test connection",disabled:testState[row.uuid]?.testing||saving===row.uuid,onSelect:()=>void test(row.uuid)},...(!row.is_active?[{label:"Activate provider",disabled:!testState[row.uuid]?.passed||activating!==null,onSelect:()=>void activate(row.uuid)}]:[]),{label:"Disconnect provider",disabled:deleting,onSelect:()=>{setDisconnectError(null);setDisconnect(row.uuid);}}]}/>}
 ]}/>}<ListingPagination page={currentPage} pages={pages} total={filtered.length} count={visible.length} size={size} disabled={query.isPending||query.isError} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}}/></div><p className="mt-3 text-xs text-muted-foreground">Search and pagination apply to the providers returned for this company. Test a saved provider before activating it.</p></TabsContent>
 <TabsContent value="ldap-sync" className="mt-4 animate-in fade-in-0 slide-in-from-bottom-1 duration-150 motion-reduce:animate-none">{query.isPending?<AppLoader label="Loading directory providers…"/>:query.isError?<p role="alert">Providers could not be loaded. Refresh and try again.</p>:<LdapSyncPanel providers={providers}/>}</TabsContent><TabsContent value="testing" className="mt-4 animate-in fade-in-0 slide-in-from-bottom-1 duration-150 motion-reduce:animate-none">{query.isPending?<AppLoader label="Loading providers…"/>:query.isError?<p role="alert">Providers could not be loaded. Refresh and try again.</p>:<OAuthTestingPanel providers={providers}/>}</TabsContent>
 </Tabs>
 <Dialog open={Boolean(selectedConfig)} onOpenChange={open=>{if(!open&&!saving)setSelected(null);}}><DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-sm p-0 font-sidebar sm:max-w-5xl [&[data-state]]:animate-none"><DialogHeader className="border-b border-border bg-gradient-to-r from-primary/5 to-accent/10 px-6 py-5"><DialogTitle className="text-base font-semibold text-brand-900">Configure provider</DialogTitle><DialogDescription className="text-xs">Review the saved setup and save changes before testing again.</DialogDescription></DialogHeader>{selectedConfig&&<div className="grid min-h-0 gap-4 overflow-y-auto p-5 lg:grid-cols-[minmax(220px,1fr)_minmax(0,2fr)]"><ConnectionHealthPanel config={selectedConfig}/><ProviderDetailPanel key={selectedConfig.uuid} config={selectedConfig} onDisconnect={uuid=>{setDisconnectError(null);setDisconnect(uuid);}} onSyncNow={uuid=>void sync(uuid)} onSave={save} isSyncing={syncing===selectedConfig.uuid} isSaving={saving===selectedConfig.uuid}/></div>}</DialogContent></Dialog>
 <AddProviderModal open={addOpen} onOpenChange={setAddOpen} onAdd={add}/>
 <AlertDialog open={Boolean(disconnect)} onOpenChange={open=>{if(!open&&!deleting){setDisconnect(null);setDisconnectError(null);}}}><AlertDialogContent className="rounded-sm border-border bg-background p-5 font-sidebar [&[data-state]]:animate-none sm:p-6"><AlertDialogHeader><div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive"><Unplug className="size-5"/></div><AlertDialogTitle className="text-base font-semibold">Disconnect provider?</AlertDialogTitle><AlertDialogDescription className="text-[13px] leading-6">This removes <strong>{disconnectTarget?.display_name??"this provider"}</strong> from your company sign-in configuration. Users can no longer sign in through it.</AlertDialogDescription></AlertDialogHeader>{disconnectError&&<p role="alert" className="rounded-sm border border-destructive/25 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">{disconnectError}</p>}<AlertDialogFooter><AlertDialogCancel className={listingButton} disabled={deleting}>Cancel</AlertDialogCancel><AlertDialogAction disabled={deleting} className={`${listingButton} bg-destructive text-destructive-foreground hover:bg-destructive/90`} onClick={event=>{event.preventDefault();void remove();}}>{deleting?<AppLoader variant="inline" label="Disconnecting…" className="text-inherit"/>:"Disconnect"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </ListingPage></TooltipProvider>;
}
