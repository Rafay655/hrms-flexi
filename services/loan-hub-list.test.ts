import {afterEach,it,expect,vi} from "vitest";
import {api} from "@/lib/api";
import {loanHubService} from "./loan-hub";
vi.mock("@/lib/api",()=>({api:{get:vi.fn()}}));
afterEach(()=>vi.clearAllMocks());
it("passes company-scoped application page controls and AbortSignal without losing metadata",async()=>{const meta={current_page:2,last_page:3,per_page:25,total:60};vi.mocked(api.get).mockResolvedValue({data:{success:true,data:[],meta}});const signal=new AbortController().signal;const result=await loanHubService.getApplicationPage({page:2,status:"revision_requested",from:"2026-12-01",to:"2026-12-31"},signal);expect(api.get).toHaveBeenCalledWith("/loans/applications",{params:{page:2,status:"revision_requested",from:"2026-12-01",to:"2026-12-31"},signal});expect(result.meta).toEqual(meta);});
it("requests a server approval page without sending unsupported list filters",async()=>{vi.mocked(api.get).mockResolvedValue({data:{success:true,data:[]}});const signal=new AbortController().signal;await loanHubService.getPendingApprovalPage(3,signal);expect(api.get).toHaveBeenCalledWith("/loans/approvals/pending",{params:{page:3},signal});});

it("preserves loan pagination and forwards supported filters with cancellation",async()=>{const meta={current_page:2,last_page:5,per_page:25,total:110};vi.mocked(api.get).mockResolvedValue({data:{success:true,data:[],meta}});const signal=new AbortController().signal;const result=await loanHubService.getLoanPage({page:2,status:"disbursed",category:"advance"},signal);expect(api.get).toHaveBeenCalledWith("/loans/active",{params:{page:2,status:"disbursed",category:"advance"},signal});expect(result.meta).toEqual(meta);});
