import {api} from "@/lib/api";
import {expenseHubService} from "@/services/expense-hub";
import {loanHubService} from "@/services/loan-hub";
import {getComplianceSummary} from "@/services/compliance-summary.service";
import {unwrapDashboard,type DashboardSnapshot,type DashboardFilters} from "@/types/module-dashboard";
export type DashboardModule="expense"|"leave"|"loan"|"compliance"|"pay";
export async function getModuleDashboard(module:DashboardModule,filters:DashboardFilters,signal?:AbortSignal):Promise<DashboardSnapshot>{
 if(module==="expense")return expenseHubService.dashboard(filters,signal);
 if(module==="loan")return loanHubService.dashboard(filters,signal);
 if(module==="compliance")return getComplianceSummary(signal,filters.month);
 const path=module==="leave"?"/leave-ease/dashboard":"/pay-edge/dashboard";
 const {data}=await api.get<{success:boolean;data:DashboardSnapshot}>(path,{params:filters,signal});
 return unwrapDashboard(data);
}
