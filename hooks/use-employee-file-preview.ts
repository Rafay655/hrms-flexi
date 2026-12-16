"use client";
import {useEffect,useState} from 'react';
import {api} from '@/lib/api';
import {useAppSelector} from '@/store/hooks';
import {parseApiError} from '@/lib/api-error';

/** Protected API files must be loaded with the session, never by direct browser navigation. */
export function useEmployeeFilePreview(source:string,retryKey=0,kind?:'image'){
 const token=useAppSelector(s=>s.auth.token);const company=useAppSelector(s=>s.auth.company?.id);
 const [state,setState]=useState<{source:string;scope:string;retryKey:number;url:string;error:string}>({source:'',scope:'',retryKey:0,url:'',error:''});
 const scope=`${token??''}:${company??''}`;
 useEffect(()=>{
  if(!source)return;
  const controller=new AbortController();let objectUrl='';let disposed=false;
  async function load(){
   try{
    const base=api.defaults.baseURL;
    const target=new URL(source,window.location.origin);
    const apiOrigin=base?new URL(base,window.location.origin).origin:null;
    // External/signed URLs are opened without forwarding session credentials.
    if(target.protocol==='blob:'||target.origin!==apiOrigin||(kind==='image'&&target.pathname.startsWith('/storage/'))){if(!disposed)setState({source,scope,retryKey,url:source,error:''});return;}
    const response=await api.get<Blob>(target.href,{responseType:'blob',signal:controller.signal});
    if(disposed)return;
    if(kind==='image'&&!/^image\/(jpeg|png|gif|webp)$/i.test(response.data.type))throw new Error('The server did not return a supported image.');
    if(response.data.type.includes('json')||response.data.type.includes('text/html'))throw new Error('The server did not return a file.');
    objectUrl=URL.createObjectURL(response.data);setState({source,scope,retryKey,url:objectUrl,error:''});
   }catch(error){if(!disposed&&!controller.signal.aborted)setState({source,scope,retryKey,url:'',error:parseApiError(error).message});}
  }
  void load();return()=>{disposed=true;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[source,scope,retryKey,kind]);
 return state.source===source&&state.scope===scope&&state.retryKey===retryKey?state:{url:'',error:''};
}
