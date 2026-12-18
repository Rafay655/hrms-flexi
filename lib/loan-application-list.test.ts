import {describe,it,expect} from "vitest";
import {normalizeApplicationPage,applicationMoney,applicationDate,applicationEmployeeLabel,searchApplications,sortApplications} from "./loan-application-list";
import type {LoanApplication} from "@/types/loan-hub";
const row={uuid:"app-1",application_number:"LN-001",employee_id:4,employee:{id:4,uuid:"emp-4",code:"EMP-004",name:"Ayesha Khan"},loan_type:{uuid:"type-1",code:"MED",name:"Medical loan",category:"loan"},requested_amount:"100000",status:"revision_requested",purpose:"Medical",created_at:null} as LoanApplication;
const meta={current_page:2,last_page:4,per_page:25,total:93};
describe("loan application listing",()=>{
 it("preserves top-level server pagination rather than treating a page as the whole list",()=>{expect(normalizeApplicationPage({success:true,data:[row],meta})).toEqual({items:[row],meta,hasNext:true});});
 it("supports nested resource collections and Laravel paginator objects",()=>{expect(normalizeApplicationPage({data:{data:[row],meta}}).meta).toEqual(meta);expect(normalizeApplicationPage({data:{data:[row],...meta}}).meta).toEqual(meta);});
 it("does not invent totals or last pages for flat arrays",()=>{expect(normalizeApplicationPage({data:[row]})).toEqual({items:[row],meta:null,hasNext:null});expect(normalizeApplicationPage({data:[row],links:{next:null}}).hasNext).toBe(false);});
 it("rejects failed and unsupported responses instead of showing a false empty list",()=>{expect(()=>normalizeApplicationPage({success:false,message:"Denied"})).toThrow();expect(()=>normalizeApplicationPage({data:null})).toThrow();});
 it("preserves numeric zero and does not format missing or invalid amounts as PKR zero",()=>{expect(applicationMoney(0)).toBe("PKR 0.00");expect(applicationMoney("100000")).toBe("PKR 100,000.00");expect(applicationMoney("100000.50")).toBe("PKR 100,000.50");for(const value of [null,undefined,"","no money"])expect(applicationMoney(value)).toBe("—");});
 it("falls back to employee code without manufacturing names",()=>{expect(applicationEmployeeLabel(row)).toBe("Ayesha Khan");expect(applicationEmployeeLabel({...row,employee:{...row.employee!,name:undefined}})).toBe("EMP-004");});
 it("searches the current page across reference, employee, type and revision status",()=>{for(const search of ["LN-001","EMP-004","Ayesha","Medical","revision"])expect(searchApplications([row],search)).toEqual([row]);expect(searchApplications([row],"not found")).toEqual([]);});
 it("sorts numeric amounts without mutating the server order",()=>{const small={...row,uuid:"app-2",requested_amount:"9000"};const source=[row,small];expect(sortApplications(source,"amount-asc")).toEqual([small,row]);expect(source).toEqual([row,small]);});
 it("guards missing and malformed dates",()=>{expect(applicationDate(null)).toBe("—");expect(applicationDate("invalid")).toBe("—");});
});
