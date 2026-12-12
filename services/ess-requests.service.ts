import {api} from '@/lib/api';
export type EssRequest={id:string;uuid:string;name:string;module:string;type:string;status:string;status_label:string;status_group:string;created_at:string;employee:{uuid:string;name:string;code:string}|null};
export type RequestFilters={module:string;type:string;status:string;status_group:string;search:string;date_from:string;date_to:string;reportee_uuid:string};
export type RequestParams=Partial<RequestFilters>&{scope:'mine'|'team';page:number;per_page:number};
export type RequestTrackerData={can_view_team:boolean;items:EssRequest[];meta:{current_page:number;per_page:number;last_page:number;total:number};filters:{modules:unknown;status_groups:unknown;reportees?:unknown};timezone?:string};
export const essRequestsService={async list(params:RequestParams,signal?:AbortSignal):Promise<RequestTrackerData>{const clean=Object.fromEntries(Object.entries(params).filter(([,value])=>value!==''&&value!==undefined));return (await api.get('/people-hub/ess/requests',{params:clean,signal})).data.data;}};
export type TrackerOption={value:string;label:string;types?:unknown};
export function trackerOptions(raw:unknown):TrackerOption[]{
 if(Array.isArray(raw))return raw.flatMap(value=>{if(typeof value==='string')return [{value,label:value.replaceAll('-',' ').replaceAll('_',' ')}];if(!value||typeof value!=='object')return [];const item=value as Record<string,unknown>;const key=item.value??item.key??item.id??item.module??item.type??item.status_group??item.uuid;if(typeof key!=='string')return [];return [{value:key,label:typeof item.label==='string'?item.label:typeof item.name==='string'?item.name:key,types:item.types}];});
 if(raw&&typeof raw==='object')return Object.entries(raw).map(([key,value])=>({value:key,label:typeof value==='string'?value:typeof value==='object'&&value!==null&&'label' in value?String(value.label):key.replaceAll('-',' ').replaceAll('_',' '),types:typeof value==='object'&&value!==null&&'types' in value?value.types:Array.isArray(value)?value:undefined}));
 return [];
}
