"use client";
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {useSalaryRevisionImport} from '@/hooks/useSalaryRevisionImport';
import {Button} from '@/components/ui/button';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import {EmployeeUpload} from './employee-upload';
import {StudioFrame} from './studio-frame';
import type {SavedImporter} from '@/services/import-studio.service';
import type {TemplateSelection} from '@/services/employee-import.service';
export function SalaryRevisionImport({savedTemplate}:{savedTemplate?:SavedImporter}){
 const {query,allowed,available,scope}=useSalaryRevisionImport(),router=useRouter();
 const [selection,setSelection]=useState<TemplateSelection>({form_mode:savedTemplate?.form_mode??'detailed',required_only:false});
 const back=<Button asChild variant="outline"><Link href="/pay-edge/salary-assignments">Salary assignments</Link></Button>;
 if(!allowed)return <StudioFrame title="Salary revision import unavailable" description="Import salary revisions requires bulk-import and payedge.salary.manage permissions.">{back}</StudioFrame>;
 if(query.isPending)return <AppLoader label="Checking salary revision importer availability…"/>;
 if(query.isError)return <ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>;
 if(!available)return <StudioFrame title="Salary revision importer unavailable" description="The backend has not advertised salary_structures with create_only for this company. Verify deployment and your permissions.">{back}</StudioFrame>;
 if(savedTemplate&&savedTemplate.operation!=='create_only')return <StudioFrame title="Template action unavailable" description="Salary revisions require a create-only template version.">{back}</StudioFrame>;
 return <div className="space-y-4"><p className="border-l-2 border-brand-500 bg-brand-500/10 p-3 font-sidebar text-sm">Import creates pending salary revisions. Current salary assignments remain effective until separate PayEdge approval. Keep employee codes as exact text; use company salary structure names.</p><details className="border border-border p-3 font-sidebar text-sm"><summary className="cursor-pointer font-medium">Salary revision workbook rules</summary><ul className="mt-3 space-y-2 text-muted-foreground"><li>Employee Code: exact company employee code, preserved as text.</li><li>Salary Structure: a unique active company structure name.</li><li>Effective From: required; use YYYY-MM-DD.</li><li>Basic Salary / Gross Salary: nonnegative numbers; at least one must be positive.</li><li>Revision Reason: new_hire, promotion, annual_revision, correction or transfer.</li></ul></details><EmployeeUpload key={`${scope}:${savedTemplate?.template_uuid??'standard'}:${savedTemplate?.version??0}`} backLabel="Salary assignments" importType="salary_structures" operation="create_only" title="Import salary revisions" selection={selection} onSelectionChange={value=>setSelection({...value,required_only:false})} savedTemplate={savedTemplate} savedTemplateName={savedTemplate?.name} savedMapping={savedTemplate?.column_mapping} onBack={()=>router.push('/pay-edge/salary-assignments')}/></div>;
}
