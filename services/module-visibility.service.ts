import {api,type ApiSession} from '@/lib/api';
export type EffectiveModuleVisibility={configured:boolean;version:number;catalogue_version:number;module_ids:number[];default_module_id:number|null};
export type ModuleCatalogueEntry={id:number;name:string;icon:string;admin:boolean};
export type ModuleRole={id:number;name:string;display_name?:string;users_count:number;configured:boolean;version:number;module_ids:number[];can_manage:boolean};
export type ModuleVisibilityDirectory={catalogue_version:number;can_manage:boolean;modules:ModuleCatalogueEntry[];roles:ModuleRole[]};
export type SavedModuleRole={role_id:number;name:string;configured:boolean;version:number;catalogue_version:number;module_ids:number[];updated_at?:string};
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const integer=(value:unknown)=>Number.isSafeInteger(value)&&Number(value)>=0;
const ids=(value:unknown):value is number[]=>Array.isArray(value)&&value.every(integer)&&new Set(value).size===value.length;
function dataOf(value:unknown):Record<string,unknown>{if(!object(value)||value.success!==true||!object(value.data))throw new Error('The module access API returned an unexpected response. Please refresh and try again.');return value.data;}
function role(value:unknown){return object(value)&&integer(value.id)&&typeof value.name==='string'&&typeof value.configured==='boolean'&&integer(value.version)&&ids(value.module_ids)&&typeof value.can_manage==='boolean';}
export function readModuleDirectory(value:unknown):ModuleVisibilityDirectory{const data=dataOf(value);if(!integer(data.catalogue_version)||typeof data.can_manage!=='boolean'||!Array.isArray(data.modules)||!data.modules.every(item=>object(item)&&integer(item.id)&&typeof item.name==='string'&&typeof item.icon==='string'&&typeof item.admin==='boolean')||!Array.isArray(data.roles)||!data.roles.every(role))throw new Error('The module access catalogue is incomplete. Please retry.');return data as unknown as ModuleVisibilityDirectory;}
export function readEffectiveModules(value:unknown):EffectiveModuleVisibility{const data=dataOf(value);if(typeof data.configured!=='boolean'||!integer(data.version)||!integer(data.catalogue_version)||!ids(data.module_ids)||!(data.default_module_id===null||integer(data.default_module_id))||(data.default_module_id!==null&&!data.module_ids.includes(data.default_module_id as number)))throw new Error('The effective module response is incomplete. Please retry.');return data as unknown as EffectiveModuleVisibility;}
function readSavedRole(value:unknown):SavedModuleRole{const data=dataOf(value);if(!integer(data.role_id)||!integer(data.version)||!integer(data.catalogue_version)||!ids(data.module_ids)||data.configured!==true)throw new Error('Module access could not be confirmed. Refresh the latest selection before saving again.');return data as unknown as SavedModuleRole;}
const base='/connect-central/access';
export const moduleVisibilityKeys={effective:(scope:string)=>['module-visibility','effective',scope] as const,directory:(scope:string)=>['module-visibility','directory',scope] as const};
export const moduleVisibilityService={
 async directory(signal?:AbortSignal,session?:ApiSession):Promise<ModuleVisibilityDirectory>{return readModuleDirectory((await api.get(`${base}/module-visibility`,{signal,...(session?{session}:{})})).data);},
 async effective(signal?:AbortSignal,session?:ApiSession):Promise<EffectiveModuleVisibility>{return readEffectiveModules((await api.get(`${base}/my-modules`,{signal,...(session?{session}:{})})).data);},
 async save(roleId:number,body:{expected_version:number;catalogue_version:number;module_ids:number[]},session?:ApiSession):Promise<SavedModuleRole>{return readSavedRole((await api.put(`${base}/roles/${roleId}/modules`,body,{signal:undefined,...(session?{session}:{})})).data);}
};
