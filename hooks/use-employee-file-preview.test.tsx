import {beforeEach,expect,it,vi} from 'vitest';
import {renderHook,waitFor,cleanup} from '@testing-library/react';
import {useEmployeeFilePreview} from './use-employee-file-preview';
const mock=vi.hoisted(()=>({get:vi.fn()}));
vi.mock('@/lib/api',()=>({api:{defaults:{baseURL:'https://api.example.com/api/v1'},get:mock.get}}));
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(s:unknown)=>unknown)=>fn({auth:{token:'session',company:{id:1}}})}));
beforeEach(()=>{cleanup();vi.clearAllMocks();URL.createObjectURL=vi.fn(()=> 'blob:photo');URL.revokeObjectURL=vi.fn();});
it('loads API photos through the authenticated client and releases the preview',async()=>{mock.get.mockResolvedValue({data:new Blob(['image'],{type:'image/png'})});const {result,unmount}=renderHook(()=>useEmployeeFilePreview('https://api.example.com/api/v1/photos/1'));await waitFor(()=>expect(result.current.url).toBe('blob:photo'));expect(mock.get).toHaveBeenCalledWith('https://api.example.com/api/v1/photos/1',expect.objectContaining({responseType:'blob',signal:expect.any(AbortSignal)}));unmount();expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');});
it('never forwards bearer credentials to external photo hosts',async()=>{const {result}=renderHook(()=>useEmployeeFilePreview('https://cdn.example.com/photo.png'));await waitFor(()=>expect(result.current.url).toBe('https://cdn.example.com/photo.png'));expect(mock.get).not.toHaveBeenCalled();});
it('keeps errors inline without returning an unauthenticated API link',async()=>{mock.get.mockRejectedValue(new Error('File unavailable'));const {result}=renderHook(()=>useEmployeeFilePreview('https://api.example.com/api/v1/photos/1'));await waitFor(()=>expect(result.current.error).toBeTruthy());expect(result.current.url).toBe('');});
it('rejects an unsupported content type for an authenticated avatar',async()=>{
 mock.get.mockResolvedValue({data:new Blob(['not an image'],{type:'text/plain'})});
 const {result}=renderHook(()=>useEmployeeFilePreview('https://api.example.com/api/v1/photos/1',0,'image'));
 await waitFor(()=>expect(result.current.error).toBeTruthy());
 expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('loads public storage avatars directly without a CORS-dependent authenticated fetch',async()=>{const source='https://api.example.com/storage/profile-avatars/company/photo.jpg';const {result}=renderHook(()=>useEmployeeFilePreview(source,0,'image'));await waitFor(()=>expect(result.current.url).toBe(source));expect(mock.get).not.toHaveBeenCalled();});
it('still authenticates protected employee photo endpoints',async()=>{mock.get.mockResolvedValue({data:new Blob(['photo'],{type:'image/jpeg'})});const source='https://api.example.com/api/v1/people-hub/ess/dashboard/employee-photo';const {result}=renderHook(()=>useEmployeeFilePreview(source,0,'image'));await waitFor(()=>expect(result.current.url).toBe('blob:photo'));expect(mock.get).toHaveBeenCalledWith(source,expect.objectContaining({responseType:'blob'}));});
