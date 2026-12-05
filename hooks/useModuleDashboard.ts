"use client";
import {useQuery} from "@tanstack/react-query";
import {useAppSelector} from "@/store/hooks";
import {getModuleDashboard,type DashboardModule} from "@/services/module-dashboards.service";
import type {DashboardFilters} from "@/types/module-dashboard";
export function useModuleDashboard(module:DashboardModule,filters:DashboardFilters){
 const company=useAppSelector(state=>state.auth.company?.id);
 const user=useAppSelector(state=>state.auth.user?.id);
 return useQuery({queryKey:["module-dashboard",module,user,company,filters.month??"current",filters.period_id??null],queryFn:({signal})=>getModuleDashboard(module,filters,signal),enabled:Boolean(user&&company),placeholderData:undefined,retry:false,staleTime:0,gcTime:0});
}
