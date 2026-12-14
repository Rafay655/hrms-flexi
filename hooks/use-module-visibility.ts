"use client";
import {useEffect,useSyncExternalStore} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useAppDispatch,useAppSelector} from '@/store/hooks';
import {setModuleVisibility} from '@/store/authSlice';
import {visibleModuleIds} from '@/lib/connect-central/module-visibility';
import {modules} from '@/lib/sidebarData';
import {moduleVisibilityKeys,moduleVisibilityService} from '@/services/module-visibility.service';
function subscribeCompany(notify:()=>void){window.addEventListener('storage',notify);window.addEventListener('focus',notify);return()=>{window.removeEventListener('storage',notify);window.removeEventListener('focus',notify);};}
function selectedCompany(){try{return localStorage.getItem('companyId')??'';}catch{return '';}}
export function useModuleScope(){const user=useAppSelector(s=>s.auth.user);const storedCompany=useAppSelector(s=>s.auth.company?.id);const token=useAppSelector(s=>s.auth.token);const selected=useSyncExternalStore(subscribeCompany,selectedCompany,()=> '');const company=selected||storedCompany;return {user,company,token,scope:`${user?.tenant?.id??''}:${user?.id??''}:${company??''}`};}
export function useModuleVisibility(){
 const {user,company,token,scope}=useModuleScope();const dispatch=useAppDispatch();
 const seed=(user?.module_visibility_scope?user.module_visibility_scope===scope:user?.company?.id===company)?user?.module_visibility:undefined;
 const enabled=!!token&&!!user?.id&&!!company;
 const query=useQuery({queryKey:moduleVisibilityKeys.effective(scope),queryFn:({signal})=>moduleVisibilityService.effective(signal,token&&company?{token,companyId:company}:undefined),enabled,retry:false,staleTime:30000,gcTime:0,refetchOnWindowFocus:'always',...(seed?{initialData:seed,initialDataUpdatedAt:0}:{})});
 useEffect(()=>{if(query.data&&user?.id&&company)dispatch(setModuleVisibility({userId:user.id,companyId:company,tenantId:user.tenant?.id,data:query.data}));},[query.data,user?.id,user?.tenant?.id,company,dispatch]);
 // The server has already resolved roles/defaults. Never union browser rules or turn an empty list into all modules.
 const data=enabled?query.data:undefined;const ids=visibleModuleIds(modules.map(module=>module.id),data);
 return {scope,company,data,visible:modules.filter(module=>ids.includes(module.id)),ready:!!data,isPending:enabled&&query.isPending,error:enabled?query.error:null,refetch:query.refetch,requiresCompany:!!user&&!company};
}
