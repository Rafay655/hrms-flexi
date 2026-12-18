import {describe,it,expect} from "vitest";
import type {Loan} from "@/types/loan-hub";
import {filterLoanPage,sortLoanPage,installmentProgress,loanEmployeeLabel} from "./loan-register";
const loan={uuid:"l1",loan_number:"LN-001",status:"active",employee_id:1,employee:{id:1,uuid:"e1",code:"EMP-001"},loan_type:{name:"Medical"},principal_amount:"100000.50",outstanding_balance:"90000.25",emi_amount:"10000.05",emis_paid:1,total_emis:12} as Loan;
describe("loan register presentation",()=>{
 it("searches only returned records using references, code, type and status",()=>{for(const term of ["LN-001","EMP-001","Medical","active"])expect(filterLoanPage([loan],term)).toEqual([loan]);expect(filterLoanPage([loan],"missing")).toEqual([]);});
 it("uses a provided employee name and otherwise preserves the employee code",()=>{expect(loanEmployeeLabel(loan)).toBe("EMP-001");expect(loanEmployeeLabel({...loan,employee:{...loan.employee!,name:"Ayesha"}})).toBe("Ayesha");});
 it("sorts financial values numerically while preserving server array order",()=>{const small={...loan,uuid:"l2",outstanding_balance:"999.00"};const source=[small,loan];expect(sortLoanPage(source,"outstanding")).toEqual([loan,small]);expect(source).toEqual([small,loan]);});
 it("calculates installment completion rather than money recovered",()=>{expect(installmentProgress(loan)).toBe(8);expect(installmentProgress({...loan,emis_paid:0})).toBe(0);expect(installmentProgress({...loan,emis_paid:12})).toBe(100);});
 it("does not divide by zero or render an overflowing progress bar",()=>{expect(installmentProgress({emis_paid:0,total_emis:0})).toBeNull();expect(installmentProgress({emis_paid:-1,total_emis:12})).toBeNull();expect(installmentProgress({emis_paid:14,total_emis:12})).toBe(100);});
});
