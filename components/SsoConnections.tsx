"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import GoogleIdentityButton from "./GoogleIdentityButton";
import { getSsoConnections, startGoogleLink, completeGoogleLink, disconnectGoogle, type GoogleChallenge, type SsoConnections as Connections } from "@/lib/api/connect-central/sso";
import { parseApiError } from "@/lib/api-error";

type Provider = Connections["providers"][number];
export default function SsoConnections() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["cc", "sso-connections"], queryFn: getSsoConnections, retry: false });
  const [selected, setSelected] = useState<Provider | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [challenge, setChallenge] = useState<GoogleChallenge | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  useEffect(() => () => { ++generation.current; }, []);
  function close() { ++generation.current; setSelected(null); setPassword(""); setCode(""); setChallenge(null); setError(""); setRecovery(false); }
  if (query.isPending) return <p role="status" className="text-sm text-gray-500">Loading your company’s SSO connections…</p>;
  if (query.isError) return <div role="alert" className="text-sm text-red-600">Your SSO connections could not be loaded. <button type="button" className="underline" onClick={() => void query.refetch()}>Retry</button></div>;
  return <div className="space-y-3">
    <p className="text-xs text-gray-500">Connect a company-approved Google Workspace account to your existing login. Its email address can differ from your company login.</p>
    {message && <p role="status" className="text-sm text-green-700">{message}</p>}
    {!query.data.providers.length && <p className="text-sm text-gray-500">Your company has not enabled Google Workspace sign-in. Continue using your company-issued login.</p>}
    {query.data.providers.map((provider) => <div key={provider.configuration_uuid} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex items-center gap-3">
      <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-gray-900 truncate">{provider.display_name}</p>
        <p className="text-xs text-gray-500 break-all">{provider.connected ? provider.email : "Google Workspace"}</p>
        <p className="text-xs text-gray-500">{provider.connected ? provider.available ? "Connected" : "Connected · provider unavailable" : provider.available ? "Available to connect" : "Unavailable"}</p>
      </div>
      <Button size="sm" variant="outline" disabled={pending || (!provider.connected && !provider.available) || !!selected} onClick={() => {setSelected(provider); setMessage(""); setError("");}}>{provider.connected ? "Disconnect" : "Connect"}</Button>
    </div>)}
    {selected && <section aria-label={selected.connected ? "Disconnect Google Workspace" : "Connect Google Workspace"} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
      <p className="text-sm font-semibold text-gray-900">{selected.connected ? "Disconnect" : "Connect"} {selected.display_name}</p>
      {!challenge ? <form className="space-y-3" onSubmit={async (event) => {
        event.preventDefault(); if(pending) return; setPending(true); setError(""); const current = ++generation.current;
        const proof = { password, ...(query.data.mfa_enabled ? recovery ? { recovery_code: code } : { code } : {}) };
        try {
          if (selected.connected) {
            await disconnectGoogle(proof);
            await client.invalidateQueries({ queryKey: ["cc", "sso-connections"] });
            if (current === generation.current) { close(); setMessage("Google disconnected. Your company-issued login remains available."); }
          } else {
            const result = await startGoogleLink(selected.configuration_uuid, proof);
            if (current === generation.current) {setPassword(""); setCode(""); setChallenge(result);}
          }
        } catch (failure) { if(current === generation.current) setError(parseApiError(failure).message); }
        finally { setPending(false); }
      }}>
        <label className="block text-xs text-gray-600">Current password<Input type="password" autoComplete="current-password" value={password} required maxLength={1024} disabled={pending} onChange={(e) => setPassword(e.target.value)} className="mt-1 h-11" /></label>
        {query.data.mfa_enabled && <>
          <label className="block text-xs text-gray-600">{recovery ? "Recovery code" : "Authenticator code"}<Input value={code} required maxLength={recovery ? 128 : 6} inputMode={recovery ? "text" : "numeric"} autoComplete="one-time-code" disabled={pending} onChange={(e) => setCode(e.target.value)} className="mt-1 h-11" /></label>
          <button type="button" disabled={pending} className="text-xs underline text-gray-500" onClick={() => {setRecovery(!recovery);setCode("");}}>{recovery ? "Use authenticator code" : "Use recovery code"}</button>
        </>}
        <div><Button size="sm" type="submit" disabled={pending}>{pending ? "Verifying…" : selected.connected ? "Confirm disconnect" : "Verify and choose Google account"}</Button></div>
      </form> : <GoogleIdentityButton challenge={challenge} onError={setError} onCredential={async (credential) => {
        const current = generation.current; setPending(true);
        try {
          await completeGoogleLink(challenge.challenge_uuid, credential);
          await client.invalidateQueries({ queryKey: ["cc", "sso-connections"] });
          if(current === generation.current) { close(); setMessage("Google Workspace connected. You can now use company Google sign-in."); }
        } finally { setPending(false); }
      }} />}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <Button variant="outline" size="sm" disabled={pending} onClick={close}>Cancel / start again</Button>
    </section>}
  </div>;
}
