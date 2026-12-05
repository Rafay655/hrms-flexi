"use client";
import dynamic from "next/dynamic";
import {AppLoader} from "@/components/ui/app-loader";
const Dashboard=dynamic(()=>import("./dashboard"),{ssr:false,loading:()=> <AppLoader variant="page" label="Loading Pakistan Compliance dashboard…"/>});
export default function Page(){return <Dashboard/>;}
