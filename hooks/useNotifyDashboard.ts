"use client";
import {useQuery} from "@tanstack/react-query";
import {useAppSelector} from "@/store/hooks";
import {notifyProService} from "@/services/notify-pro.service";
export function useNotifyDashboard(){
 const company=useAppSelector(state=>state.auth.company?.id);
 const user=useAppSelector(state=>state.auth.user?.id);
 return useQuery({queryKey:["notify-pro","dashboard-snapshot",user,company],queryFn:({signal})=>notifyProService.getDashboard(signal),enabled:Boolean(user&&company),retry:false,placeholderData:undefined,staleTime:0,gcTime:0});
}
