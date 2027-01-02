import {api} from '@/lib/api';
export type UpcomingBirthday={employee_uuid:string;name:string;date:string};
export type UpcomingBirthdays={date:string;days:number;birthdays:UpcomingBirthday[]};
export async function getUpcomingBirthdays(signal?:AbortSignal):Promise<UpcomingBirthdays>{const {data}=await api.get<{success:boolean;message?:string;data:UpcomingBirthdays}>('/people-hub/celebrations/upcoming-birthdays',{params:{days:30},signal});if(data.success===false||!Array.isArray(data.data?.birthdays))throw new Error(data.message||'Invalid upcoming birthdays response.');return data.data;}

export type EssCelebrationCard={id?:string;event_type?:string;type?:string;title?:string|null;message?:string|null;event_date?:string|null;date?:string|null;years_of_service?:number|null};
export async function getEssCelebrations(signal?:AbortSignal):Promise<EssCelebrationCard[]>{const {data}=await api.get<{success:boolean;message?:string;data:{cards:EssCelebrationCard[]}}>('/people-hub/ess/profile/celebrations',{signal});if(data.success===false||!Array.isArray(data.data?.cards))throw new Error(data.message||'Invalid celebration cards response.');return data.data.cards;}
