import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {SalaryRevisionImportEntry} from './salary-import-entry';
import {importStudioService as service} from '@/services/import-studio.service';
const state=vi.hoisted(()=>({permissions:['bulk-import','payedge.salary.manage']}));
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(value:unknown)=>unknown)=>select({auth:{permissions:state.permissions,company:{id:'company'},user:{id:'user'}}})}));
vi.mock('@/services/import-studio.service',()=>({importStudioService:{scopes:vi.fn()}}));
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><SalaryRevisionImportEntry/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();state.permissions=['bulk-import','payedge.salary.manage'];});afterEach(()=>{cleanup();client.clear();});
it('offers salary import only when the backend advertises the create-only operation',async()=>{vi.mocked(service.scopes).mockResolvedValue([{import_type:'salary_structures',title:'Salary Revisions',operations:['create_only']}]);mount();expect(await screen.findByRole('link',{name:'Import salary revisions'})).toHaveAttribute('href','/flexi-import/new?import_type=salary_structures&operation=create_only');});
it('does not offer an importer the backend omits',async()=>{vi.mocked(service.scopes).mockResolvedValue([]);mount();await vi.waitFor(()=>expect(service.scopes).toHaveBeenCalled());expect(screen.queryByRole('link',{name:'Import salary revisions'})).not.toBeInTheDocument();});
it('requires both import and salary management permission before discovery',()=>{state.permissions=['bulk-import'];mount();expect(service.scopes).not.toHaveBeenCalled();expect(screen.queryByRole('link',{name:'Import salary revisions'})).not.toBeInTheDocument();});
