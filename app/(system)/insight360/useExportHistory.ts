import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { insight360Service } from "@/services/insight360";
import { useAppSelector } from "@/store/hooks";

export const expiryWarningMs = 2 * 24 * 60 * 60 * 1000;

export function useExportHistory(limit: number) {
  const company = useAppSelector(state => state.auth.company?.id);
  const user = useAppSelector(state => state.auth.user?.id);
  const query = useQuery({
    queryKey: ["insight360", "exports", company, user, limit],
    queryFn: () => insight360Service.exports({ per_page: limit }),
    refetchInterval: result => result.state.data?.items.some(item =>
      item.status === "pending" || item.status === "processing"
      || (item.status === "complete" && item.notification_status === "pending"
        && !!item.expires_at && Date.parse(item.expires_at) > Date.now())) ? 4000 : false,
  });
  const [now, setNow] = useState(Date.now);
  const files = query.data?.items;

  // Wake at the next warning or expiration, even when the queue is idle.
  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      let next = Infinity;
      for (const item of files ?? []) {
        if (item.status !== "complete" || !item.expires_at) continue;
        const end = Date.parse(item.expires_at);
        if (end > time) next = Math.min(next, end - expiryWarningMs > time ? end - expiryWarningMs : end);
      }
      if (Number.isFinite(next)) timer = window.setTimeout(update, Math.min(next - time, 2147483647));
    };
    update();
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
    };
  }, [files]);

  const items = useMemo(() => (files ?? []).map(item =>
    item.status === "complete" && item.expires_at && Date.parse(item.expires_at) <= now
      ? { ...item, status: "expired" as const, download_url: null }
      : item
  ), [files, now]);
  return { query, items, now };
}
