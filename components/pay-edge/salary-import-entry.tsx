"use client";
import Link from 'next/link';
import {FileUp} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useSalaryRevisionImport,SALARY_IMPORT_URL} from '@/hooks/useSalaryRevisionImport';
export function SalaryRevisionImportEntry(){
 const {query,allowed,available}=useSalaryRevisionImport();
 if(!allowed)return null;
 if(query.isError)return <Button variant="outline" size="sm" onClick={()=>void query.refetch()}>Retry import availability</Button>;
 if(!available||query.isFetching)return null;
 return <Button asChild variant="outline"><Link href={SALARY_IMPORT_URL}><FileUp className="size-4"/>Import salary revisions</Link></Button>;
}
