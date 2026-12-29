export interface TeamPerson {
  uuid: string;
  employee_code: string;
  name: string;
  department?: string | null;
  designation?: string | null;
  avatar_url?: string | null;
  initials?: string;
  reporting_level?: 'direct' | 'indirect' | string;
}

export interface TeamPunch {
  uuid: string;
  punched_at: string;
  punch_type: string;
  lat: number | null;
  lng: number | null;
  is_geofence_valid: boolean | null;
  mock_location: boolean;
}

export interface TeamAttendance {
  employee: TeamPerson;
  attendance_date: string;
  status: string | null;
  first_in: string | null;
  last_out: string | null;
  work_minutes: number | null;
  overtime_minutes: number | null;
  late_minutes: number | null;
  is_geofence_valid: boolean | null;
  geofence_violation_meters: number | null;
  is_regularized: boolean;
  last_punch: TeamPunch | null;
}

export interface TeamManager extends TeamPerson {
  subordinate_count: number;
  is_self: boolean;
}

export interface TeamEnvelope<T> { success: boolean; message: string; data: T }
export interface TeamPagination {current_page:number;last_page:number;per_page:number;total:number;from:number|null;to:number|null}
export interface TeamScopeMeta {date:string;timezone?:string;recursive:boolean;viewing_team_of?:TeamPerson|null;drill_path?:TeamPerson[]}
export interface TeamManagersResponse extends TeamEnvelope<TeamManager[]> {meta:TeamPagination}
export interface TeamAttendanceResponse extends TeamEnvelope<TeamAttendance[]> {
  meta: TeamPagination & TeamScopeMeta & {team_size:number};
  available_managers?: TeamManager[];
}
export interface TeamSummary {
  date: string;
  team_size: number;
  present: number;
  late: number;
  absent: number;
  on_leave: number;
  not_marked: number;
  checked_in: number;
}
export interface TeamLocation { employee: TeamPerson; last_punch: TeamPunch | null }
export interface TeamLocationsResponse extends TeamEnvelope<TeamLocation[]> {
  meta: TeamPagination & TeamScopeMeta & {pins_count:number};
}
export interface TeamMemberDetail {
  employee: TeamPerson;
  attendance_date: string;
  status: string | null;
  first_in: string | null;
  last_out: string | null;
  work_minutes: number | null;
  late_minutes: number | null;
  is_geofence_valid: boolean | null;
  punches: TeamPunch[];
}
export interface TeamFilters { date: string; recursive: boolean; employee_uuid?: string;page?:number;per_page?:number;search?:string;status?:string }
