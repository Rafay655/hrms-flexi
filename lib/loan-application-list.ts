import type {LoanApplication} from "@/types/loan-hub";
import {applicationStatusMeta,pkr} from "@/lib/loan-hub";
export {type LoanHubPageMeta as ApplicationListMeta} from "@/lib/loan-hub-list";
import {normalizeLoanHubPage,type LoanHubPage} from "@/lib/loan-hub-list";
export type ApplicationListPage=LoanHubPage<LoanApplication>;
export function normalizeApplicationPage(value:unknown):ApplicationListPage{return normalizeLoanHubPage<LoanApplication>(value);}
export function applicationEmployeeLabel(application:LoanApplication):string {return application.employee?.name?.trim()||application.employee?.code||`Employee #${application.employee_id}`;}
export function applicationMoney(value:number|string|null|undefined):string {return value===null||value===undefined||String(value).trim()===""||!Number.isFinite(Number(value))?"—":pkr(value,{decimals:true});}
export function searchApplications(items:LoanApplication[],search:string):LoanApplication[]{const term=search.trim().toLowerCase();if(!term)return items;return items.filter(item=>[item.application_number??"Draft",applicationEmployeeLabel(item),item.employee?.code,item.loan_type?.name,item.purpose,item.requested_amount,item.status,applicationStatusMeta(item.status).label].some(value=>String(value??"").toLowerCase().includes(term)));}
export function applicationDate(value:string|null|undefined):string {if(!value)return "—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":date.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});}

export type ApplicationSort="original"|"reference"|"amount-asc"|"amount-desc"|"type"|"status";
export function sortApplications(items:LoanApplication[],sort:ApplicationSort):LoanApplication[]{
 if(sort==="original")return items;
 return [...items].sort((a,b)=>{if(sort==="amount-asc"||sort==="amount-desc"){const left=Number(a.requested_amount),right=Number(b.requested_amount);if(!Number.isFinite(left))return Number.isFinite(right)?1:0;if(!Number.isFinite(right))return -1;return (left-right)*(sort==="amount-desc"?-1:1);}const value=(row:LoanApplication)=>sort==="reference"?row.application_number??"":sort==="type"?row.loan_type?.name??"":applicationStatusMeta(row.status).label;return value(a).localeCompare(value(b),undefined,{numeric:true});});
}
