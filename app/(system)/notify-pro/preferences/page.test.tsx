import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {preferencesService as service} from '@/services/preferences.service';
vi.mock('@/services/preferences.service',()=>({preferencesService:{getPreferences:vi.fn(),updateQuietHours:vi.fn(),updatePreference:vi.fn(),resetPreference:vi.fn()}}));
vi.mock('@/components/ui/switch',()=>({Switch:({id,checked,disabled,onCheckedChange,...props}:{id?:string;checked:boolean;disabled?:boolean;onCheckedChange?:(value:boolean)=>void})=><input {...props} id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={event=>onCheckedChange?.(event.target.checked)}/>}));
const payload={quiet_hours:{enabled:true,start:'22:00:00',end:'07:00:00',timezone:'Asia/Karachi'},templates:[{template_key:'leave.approved',in_app_enabled:true,email_enabled:true,push_enabled:false,sms_enabled:false,whatsapp_enabled:false}]};
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();vi.mocked(service.getPreferences).mockResolvedValue(payload);vi.mocked(service.updateQuietHours).mockResolvedValue({quiet_hours:{enabled:false,start:null,end:null,timezone:"Asia/Karachi"}});});
afterEach(()=>{cleanup();client.clear();});
it('keeps save available when disabling quiet hours and sends null times',async()=>{mount();const toggle=await screen.findByRole('switch',{name:'Disable quiet hours'});fireEvent.click(toggle);expect(screen.queryByLabelText('Start time')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Save quiet hours'}));await waitFor(()=>expect(service.updateQuietHours).toHaveBeenCalledWith({enabled:false,quiet_hours_start:null,quiet_hours_end:null,quiet_hours_timezone:'Asia/Karachi'}));});
it('retains locked in-app notifications and saves only the changed channel',async()=>{vi.mocked(service.updatePreference).mockResolvedValue({template_key:'leave.approved',name:'Leave Approved',preferences:{...payload.templates[0],quiet_hours_start:null,quiet_hours_end:null,quiet_hours_timezone:null}});mount();await screen.findByText('Leave Approved');expect(screen.getByRole('switch',{name:'In-App — locked'})).toBeDisabled();fireEvent.click(screen.getByRole('switch',{name:'Email for Leave Approved'}));await waitFor(()=>expect(service.updatePreference).toHaveBeenCalledWith('leave.approved',{email_enabled:false}));});
