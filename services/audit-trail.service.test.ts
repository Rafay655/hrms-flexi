import {afterEach,expect,it,vi} from "vitest";
import {api} from "@/lib/api";
import {auditTrailService} from "./audit-trail.service";
vi.mock("@/lib/api",()=>({api:{get:vi.fn()}}));
afterEach(()=>vi.resetAllMocks());
it("unwraps the snapshot without replacing null or legacy values and passes cancellation",async()=>{const data={business_events_today:0,kpi:{events_today:null,business_today:0},availability:{security:{available:false,note:"Access denied"}},events:[]};vi.mocked(api.get).mockResolvedValue({data:{success:true,data}});const signal=new AbortController().signal;expect(await auditTrailService.getDashboard(signal)).toEqual(data);expect(api.get).toHaveBeenCalledWith("/audit-trail/dashboard",{signal});});
it("preserves authorization errors and rejects missing snapshots",async()=>{const failure={success:false,error:{status:403,message:"Denied"}};vi.mocked(api.get).mockResolvedValueOnce({data:failure}).mockResolvedValueOnce({data:{success:true,data:null}});await expect(auditTrailService.getDashboard()).rejects.toEqual(failure);await expect(auditTrailService.getDashboard()).rejects.toThrow("unavailable");});
