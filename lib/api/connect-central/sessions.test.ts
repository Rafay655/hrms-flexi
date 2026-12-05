import {afterEach,expect,it,vi} from "vitest";
import {api} from "@/lib/api";
import {getMyActiveSessions,getCompanySessions} from "./sessions";
vi.mock("@/lib/api",()=>({api:{get:vi.fn()}}));
afterEach(()=>vi.resetAllMocks());
it("loads own sessions with cancellation and preserves current/revoke flags",async()=>{const rows=[{uuid:"current",is_current:true,can_revoke:false}];vi.mocked(api.get).mockResolvedValue({data:{success:true,data:rows}});const signal=new AbortController().signal;expect(await getMyActiveSessions(signal)).toEqual(rows);expect(api.get).toHaveBeenCalledWith("/connect-central/sessions/active",{signal});});
it("preserves denied envelopes and rejects malformed lists",async()=>{const denied={success:false,error:{status:403,message:"Denied"}};vi.mocked(api.get).mockResolvedValueOnce({data:denied}).mockResolvedValueOnce({data:{success:true,data:null}});await expect(getMyActiveSessions()).rejects.toEqual(denied);await expect(getMyActiveSessions()).rejects.toThrow("Active sessions could not be read");});

it("preserves company pagination, filters and AbortSignal",async()=>{const meta={current_page:2,last_page:4,per_page:20,total:65};vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{data:[{uuid:"s2"}],meta}}});const signal=new AbortController().signal;expect(await getCompanySessions({page:2,per_page:20,role:"hr_manager",risk_level:"high"},signal)).toEqual({data:[{uuid:"s2"}],meta});expect(api.get).toHaveBeenCalledWith("/connect-central/company-sessions",{params:{page:2,per_page:20,role:"hr_manager",risk_level:"high"},signal});});
