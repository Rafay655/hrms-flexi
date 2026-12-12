import {api} from '@/lib/api';
import type {EssDashboardLayout} from '@/lib/my-ess/dashboard-layout';
export type EssLayoutRecord={schema_version:number;catalogue_version:number;version:number;source:string;widgets:{id:string;label:string}[];layout:EssDashboardLayout;defaults:EssDashboardLayout;can_customize:boolean;updated_at:string|null};
const path='/people-hub/ess/dashboard/layout';
export const essLayoutService={
 async load(signal?:AbortSignal):Promise<EssLayoutRecord>{return (await api.get(path,{signal})).data.data;},
 async save(layout:EssDashboardLayout,version:number):Promise<EssLayoutRecord>{return (await api.put(path,{schema_version:1,expected_version:version,layout})).data.data;},
 async reset(version:number):Promise<EssLayoutRecord>{return (await api.delete(path,{data:{expected_version:version}})).data.data;},
};
