import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { essExitService, type ResignationPayload } from "./ess-exit.service";
vi.mock("@/lib/api",()=>({api:{get:vi.fn(),post:vi.fn()}}));
afterEach(()=>vi.resetAllMocks());

describe("My ESS exit contracts",()=>{
  it("always scopes employee history to mine with server pagination",async()=>{
    const result={items:[],pagination:{current_page:2,last_page:3,per_page:15,total:35}};
    vi.mocked(api.get).mockResolvedValue({data:{success:true,data:result}});
    expect(await essExitService.list(2,15)).toEqual(result);
    expect(api.get).toHaveBeenCalledWith("/people-hub/exits",{params:{scope:"mine",page:2,per_page:15},signal:undefined});
  });
  it("preserves the linked employee UUID and employee resignation fields",async()=>{
    const payload:ResignationPayload={employee_id:"employee-uuid",exit_type:"resignation",initiated_by:"employee",resignation_date:"2026-12-21",last_working_date:"2027-01-20",notice_period_days:30,exit_reason:"personal",exit_reason_detail:"My resignation reason."};
    vi.mocked(api.post).mockResolvedValue({data:{success:true,data:{id:"exit-uuid",status:"initiated"}}});
    await essExitService.create(payload);
    expect(api.post).toHaveBeenCalledWith("/people-hub/exits",payload);
    expect(payload).not.toHaveProperty("notice_period_waived");
    expect(payload).not.toHaveProperty("blacklisted");
  });
  it("does not turn authorization failures or malformed history into an empty list",async()=>{
    vi.mocked(api.get).mockResolvedValueOnce({data:{success:false,error:{code:"PERMISSION_DENIED"}}});
    await expect(essExitService.list(1,15)).rejects.toMatchObject({success:false});
    vi.mocked(api.get).mockResolvedValueOnce({data:{success:true,data:[]}});
    await expect(essExitService.list(1,15)).rejects.toThrow("exit list response");
  });
  it("surfaces misrouted settlement responses instead of fabricating settlement data",async()=>{
    vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{id:"wildcard-captured"}}});
    await expect(essExitService.settlements()).rejects.toThrow("own-settlement endpoint");
    expect(api.get).toHaveBeenCalledWith("/pay-edge/fnf-settlements/my-fnf",{signal:undefined});
  });
  it("uses the existing cancellation endpoint without approval or payment actions",async()=>{
    vi.mocked(api.post).mockResolvedValue({data:{success:true,data:null}});
    await essExitService.cancel("exit-uuid"," Changed plans ");
    expect(api.post).toHaveBeenCalledOnce();
    expect(api.post).toHaveBeenCalledWith("/people-hub/exits/exit-uuid/cancel",{reason:"Changed plans"});
  });
});
