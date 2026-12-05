"use client";
import { useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@/store/hooks";
import { getSecurityOverview } from "@/lib/api/connect-central/security";

export function useSecurityDashboard() {
  const company = useAppSelector(state => state.auth.company?.id);
  const user = useAppSelector(state => state.auth.user?.id);
  return useQuery({
    queryKey: ["connect-central", "security-dashboard", user, company],
    queryFn: ({ signal }) => getSecurityOverview(signal),
    enabled: Boolean(user && company),
    retry: false,
    placeholderData: undefined,
    staleTime: 0,
    gcTime: 0,
  });
}
