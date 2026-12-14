import {expect,it,vi} from 'vitest';
import Root from './page';
import Legacy from './[...path]/page';
const redirect=vi.hoisted(()=>vi.fn());vi.mock('next/navigation',()=>({redirect}));
it('redirects the old DMS root to the new dashboard',()=>{Root();expect(redirect).toHaveBeenLastCalledWith('/document-ms/dashboard');});
it('preserves nested paths and query values on old bookmarks',async()=>{await Legacy({params:Promise.resolve({path:['bulk-upload','batch-1']}),searchParams:Promise.resolve({page:'2',tag:['one','two']})});expect(redirect).toHaveBeenLastCalledWith('/document-ms/bulk-upload/batch-1?page=2&tag=one&tag=two');});
