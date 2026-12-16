import {beforeEach,it,expect,vi} from 'vitest';
import {essPersonalService as service} from './ess-personal.service';
const mock=vi.hoisted(()=>({get:vi.fn()}));vi.mock('@/lib/api',()=>({api:mock}));
beforeEach(()=>vi.clearAllMocks());
const documentSession={token:'session',companyId:'company'};
it('omits empty document filters and passes the selected session and signal',async()=>{
 const response={success:true,data:[],meta:{total:0},summary:{missing_requirements:0}};
 mock.get.mockResolvedValue({data:response});
 const signal=new AbortController().signal;
 expect(await service.documents({page:2,per_page:15,search:'',category:'letters'},documentSession,signal)).toBe(response);
 expect(mock.get).toHaveBeenCalledWith('/people-hub/ess/profile/documents',{
  params:{page:2,per_page:15,category:'letters'},session:documentSession,signal,
 });
});
it('rejects a missing requirement before requesting details or a download',async()=>{
 await expect(service.document('',documentSession)).rejects.toThrow('no file');
 await expect(service.downloadDocument('',documentSession)).rejects.toThrow('no file');
 expect(mock.get).not.toHaveBeenCalled();
});
it('passes the history filters and abort signal to the shared bearer client',async()=>{const data={items:[],meta:{total:0}};mock.get.mockResolvedValue({data:{success:true,data}});const signal=new AbortController().signal;expect(await service.payslips({page:2,per_page:50,search:'November'},signal)).toBe(data);expect(mock.get).toHaveBeenCalledWith('/people-hub/ess/payslips',{params:{page:2,per_page:50,search:'November'},signal});});
it('keeps documents flat with their top-level metadata and capabilities',async()=>{const response={success:true,data:[],meta:{total:0},capabilities:{can_request_document:false}};mock.get.mockResolvedValue({data:response});expect(await service.documents({page:1,per_page:15},documentSession)).toBe(response);});
it('downloads an authenticated attachment with the server filename',async()=>{const blob=new Blob(['pdf'],{type:'application/pdf'});mock.get.mockResolvedValue({data:blob,headers:{'content-disposition':'attachment; filename="November.pdf"'}});expect(await service.downloadPayslip('slip')).toEqual({blob,filename:'November.pdf'});expect(mock.get).toHaveBeenCalledWith('/people-hub/ess/payslips/slip/download',{responseType:'blob',signal:undefined});});
it('rejects an unsuccessful envelope instead of displaying an empty success',async()=>{mock.get.mockResolvedValue({data:{success:false,message:'Access denied',data:[]}});await expect(service.documents({page:1,per_page:15},documentSession)).rejects.toThrow('Access denied');});
it('uses the selected session and cancellation signal for employee asset searches',async()=>{
 const data={items:[],meta:{current_page:1,last_page:1,total:0,per_page:15},summary:{assigned_assets_count:0},capabilities:{can_acknowledge:false}};
 mock.get.mockResolvedValue({data:{success:true,data}});
 const session={token:'session',companyId:'company'};
 const signal=new AbortController().signal;
 const params={search:'laptop',status:'assigned' as const,page:1,per_page:15};
 expect(await service.assets(params,session,signal)).toBe(data);
 expect(mock.get).toHaveBeenCalledWith('/people-hub/ess/dashboard/assets',{params,session,signal});
});
