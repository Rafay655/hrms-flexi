"use client";

import { useEffect, useRef, useState } from "react";
import type { GoogleChallenge } from "@/lib/api/connect-central/sso";

type GoogleId = {
  initialize(options: { client_id: string; nonce: string; auto_select: boolean; ux_mode: "popup"; callback: (response: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: { type: string; theme: string; size: string; text: string }): void;
  cancel(): void;
};
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }
let sdk: Promise<GoogleId> | undefined;

function loadGoogle(): Promise<GoogleId> {
  if (window.google?.accounts.id) return Promise.resolve(window.google.accounts.id);
  if (sdk) return sdk;
  sdk = new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.referrerPolicy = "no-referrer";
    const timer = window.setTimeout(failed, 10000);
    function failed() { window.clearTimeout(timer); script.remove(); sdk = undefined; reject(new Error("Google sign-in could not load. Check your connection and try again.")); }
    script.onerror = failed;
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.google?.accounts.id) resolve(window.google.accounts.id);
      else failed();
    };
    document.head.appendChild(script);
  });
  return sdk;
}

/** The Google credential stays in memory and is sent only to the completion API. */
export default function GoogleIdentityButton({ challenge, onCredential, onError }: {
  challenge: GoogleChallenge; onCredential: (credential: string) => Promise<void>; onError: (message: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onCredential, onError });
  callbacks.current = { onCredential, onError };
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true, used = false;
    const expires = Date.parse(challenge.expires_at);
    const remaining = expires - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) { callbacks.current.onError("This request expired. Start again."); return; }
    const timer = window.setTimeout(() => {
      if (active && !used) { used = true; setReady(false); callbacks.current.onError("This request expired. Start again."); }
    }, remaining);
    loadGoogle().then((id) => {
      if (!active || used || !container.current) return;
      id.initialize({ client_id: challenge.client_id, nonce: challenge.nonce, auto_select: false, ux_mode: "popup",
        callback: ({ credential }) => {
          if (!active || used || Date.now() >= expires) return;
          used = true; setPending(true);
          Promise.resolve().then(() => {
            if (typeof credential !== "string" || !credential) throw new Error("Google did not return an identity proof. Start again.");
            return callbacks.current.onCredential(credential);
          }).catch(() => { if (active) callbacks.current.onError("Google sign-in could not be completed. Start again or use your company-issued login."); })
            .finally(() => { if (active) { setPending(false); setReady(false); } });
        },
      });
      id.renderButton(container.current, { type: "standard", theme: "outline", size: "large", text: "continue_with" });
      setReady(true);
    }).catch((error: Error) => { if (active) callbacks.current.onError(error.message); });
    const element = container.current;
    return () => { active = false; window.clearTimeout(timer); window.google?.accounts.id.cancel(); element?.replaceChildren(); };
  }, [challenge]);
  return <div aria-busy={pending}><div ref={container} className={pending || !ready ? "hidden" : ""} />
    <p role="status" className="text-xs text-gray-500">{pending ? "Verifying your Google account…" : ready ? "Choose the Workspace account you want to use." : "Preparing Google sign-in…"}</p>
  </div>;
}
