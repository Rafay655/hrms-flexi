"use client";

import { parseApiError } from "@/lib/api-error";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  ShieldCheck,
  KeyRound,
  ShieldOff,
  Globe,
  RefreshCw,
  Copy,
  Download,
  AlertTriangle,
  Check,
  ChevronRight,
  CheckCircle2,
  Smartphone,
  Eye,
  EyeOff,
  ChevronLeft,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AppLoader } from "@/components/ui/app-loader";
import Image from "next/image";
import {useAppSelector} from "@/store/hooks";
import {getOAuthConfigs} from "@/lib/api/connect-central/oauth";
import { Input } from "@/components/ui/input";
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
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { toast } from "sonner";
import {
  type MfaProof,
  get2FAStatus,
  getRecoveryCodes,
  regenerateRecoveryCodes,
  disable2FA,
  setup2FA,
  confirm2FA,
} from "@/lib/api/connect-central/auth";
import type {
  RecoveryCodesPayload,
  TotpSetupPayload as OriginalTotpSetupPayload,
  Confirm2FAResponse,
} from "@/lib/api/connect-central/auth";
import { useDispatch } from "react-redux";
import { setAuth } from "@/store/authSlice";
import {resolveMfaAuth} from "@/lib/connect-central/mfa-session";

// ── Design tokens ──────────────────────────────────────────────────────────────

const CC_ACCENT = "var(--primary)";

// ── Extend the type locally to match the actual API response ────────────────
type TotpSetupPayload = OriginalTotpSetupPayload & {
  secret: string;
  qr_code_uri: string;
  totp_id: string;
};

// ── Setup steps ───────────────────────────────────────────────────────────────

const SETUP_STEPS = ["Scan QR", "Enter OTP"];
const AUTH_APPS = [
  {name:"Google Authenticator",platform:"iOS · Android"},
  {name:"Microsoft Authenticator",platform:"iOS · Android"},
  {name:"Authy",platform:"iOS · Android"},
  {name:"1Password",platform:"Built-in TOTP support"},
];

// ── Sub-components ────────────────────────────────────────────────────────────

/** Dark hero card shown when 2FA is active. */
function TwoFactorEnabledBanner({codesRemaining,method,confirmed}:{codesRemaining:number;method:string|null;confirmed:boolean}){
 return <div className="relative isolate overflow-hidden rounded-xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-800 p-5 text-brand-contrast shadow-sm sm:p-7"><div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 -z-10 size-72 rounded-full border border-brand-contrast/10 bg-accent/5"/><div aria-hidden="true" className="pointer-events-none absolute -right-3 -top-14 -z-10 size-52 rounded-full border border-brand-contrast/10"/><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-brand-contrast/15 bg-brand-contrast/10"><ShieldCheck className="size-5 text-accent"/></div><div><h2 className="text-base font-semibold">Two-factor authentication is enabled</h2><p className="mt-1 text-xs leading-5 text-brand-contrast/65">An additional verification step protects your account when signing in.</p></div></div><span className="rounded-sm border border-brand-contrast/20 bg-brand-contrast/10 px-2 py-1 text-xs">Enabled</span></div><dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">{[{label:"Authentication method",value:method?.toUpperCase()??"—"},{label:"Recovery codes",value:`${codesRemaining} remaining`},{label:"Enrollment",value:confirmed?"Confirmed":"Awaiting confirmation"}].map(item=><div key={item.label} className="rounded-lg border border-brand-contrast/10 bg-brand-contrast/5 px-4 py-3"><dt className="text-[11px] text-brand-contrast/55">{item.label}</dt><dd className="mt-1 text-[13px] font-medium">{item.value}</dd></div>)}</dl></div>;
}

  function OTPCountdown({ active }: { active: boolean }) {
    const [seconds, setSeconds] = useState(() => {
      const epoch = Math.floor(Date.now() / 1000);
      return 30 - (epoch % 30);
    });

    useEffect(() => {
      if (!active) return;
      const id = setInterval(() => {
        const epoch = Math.floor(Date.now() / 1000);
        setSeconds(30 - (epoch % 30));
      }, 1000);
      return () => clearInterval(id);
    }, [active]);

    const isUrgent = seconds <= 5;

    return (
      <p
        className="text-xs text-center transition-colors"
        style={{ color: isUrgent ? "var(--destructive)" : "var(--muted-foreground)" }}
      >
        {isUrgent ? "⚠ " : ""}Code refreshes in{" "}
        <span className="font-semibold tabular-nums">{seconds}</span>s
      </p>
    );
  }


/** 2FA Setup Wizard - integrated inline. Two steps: scan QR, verify OTP.
 *  On successful OTP confirm, auth is updated and the wizard closes immediately —
 *  no in-wizard recovery-code display. Plain codes are only ever visible again
 *  via the "Regenerate" action in RecoveryCodesSection. */
function TwoFactorSetupWizard({
  onComplete,
  onCancel,
}: {
  onComplete: () => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  const [step, setStep] = useState<1 | 2>(1);
  const [setupFailure,setSetupFailure]=useState<string|null>(null);
  const [setup, setSetup] = useState<TotpSetupPayload | null>(null);
  const [showManualKey, setShowManualKey] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const dispatch = useDispatch();
  const existingToken=useAppSelector(state=>state.auth.token);
  const submitInFlight = useRef(false);
  const initRef = useRef(false);

  // ── Helpers ───────────────────────────────────────────────────────────────

  function extractSecret(setupData: TotpSetupPayload | null): string {
    if (!setupData) return "";
    return setupData.secret ?? "";
  }

  function chunkSecret(secret: string): string {
    return secret.match(/.{1,4}/g)?.join(" ") ?? secret;
  }

  // ── Mutations ─────────────────────────────────────────────────────────────

  const { mutate: startSetup, isPending: settingUp } = useMutation({
    mutationFn: setup2FA,
    onSuccess: (data) => {
      setSetupFailure(null);
      setSetup(data as TotpSetupPayload);
    },
    onError: (apiFailure) => setSetupFailure(parseApiError(apiFailure).message),
  });

  const { mutate: confirmOtp, isPending: confirming } = useMutation({
    mutationFn: (code: string) => confirm2FA(code),
    onSuccess: (data: Confirm2FAResponse) => {
      try { dispatch(setAuth(resolveMfaAuth(data,existingToken))); }
      catch (error) { submitInFlight.current=false;setOtpError(error instanceof Error?error.message:"Verification did not return a valid session.");return; }

      qc.invalidateQueries({ queryKey: ["cc-2fa-status"] });
      qc.invalidateQueries({ queryKey: ["cc-recovery-codes"] });
      onComplete(); // auto-finish, no in-wizard recovery-code step
    },
    onError: () => {
      submitInFlight.current = false;
      setOtpError("Invalid code. Please wait for a new code and try again.");
      setOtp("");
      setShakeKey((k) => k + 1);
    },
  });

  // ── Initialise QR setup on mount ─────────────────────────────────────────

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    startSetup();
  }, [startSetup]);

  // ── OTP auto-submit ───────────────────────────────────────────────────────

  const handleOtpChange = useCallback(
    (val: string) => {
      setOtp(val);
      setOtpError(null);
      if (val.length === 6 && !submitInFlight.current && !confirming) {
        submitInFlight.current = true;
        confirmOtp(val);
      }
    },
    [confirming, confirmOtp],
  );

  // ── Navigation handlers ───────────────────────────────────────────────────

  const handleBack = () => {
    if (step === 1) { onCancel(); return; }
    if (step === 2) { setOtp(""); setOtpError(null); submitInFlight.current = false; setStep(1); return; }
  };

  const handleContinue = () => {
    if (step === 1) setStep(2);
  };

  // ── Derived values ────────────────────────────────────────────────────────

  const secret = extractSecret(setup);
  const formattedSecret = chunkSecret(secret);

  // ── OTPCountdown ──────────────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">{SETUP_STEPS.map((name,index)=><div key={name} className={`flex items-center gap-2 border px-3 py-2 text-[13px] ${step===index+1?"border-primary bg-primary/5 text-primary":"border-border text-muted-foreground"}`}><span className="flex size-5 items-center justify-center bg-muted text-xs">{index+1}</span>{name}</div>)}</div>

      <AnimatePresence mode="wait">
        {/* Step 1: Scan QR */}
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5"
          >
            <div className="bg-card rounded-lg border border-border shadow-sm p-5">
              <p className="text-base font-semibold text-brand-900 mb-1">
                Scan the QR Code
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Open your authenticator app, tap <strong>Add account</strong> or{" "}
                <strong>+</strong>, then scan the code below.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-card rounded-lg border border-border shadow-sm p-6 flex flex-col items-center gap-4">
                {!setup ? (
                  setupFailure?<div role="alert" className="space-y-3 text-center text-[13px]"><p className="text-destructive">{setupFailure}</p><Button variant="outline" size="sm" disabled={settingUp} onClick={()=>{setSetupFailure(null);startSetup();}}>Try again</Button></div>:<AppLoader label="Preparing your QR code…" className="min-h-44"/>
                ) : (
                  <div className="p-3 rounded-md border-2 border-border bg-brand-contrast">
                    <Image unoptimized width={168} height={168}
                      src={setup.qr_code_uri}
                      alt="QR Code for 2FA setup"
                      className="w-[168px] h-[168px]"
                    />
                  </div>
                )}

                <button
                  className="text-xs font-medium flex items-center gap-1"
                  style={{ color: CC_ACCENT }}
                  onClick={() => setShowManualKey((v) => !v)}
                >
                  {showManualKey ? (
                    <><EyeOff className="h-3.5 w-3.5" /> Hide manual key</>
                  ) : (
                    <><Eye className="h-3.5 w-3.5" /> Can&apos;t scan? Enter key manually</>
                  )}
                </button>
              </div>

              <div className="space-y-4">
                <AnimatePresence>
                  {showManualKey && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="bg-card rounded-lg border border-border shadow-sm p-4 overflow-hidden"
                    >
                      <p className="text-xs font-semibold text-foreground mb-2">
                        Manual entry key
                      </p>
                      {settingUp || !secret ? (
                        setupFailure?<p className="text-xs text-destructive">The manual key could not be loaded. Retry QR setup.</p>:<AppLoader variant="inline" label="Loading manual key…"/>
                      ) : (
                        <div className="flex items-center gap-2">
                          <code className="flex-1 px-3 py-2.5 rounded-lg bg-muted/40 border border-border font-mono text-xs tracking-widest text-foreground break-all">
                            {formattedSecret}
                          </code>
                          <button type="button" aria-label="Copy manual setup key"
                            onClick={async () => {
                              await navigator.clipboard.writeText(secret);
                              toast.success("Copied!");
                            }}
                            className="h-9 w-9 rounded-lg border border-border flex items-center justify-center transition-colors hover:bg-muted/40 shrink-0"
                          >
                            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground mt-2">
                        Type this key into your authenticator app if you cannot
                        scan the QR code.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="rounded-md border border-border bg-muted/40 p-4 space-y-2">
                  <p className="text-xs font-semibold text-foreground mb-3 flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5" style={{ color: CC_ACCENT }} />
                    Recommended authenticator apps
                  </p>
                  {AUTH_APPS.map((app) => (
                    <div
                      key={app.name}
                      className="flex items-center gap-2.5 p-2.5 rounded-lg bg-card border border-border text-xs"
                    >
                      <div
                        className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: "color-mix(in srgb, var(--primary) 8%, transparent)" }}
                      >
                        <Smartphone className="h-3.5 w-3.5" style={{ color: CC_ACCENT }} />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{app.name}</p>
                        <p className="text-muted-foreground text-[10px]">{app.platform}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Step 2: Verify OTP */}
        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="bg-card rounded-lg border border-border shadow-sm p-6 space-y-6">
              <div>
                <p className="text-base font-semibold text-brand-900">
                  Verify with your authenticator app
                </p>
                <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                  Enter the 6-digit code shown in your authenticator to confirm
                  the account link. The code auto-submits when all digits are filled.
                </p>
              </div>

              <div className="flex flex-col items-center gap-3">
                <motion.div
                  key={shakeKey}
                  animate={
                    shakeKey > 0
                      ? { x: [0, -10, 10, -7, 7, -4, 4, 0] }
                      : {}
                  }
                  transition={{ duration: 0.45 }}
                >
                  <InputOTP
                    maxLength={6}
                    value={otp}
                    onChange={handleOtpChange}
                    disabled={confirming}
                  >
                    <InputOTPGroup className="gap-1 sm:gap-2">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <InputOTPSlot
                          key={i}
                          index={i}
                          className="h-11 w-8 text-xl font-mono rounded-sm sm:h-12 sm:w-11 border-2 border-border data-[active=true]:border-primary data-[active=true]:ring-primary/20"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </motion.div>

                <OTPCountdown active={step === 2} />

                <AnimatePresence>
                  {confirming && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2 text-xs text-muted-foreground"
                    >
                      <AppLoader variant="inline" label="Verifying code…"/>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {otpError && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs"
                      style={{ backgroundColor: "color-mix(in srgb, var(--destructive) 6%, transparent)", color: "var(--destructive)" }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {otpError}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div
                className="rounded-md p-3 text-xs text-muted-foreground flex items-start gap-2"
                style={{ backgroundColor: "var(--muted)" }}
              >
                <Smartphone className="h-4 w-4 shrink-0 mt-0.5" style={{ color: CC_ACCENT }} />
                <span>
                  Open your authenticator app (Google Authenticator, Authy, etc.)
                  and enter the code shown for <strong>Flexi-HRMS</strong>.
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation bar */}
      <div className="flex items-center justify-between pt-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 text-sm"
          onClick={handleBack}
          disabled={confirming}
        >
          <ChevronLeft className="h-4 w-4" />
          {step === 1 ? "Cancel" : "Back"}
        </Button>

        {step === 1 && (
          <Button
            size="sm"
            className="gap-1.5 text-sm"
            style={{ backgroundColor: CC_ACCENT, color: "var(--primary-foreground)" }}
            onClick={handleContinue}
            disabled={!setup}
          >
            Continue
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}

        {step === 2 && (
          <p className="text-xs text-muted-foreground italic">
            Enter all 6 digits to verify
          </p>
        )}
      </div>
    </div>
  );
}

/** Single recovery code chip. */
function RecoveryCodeChip({ value, isPlain }: { value: string; isPlain: boolean }) {
  const display = isPlain ? value : value.replace(/[*]/g, "•");
  return (
    <code
      className="block px-3 py-2.5 rounded-lg text-[11px] text-center tracking-widest font-mono border transition-colors"
      style={{
        backgroundColor: isPlain ? "color-mix(in srgb, var(--primary) 5%, transparent)" : "var(--muted)",
        borderColor: isPlain ? "color-mix(in srgb, var(--primary) 20%, transparent)" : "var(--border)",
        color: isPlain ? "var(--primary)" : "var(--foreground)",
      }}
    >
      {display}
    </code>
  );
}

// ── Recovery Codes Section ─────────────────────────────────────────────────────

function MfaProofFields({proof,onChange,disabled}:{proof:MfaProof;onChange:(proof:MfaProof)=>void;disabled:boolean}){
 const recovery=proof.recovery_code!==undefined;
 return <div className="space-y-4"><label className="block text-[13px] font-medium text-foreground">Current password<Input className="mt-2 rounded-none" type="password" autoComplete="current-password" aria-label="Current password" placeholder="Enter your current password" value={proof.password} disabled={disabled} maxLength={1024} onChange={event=>onChange({...proof,password:event.target.value})}/></label><label className="block text-[13px] font-medium text-foreground">{recovery?"Recovery code":"Authenticator code"}<Input className="mt-2 rounded-none" aria-label={recovery?"Recovery code":"Authenticator code"} placeholder={recovery?"Enter a recovery code":"Enter the 6-digit code"} autoComplete="one-time-code" inputMode={recovery?"text":"numeric"} maxLength={recovery?128:6} value={(recovery?proof.recovery_code:proof.code)??""} disabled={disabled} onChange={event=>onChange(recovery?{password:proof.password,recovery_code:event.target.value}:{password:proof.password,code:event.target.value.replace(/\D/g,"")})}/></label><button type="button" className="text-xs font-medium text-primary underline underline-offset-4" disabled={disabled} onClick={()=>onChange(recovery?{password:proof.password,code:""}:{password:proof.password,recovery_code:""})}>{recovery?"Use authenticator code":"Use recovery code"}</button></div>;
}

function isValidMfaProof(proof: MfaProof) {
  return proof.password.length > 0 && (/^\d{6}$/.test(proof.code ?? "") || Boolean(proof.recovery_code?.trim()));
}

type RecoveryCodesSectionProps = {
  payload: RecoveryCodesPayload;
  onRegenerate: (proof: MfaProof) => Promise<unknown>;
  isRegenerating: boolean;
};

function RecoveryCodesSection({
  payload,
  onRegenerate,
  isRegenerating,
}: RecoveryCodesSectionProps) {
  const [regenFailure,setRegenFailure]=useState<string|null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [regenProof, setRegenProof] = useState<MfaProof>({ password: "", code: "" });

  const hasPlain = (payload.plain_codes?.length ?? 0) > 0;
  const codes = hasPlain ? (payload.plain_codes ?? []) : payload.masks;
  const codeCount = codes.length;

  const copyAll = async () => {
    if (!hasPlain) return;
    await navigator.clipboard.writeText(codes.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    if (!hasPlain) return;
    const content = [
      "Flexi-HRMS Recovery Codes",
      `Generated: ${new Date().toISOString()}`,
      "",
      ...codes,
      "",
      "Keep these codes safe. Each can be used once.",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "flexi-hrms-recovery-codes.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="overflow-hidden rounded-lg border border-border bg-gradient-to-br from-card to-muted/25 p-5 shadow-sm space-y-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><div className="flex size-7 items-center justify-center rounded-md bg-primary/5 text-primary"><KeyRound className="size-3.5"/></div><p className="text-sm font-semibold text-brand-900">Recovery Codes</p></div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {hasPlain
                ? "Save these now — they will not be shown again."
                : `${payload.count} codes available · use one if you lose your authenticator app`}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-8 gap-1.5"
              onClick={copyAll}
              disabled={!hasPlain}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied!" : "Copy Codes"}
            </Button>

            <Button
              size="sm"
              variant="outline"
              className="text-xs h-8 gap-1.5"
              onClick={download}
              disabled={!hasPlain}
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </Button>

            <Button
              size="sm"
              variant="outline"
              className="text-xs h-8 gap-1.5"
              style={{
                color: "var(--foreground)",
                borderColor: "var(--border)",
              }}
              onClick={() => {setRegenFailure(null);setConfirmOpen(true);}}
              disabled={isRegenerating}
            >
              {isRegenerating ? (
                <AppLoader variant="inline" label="Regenerating…" className="text-inherit"/>
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {!isRegenerating&&"Regenerate"}
            </Button>
          </div>
        </div>

        <AnimatePresence>
          {hasPlain && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-md border border-primary/20 bg-primary/5 p-3"
            >
              <p className="text-xs font-semibold text-primary mb-2.5 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                New codes generated — save them immediately!
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {codes.map((c, i) => (
                  <RecoveryCodeChip key={i} value={c} isPlain />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!hasPlain && (
          <div className={`grid gap-2 ${codeCount > 6 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
            {codes.map((c, i) => (
              <RecoveryCodeChip key={i} value={c} isPlain={false} />
            ))}
          </div>
        )}

        <div
          className="flex items-start gap-2.5 p-3 rounded-md text-xs leading-relaxed"
          style={{ backgroundColor: "color-mix(in srgb, var(--accent) 15%, transparent)", color: "var(--foreground)" }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            <strong>Store recovery codes safely.</strong> Anyone with these codes
            can access your account. Save them in a password manager or a secure
            offline location.
          </p>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => {
        if (isRegenerating) return;
        if (!open) setRegenProof({ password: "", code: "" });
        setConfirmOpen(open);
      }}>
        <AlertDialogContent className="rounded-sm border-border bg-background p-5 font-sidebar [&[data-state]]:animate-none sm:p-6 [&_button]:rounded-none [&_button]:text-[13px]">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="h-10 w-10 rounded-full bg-accent/20 flex items-center justify-center shrink-0">
                <RefreshCw className="h-5 w-5 text-accent-foreground" />
              </div>
              <AlertDialogTitle>Regenerate Recovery Codes?</AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              This will permanently invalidate your existing{" "}
              <strong>{payload.count} recovery codes</strong>. New codes will be
              shown only once — save them before leaving this page.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="px-1 pb-1">
            <MfaProofFields proof={regenProof} onChange={value=>{setRegenProof(value);setRegenFailure(null);}} disabled={isRegenerating} />{regenFailure&&<p role="alert" className="mt-3 text-[13px] text-destructive">{regenFailure}</p>}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRegenerating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (event) => {
                event.preventDefault();
                if (!isValidMfaProof(regenProof) || isRegenerating) return;
                try {
                  await onRegenerate(regenProof);
                  setRegenProof({ password: "", code: "" });
                  setConfirmOpen(false);
                } catch (error) {
                  setRegenFailure(parseApiError(error).message);
                }
              }}
              disabled={!isValidMfaProof(regenProof) || isRegenerating}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Yes, Regenerate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ── Disable 2FA Dialog ────────────────────────────────────────────────────────

type Disable2FADialogProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: (proof: MfaProof) => Promise<void>;
  loading: boolean;
};

function Disable2FADialog({ open, onOpenChange, onConfirm, loading }: Disable2FADialogProps) {
  const [proof, setProof] = useState<MfaProof>({ password: "", code: "" });
  const [failure, setFailure] = useState<string | null>(null);

  const handleOpenChange = (v: boolean) => {
    if (loading) return;
    if (!v) {
      setProof({ password: "", code: "" });
      setFailure(null);
    }
    onOpenChange(v);
  };

  const handleConfirm = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!isValidMfaProof(proof) || loading) return;

    setFailure(null);
    try {
      await onConfirm(proof);
      setProof({ password: "", code: "" });
    } catch (error) {
      const parsed = parseApiError(error);
      setFailure(parsed.fieldErrors.password?.[0] ?? parsed.fieldErrors.code?.[0] ?? parsed.fieldErrors.recovery_code?.[0] ?? parsed.message);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="rounded-sm border-border bg-background p-5 font-sidebar [&[data-state]]:animate-none sm:p-6 [&_button]:rounded-none [&_button]:text-[13px]">
        <AlertDialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="h-10 w-10 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
              <ShieldOff className="h-5 w-5 text-destructive" />
            </div>
            <AlertDialogTitle>Disable Two-Factor Authentication</AlertDialogTitle>
          </div>
          <AlertDialogDescription>
            Enter your current password and an authenticator or recovery code to turn off 2FA.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="px-1 pb-2">
          <MfaProofFields proof={proof} disabled={loading} onChange={(value) => { setProof(value); setFailure(null); }} />
          {failure && <p role="alert" className="mt-2 text-sm text-destructive">{failure}</p>}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={!isValidMfaProof(proof) || loading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40"
          >
            {loading ? (
              <AppLoader variant="inline" label="Disabling…" className="text-inherit"/>
            ) : (
              "Disable 2FA"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = "2fa" | "oauth";

// ── Page ──────────────────────────────────────────────────────────────────────

export default function AuthenticationPage(){
 const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);
 return <MotionConfig reducedMotion="user"><Authentication key={`${user}-${company}`}/></MotionConfig>;
}
function Authentication(){
 const router=useRouter();const params=useSearchParams();const qc=useQueryClient();const user=useAppSelector(state=>state.auth.user?.id);const company=useAppSelector(state=>state.auth.company?.id);
 const [tab,setTab]=useState<Tab>("2fa");const [disableOpen,setDisableOpen]=useState(false);const [showSetup,setShowSetup]=useState(params.get("setup")==="true");
 const statusKey=["cc-2fa-status",user,company];const codesKey=["cc-recovery-codes",user,company];
 const status=useQuery({queryKey:statusKey,queryFn:({signal})=>get2FAStatus(signal),enabled:Boolean(user&&company),staleTime:30000,gcTime:0,retry:false,placeholderData:undefined});
 const codes=useQuery({queryKey:codesKey,queryFn:({signal})=>getRecoveryCodes(signal),enabled:Boolean(user&&company&&status.data?.enabled),staleTime:30000,gcTime:0,retry:false,placeholderData:undefined,refetchOnWindowFocus:false});
 const providers=useQuery({queryKey:["cc-auth-provider-summary",user,company],queryFn:({signal})=>getOAuthConfigs(signal),enabled:Boolean(user&&company&&tab==="oauth"),staleTime:30000,gcTime:0,retry:false,placeholderData:undefined});
 const regen=useMutation({mutationFn:regenerateRecoveryCodes,onSuccess:data=>{qc.setQueryData(codesKey,data);toast.success("Recovery codes regenerated. Save them now.");}});
 const disable=useMutation({mutationFn:disable2FA,onSuccess:()=>{qc.removeQueries({queryKey:codesKey});void qc.invalidateQueries({queryKey:statusKey});setDisableOpen(false);toast.success("Two-factor authentication has been disabled.");}});
 function finish(){toast.success("Two-factor authentication has been enabled.");setShowSetup(false);void qc.invalidateQueries({queryKey:statusKey});void qc.invalidateQueries({queryKey:codesKey});router.replace("/connect-central/authentication");}
 function cancel(){setShowSetup(false);router.replace("/connect-central/authentication");}
 if(!user||!company)return <p className="p-6 font-sidebar text-sm">Select your company to manage authentication.</p>;
 return <div className="space-y-5 py-2 font-sidebar text-sm"><header className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-primary/10 bg-primary/5 text-primary"><KeyRound className="size-5"/></div><div><h1 className="text-2xl font-semibold tracking-tight text-brand-900">Authentication</h1><p className="mt-1 text-[13px] text-muted-foreground">Protect your sign-in and manage connected identity providers.</p></div></div><Button variant="outline" className="h-8 rounded-none text-[13px]" disabled={status.isFetching||providers.isFetching} onClick={()=>{if(tab==="oauth")void providers.refetch();else void status.refetch();}}><RefreshCw className="size-3.5"/>Refresh</Button></header>
 <nav aria-label="Authentication sections" className="flex flex-wrap gap-2 border-b border-border pb-4">{([{value:"2fa",label:"Two-factor authentication"},{value:"oauth",label:"OAuth / SSO"}] as const).map(item=><Button key={item.value} variant="outline" aria-pressed={tab===item.value} className={`relative h-10 rounded-md px-4 text-[13px] transition-colors ${tab===item.value?"border-primary/20 bg-primary/5 font-medium text-primary after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:bg-primary":"border-transparent bg-transparent text-muted-foreground hover:bg-muted/50"}`} onClick={()=>setTab(item.value)}>{item.label}</Button>)}</nav>
 {tab==="2fa"?<div className="w-full min-w-0 space-y-5">{status.isPending?<AppLoader variant="page" label="Loading authentication settings…"/>:status.isError||!status.data?<div role="alert" className="space-y-3 border border-border p-5"><p>{parseApiError(status.error).message}</p><Button variant="outline" size="sm" onClick={()=>void status.refetch()}>Try again</Button></div>:showSetup?<TwoFactorSetupWizard onComplete={finish} onCancel={cancel}/>:status.data.enabled?<><TwoFactorEnabledBanner codesRemaining={status.data.recovery_codes_count} method={status.data.method} confirmed={status.data.confirmed}/>{codes.isPending?<AppLoader label="Loading recovery codes…"/>:codes.isError?<div role="alert" className="space-y-3 rounded-sm border border-border p-5"><p>{parseApiError(codes.error).message}</p><Button variant="outline" size="sm" onClick={()=>void codes.refetch()}>Retry recovery codes</Button></div>:codes.data?<RecoveryCodesSection payload={codes.data} onRegenerate={proof=>regen.mutateAsync(proof)} isRegenerating={regen.isPending}/>:null}<section className="rounded-lg border border-border bg-card p-5 shadow-sm sm:p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="max-w-lg"><h2 className="font-semibold text-brand-900">Manage two-factor authentication</h2><p className="mt-2 text-[13px] leading-6 text-muted-foreground">Set up a different authenticator, or turn off two-factor authentication after verifying your identity.</p></div><div className="flex shrink-0 flex-wrap gap-2"><Button variant="outline" className="h-8 rounded-none text-[13px]" onClick={()=>{setShowSetup(true);router.push("/connect-central/authentication?setup=true");}}>Reconfigure</Button><Button variant="outline" className="h-8 rounded-none border-destructive/25 text-[13px] text-destructive hover:bg-destructive/5" onClick={()=>setDisableOpen(true)}><ShieldOff className="size-3.5"/>Disable 2FA</Button></div></div></section></>:<section className="relative overflow-hidden rounded-xl border border-primary/10 bg-gradient-to-br from-card via-card to-accent/10 p-6 shadow-sm sm:p-8"><div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full border border-primary/5 bg-primary/[0.025]"/><div className="max-w-xl"><div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-primary/5 text-primary"><ShieldCheck className="size-5"/></div><h2 className="text-lg font-semibold text-brand-900">Add another layer of protection</h2><p className="mt-2 text-[13px] leading-6 text-muted-foreground">Use an authenticator app to verify your sign-in. Setup takes two steps: scan your QR code, then enter the code from your app.</p><Button className="mt-5 h-9 rounded-none bg-primary text-[13px] text-primary-foreground" onClick={()=>setShowSetup(true)}>Set up two-factor authentication<ChevronRight className="size-4"/></Button></div></section>}</div>:<section className="w-full min-w-0 overflow-hidden rounded-lg border border-border bg-card shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/20 p-5"><div><h2 className="font-semibold text-brand-900">Connected sign-in providers</h2><p className="mt-1 text-xs text-muted-foreground">Configured providers returned for your company.</p></div><Button variant="outline" className="h-8 rounded-none text-[13px]" onClick={()=>router.push("/connect-central/authentication/oauth")}>Manage providers<ChevronRight className="size-3.5"/></Button></div>{providers.isPending?<AppLoader label="Loading sign-in providers…"/>:providers.isError?<div role="alert" className="space-y-3 p-5"><p>{parseApiError(providers.error).message}</p><Button variant="outline" size="sm" onClick={()=>void providers.refetch()}>Try again</Button></div>:!providers.data?.length?<div className="px-5 py-12 text-center"><Globe className="mx-auto mb-3 size-6 text-muted-foreground"/><p className="font-medium">No sign-in providers configured</p><p className="mt-2 text-xs text-muted-foreground">Open provider settings to manage your company sign-in options.</p></div>:<div className="divide-y divide-border">{providers.data.map(provider=><div key={provider.uuid} className="flex flex-wrap items-center justify-between gap-3 p-5"><div className="min-w-0"><p className="font-medium text-brand-900">{provider.display_name}</p><p className="mt-1 text-xs capitalize text-muted-foreground">{provider.provider}</p></div><span className={`rounded-sm border px-2 py-1 text-xs ${provider.is_active?"border-primary/20 bg-primary/5 text-primary":"border-border bg-muted text-muted-foreground"}`}>{provider.is_active?"Active":"Inactive"}</span></div>)}</div>}</section>}
 <Disable2FADialog key={String(disableOpen)} open={disableOpen} onOpenChange={setDisableOpen} onConfirm={proof=>disable.mutateAsync(proof)} loading={disable.isPending}/>
 </div>;
}
