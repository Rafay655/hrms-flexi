"use client";
import {useEffect,useRef} from 'react';
import {useMutation} from '@tanstack/react-query';
import {saveAttachment} from '@/services/ess-personal.service';
import {parseApiError} from '@/lib/api-error';
import {Button} from '@/components/ui/button';
export function PersonalApiError({error,onRetry}:{error:unknown;onRetry?:()=>void}){const issue=parseApiError(error);return <div role="alert" className="space-y-2 border border-destructive/20 bg-destructive/5 p-4 text-sm"><p className="font-medium">{issue.code==='ESS_EMPLOYEE_NOT_LINKED'?'Employee profile not linked':issue.status===403?'Access restricted':'Unable to complete this request'}</p><p className="text-xs leading-5">{issue.message}</p>{issue.code==='ESS_EMPLOYEE_NOT_LINKED'&&<p className="text-xs">Contact HR to link your employee profile.</p>}{Object.entries(issue.fieldErrors).map(([field,messages])=><p className="text-xs" key={field}>{messages.join(' ')}</p>)}{onRetry&&<Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</div>;}

export function usePersonalDownload(load:(uuid:string,signal?:AbortSignal)=>Promise<{blob:Blob;filename:string}>){const controller=useRef<AbortController|null>(null);const active=useRef(true);useEffect(()=>{active.current=true;return()=>{active.current=false;controller.current?.abort();};},[]);return useMutation({mutationFn:(uuid:string)=>{controller.current?.abort();controller.current=new AbortController();return load(uuid,controller.current.signal);},onSuccess:result=>{if(active.current&&!controller.current?.signal.aborted)saveAttachment(result);}});}
