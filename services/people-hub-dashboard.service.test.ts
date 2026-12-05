import {afterEach,expect,it,vi} from "vitest";
import {api} from "@/lib/api";
import {getPeopleDashboard} from "./people-hub-dashboard.service";
vi.mock("@/lib/api",()=>({api:{get:vi.fn()}}));
afterEach(()=>vi.resetAllMocks());
it("uses the company-scoped endpoint without selectors and preserves null and empty values",async()=>{const data={kpi:{pending_profile_changes:null,new_joiners:0},recent_employees:[],attention:[{available:false,count:null}],trend:[]};vi.mocked(api.get).mockResolvedValue({data:{success:true,data}});const signal=new AbortController().signal;expect(await getPeopleDashboard(undefined,signal)).toEqual(data);expect(api.get).toHaveBeenCalledWith("/people-hub/dashboard",{params:undefined,signal});});
it("sends only the optional reporting month",async()=>{vi.mocked(api.get).mockResolvedValue({data:{success:true,data:{kpi:{},recent_employees:[]}}});await getPeopleDashboard("2026-12");expect(api.get).toHaveBeenCalledWith("/people-hub/dashboard",{params:{month:"2026-12"},signal:undefined});});
it("preserves backend errors and rejects missing data",async()=>{const error={success:false,error:{status:403}};vi.mocked(api.get).mockResolvedValueOnce({data:error}).mockResolvedValueOnce({data:{success:true,data:null}});await expect(getPeopleDashboard()).rejects.toEqual(error);await expect(getPeopleDashboard()).rejects.toThrow("unavailable");});
