export type LoanHubPageMeta={current_page:number;last_page:number;per_page:number;total:number};
export type LoanHubPage<T>={items:T[];meta:LoanHubPageMeta|null;hasNext:boolean|null};
const record=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"?value as Record<string,unknown>:{};
export function normalizeLoanHubPage<T>(value:unknown):LoanHubPage<T> {
 const envelope=record(value);if(envelope.success===false)throw value;
 const content=envelope.data;const nested=record(content);
 const items=Array.isArray(content)?content:Array.isArray(nested.data)?nested.data:null;
 if(!items)throw new Error("The Loan Hub list response is unavailable or has an unsupported format.");
 const candidate=record(envelope.meta??nested.meta??(nested.current_page!==undefined?nested:null));
 const {current_page,last_page,per_page,total}=candidate;
 const meta=[current_page,last_page,per_page,total].every(v=>typeof v==="number"&&Number.isInteger(v))&&Number(current_page)>0&&Number(last_page)>0&&Number(per_page)>0&&Number(total)>=0?{current_page:Number(current_page),last_page:Number(last_page),per_page:Number(per_page),total:Number(total)}:null;
 const links=record(envelope.links??nested.links);
 const next=links.next??nested.next_page_url;
 return {items:items as T[],meta,hasNext:meta?meta.current_page<meta.last_page:typeof next==="string"?next.length>0:links.next===null||nested.next_page_url===null?false:null};
}
