"use client";
import {useModuleDashboard} from "@/hooks/useModuleDashboard";
export const DASHBOARD_QUERY_KEY="complianceDashboard";
export function useComplianceDashboard(month?:string){return useModuleDashboard("compliance",{month});}
