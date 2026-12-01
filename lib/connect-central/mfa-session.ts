import type { AuthUser } from "@/store/authSlice";

// Voluntary enrollment keeps its existing full session. Login enrollment and
// verification must receive a new token from the server before completing.
export function resolveMfaAuth(result: { token: string | null; user: AuthUser }, existingToken?: string | null) {
  const token = result.token === null ? existingToken : result.token;
  if (typeof token !== "string" || !token.trim() || !result.user?.id) {
    throw new Error("Verification did not return a valid session. Please sign in again.");
  }
  return { token, user: result.user };
}
