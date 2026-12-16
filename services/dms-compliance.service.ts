import {api} from '@/lib/api';
export type ReminderRule={days:number;recipients:('employee'|'manager')[];roles:string[]};
export type ReminderPolicy={uuid:string;name:string;configured:boolean;enabled:boolean;rules:ReminderRule[]};
export type PolicyDirectory={roles:string[];document_types:ReminderPolicy[]};
export type ComplianceStatus='upcoming'|'expired'|'missing_expiry'|'all';
export type ExpiryDocument={uuid:string;title:string;document_type:string|null;employee_code:string|null;employee_name:string|null;expiry_date:string|null;days_remaining:number|null;status:string};
export type ComplianceDocuments={current_page:number;last_page:number;per_page:number;total:number;data:ExpiryDocument[]};
function unwrap<T>(body:{success:boolean;message?:string;data:T}):T{if(body.success!==true)throw new Error(body.message||'The compliance request could not be completed.');return body.data;}
const base='/dms/compliance';
export const dmsComplianceKeys={policies:(scope:string)=>['dms-compliance-policies',scope] as const,documents:(scope:string)=>['dms-compliance-documents',scope] as const};
export const dmsComplianceService={
 async policies(signal?:AbortSignal){const data=unwrap<PolicyDirectory>((await api.get(`${base}/policies`,{signal})).data);if(!Array.isArray(data?.roles)||!Array.isArray(data.document_types))throw new Error('The reminder policy response is incomplete.');return data;},
 async save(uuid:string,body:{enabled:boolean;rules:ReminderRule[]}){return unwrap<{uuid:string;enabled:boolean;rules:ReminderRule[]}>((await api.put(`${base}/policies/${encodeURIComponent(uuid)}`,body)).data);},
 async documents(params:{status:ComplianceStatus;days?:number;document_type_uuid?:string;page:number;per_page:number},signal?:AbortSignal){const data=unwrap<ComplianceDocuments>((await api.get(`${base}/documents`,{params,signal})).data);if(!Array.isArray(data?.data)||!Number.isInteger(data.total)||!Number.isInteger(data.current_page))throw new Error('The compliance document response is incomplete.');return data;}
};
export function validateReminderPolicy(enabled:boolean,rules:{days:string;recipients:string[];roles:string[]}[]){const errors:Record<string,string>={};if(enabled&&!rules.length)errors.rules='Add at least one reminder to enable this policy.';if(rules.length>20)errors.rules='Use up to 20 reminder rules.';const seen=new Set<number>();rules.forEach((rule,index)=>{const key=`rules.${index}`;const days=Number(rule.days);if(!rule.days.trim()||!Number.isInteger(days)||days<0||days>365)errors[`${key}.days`]='Enter a whole number from 0 to 365.';else if(seen.has(days))errors[`${key}.days`]='Each reminder day must be unique.';else seen.add(days);if(!rule.recipients.length&&!rule.roles.length)errors[`${key}.recipients`]='Select an employee, manager or role.';if(rule.roles.length>25)errors[`${key}.roles`]='Select up to 25 roles.';});return errors;}
