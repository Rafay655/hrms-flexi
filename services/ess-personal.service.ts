import {api} from '@/lib/api';
import {attachmentFilename} from './ess-profile.service';
export type Meta={current_page:number;per_page:number;last_page:number;total:number};
export type Option={value:string;label:string};
export type Payslip={uuid:string;reference:string;period:string;period_label:string;status:string;status_label?:string;paid_at:string|null;payment_method:string|null;currency:string;can_reveal:boolean;can_download:boolean};
export type Amounts={uuid:string;currency:string;earnings:{code?:string;label:string;amount:string|null}[];deductions:{code?:string;label:string;amount:string|null}[];gross_pay:string|null;total_deductions:string|null;net_pay:string|null};
export type PayslipList={employee:{uuid:string;name:string};latest:Payslip|null;summary:{payslips_in_selected_year?:number;latest_paid_at?:string|null;payment_method?:string|null;currency?:string};filters:{years:(number|string)[]};items:Payslip[];meta:Meta};
export type EmployeeDocument={uuid:string|null;requirement_key?:string;name?:string;title?:string;category:string;category_label?:string;status:string;status_label?:string;uploaded_at?:string|null;updated_at?:string|null;file_name?:string;mime_type?:string;size_bytes?:number;can_view:boolean;can_download?:boolean;can_acknowledge?:boolean;requires_signature?:boolean;version?:number};
export type DocumentList={success:boolean;data:EmployeeDocument[];meta:Meta;summary?:{documents?:number;awaiting_acknowledgment?:number;available?:number;requests_in_progress?:number;verified?:number;under_review?:number;missing?:number};filters?:{categories:Option[];statuses:Option[]};capabilities?:{can_request_document:boolean;can_upload:boolean}};
function checked<T>(body:{success:boolean;message?:string;data:T}):T{if(body.success!==true)throw new Error(body.message||'Unable to retrieve your records.');return body.data;}
async function download(path:string,signal?:AbortSignal){const response=await api.get<Blob>(path,{responseType:'blob',signal});if(response.data.type.includes('json')||response.data.type.includes('text/html'))throw new Error('The server did not return a downloadable file.');return {blob:response.data,filename:attachmentFilename(response.headers['content-disposition'])};}
export function saveAttachment(result:{blob:Blob;filename:string}){const url=URL.createObjectURL(result.blob);const link=document.createElement('a');link.href=url;link.download=result.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const pay='/people-hub/ess/payslips';const docs='/people-hub/ess/profile/documents';
export const essPersonalService={
 async payslips(params:{year?:string;search?:string;page:number;per_page:number},signal?:AbortSignal){const result=checked<PayslipList>((await api.get(pay,{params,signal})).data);if(!Array.isArray(result?.items)||!result.meta)throw new Error('Invalid payslip response.');return result;},
 async payslip(uuid:string,signal?:AbortSignal){return checked<Payslip>((await api.get(`${pay}/${encodeURIComponent(uuid)}`,{signal})).data);},
 async amounts(uuid:string,signal?:AbortSignal){return checked<Amounts>((await api.get(`${pay}/${encodeURIComponent(uuid)}/amounts`,{signal})).data);},
 downloadPayslip:(uuid:string,signal?:AbortSignal)=>download(`${pay}/${encodeURIComponent(uuid)}/download`,signal),
 async documents(params:{search?:string;category?:string;status?:string;page:number;per_page:number},signal?:AbortSignal){const body=(await api.get(docs,{params,signal})).data as DocumentList;checked(body);if(!Array.isArray(body.data)||!body.meta)throw new Error('Invalid documents response.');return body;},
 async document(uuid:string,signal?:AbortSignal){return checked<EmployeeDocument>((await api.get(`${docs}/${encodeURIComponent(uuid)}`,{signal})).data);},
 downloadDocument:(uuid:string,signal?:AbortSignal)=>download(`${docs}/${encodeURIComponent(uuid)}/download`,signal)
};
