import {api} from '@/lib/api';
import type {DelegationList,DelegationPicker,DelegationFilters,ManualLeaveDelegation,DelegationCreate,DelegationEdit} from '@/types/leave-delegation';
const base='/leave-ease/delegations';
function checked<T extends {success:boolean;message:string}>(response:T):T{if(response.success===false)throw new Error(response.message||'Could not complete the delegation request.');return response;}
function detail(response:{success:boolean;message:string;data:ManualLeaveDelegation},uuid?:string){checked(response);if(!response.data?.uuid||!Number.isInteger(response.data.revision)||uuid&&response.data.uuid!==uuid)throw new Error('Invalid delegation detail or revision.');return response.data;}
export const leaveDelegationService={
 list:async(params:DelegationFilters,signal?:AbortSignal):Promise<DelegationList>=>{const {data}=await api.get<DelegationList>(base,{params,signal});checked(data);if(!Array.isArray(data.data)||!data.meta||!data.filters||!data.capabilities)throw new Error('Invalid delegation list response.');return data;},
 eligible:async(params:{page:number;per_page:number;search?:string},signal?:AbortSignal):Promise<DelegationPicker>=>{const {data}=await api.get<DelegationPicker>(base+'/eligible-delegates',{params,signal});checked(data);if(!Array.isArray(data.data)||!data.meta)throw new Error('Invalid eligible delegate response.');return data;},
 detail:async(uuid:string,signal?:AbortSignal)=>{const {data}=await api.get<{success:boolean;message:string;data:ManualLeaveDelegation}>(`${base}/${encodeURIComponent(uuid)}`,{signal});return detail(data,uuid);},
 create:async(payload:DelegationCreate)=>{const {delegate_employee_uuid,from_date,to_date,reason}=payload;const {data}=await api.post(base,{delegate_employee_uuid,from_date,to_date,reason:reason.trim()});return detail(data);},
 update:async(uuid:string,payload:DelegationEdit)=>{const {expected_revision,reason,delegate_employee_uuid,from_date,to_date}=payload;const {data}=await api.patch(`${base}/${encodeURIComponent(uuid)}`,{expected_revision,reason:reason.trim(),...(delegate_employee_uuid!==undefined?{delegate_employee_uuid}:{}),...(from_date!==undefined?{from_date}:{}),...(to_date!==undefined?{to_date}:{})});return detail(data,uuid);},
 revoke:async(uuid:string,payload:{expected_revision:number;reason:string})=>{const {data}=await api.post(`${base}/${encodeURIComponent(uuid)}/revoke`,{expected_revision:payload.expected_revision,reason:payload.reason.trim()});return detail(data,uuid);}
};
