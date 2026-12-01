import { api } from "@/lib/api";
import type { AuthUser } from "@/store/authSlice";
import type { MfaProof } from "./auth";

export type GoogleChallenge = { challenge_uuid: string; nonce: string; client_id: string; expires_at: string };
export type GoogleLoginChallenge = GoogleChallenge & { browser_secret: string };
export type SsoConnections = { mfa_enabled: boolean; providers: { configuration_uuid: string; provider: "google"; display_name: string; available: boolean; connected: boolean; email: string | null }[] };
export type GoogleLoginResult = { user: AuthUser; token: string; requires_2fa: boolean; "2fa_setup_required": boolean; session_uuid: string | null };

export async function getSsoConnections(): Promise<SsoConnections> {
  const { data } = await api.get<{ data: SsoConnections }>("/connect-central/sso/connections");
  return data.data;
}
export async function startGoogleLink(configuration_uuid: string, proof: MfaProof): Promise<GoogleChallenge> {
  const { data } = await api.post<{ data: GoogleChallenge }>("/connect-central/sso/google/start", { configuration_uuid, ...proof });
  return data.data;
}
export async function completeGoogleLink(challenge_uuid: string, credential: string): Promise<void> {
  await api.post("/connect-central/sso/google/complete", { challenge_uuid, credential });
}
export async function disconnectGoogle(proof: MfaProof): Promise<void> {
  await api.delete("/connect-central/sso/google/connection", { data: proof });
}
export async function startGoogleLogin(company_uuid: string): Promise<GoogleLoginChallenge> {
  const { data } = await api.post<{ data: GoogleLoginChallenge }>("/auth/sso/google/start", { company_uuid });
  return data.data;
}
export async function completeGoogleLogin(challenge: GoogleLoginChallenge, credential: string): Promise<GoogleLoginResult> {
  const { data } = await api.post<{ data: GoogleLoginResult }>("/auth/sso/google/complete", {
    challenge_uuid: challenge.challenge_uuid, browser_secret: challenge.browser_secret, credential,
  });
  return data.data;
}
