"use client";
import {useQuery} from "@tanstack/react-query";
import {useAppSelector} from "@/store/hooks";
import {getPeopleDashboard} from "@/services/people-hub-dashboard.service";
export function usePeopleDashboard(month?:string){
 const company=useAppSelector(state=>state.auth.company?.id);
 const user=useAppSelector(state=>state.auth.user?.id);
 return useQuery({queryKey:["people-hub","dashboard",user,company,month],queryFn:({signal})=>getPeopleDashboard(month,signal),enabled:Boolean(user&&company),retry:false,placeholderData:undefined,staleTime:0,gcTime:0});
}
