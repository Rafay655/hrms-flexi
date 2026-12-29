import { api } from '@/lib/api';
import type { TeamAttendanceResponse, TeamEnvelope, TeamFilters, TeamLocationsResponse, TeamMemberDetail, TeamSummary,TeamManagersResponse } from '@/types/team-attendance';

const ROOT = '/time-sync/attendance/team';
function checked<T extends { success: boolean; message: string }>(response: T): T {
  if (!response.success) throw new Error(response.message || 'Team attendance is unavailable.');
  return response;
}
function scope({date,recursive,employee_uuid}:TeamFilters){return {date,recursive:recursive?1:0,...(employee_uuid?{employee_uuid}:{})};}
function listing(filters:TeamFilters){return {...scope(filters),page:filters.page??1,per_page:filters.per_page??20,...(filters.search?{search:filters.search}:{})};}

export const teamAttendanceService = {
  async attendance(filters: TeamFilters, signal?: AbortSignal) {
    const params = {...listing(filters),...(filters.status?{status:filters.status}:{})};
    return checked((await api.get<TeamAttendanceResponse>(ROOT, { params, signal })).data);
  },
  async summary(filters: TeamFilters, signal?: AbortSignal) {
    return checked((await api.get<TeamEnvelope<TeamSummary>>(`${ROOT}/summary`, { params: scope(filters), signal })).data);
  },
  async locations(filters: TeamFilters, signal?: AbortSignal) {
    return checked((await api.get<TeamLocationsResponse>(`${ROOT}/locations`, { params: listing(filters), signal })).data);
  },
  async managers(params:{page:number;per_page:number;search?:string},signal?:AbortSignal){
    return checked((await api.get<TeamManagersResponse>(`${ROOT}/managers`,{params,signal})).data);
  },
  async member(uuid: string, date: string, signal?: AbortSignal) {
    return checked((await api.get<TeamEnvelope<TeamMemberDetail>>(`${ROOT}/${encodeURIComponent(uuid)}`, { params: { date }, signal })).data);
  },
};
