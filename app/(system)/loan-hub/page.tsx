"use client";
import dynamic from "next/dynamic";
import {AppLoader} from "@/components/ui/app-loader";
const Dashboard=dynamic(()=>import("./components/loan-dashboard"),{ssr:false,loading:()=> <AppLoader variant="page" label="Loading Loan Hub dashboard…"/>});
export default function Page(){return <Dashboard/>;}
