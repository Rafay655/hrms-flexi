import {beforeEach,it,expect,vi} from 'vitest';
import {api} from '@/lib/api';
import {leaveDelegationService as service} from './leave-delegation.service';
vi.mock('@/lib/api',()=>({api:{get:vi.fn(),post:vi.fn(),patch:vi.fn()}}));
beforeEach(()=>vi.clearAllMocks());
it('forwards paginated scoped reads and cancellation without inventing owner filters',async()=>{
 const signal=new AbortController().signal,params={page:2,per_page:20,search:'%_',date_from:'2027-01-01',status:'active'};
 const response={success:true,data:[],meta:{current_page:2,last_page:1,total:1,from:null,to:null},filters:{statuses:[]},capabilities:{can_create:true}};
 vi.mocked(api.get).mockResolvedValue({data:response});expect(await service.list(params,signal)).toEqual(response);expect(api.get).toHaveBeenCalledWith('/leave-ease/delegations',{params,signal});
});
it('posts only create fields and sends changed fields with the expected revision on edit',async()=>{
 vi.mocked(api.post).mockResolvedValue({status:201,data:{success:true,data:{uuid:'record',revision:1}}});await service.create({delegate_employee_uuid:'employee',from_date:'2027-01-01',to_date:'2027-01-02',reason:' Valid audit reason ',company_id:'forbidden'} as Parameters<typeof service.create>[0]);
 expect(api.post).toHaveBeenCalledWith('/leave-ease/delegations',{delegate_employee_uuid:'employee',from_date:'2027-01-01',to_date:'2027-01-02',reason:'Valid audit reason'});
 vi.mocked(api.patch).mockResolvedValue({data:{success:true,data:{uuid:'record',revision:2}}});await service.update('record',{expected_revision:1,to_date:'2027-01-03',reason:'Extend the coverage'});expect(api.patch).toHaveBeenCalledWith('/leave-ease/delegations/record',{expected_revision:1,to_date:'2027-01-03',reason:'Extend the coverage'});
});
it('revokes using the UUID and revision and preserves conflict errors',async()=>{
 const error={response:{status:409,data:{error:{message:'Revision changed'}}}};vi.mocked(api.post).mockRejectedValue(error);
 await expect(service.revoke('record',{expected_revision:2,reason:' End this coverage '})).rejects.toBe(error);expect(api.post).toHaveBeenCalledWith('/leave-ease/delegations/record/revoke',{expected_revision:2,reason:'End this coverage'});
});
it('rejects mismatched or missing detail revisions',async()=>{
 vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{uuid:'other',revision:1}}});await expect(service.detail('selected')).rejects.toThrow('Invalid delegation');
 vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{uuid:'selected'}}});await expect(service.detail('selected')).rejects.toThrow('Invalid delegation');
});
