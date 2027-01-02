import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,within,fireEvent,cleanup} from '@testing-library/react';
import Page from './page';
const mocks=vi.hoisted(()=>({create:vi.fn(),update:vi.fn(),remove:vi.fn(),reset:vi.fn()}));
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{company:{id:'company',timezone:'Asia/Karachi'},user:{id:'user',permissions:['holidays.manage']},permissions:['holidays.manage']}})}));
vi.mock('@/hooks/useHolidays',()=>({useHolidays:()=>({data:{data:{data:[],meta:{current_page:1,last_page:1,total:0,per_page:10}}},isPending:false,isFetching:false,refetch:vi.fn()}),useCreateHoliday:()=>({mutate:mocks.create,reset:mocks.reset,isPending:false,error:null}),useUpdateHoliday:()=>({mutate:mocks.update,reset:mocks.reset,isPending:false,error:null}),useDeleteHoliday:()=>({mutate:mocks.remove,reset:mocks.reset,isPending:false,error:null})}));
vi.mock('./components/year-calendar-modal',()=>({HolidayYearModal:()=>null}));
vi.mock('@/hooks/useBranches',()=>({useBranches:()=>({data:{data:{data:[]}},isLoading:false})}));
vi.mock('@/components/ui/searchable-select',()=>({default:(props:{id?:string;value:string;options:{value:string;label:string}[];onChange:(value:string)=>void;disabled?:boolean})=><select id={props.id} value={props.value} disabled={props.disabled} onChange={event=>props.onChange(event.target.value)}><option value="">Select</option>{props.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>}));
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('ResizeObserver',class{observe(){} unobserve(){} disconnect(){}});});afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('uses shared pagination and keeps holiday validation in the form',()=>{
 render(<Page/>);expect(screen.getByRole('navigation',{name:'Listing pagination'})).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Create holiday'}));const dialog=screen.getByRole('dialog');fireEvent.click(within(dialog).getByRole('button',{name:'Create holiday'}));expect(within(dialog).getByText('Select a valid holiday date.')).toBeInTheDocument();expect(within(dialog).getByLabelText('Holiday name *')).toHaveAttribute('aria-invalid','true');expect(mocks.create).not.toHaveBeenCalled();
});
it('requires a branch when company-wide coverage is switched off',()=>{
 render(<Page/>);fireEvent.click(screen.getByRole('button',{name:'Create holiday'}));const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('Holiday name *'),{target:{value:'Company holiday'}});fireEvent.change(within(dialog).getByLabelText('Date *'),{target:{value:'2027-01-15'}});fireEvent.click(within(dialog).getByRole('switch',{name:/All branches/}));fireEvent.click(within(dialog).getByRole('button',{name:'Create holiday'}));expect(within(dialog).getByText('Select a branch when this holiday does not apply to all branches.')).toBeInTheDocument();expect(mocks.create).not.toHaveBeenCalled();
});
