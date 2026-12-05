"use client";
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, RefreshCw, Download, SlidersHorizontal, ChevronDown, Eye, Pencil, Trash2 } from 'lucide-react';
import { useEmployees } from '@/hooks/useEmployees';
import { api } from '@/lib/api';
import { showApiError } from '@/lib/error-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import SearchableSelect from '@/components/ui/searchable-select';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { primary, Modal, usePagination } from '@/components/shared/directory-ui';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton, type ListingColumn } from '@/components/shared/listing-ui';
import { mapEmployeeToRow, formatDate, getStatusConfig, STATUS_CONFIG, type ApiOnboardingEmployee, type EmployeeRow } from '@/lib/employee-directory';

export default function EmployeeListing() {
  const router = useRouter();
  const client = useQueryClient();
  const query = useEmployees<ApiOnboardingEmployee>({ per_page: 1000, detailed: 1 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [mode, setMode] = useState('');
  const [deleting, setDeleting] = useState<EmployeeRow | null>(null);
  const employees = useMemo(() => (query.data ?? []).map((row, index) => mapEmployeeToRow(row, index + 1)), [query.data]);
  const term = search.trim().toLowerCase();
  const filtered = employees.filter(row => (!status || row.status.toLowerCase() === status) && (!mode || row.form_mode === mode) && (!term || [row.name, row.emp_code, row.email, row.phone, row.department, row.designation, row.manager].join(' ').toLowerCase().includes(term)));
  const pagination = usePagination(filtered, 20);
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/people-hub/onboarding/${id}`),
    onSuccess: () => { toast.success('Employee draft deleted'); setDeleting(null); void client.invalidateQueries({ queryKey: ['employees'] }); },
    onError: (error: unknown) => showApiError(error),
  });
  function exportCSV() {
    const lines = [['Employee', 'Employee Code', 'Department', 'Designation', 'Email', 'Phone', 'Joining Date', 'Status', 'Mode'], ...filtered.map(row => [row.name, row.emp_code, row.department, row.designation, row.email, row.phone, row.join_date ?? '', row.status, row.form_mode])];
    const csv = lines.map(row => row.map(value => `"${String(value).replace(/^[=+@\t\r-]/, "'$&").replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = 'employees.csv'; link.click(); URL.revokeObjectURL(url);
  }
  const columns: ListingColumn<EmployeeRow>[] = [
    {key:'sr',label:'SR',className:'w-16',render:(_,index)=>pagination.first+index},
    {key:'employee',label:'Employee',render:row=><div className="min-w-48"><p className="font-medium text-brand-900">{row.name}</p><p className="mt-1 text-xs text-gray-500">{row.emp_code} · <span className="capitalize">{row.form_mode}</span></p></div>},
    {key:'department',label:'Department / Designation',render:row=><div><p>{row.department}</p><p className="mt-1 text-xs text-gray-500">{row.designation}</p></div>},
    {key:'contact',label:'Contact',render:row=><div><p>{row.email}</p><p className="mt-1 text-xs text-gray-500">{row.phone}</p></div>},
    {key:'joining',label:'Joining date',className:'whitespace-nowrap',render:row=>formatDate(row.join_date)},
    {key:'status',label:'Status',render:row=>{const badge=getStatusConfig(row.status);return <Badge variant="outline" className={`rounded-none whitespace-nowrap text-xs ${badge.classes}`}>{badge.label}</Badge>;}},
    {key:'actions',label:'Actions',className:'w-20 text-center',render:row=><ListingActions label={row.name} actions={[{label:'View details',icon:<Eye className="size-4"/>,onSelect:()=>router.push(`/people-hub/employees/${encodeURIComponent(row.id)}`)},{label:'Edit',icon:<Pencil className="size-4"/>,onSelect:()=>router.push(`/people-hub/onboarding/${row.id}`)},{label:'Delete',icon:<Trash2 className="size-4"/>,onSelect:()=>{remove.reset();setDeleting(row);}}]}/>},
  ];
  return <ListingPage title="Employee Directory" search={search} onSearch={value=>{setSearch(value);pagination.setPage(1);}} searchPlaceholder="Search employees, codes or department…">
    <div className="border border-gray-200 bg-white"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter{(status||mode)&&<span className="bg-brand-100 px-1 text-xs">{Number(Boolean(status))+Number(Boolean(mode))}</span>}<ChevronDown className="size-3"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter employees</h2><div className="space-y-1.5"><label className="block text-xs">Status</label><SearchableSelect aria-label="Employee status filter" widthClass="w-full" value={status} allLabel="All statuses" options={Object.entries(STATUS_CONFIG).map(([value,item])=>({value,label:item.label}))} onChange={value=>{setStatus(value);pagination.setPage(1);}}/></div><div className="space-y-1.5"><label className="block text-xs">Onboarding mode</label><SearchableSelect aria-label="Onboarding mode filter" widthClass="w-full" value={mode} allLabel="All modes" options={[{value:'quick',label:'Quick'},{value:'detailed',label:'Detailed'}]} onChange={value=>{setMode(value);pagination.setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('');setMode('');pagination.setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh employees" title="Refresh employees" variant="ghost" size="icon" className="size-8 rounded-none" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className={`size-3.5 ${query.isFetching?'animate-spin':''}`}/></Button></>} actions={<><Button variant="outline" className={listingButton} disabled={!filtered.length||query.isFetching} onClick={exportCSV}><Download className="size-4"/>Export filtered</Button><Button className={`${listingButton} bg-brand-800 text-white`} onClick={()=>router.push('/people-hub/onboarding')}><Plus className="size-4"/>Add employee</Button></>}/>
    {query.isError&&<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>}
    <ListingTable columns={columns} rows={query.isError?[]:pagination.rows} rowKey={row=>row.id} empty={query.isError?'Employee records could not be loaded.':'No employees match your search and filters.'} loading={query.isPending?<AppLoader label="Loading employees…"/>:undefined}/>
    <ListingPagination page={pagination.page} pages={pagination.pages} total={pagination.total} count={pagination.rows.length} size={pagination.size} onPage={pagination.setPage} onSize={pagination.setSize} disabled={query.isFetching||query.isError}/></div>
    {deleting && <Modal title="Delete employee draft" description={deleting.name} busy={remove.isPending} onClose={() => setDeleting(null)} footer={<><Button variant="outline" disabled={remove.isPending} onClick={() => setDeleting(null)}>Cancel</Button><Button className="bg-red-600 text-white hover:bg-red-700" disabled={remove.isPending} onClick={() => remove.mutate(deleting.id)}>{remove.isPending ? 'Deleting…' : 'Delete'}</Button></>}><p className="text-sm text-gray-600">Delete this employee onboarding record? This cannot be undone.</p>{!!remove.error && <ApiErrorState error={remove.error} />}</Modal>}
  </ListingPage>;
}
