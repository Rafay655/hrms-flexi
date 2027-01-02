import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,renderHook,waitFor} from '@testing-library/react';
import {useOnboardingForm,withEmployeeImagePreviews} from './useOnboardingForm';
import {onboardingService as service} from '@/services/onboarding-form.service';
vi.mock('next/navigation',()=>({useParams:()=>({})}));
vi.mock('@/services/onboarding-form.service',async(importOriginal)=>{const actual=await importOriginal<typeof import('@/services/onboarding-form.service')>();return {...actual,onboardingService:{...actual.onboardingService,getForm:vi.fn(),submitStep:vi.fn()}};});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('keeps cross-step parents, removes hidden errors and applies independent mode requirements',async()=>{
 vi.mocked(service.getForm).mockResolvedValue({success:true,message:'ok',data:[{id:1,name:'Identity',icon:null,order:1,fields_count:1,required_count:1,fields:[{id:1,system_key:'marital',type:'select',label:'Marital status',is_required:true,is_login_email:false}]},{id:2,name:'Family',icon:null,order:2,fields_count:1,required_count:1,fields:[{id:2,system_key:'spouse',type:'text',label:'Spouse',is_required:true,required_in_quick:false,required_in_detail:true,is_login_email:false,visibility_condition:{field_key:'marital',values:['42']}}]}],meta:{mode:'quick',total_steps:2,total_fields:2,total_required:2}});
 vi.mocked(service.submitStep).mockResolvedValue({success:true,message:'Saved',employeeUuid:'employee',errors:{},raw:{success:true,message:'Saved'}});
 const {result}=renderHook(()=>useOnboardingForm());
 await waitFor(()=>expect(result.current.loading).toBe(false));
 act(()=>result.current.setFieldValue('marital','42'));
 act(()=>result.current.setCurrentStepIndex(1));
 expect(result.current.currentFields[0].is_required).toBe(false);
 act(()=>{result.current.setFieldValue('spouse','Saved value');result.current.setFieldErrors({spouse:'Old error'});});
 act(()=>result.current.setFieldValue('marital','1'));
 expect(result.current.currentFields).toHaveLength(0);expect(result.current.fieldErrors).toEqual({});
 expect(result.current.values.spouse).toBe('Saved value');
 await act(()=>result.current.goNext());
 expect(service.submitStep).toHaveBeenLastCalledWith(expect.objectContaining({fields:[],allFields:expect.any(Array)}),expect.any(String));
 act(()=>result.current.setFieldValue('marital','42'));
 expect(result.current.currentFields[0].label).toBe('Spouse');expect(result.current.fieldErrors).toEqual({});
});

it('maps signed preview metadata by the configured key without replacing the saved file reference',()=>{const field={id:8,system_key:'custom_portrait',label:'Photo',type:'file',is_required:false,is_login_email:false,value:'original-document-uuid'};const step={id:1,name:'Personal',icon:null,order:1,fields_count:1,required_count:0,fields:[field]};const result=withEmployeeImagePreviews([step],{success:true,message:'ok',data:{profile:{steps:[{step_id:1,step_name:'Personal',icon:null,order:1,fields:{custom_portrait:{label:'Photo',type:'file',value:'original-document-uuid',image_preview_url:'https://files.example/preview?signature=abc'}}}]}}});expect(result[0].fields[0].image_preview_url).toBe('https://files.example/preview?signature=abc');expect(result[0].fields[0].value).toBe('original-document-uuid');expect(field).not.toHaveProperty('image_preview_url');});
it('clears missing preview metadata for ordinary fields',()=>{const step={id:1,name:'Docs',icon:null,order:1,fields_count:1,required_count:0,fields:[{id:2,system_key:'contract',label:'Contract',type:'file',is_required:false,is_login_email:false,image_preview_url:'old-url'}]};expect(withEmployeeImagePreviews([step],{success:true,message:'ok',data:{profile:{steps:[]}}})[0].fields[0].image_preview_url).toBeNull();});
