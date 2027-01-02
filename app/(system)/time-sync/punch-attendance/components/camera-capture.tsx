"use client";
import {useEffect,useRef,useState} from 'react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {AppLoader} from '@/components/ui/app-loader';
export function cameraErrorMessage(error:unknown){
 const name=error instanceof Error?error.name:(error as {name?:string})?.name;
 if(name==='NotFoundError'||name==='DevicesNotFoundError')return 'No camera was found. Connect a camera to record attendance.';
 if(name==='NotAllowedError'||name==='PermissionDeniedError')return 'Camera access was denied. Allow camera access in your browser to record attendance.';
 if(name==='NotReadableError'||name==='TrackStartError')return 'Your camera is unavailable or being used by another application. Close it and try again.';
 if(name==='SecurityError')return 'Camera access is blocked by your browser or company policy.';
 return 'Unable to open your camera. Check the camera connection and browser permissions, then try again.';
}
export function CameraCapture({onCapture,onCancel,actionLabel="clock in"}:{onCapture:(file:File)=>void;onCancel:()=>void;actionLabel?:string}){
 const video=useRef<HTMLVideoElement>(null),streamRef=useRef<MediaStream|null>(null),captureLock=useRef(false);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[capturing,setCapturing]=useState(false);
 useEffect(()=>{
  let active=true;
  async function open(){
   if(!navigator.mediaDevices?.getUserMedia){setError('Camera access is unavailable. Use HTTPS or localhost in a supported browser with a connected camera.');return;}
   try{const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});
    if(!active){stream.getTracks().forEach(track=>track.stop());return;}
    streamRef.current=stream;
    if(video.current){video.current.srcObject=stream;await video.current.play();}
   }catch(issue){if(active)setError(cameraErrorMessage(issue));}
  }
  void open();
  return()=>{active=false;streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;};
 },[]);
 function capture(){
  const source=video.current;if(captureLock.current||!source||!ready||!source.videoWidth)return;
  captureLock.current=true;setCapturing(true);
  const canvas=document.createElement('canvas');canvas.width=source.videoWidth;canvas.height=source.videoHeight;
  const context=canvas.getContext('2d');
  if(!context){captureLock.current=false;setCapturing(false);setError('Unable to capture the photo. Please close the camera and try again.');return;}
  context.drawImage(source,0,0);
  canvas.toBlob(blob=>{if(!streamRef.current)return;if(!blob){captureLock.current=false;setCapturing(false);setError('Unable to capture the photo. Please try again.');return;}
   onCapture(new File([blob],`clock-in-${Date.now()}.jpg`,{type:'image/jpeg'}));
  },'image/jpeg',0.85);
 }
 return <Dialog open onOpenChange={open=>{if(!open)onCancel();}}><DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none sm:max-w-xl"><DialogHeader><DialogTitle>Attendance photo</DialogTitle><DialogDescription>Position your face in the frame, then capture your photo to continue {actionLabel}.</DialogDescription></DialogHeader>
 <div className="relative overflow-hidden border border-border bg-muted"><video ref={video} autoPlay muted playsInline onLoadedData={()=>setReady(true)} className="aspect-video w-full -scale-x-100 object-cover"/>{!ready&&!error&&<div className="absolute inset-0 flex items-center justify-center bg-background"><AppLoader label="Opening camera…"/></div>}</div>
 {error&&<p role="alert" className="border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
 <DialogFooter><Button variant="outline" onClick={onCancel}>Cancel</Button><Button disabled={!ready||!!error||capturing} onClick={capture}>{capturing?'Capturing…':`Capture & ${actionLabel}`}</Button></DialogFooter></DialogContent></Dialog>;
}
