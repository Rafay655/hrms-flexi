import {api} from '@/lib/api';
import type {LeaveLedgerFilters,LeaveLedgerPage,LeaveLedgerDetail} from '@/types/leave-balance-ledger';
const base='/leave-ease/my/balance-ledger';
export const leaveBalanceLedgerService={
 list:async(params:LeaveLedgerFilters,signal?:AbortSignal):Promise<LeaveLedgerPage>=>{
  const {data}=await api.get<LeaveLedgerPage>(base,{params,signal});
  if(data.success===false)throw new Error(data.message||'Could not load balance history.');
  if(!Array.isArray(data.data)||!data.meta||!data.filters||!data.coverage)throw new Error('Invalid balance ledger response.');
  return data;
 },
 detail:async(uuid:string,signal?:AbortSignal):Promise<LeaveLedgerDetail>=>{
  const {data}=await api.get<{success:boolean;message:string;data:LeaveLedgerDetail}>(`${base}/${encodeURIComponent(uuid)}`,{signal});
  if(data.success===false)throw new Error(data.message||'Could not load this balance movement.');
  if(data.data?.uuid!==uuid)throw new Error('The balance movement does not match the selected entry.');
  return data.data;
 }
};
