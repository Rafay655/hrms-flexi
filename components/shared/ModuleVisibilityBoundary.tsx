"use client";
import {useEffect,type ReactNode} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import {useModuleVisibility} from '@/hooks/use-module-visibility';
import {getModuleIdForPath,getModuleLandingPath} from '@/lib/sidebarData';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
export function ModuleVisibilityBoundary({children}:{children:ReactNode}){
 const visibility=useModuleVisibility();const pathname=usePathname();const router=useRouter();const current=getModuleIdForPath(pathname);const personalProfile=pathname==='/people-hub/ess-profile'||pathname.startsWith('/people-hub/ess-profile/');const hidden=!personalProfile&&current!==null&&visibility.ready&&!visibility.visible.some(module=>module.id===current);const landing=visibility.data?.default_module_id;const destination=landing!=null&&visibility.visible.some(module=>module.id===landing)?getModuleLandingPath(landing):undefined;
 useEffect(()=>{if(hidden&&destination&&destination!==pathname)router.replace(destination);},[hidden,destination,pathname,router]);
 // Personal profile has its own employee-scoped API authorization, independent of module navigation.
 if(personalProfile)return <>{children}</>;
 if(visibility.requiresCompany)return <p className="border border-border p-8 text-sm text-muted-foreground">Select a company to load your workspace modules.</p>;
 if(visibility.isPending)return <AppLoader label="Loading your workspace…"/>;
 if(!visibility.ready&&visibility.error)return <ApiErrorState error={visibility.error} onRetry={()=>void visibility.refetch()}/>;
 if(visibility.ready&&!visibility.visible.length)return <section className="border border-border bg-background p-10 text-center font-sidebar"><h1 className="text-lg font-semibold text-primary">No modules assigned</h1><p className="mt-3 text-sm text-muted-foreground">Contact your administrator to configure your workspace access.</p></section>;
 if(hidden)return destination?<AppLoader label="Opening your workspace…"/>:<p className="border border-border p-8 text-sm text-muted-foreground">This module is no longer in your workspace. Choose an assigned module from the top menu.</p>;
 return <>{children}</>;
}
