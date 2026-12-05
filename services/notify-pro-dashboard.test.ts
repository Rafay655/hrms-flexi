import {afterEach,expect,it,vi} from "vitest";
import {api} from "@/lib/api";
import {notifyProService} from "./notify-pro.service";
vi.mock("@/lib/api",()=>({api:{get:vi.fn()}}));
afterEach(()=>vi.resetAllMocks());
it("unwraps the snapshot without replacing null or legacy values and passes cancellation",async()=>{const data={sent_24h:0,kpi:{delivery_rate_7d:null,sent_24h:0},availability:{security:{available:false,note:"Access denied"}},events:[]};vi.mocked(api.get).mockResolvedValue({data:{success:true,data}});const signal=new AbortController().signal;expect(await notifyProService.getDashboard(signal)).toEqual(data);expect(api.get).toHaveBeenCalledWith("/notify-pro/delivery-log/dashboard",{signal});});
it("preserves authorization errors and rejects missing snapshots",async()=>{const failure={success:false,error:{status:403,message:"Denied"}};vi.mocked(api.get).mockResolvedValueOnce({data:failure}).mockResolvedValueOnce({data:{success:true,data:null}});await expect(notifyProService.getDashboard()).rejects.toEqual(failure);await expect(notifyProService.getDashboard()).rejects.toThrow("unavailable");});
