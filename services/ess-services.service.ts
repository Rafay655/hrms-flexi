import {api} from '@/lib/api';
import type {PersonalShortcut} from '@/lib/my-ess/shortcuts';
export type EmployeeService={id:string;label:string;module:string;href:string|null;icon:string;available?:boolean;reason?:string|null};
export type ServiceCatalogue={catalogue_version:number;items:EmployeeService[]};
export type ShortcutConfiguration={version:number;catalogue_version:number;max_items:number;items:PersonalShortcut[]};
const path='/people-hub/ess/dashboard';
export const essServicesService={
 async catalogue(signal?:AbortSignal):Promise<ServiceCatalogue>{return (await api.get(`${path}/services`,{signal})).data.data;},
 async shortcuts(signal?:AbortSignal):Promise<ShortcutConfiguration>{return (await api.get(`${path}/shortcuts`,{signal})).data.data;},
 async save(items:PersonalShortcut[],version:number,signal?:AbortSignal):Promise<ShortcutConfiguration>{return (await api.put(`${path}/shortcuts`,{expected_version:version,items},{signal})).data.data;},
};
