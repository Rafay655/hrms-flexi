import {beforeEach,it,expect,vi} from 'vitest';
import {api} from '@/lib/api';
import {leaveBalanceLedgerService as service} from './leave-balance-ledger.service';
vi.mock('@/lib/api',()=>({api:{get:vi.fn()}}));
beforeEach(()=>vi.clearAllMocks());
it('preserves a past-end matching total and forwards canonical filters and cancellation',async()=>{
 const signal=new AbortController().signal,params={page:3,per_page:20,search:'%_',leave_type_uuid:'type',movement:'debit' as const,date_from:'2026-12-01',date_to:'2026-12-31'};
 const response={success:true,data:[],meta:{current_page:3,last_page:2,total:21,from:null,to:null},filters:{leave_types:[],movements:[]},coverage:{complete_history:false,available_from:null,note:null}};
 vi.mocked(api.get).mockResolvedValue({data:response});expect(await service.list(params,signal)).toEqual(response);expect(api.get).toHaveBeenCalledWith('/leave-ease/my/balance-ledger',{params,signal});
});
it('returns stored null zero and negative metrics unchanged and rejects mismatched details',async()=>{
 const signal=new AbortController().signal,row={uuid:'entry',change:'-1.00',balance_before:null,balance_after:'0.00'};
 vi.mocked(api.get).mockResolvedValue({data:{success:true,data:row}});expect(await service.detail('entry',signal)).toEqual(row);expect(api.get).toHaveBeenCalledWith('/leave-ease/my/balance-ledger/entry',{signal});
 await expect(service.detail('other')).rejects.toThrow('does not match');
});
it('does not turn missing ledger data or failed responses into empty history',async()=>{
 vi.mocked(api.get).mockResolvedValue({data:{success:true,data:[]}});await expect(service.list({page:1,per_page:20})).rejects.toThrow('Invalid balance');
 vi.mocked(api.get).mockRejectedValue(new Error('Ledger table missing'));await expect(service.list({page:1,per_page:20})).rejects.toThrow('Ledger table missing');
});
