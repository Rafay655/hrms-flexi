"use client";
import {useState} from 'react';
import {api} from '@/lib/api';
import {useEmployeeFilePreview} from '@/hooks/use-employee-file-preview';
import {Avatar,AvatarImage,AvatarFallback} from '@/components/ui/avatar';

export function employeePhotoUrl(value:string|null|undefined){
 if(!value?.trim())return '';
 try{const url=new URL(value.trim(),api.defaults.baseURL?new URL(api.defaults.baseURL,window.location.origin).origin:window.location.origin);return ['http:','https:','blob:'].includes(url.protocol)?url.href:'';}catch{return '';}
}
/** Prefer the employee photo, then the signed-in session photo, then initials. */
export function EmployeeAvatar({name,photo,sessionPhoto,className='size-14',fallbackClassName='bg-brand-100 text-brand-800'}:{name:string;photo?:string|null;sessionPhoto?:string|null;className?:string;fallbackClassName?:string}){
 const primarySource=employeePhotoUrl(photo||sessionPhoto);const secondarySource=employeePhotoUrl(sessionPhoto);
 const [failed,setFailed]=useState<string[]>([]);
 const primary=useEmployeeFilePreview(primarySource);
 const useSecondary=!!primary.error||failed.includes(primarySource);
 const secondary=useEmployeeFilePreview(useSecondary&&secondarySource!==primarySource?secondarySource:'');
 const src=useSecondary?(failed.includes(secondarySource)?'':secondary.url):primary.url;
 return <Avatar className={`rounded-full ${className}`}>
  {src&&<AvatarImage key={src} src={src} alt={name} className="rounded-full object-cover" onError={()=>setFailed(previous=>[...previous,useSecondary?secondarySource:primarySource])}/>}
  <AvatarFallback className={`rounded-full ${fallbackClassName}`}>{name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'ME'}</AvatarFallback>
 </Avatar>;
}
