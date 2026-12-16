"use client";
import {useState} from 'react';
import {api} from '@/lib/api';
import {useEmployeeFilePreview} from '@/hooks/use-employee-file-preview';
import {Avatar,AvatarImage,AvatarFallback} from '@/components/ui/avatar';

export function employeePhotoUrl(value:string|null|undefined){
 const source = value?.trim();
 if (!source) return '';
 try {
  const origin = typeof window === 'undefined' ? undefined : window.location.origin;
  const base = api.defaults.baseURL ? new URL(api.defaults.baseURL, origin) : undefined;
  const storage = new URL('/storage/',base?.origin??origin).href;
  const relative = !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(source);
  const path = source.replace(/^\/+/, '');
  if (relative && !/^(?:api\/|people-hub\/)/.test(path)) {
   const url = new URL(path.replace(/^storage\//, ''), storage);
   return url.href.startsWith(storage) ? url.href : '';
  }
  const root = relative && path.startsWith('people-hub/') && base
   ? base.href.replace(/\/$/, '') + '/'
   : base?.origin ?? origin;
  const url = new URL(relative && path.startsWith('people-hub/') ? path : source, root);
  if (url.pathname.endsWith('/people-hub/ess/dashboard/employee-photo') && url.origin !== base?.origin) return '';
  return ['http:', 'https:', 'blob:'].includes(url.protocol) ? url.href : '';
 } catch {
  return '';
 }
}
/** Prefer the employee photo, then the signed-in session photo, then initials. */
export function EmployeeAvatar({name,photo,sessionPhoto,className='size-14',fallbackClassName='bg-brand-100 text-brand-800'}:{name:string;photo?:string|null;sessionPhoto?:string|null;className?:string;fallbackClassName?:string}){
 const secondarySource=employeePhotoUrl(sessionPhoto);const primarySource=employeePhotoUrl(photo)||secondarySource;
 const [failed,setFailed]=useState<string[]>([]);
 const primary=useEmployeeFilePreview(primarySource,0,'image');
 const useSecondary=!!primary.error||failed.includes(primarySource);
 const secondary=useEmployeeFilePreview(useSecondary&&secondarySource!==primarySource?secondarySource:'',0,'image');
 const src=useSecondary?(failed.includes(secondarySource)?'':secondary.url):primary.url;
 return <Avatar className={`rounded-full ${className}`}>
  {src&&<AvatarImage key={src} src={src} alt={name} className="rounded-full object-cover" onError={()=>setFailed(previous=>[...previous,useSecondary?secondarySource:primarySource])}/>}
  <AvatarFallback className={`rounded-full ${fallbackClassName}`}>{name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'ME'}</AvatarFallback>
 </Avatar>;
}
