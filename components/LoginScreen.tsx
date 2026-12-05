// components/LoginScreen.tsx
"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import axios from "axios";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  TriangleAlert,
} from "lucide-react";

import LoginSuccessModal from "@/components/modal/LoginSuccessModal";
import TwoFactorSetupModal from "@/components/TwoFactorSetupModal";
import TwoFactorVerifyModal from "@/components/TwoFactorVerifyModal";
import ButtonSpinner from "@/components/ui/ButtonSpinner";

import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";

import LoginWelcomePanel from "./LoginWelcomePanel";

import { useAppDispatch } from "@/store/hooks";
import { setAuth } from "@/store/authSlice";

import {
  loginApi,
  forgotPasswordApi,
  verifyOtpApi,
  resetPasswordApi,
  sendLoginOtpApi,
  verifyLoginOtpApi,
} from "@/lib/authApi";

type Mode = "password" | "otp";
type AuthStep = "credentials" | "otp";
type ForgotStep = "none" | "email" | "otp" | "reset";
type Notice = { type: "success" | "error"; text: string } | null;

/* ──────────────────────────────────────────────────────────────────────────
 * Role helpers
 * The login response returns a `user` object. Depending on your backend it
 * may carry the role as:
 *   user.role            → "admin"  or  { id, name: "admin" }
 *   user.roles           → [{ name: "admin" }, ...]   (Spatie / Laravel)
 *   user.role_name       → "admin"
 * getUserRoles() normalises all of those into a string[].
 * ────────────────────────────────────────────────────────────────────────── */
const roleToString = (r: any): string | null => {
  if (!r) return null;
  if (typeof r === "string") return r;
  return r.name ?? r.slug ?? r.title ?? null;
};

const getUserRoles = (user: any): string[] => {
  if (!user) return [];

  const list: any[] = [];
  if (user.role) list.push(user.role);
  if (Array.isArray(user.roles)) list.push(...user.roles);
  if (user.role_name) list.push(user.role_name);

  return Array.from(
    new Set(list.map(roleToString).filter((x): x is string => Boolean(x)))
  );
};

/**
 * Post-login redirect:
 *   super_admin / admin → /flexi-hq
 *   everyone else       → /people-hub/ess-profile
 * Role names match the `name` column of the roles table.
 */
const ADMIN_ROLES = new Set(["super_admin", "admin"]);
const ADMIN_HOME = "/flexi-hq";
const DEFAULT_HOME = "/people-hub/ess-profile";

const normalizeRole = (role: string) =>
  role.trim().toLowerCase().replace(/[\s-]+/g, "_");

const getHomePath = (roles: string[]) =>
  roles.some((r) => ADMIN_ROLES.has(normalizeRole(r)))
    ? ADMIN_HOME
    : DEFAULT_HOME;

/* ──────────────────────────────────────────────────────────────────────────
 * Error helper
 * ────────────────────────────────────────────────────────────────────────── */
const getErrMsg = (err: unknown) => {
  if (axios.isAxiosError(err)) {
    const data: any = err.response?.data;

    const firstFieldError =
      data?.errors && typeof data.errors === "object"
        ? (Object.values(data.errors)?.[0] as any)?.[0]
        : null;

    return firstFieldError || data?.message || "Request failed";
  }

  return err instanceof Error ? err.message : "Request failed";
};

/* ──────────────────────────────────────────────────────────────────────────
 * Small presentational pieces (defined outside so they never remount)
 * ────────────────────────────────────────────────────────────────────────── */
const inputBase =
  "h-12 w-full rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 " +
  "placeholder:text-slate-400 outline-none transition " +
  "hover:border-slate-300 focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/10";

function NoticeBlock({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const ok = notice.type === "success";
  const Icon = ok ? CheckCircle2 : TriangleAlert;

  return (
    <div
      role={ok ? "status" : "alert"}
      className={[
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm",
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-700",
      ].join(" ")}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>{notice.text}</span>
    </div>
  );
}

function Field({
  label,
  icon: Icon,
  trailing,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  trailing?: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
        {label}
      </span>
      <span className="relative block">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          {...props}
          className={`${inputBase} pl-10 ${trailing ? "pr-12" : "pr-4"}`}
        />
        {trailing}
      </span>
    </label>
  );
}

function PrimaryButton({
  pending,
  pendingText,
  disabled,
  children,
}: {
  pending: boolean;
  pendingText: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending && <ButtonSpinner />}
      {pending ? pendingText : children}
    </button>
  );
}

function OtpPanel({
  email,
  value,
  onChange,
  timer,
  resending,
  disabled,
  onResend,
  onChangeEmail,
}: {
  email: string;
  value: string;
  onChange: (v: string) => void;
  timer: number;
  resending: boolean;
  disabled: boolean;
  onResend: () => void;
  onChangeEmail: () => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
      <p className="text-center text-sm text-slate-500">
        We sent a 6-digit code to
        <span className="mt-0.5 block truncate font-semibold text-slate-900">
          {email}
        </span>
      </p>

      <div className="mt-4 flex min-w-0 justify-center [&_[data-slot=input-otp-slot]]:h-12 [&_[data-slot=input-otp-slot]]:w-10 [&_[data-slot=input-otp-slot]]:bg-white [&_[data-slot=input-otp-slot]]:text-base sm:[&_[data-slot=input-otp-slot]]:w-11 [&_[data-slot=input-otp-separator]_svg]:size-3">
        <InputOTP maxLength={6} value={value} onChange={onChange} autoFocus>
          <InputOTPGroup>
            <InputOTPSlot index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            <InputOTPSlot index={3} />
            <InputOTPSlot index={4} />
            <InputOTPSlot index={5} />
          </InputOTPGroup>
        </InputOTP>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs">
        {timer > 0 ? (
          <span className="text-slate-500">
            Resend code in{" "}
            <span className="font-semibold tabular-nums text-slate-900">
              {timer}s
            </span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onResend}
            disabled={disabled}
            className="font-semibold text-primary hover:underline disabled:opacity-60"
          >
            {resending ? "Sending…" : "Resend code"}
          </button>
        )}

        <button
          type="button"
          onClick={onChangeEmail}
          className="font-semibold text-slate-500 hover:text-slate-800 hover:underline"
        >
          Change email
        </button>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <p className="pt-2 text-center text-xs text-slate-400">
      © {new Date().getFullYear()} Flexi HRMS. All rights reserved.
    </p>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Main component
 * ────────────────────────────────────────────────────────────────────────── */
export default function LoginScreen() {
  const reducedMotion = useReducedMotion();
  const dispatch = useAppDispatch();
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("password");
  const [authStep, setAuthStep] = useState<AuthStep>("credentials");

  const [showPass, setShowPass] = useState(false);
  const [shake, setShake] = useState(false);

  const [successOpen, setSuccessOpen] = useState(false);
  const [force2FASetupOpen, setForce2FASetupOpen] = useState(false);
  const [require2FAVerifyOpen, setRequire2FAVerifyOpen] = useState(false);

  const [forgotStep, setForgotStep] = useState<ForgotStep>("none");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [timer, setTimer] = useState(0);

  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [resetToken, setResetToken] = useState("");

  const [otpEmail, setOtpEmail] = useState("");
  const [loginOtp, setLoginOtp] = useState("");
  const [otpTimer, setOtpTimer] = useState(0);

  // Role(s) of the user who just signed in (e.g. ["admin"]).
  const [userRoles, setUserRoles] = useState<string[]>([]);

  const [notice, setNotice] = useState<Notice>(null);

  const demoEmail = "";
  const demoPass = "";
  const deviceName = "web";

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 450);
  };

  const startTimer = (secs = 60) => setTimer(secs);
  const startOtpTimer = (secs = 60) => setOtpTimer(secs);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setInterval(() => setTimer((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [timer]);

  useEffect(() => {
    if (otpTimer <= 0) return;
    const id = setInterval(
      () => setOtpTimer((t) => (t > 0 ? t - 1 : 0)),
      1000
    );
    return () => clearInterval(id);
  }, [otpTimer]);

  const resetForgotFlow = () => {
    setForgotStep("none");
    setForgotOtp("");
    setTimer(0);
    setNewPass("");
    setConfirmPass("");
    setResetToken("");
    setNotice(null);
  };

  const resetOtpLoginFlow = () => {
    setAuthStep("credentials");
    setLoginOtp("");
    setOtpTimer(0);
    setNotice(null);
  };

  // ── Shared post-login handler ────────────────────────────────────────────
  //   - 2fa_setup_required → show forced setup wizard (QR + confirm)
  //   - requires_2fa       → user must verify with authenticator/recovery code
  //   - neither            → fully authenticated
  // The token/user are dispatched first in every case. The role is read from
  // `user` right here, so it is available before any 2FA step finishes.
  const handleAuthSuccess = (res: any) => {
    const token =
      res?.data?.token ||
      res?.token ||
      res?.access_token ||
      res?.data?.access_token;
    const user = res?.data?.user || res?.user;

    if (!token || !user) {
      setNotice({
        type: "error",
        text: "Login succeeded but token or user data was not returned by API.",
      });
      triggerShake();
      return;
    }

    dispatch(setAuth({ token, user }));

    const roles = getUserRoles(user);
    setUserRoles(roles);

    const setupRequired = res?.data?.["2fa_setup_required"] === true;
    const requires2FA = res?.data?.["requires_2fa"] === true;

    if (setupRequired) {
      setForce2FASetupOpen(true);
      return;
    }

    if (requires2FA) {
      setRequire2FAVerifyOpen(true);
      return;
    }

    // The success modal already confirms the login, so no inline notice here:
    // adding one would grow the card behind the modal and make it scroll.
    setNotice(null);
    setSuccessOpen(true);
  };

  const loginMutation = useMutation({
    mutationFn: (payload: { email: string; password: string }) =>
      loginApi({ ...payload, device_name: deviceName }),
    onMutate: () => setNotice(null),
    onSuccess: (res: any) => handleAuthSuccess(res),
    onError: (err) => {
      setNotice({ type: "error", text: getErrMsg(err) });
      triggerShake();
    },
  });

  const forgotSendMutation = useMutation({
    mutationFn: (email: string) => forgotPasswordApi({ email }),
    onMutate: () => setNotice(null),
    onSuccess: (res: any) => {
      startTimer(60);
      setForgotStep("otp");
      setNotice({
        type: "success",
        text:
          res?.message || "If this email is registered, an OTP has been sent.",
      });
    },
    onError: (err) => {
      setNotice({ type: "error", text: getErrMsg(err) });
      triggerShake();
    },
  });

  const forgotVerifyMutation = useMutation({
    mutationFn: (payload: { email: string; otp: string }) =>
      verifyOtpApi(payload),
    onMutate: () => setNotice(null),
    onSuccess: (res: any) => {
      const token = res?.data?.reset_token;

      if (!token) {
        setNotice({
          type: "error",
          text: "OTP verified but reset token not returned.",
        });
        triggerShake();
        return;
      }

      setResetToken(token);
      setForgotStep("reset");
      setNotice({
        type: "success",
        text: res?.message || "OTP verified. You may reset your password.",
      });
    },
    onError: (err) => {
      setNotice({ type: "error", text: getErrMsg(err) });
      triggerShake();
    },
  });

  const resetPassMutation = useMutation({
    mutationFn: (payload: {
      email: string;
      token: string;
      password: string;
      password_confirmation: string;
    }) => resetPasswordApi(payload),
    onMutate: () => setNotice(null),
    onSuccess: (res: any) => {
      resetForgotFlow();
      setNotice({
        type: "success",
        text:
          res?.message || "Password reset successfully. Please login again.",
      });
    },
    onError: (err) => {
      setNotice({ type: "error", text: getErrMsg(err) });
      triggerShake();
    },
  });

  const otpSendMutation = useMutation({
    mutationFn: (email: string) => sendLoginOtpApi({ email }),
    onMutate: () => setNotice(null),
    onSuccess: (res: any) => {
      startOtpTimer(60);
      setAuthStep("otp");
      setNotice({
        type: "success",
        text:
          res?.message ||
          "If this email is registered, a 6-digit login code has been sent.",
      });
    },
    onError: (err) => {
      setNotice({ type: "error", text: getErrMsg(err) });
      triggerShake();
    },
  });

  const otpVerifyMutation = useMutation({
    mutationFn: (payload: { email: string; otp: string }) =>
      verifyLoginOtpApi({ ...payload, device_name: deviceName }),
    onMutate: () => setNotice(null),
    onSuccess: (res: any) => handleAuthSuccess(res),
    onError: (err) => {
      setNotice({ type: "error", text: getErrMsg(err) });
      triggerShake();
    },
  });

  const loading =
    loginMutation.isPending ||
    forgotSendMutation.isPending ||
    forgotVerifyMutation.isPending ||
    resetPassMutation.isPending ||
    otpSendMutation.isPending ||
    otpVerifyMutation.isPending;

  const handleGetStarted = () => {
    setSuccessOpen(false);
    router.replace(getHomePath(userRoles));
  };

  const fade = {
    initial: { opacity: reducedMotion ? 1 : 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: reducedMotion ? 0 : 0.12 },
  };

  const forgotSubtitle =
    forgotStep === "email"
      ? "Enter your email and we’ll send you a code."
      : forgotStep === "otp"
      ? "Enter the 6-digit code from your email."
      : "Choose a new password for your account.";

  return (
    <div className="relative h-dvh overflow-hidden bg-slate-50 font-sidebar">
      {/* Quiet dotted backdrop with a single soft glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "radial-gradient(rgb(148 163 184 / 0.28) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage:
            "radial-gradient(ellipse at 70% 40%, black 20%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse at 70% 40%, black 20%, transparent 75%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 top-1/4 h-105 w-105 rounded-full bg-primary/10 blur-3xl"
      />

      <LoginSuccessModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        onPrimary={handleGetStarted}
      />

      <TwoFactorSetupModal
        open={force2FASetupOpen}
        onComplete={() => {
          setForce2FASetupOpen(false);
          setNotice(null);
          setSuccessOpen(true);
        }}
      />

      <TwoFactorVerifyModal
        open={require2FAVerifyOpen}
        onComplete={() => {
          setRequire2FAVerifyOpen(false);
          setNotice(null);
          setSuccessOpen(true);
        }}
      />

      <main className="relative mx-auto flex h-full w-full p-3 sm:p-4">
        <div className="grid h-full w-full min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {/* Left: welcome panel, stretched to the full column height */}
          <section
            className="hidden h-full min-w-0 lg:block [&>*]:h-full"
            aria-label="Welcome to Flexi HRMS"
          >
            <LoginWelcomePanel />
          </section>

          {/* Right: login card, same width and height as the left panel */}
          <section className="h-full w-full min-w-0 max-w-md justify-self-center lg:max-w-none">
            <div
              className={[
                "h-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-3xl border border-slate-200/80 bg-white px-5 py-8 shadow-xl shadow-slate-900/5 sm:px-9 sm:py-10",
                "flex flex-col",
                shake && !reducedMotion ? "animate-shake" : "",
              ].join(" ")}
            >
             {/* Content stays vertically centred; scrolls inside the card if the screen is short */}
             <div className="mx-auto my-auto w-full max-w-md">
              {/* Brand */}
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25">
                  <span className="text-base font-extrabold">F</span>
                </div>
                <span className="text-base font-semibold text-slate-900">
                  Flexi HRMS
                </span>
              </div>

              {/* Heading */}
              <div className="mt-8">
                <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                  {forgotStep === "none" ? "Welcome back" : "Reset your password"}
                </h1>
                <p className="mt-1.5 text-sm text-slate-500">
                  {forgotStep === "none"
                    ? "Sign in to continue to your HR dashboard."
                    : forgotSubtitle}
                </p>
              </div>

              {/* Mode switch */}
              {forgotStep === "none" && (
                <div
                  role="tablist"
                  aria-label="Sign-in method"
                  className="relative mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1"
                >
                  {(
                    [
                      ["password", "Password", Lock],
                      ["otp", "One-time code", KeyRound],
                    ] as const
                  ).map(([key, label, Icon]) => {
                    const active = mode === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setMode(key);
                          resetOtpLoginFlow();
                        }}
                        className={[
                          "relative z-10 flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                          active
                            ? "text-slate-900"
                            : "text-slate-500 hover:text-slate-700",
                        ].join(" ")}
                      >
                        {active && (
                          <motion.span
                            layoutId="login-mode-pill"
                            className="absolute inset-0 -z-10 rounded-lg bg-white shadow-sm ring-1 ring-slate-200/70"
                            transition={
                              reducedMotion
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 500, damping: 40 }
                            }
                          />
                        )}
                        <Icon className="size-4" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Body */}
              <div className="mt-6">
                <AnimatePresence initial={false} mode="wait">
                  {forgotStep !== "none" ? (
                    <motion.div
                      key={`forgot-${forgotStep}`}
                      {...fade}
                      className="space-y-4"
                    >
                      <button
                        type="button"
                        onClick={resetForgotFlow}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
                      >
                        <ArrowLeft className="size-4" />
                        Back to login
                      </button>

                      <NoticeBlock notice={notice} />

                      {forgotStep === "email" && (
                        <form
                          className="space-y-4"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const email = forgotEmail.trim();
                            if (!email) return triggerShake();
                            forgotSendMutation.mutate(email);
                          }}
                        >
                          <Field
                            label="Email"
                            icon={Mail}
                            type="email"
                            autoComplete="email"
                            value={forgotEmail}
                            onChange={(e) => setForgotEmail(e.target.value)}
                            placeholder="you@company.com"
                          />

                          <PrimaryButton
                            disabled={loading}
                            pending={forgotSendMutation.isPending}
                            pendingText="Sending…"
                          >
                            Send code
                          </PrimaryButton>
                        </form>
                      )}

                      {forgotStep === "otp" && (
                        <form
                          className="space-y-4"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (forgotOtp.length !== 6) return triggerShake();
                            forgotVerifyMutation.mutate({
                              email: forgotEmail.trim(),
                              otp: forgotOtp,
                            });
                          }}
                        >
                          <OtpPanel
                            email={forgotEmail}
                            value={forgotOtp}
                            onChange={setForgotOtp}
                            timer={timer}
                            resending={forgotSendMutation.isPending}
                            disabled={loading}
                            onResend={() => {
                              const email = forgotEmail.trim();
                              if (!email) return triggerShake();
                              forgotSendMutation.mutate(email);
                            }}
                            onChangeEmail={() => {
                              setForgotStep("email");
                              setForgotOtp("");
                              setTimer(0);
                              setNotice(null);
                            }}
                          />

                          <PrimaryButton
                            disabled={loading}
                            pending={forgotVerifyMutation.isPending}
                            pendingText="Verifying…"
                          >
                            Verify code
                          </PrimaryButton>
                        </form>
                      )}

                      {forgotStep === "reset" && (
                        <form
                          className="space-y-4"
                          onSubmit={(e) => {
                            e.preventDefault();

                            if (!resetToken) return triggerShake();
                            if (
                              !newPass ||
                              newPass.length < 8 ||
                              newPass !== confirmPass
                            ) {
                              return triggerShake();
                            }

                            resetPassMutation.mutate({
                              email: forgotEmail.trim(),
                              token: resetToken,
                              password: newPass,
                              password_confirmation: confirmPass,
                            });
                          }}
                        >
                          <Field
                            label="New password"
                            icon={Lock}
                            type="password"
                            autoComplete="new-password"
                            value={newPass}
                            onChange={(e) => setNewPass(e.target.value)}
                            placeholder="At least 8 characters"
                          />

                          <div>
                            <Field
                              label="Confirm password"
                              icon={Lock}
                              type="password"
                              autoComplete="new-password"
                              value={confirmPass}
                              onChange={(e) => setConfirmPass(e.target.value)}
                              placeholder="Repeat your password"
                            />

                            {newPass && confirmPass && newPass !== confirmPass && (
                              <p className="mt-2 text-xs text-red-600">
                                Passwords don’t match.
                              </p>
                            )}
                          </div>

                          <PrimaryButton
                            disabled={loading}
                            pending={resetPassMutation.isPending}
                            pendingText="Updating…"
                          >
                            Update password
                          </PrimaryButton>
                        </form>
                      )}

                      <Footer />
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`login-${mode}-${authStep}`}
                      {...fade}
                    >
                      {mode === "password" && (
                        <form
                          className="space-y-4"
                          onSubmit={(e) => {
                            e.preventDefault();
                            setNotice(null);

                            const fd = new FormData(e.currentTarget);
                            const email = String(fd.get("email") || "").trim();
                            const password = String(fd.get("password") || "");

                            if (!email || password.length < 6) {
                              triggerShake();
                              setNotice({
                                type: "error",
                                text: "Please enter valid email and password.",
                              });
                              return;
                            }

                            loginMutation.mutate({ email, password });
                          }}
                        >
                          <NoticeBlock notice={notice} />

                          <Field
                            label="Email"
                            icon={Mail}
                            name="email"
                            type="email"
                            autoComplete="email"
                            defaultValue={demoEmail}
                            placeholder="you@company.com"
                          />

                          <Field
                            label="Password"
                            icon={Lock}
                            name="password"
                            type={showPass ? "text" : "password"}
                            autoComplete="current-password"
                            defaultValue={demoPass}
                            placeholder="Enter your password"
                            trailing={
                              <button
                                type="button"
                                onClick={() => setShowPass((s) => !s)}
                                aria-label={
                                  showPass ? "Hide password" : "Show password"
                                }
                                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                              >
                                {showPass ? (
                                  <EyeOff className="size-4" />
                                ) : (
                                  <Eye className="size-4" />
                                )}
                              </button>
                            }
                          />

                          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                            <label className="flex cursor-pointer items-center gap-2 text-slate-600">
                              <input
                                type="checkbox"
                                defaultChecked
                                className="size-4 rounded border-slate-300 text-primary focus:ring-primary/20"
                              />
                              Remember me
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                setForgotEmail(demoEmail);
                                setForgotStep("email");
                                setNotice(null);
                              }}
                              className="font-medium text-primary hover:underline"
                            >
                              Forgot password?
                            </button>
                          </div>

                          <PrimaryButton
                            disabled={loading}
                            pending={loginMutation.isPending}
                            pendingText="Logging in…"
                          >
                            Login
                          </PrimaryButton>

                          <Footer />
                        </form>
                      )}

                      {mode === "otp" &&
                        (authStep === "credentials" ? (
                          <form
                            className="space-y-4"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const email = otpEmail.trim();
                              if (!email) return triggerShake();
                              otpSendMutation.mutate(email);
                            }}
                          >
                            <NoticeBlock notice={notice} />

                            <Field
                              label="Email"
                              icon={Mail}
                              type="email"
                              autoComplete="email"
                              value={otpEmail}
                              onChange={(e) => setOtpEmail(e.target.value)}
                              placeholder="you@company.com"
                            />

                            <PrimaryButton
                              disabled={loading}
                              pending={otpSendMutation.isPending}
                              pendingText="Sending…"
                            >
                              Send code
                            </PrimaryButton>

                            <Footer />
                          </form>
                        ) : (
                          <form
                            className="space-y-4"
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (loginOtp.length !== 6) return triggerShake();
                              otpVerifyMutation.mutate({
                                email: otpEmail.trim(),
                                otp: loginOtp,
                              });
                            }}
                          >
                            <NoticeBlock notice={notice} />

                            <OtpPanel
                              email={otpEmail}
                              value={loginOtp}
                              onChange={setLoginOtp}
                              timer={otpTimer}
                              resending={otpSendMutation.isPending}
                              disabled={loading}
                              onResend={() => {
                                const email = otpEmail.trim();
                                if (!email) return triggerShake();
                                otpSendMutation.mutate(email);
                              }}
                              onChangeEmail={() => {
                                resetOtpLoginFlow();
                                setOtpEmail(otpEmail.trim());
                              }}
                            />

                            <PrimaryButton
                              disabled={loading}
                              pending={otpVerifyMutation.isPending}
                              pendingText="Verifying…"
                            >
                              Verify code
                            </PrimaryButton>

                            <Footer />
                          </form>
                        ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
             </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}