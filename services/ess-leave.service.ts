import {api} from '@/lib/api';
import {leaveRequestService} from '@/services/leave-request.service';
import type {BalanceRow} from '@/types/leave-balance';
export const essLeaveService={
 options:leaveRequestService.options,
 async balances(year:number,signal?:AbortSignal):Promise<BalanceRow[]>{const {data}=await api.get('/leave-ease/balances/my',{params:{year},signal});if(!Array.isArray(data.data))throw new Error('Unexpected employee leave balance response.');return data.data;},
 async period(from:string,to:string,signal?:AbortSignal){const first=await leaveRequestService.getAll({from_date:from,to_date:to,page:1,per_page:50},signal);const rows=[...first.data.data];for(let page=2;page<=first.data.meta.last_page;page++){const next=await leaveRequestService.getAll({from_date:from,to_date:to,page,per_page:50},signal);if(next.data.meta.current_page!==page)throw new Error('Could not load the full leave request period.');rows.push(...next.data.data);}return Array.from(new Map(rows.map(row=>[row.uuid,row])).values());}
};
