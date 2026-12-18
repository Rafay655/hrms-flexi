import {beforeEach,expect,it,vi} from 'vitest';
import {api} from '@/lib/api';
import {essProfileService as service,attachmentFilename} from './ess-profile.service';
vi.mock('@/lib/api',()=>({api:{get:vi.fn(),post:vi.fn()}}));
beforeEach(()=>vi.resetAllMocks());
it('reads only the session employee and passes cancellation signal',async()=>{const profile={employee:{uuid:'employee'},sections:[]};vi.mocked(api.get).mockResolvedValue({data:{success:true,data:profile}});const signal=new AbortController().signal;expect(await service.profile(signal)).toEqual(profile);expect(api.get).toHaveBeenCalledWith('/people-hub/ess/profile',{signal});});
it('preserves server-masked fields without inventing sensitive values',async()=>{const field={field_key:'cnic',value:null,display_value:'•••• 1234'};vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{employee:{uuid:'employee'},sections:[{fields:[field]}]}}});expect((await service.profile()).sections[0].fields[0]).toEqual(field);});
it('supports flat and nested paginated resource collections',async()=>{const meta={current_page:2,last_page:2,per_page:15,total:16};vi.mocked(api.get).mockResolvedValueOnce({data:{success:true,data:[{uuid:'one'}],meta}}).mockResolvedValueOnce({data:{success:true,data:{data:[{uuid:'two'}],meta}}});expect((await service.requests({page:2,per_page:15})).rows[0].uuid).toBe('one');expect((await service.documents({page:2,per_page:15})).meta).toEqual(meta);});
it('submits exact field keys without company or employee body fields',async()=>{vi.mocked(api.post).mockResolvedValue({data:{success:true,data:{uuid:'request',status:'pending'}}});const payload={field_key:'field_mb1',requested_value:'+923009876543',reason:'Changed phone'};await service.submit(payload);expect(api.post).toHaveBeenCalledWith('/people-hub/ess/profile/change-requests',payload);});
it('preserves validation errors and conflict responses',async()=>{const failure={success:false,errors:{field_key:['Unavailable']}};vi.mocked(api.post).mockResolvedValue({data:failure});await expect(service.submit({field_key:'field',requested_value:'x',reason:'Reason'})).rejects.toEqual(failure);});
it('downloads authenticated blobs and honors safe attachment filenames',async()=>{const blob=new Blob(['file']);vi.mocked(api.get).mockResolvedValue({data:blob,headers:{'content-disposition':"attachment; filename*=UTF-8''Employment%20Contract.pdf"}});expect(await service.download('doc')).toEqual({blob,filename:'Employment Contract.pdf'});expect(api.get).toHaveBeenCalledWith('/people-hub/ess/profile/documents/doc/download',{responseType:'blob'});expect(attachmentFilename('attachment; filename="../unsafe.pdf"')).toBe('.._unsafe.pdf');});
it('cancels with an optional reason and sends exact HR decision values',async()=>{vi.mocked(api.post).mockResolvedValue({data:{success:true,data:{}}});await service.cancel('request');expect(api.post).toHaveBeenCalledWith('/people-hub/ess/profile/change-requests/request/cancel',{});await service.decide('request',{decision:'rejected',decision_note:'Not verified'});expect(api.post).toHaveBeenLastCalledWith('/people-hub/profile-change-requests/request/decision',{decision:'rejected',decision_note:'Not verified'});});
it('preserves a null or exact string in a reconciliation decision', async () => {
  for (const value of [null, ' Current address ']) {
    const history = {reconciled:true, applied_previous_value:value};
    vi.mocked(api.post).mockResolvedValue({data:{success:true,data:{status:'approved',approval_history:history}}});
    const decision = {decision:'approved', reconcile:true, expected_current_value:value, decision_note:'Verified records'} as const;
    const result = await service.decide('request', decision);
    expect(api.post).toHaveBeenLastCalledWith('/people-hub/profile-change-requests/request/decision', decision);
    expect(result.approval_history).toEqual(history);
  }
});
