'use client';

import { useInfiniteQuery,useQuery } from '@tanstack/react-query';
import { useAppSelector } from '@/store/hooks';
import { teamAttendanceService } from '@/services/team-attendance.service';
import type { TeamFilters } from '@/types/team-attendance';

function useTeamScope() {
  const company = useAppSelector(state => state.auth.company?.id);
  const user = useAppSelector(state => state.auth.user?.id);
  return ['time-sync', 'my-team', company, user];
}

export function useTeamAttendance(filters: TeamFilters, view: 'attendance' | 'locations' = 'attendance') {
  const scope = useTeamScope();
  const base = { date: filters.date, recursive: filters.recursive,employee_uuid:filters.employee_uuid };
  const locationFilters={...base,page:filters.page,per_page:filters.per_page,search:filters.search};
  const attendance = useQuery({ queryKey: [...scope, 'attendance', filters], queryFn: ({ signal }) => teamAttendanceService.attendance(filters, signal), enabled:view === 'attendance', staleTime:30_000, gcTime:0, retry: false });
  const summary = useQuery({ queryKey: [...scope, 'summary', base], queryFn: ({ signal }) => teamAttendanceService.summary(base, signal), staleTime:30_000, gcTime:0, retry: false });
  const locations = useQuery({ queryKey: [...scope, 'locations', locationFilters], queryFn: ({ signal }) => teamAttendanceService.locations(locationFilters, signal), enabled:view === 'locations', staleTime:30_000, gcTime:0, retry: false });
  return { attendance, summary, locations };
}

export function useTeamManagers(search:string,enabled:boolean){
 const scope=useTeamScope();
 return useInfiniteQuery({queryKey:[...scope,'managers',search],initialPageParam:1,queryFn:({pageParam,signal})=>teamAttendanceService.managers({page:pageParam,per_page:20,...(search?{search}:{})},signal),getNextPageParam:last=>last.meta.current_page<last.meta.last_page?last.meta.current_page+1:undefined,enabled,staleTime:30_000,gcTime:0,retry:false});
}

export function useTeamMember(uuid: string, date: string) {
  const scope = useTeamScope();
  return useQuery({ queryKey: [...scope, 'member', uuid, date], queryFn: ({ signal }) => teamAttendanceService.member(uuid, date, signal),gcTime:0, retry: false });
}
