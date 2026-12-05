"use client";
import dynamic from "next/dynamic";
import { AppLoader } from "@/components/ui/app-loader";

const NotifyDashboard = dynamic(() => import("./dashboard"), {
  ssr: false,
  loading: () => <AppLoader variant="page" label="Loading Notify Pro dashboard…" />,
});

export default function Page() {
  return <NotifyDashboard />;
}
