"use client";
import dynamic from "next/dynamic";
import {AppLoader} from "@/components/ui/app-loader";
const AuditDashboard=dynamic(()=>import("./dashboard"),{ssr:false,loading:()=> <AppLoader variant="page" label="Loading Audit Trail dashboard…"/>});
export default function Page(){return <AuditDashboard/>;}
