import { beforeEach,it,expect,vi } from 'vitest';
import { api } from '@/lib/api';
import { leaveBalanceService as service } from './leave-balance.service';
import type { BalanceRow } from '@/types/leave-balance';
vi.mock('@/lib/api',()=>({api:{get:vi.fn(),post:vi.fn()}}));
const row={id:'balance',employee_id:1,leave_type:{id:'sick',name:'Sick leave',code:'SL'},year:2026,total_entitlement:10,available_balance:10,pending_deduction:1,projected_balance:9,locked:false} as BalanceRow;
beforeEach(()=>vi.clearAllMocks());
it('reads the nested list envelope and keeps available, pending and projected values authoritative',async()=>{vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{data:[row],meta:{current_page:1,last_page:2,per_page:15,total:16}}}});const result=await service.list({year:2026,page:1,per_page:15});expect(result.meta.total).toBe(16);expect(result.rows[0]).toMatchObject({uuid:'balance',available_balance:10,pending_deduction:1,projected_balance:9});expect(vi.mocked(api.get).mock.calls[0][1]?.params).not.toHaveProperty('company_id');});
it('uses employee UUID in the supplied detail route and paginates the flat response locally',async()=>{vi.mocked(api.get).mockResolvedValue({data:{success:true,data:[row,{...row,id:'second',leave_type:{id:'annual',name:'Annual leave',code:'AL'}}]}});const result=await service.employee('employee-uuid',{year:2026,search:'annual',per_page:15});expect(api.get).toHaveBeenCalledWith('/leave-ease/employees/employee-uuid/balances',{params:{year:2026},signal:undefined});expect(result.meta.total).toBe(1);expect(result.rows[0].uuid).toBe('second');});
it('searches later pages rather than filtering only the visible balances',async()=>{vi.mocked(api.get).mockImplementation(async(_url,config)=>{const page=(config?.params as {page:number}).page;return {data:{success:true,data:{data:[{...row,id:String(page),leave_type:{id:'type',name:page===2?'Target leave':'Other leave',code:'X'}}],meta:{current_page:page,last_page:2,per_page:100,total:2}}}};});const result=await service.list({year:2026,search:'target'});expect(result.rows[0].uuid).toBe('2');expect(api.get).toHaveBeenCalledTimes(2);});
it('posts signed adjustments and enforces the reason length before sending',async()=>{vi.mocked(api.post).mockResolvedValue({data:{success:true}});await service.adjust({employee_id:'employee-uuid',leave_type_id:'type-uuid',year:2026,adjustment:-1.5,reason:' Correct prior credit '});expect(api.post).toHaveBeenCalledWith('/leave-ease/balances/adjust',{employee_id:'employee-uuid',leave_type_id:'type-uuid',year:2026,adjustment:-1.5,reason:'Correct prior credit'});vi.mocked(api.post).mockClear();await expect(service.adjust({employee_id:'e',leave_type_id:'t',year:2026,adjustment:1,reason:'Short'})).rejects.toThrow('10–500');expect(api.post).not.toHaveBeenCalled();});
it('preserves zero opening and carry forward, and exposes partial processing counts',async()=>{vi.mocked(api.post).mockResolvedValue({data:{success:true,data:{processed:1,year:2026}}});const result=await service.opening(2026,[{employee_id:'employee',leave_type_id:'annual',opening_balance:0,carried_forward:0},{employee_id:'employee',leave_type_id:'sick',opening_balance:10}]);expect(result.data.processed).toBe(1);expect(api.post).toHaveBeenCalledWith('/leave-ease/balances/opening',{year:2026,balances:[{employee_id:'employee',leave_type_id:'annual',opening_balance:0,carried_forward:0},{employee_id:'employee',leave_type_id:'sick',opening_balance:10,carried_forward:null}]});});
it('blocks duplicate batch rows and out-of-range openings before posting',async()=>{const entry={employee_id:'employee',leave_type_id:'annual',opening_balance:1};await expect(service.opening(2026,[entry,entry])).rejects.toThrow('unique');await expect(service.opening(2026,[{...entry,opening_balance:-1}])).rejects.toThrow('0 and 999.9');expect(api.post).not.toHaveBeenCalled();});

it('uses server employee pagination and forwards cancellation without changing decimal metrics',async()=>{
 const signal=new AbortController().signal;
 const response={success:true,message:'Success',data:[{totals:{available_balance:'-2.00',pending_deduction:null,projected_balance:'0.00'}}],meta:{current_page:3,last_page:2,total:21,per_page:20,from:null,to:null}};
 vi.mocked(api.get).mockResolvedValue({data:response});
 expect(await service.summaries({year:2026,page:3,per_page:20,search:'Ali',lock_status:'mixed'},signal)).toEqual(response);
 expect(api.get).toHaveBeenCalledWith('/leave-ease/balances/employee-summary',{params:{year:2026,page:3,per_page:20,search:'Ali',lock_status:'mixed'},signal});
});
it('rejects a breakdown belonging to a different employee or year',async()=>{
 vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{employee:{uuid:'other'},year:2026,balances:[]}}});
 await expect(service.summary('selected',2026)).rejects.toThrow('does not match');
 vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{employee:{uuid:'selected'},year:2025,balances:[]}}});
 await expect(service.summary('selected',2026)).rejects.toThrow('does not match');
});
