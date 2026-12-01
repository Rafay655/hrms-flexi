"use client";
import { useEffect, useRef, useState } from "react";
import GoogleIdentityButton from "./GoogleIdentityButton";
import { startGoogleLogin, completeGoogleLogin, type GoogleLoginChallenge, type GoogleLoginResult } from "@/lib/api/connect-central/sso";

export default function GoogleSsoLogin({ onSuccess }: { onSuccess: (result: GoogleLoginResult) => void }) {
  const [company, setCompany] = useState("");
  const [challenge, setChallenge] = useState<GoogleLoginChallenge | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const generation = useRef(0);
  useEffect(() => () => { ++generation.current; }, []);
  return <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
    <p className="text-sm font-semibold text-slate-900">Company Google sign-in</p>
    <p className="text-xs text-slate-500">Connect your Workspace account in Security after your first company-issued login. Use the company sign-in ID supplied by your administrator.</p>
    {!challenge ? <form className="space-y-2" onSubmit={async (event) => {
      event.preventDefault(); if (pending) return; setPending(true); setError(""); const current = ++generation.current;
      try { const result = await startGoogleLogin(company.trim()); if (generation.current === current) setChallenge(result); }
      catch { setError("Google sign-in is unavailable for this company. Check the sign-in ID or use your company-issued login."); }
      finally { setPending(false); }
    }}>
      <label htmlFor="google-company-id" className="text-xs text-slate-600">Company sign-in ID</label>
      <input id="google-company-id" value={company} onChange={(e) => setCompany(e.target.value)} required maxLength={36} disabled={pending} className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" />
      <button disabled={pending} className="w-full rounded-xl border border-slate-200 py-2 text-sm font-semibold" type="submit">{pending ? "Checking company…" : "Continue with Google Workspace"}</button>
    </form> : <>
      <GoogleIdentityButton challenge={challenge} onError={setError} onCredential={async (credential) => {
        const current = generation.current;
        setPending(true);
        try {
          const result = await completeGoogleLogin(challenge, credential);
          if (current !== generation.current) return;
          setChallenge(null); onSuccess(result);
        } finally { setPending(false); }
      }} />
      <button type="button" disabled={pending} className="text-xs text-slate-500 underline" onClick={() => { ++generation.current; setChallenge(null); setError(""); }}>Cancel / start again</button>
    </>}
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
  </div>;
}
