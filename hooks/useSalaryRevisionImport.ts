"use client";
import {useQuery} from '@tanstack/react-query';
import {useAppSelector} from '@/store/hooks';
import {hasPermission} from '@/lib/access-control';
import {availableImportScopes} from '@/lib/import-scopes';
import {importStudioService} from '@/services/import-studio.service';
export const SALARY_IMPORT_URL='/flexi-import/new?import_type=salary_structures&operation=create_only';
export function useSalaryRevisionImport(){
 const company=useAppSelector(state=>state.auth.company?.id),user=useAppSelector(state=>state.auth.user?.id),permissions=useAppSelector(state=>state.auth.permissions??state.auth.user?.permissions??[]);
 const allowed=hasPermission(permissions,'bulk-import')&&hasPermission(permissions,'payedge.salary.manage');
 const query=useQuery({queryKey:['import-studio',`${company}:${user}`,'scopes'],queryFn:({signal})=>importStudioService.scopes(signal),enabled:allowed&&!!company&&!!user,retry:false,refetchOnWindowFocus:false});
 const importer=availableImportScopes(query.data??[]).find(item=>item.import_type==='salary_structures');
 return {query,allowed,available:!!importer?.operations.includes('create_only'),scope:`${company}:${user}`};
}
