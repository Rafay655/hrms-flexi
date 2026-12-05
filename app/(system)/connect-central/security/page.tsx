"use client";
import dynamic from "next/dynamic";
import {AppLoader} from "@/components/ui/app-loader";

const SecurityDashboard=dynamic(()=>import("./dashboard"),{
  ssr:false,
  loading:()=> <AppLoader variant="page" label="Loading Connect Central dashboard…" />,
});
export default function Page(){return <SecurityDashboard/>;}
