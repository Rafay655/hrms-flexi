"use client";

import {motion,AnimatePresence,useReducedMotion} from "framer-motion";
import {useState,useEffect,type ReactNode} from "react";
import {ArrowUpRight,CalendarCheck2,CheckCheck,Layers3,UsersRound,Wallet,Pause,Play} from "lucide-react";

const features=[
 {title:"People, connected",description:"Employee records and everyday HR, together.",icon:UsersRound},
 {title:"Attendance, organised",description:"Shifts, punches and time off in one flow.",icon:CalendarCheck2},
 {title:"Payroll, simplified",description:"From salary structures to payroll review.",icon:Wallet},
 {title:"Work, moving",description:"Clear requests, approvals and next steps.",icon:CheckCheck},
];

const headlines=[{first:'Less busywork.',second:'More people.'},{first:'Less admin.',second:'More impact.'},{first:'People first.',second:'Work, simplified.'},{first:'One workspace.',second:'Every workday.'}];
function TextReveal({children,delay=0,className}:{children:ReactNode;delay?:number;className?:string}){
 const reduced=useReducedMotion();
 return <motion.span className={`inline-block ${className??''}`} initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.45,delay:reduced?0:delay,ease:[.22,1,.36,1]}}>{children}</motion.span>;
}

export default function LoginWelcomePanel(){
 const [loop,setLoop]=useState(true);
 const reduced=useReducedMotion();
 const [headline,setHeadline]=useState(0);
 useEffect(()=>{if(!loop||reduced)return;const timer=setInterval(()=>{if(!document.hidden)setHeadline(value=>(value+1)%headlines.length);},5000);return()=>clearInterval(timer);},[loop,reduced]);
 return <div className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-brand-800 p-7 font-sidebar text-white shadow-lg xl:p-10 [@media(max-height:800px)]:p-6">
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(238,194,147,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(92,84,144,0.45),transparent_60%)]"/>
  <div aria-hidden="true" className="pointer-events-none absolute -right-44 top-16 size-[440px] rounded-full border border-white/[0.045]"/>
  <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-28 size-[340px] rounded-full border border-white/[0.045]"/>
  <header className="relative flex flex-wrap items-center justify-between gap-4">
   <div className="flex items-center gap-3"><div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-lg font-semibold text-brand-800">F</div><div><p className="text-[15px] font-semibold tracking-tight">Flexi HRMS</p><p className="mt-1 text-[11px] tracking-wide text-white/55">People · Payroll · Operations</p></div></div>
   <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-white/70"><Layers3 className="size-3.5" aria-hidden="true"/>One workspace</span>
  </header>
  <div className="relative flex flex-1 flex-col justify-center py-10 xl:py-12 [@media(max-height:800px)]:py-5">
   <div className="mb-5 flex items-center gap-2.5"><span className="h-px w-7 bg-brand-500/70"/><p className="text-[11px] font-medium uppercase tracking-[0.18em] text-brand-500"><TextReveal delay={.05}>Your everyday HR, connected</TextReveal></p></div>
   <h1 aria-live="off" className="relative min-h-[2.3em] text-[clamp(32px,3.2vw,52px)] font-semibold leading-[1.14] tracking-[-0.035em] [@media(max-height:800px)]:text-[34px]"><AnimatePresence mode="wait" initial={false}><motion.span key={headline} className="block" initial={reduced?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={reduced?undefined:{opacity:0,y:-6}} transition={{duration:reduced?0:.25,ease:[.22,1,.36,1]}}><span className="block">{headlines[headline].first}</span><span className="block text-brand-500">{headlines[headline].second}</span></motion.span></AnimatePresence></h1>
   <p className="mt-5 max-w-[42ch] text-[13px] leading-6 text-white/65 xl:text-sm xl:leading-7 [@media(max-height:800px)]:mt-3 [@media(max-height:800px)]:text-[12px] [@media(max-height:800px)]:leading-5"><TextReveal delay={.34}>Bring your people, time and payroll into one connected workspace. A clearer way to manage the workday.</TextReveal></p>
   <div className="mt-8 grid grid-cols-2 gap-3 xl:mt-10 xl:gap-4 [@media(max-height:800px)]:mt-5">{features.map((feature,index)=><div key={feature.title} className="min-w-0 rounded-lg border border-white/10 bg-white/[0.035] p-4 transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.065] motion-reduce:transition-none xl:p-5 [@media(max-height:800px)]:p-3"><feature.icon className="mb-3 size-[18px] text-brand-500" strokeWidth={1.65} aria-hidden="true"/><h2 className="text-[13px] font-medium leading-5 text-white/95"><TextReveal delay={.4+index*.06}>{feature.title}</TextReveal></h2><p className="mt-1.5 text-[12px] leading-5 text-white/55"><TextReveal delay={.46+index*.06}>{feature.description}</TextReveal></p></div>)}</div>
  </div>
  <footer className="relative border-t border-white/10 pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-3"><p className="text-[11px] text-white/45">One connected HR workspace.</p>{!reduced&&<button type="button" onClick={()=>setLoop(value=>!value)} className="inline-flex items-center gap-1.5 rounded px-1 py-1 text-[11px] text-white/55 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500" aria-label={loop?"Pause headline animation":"Play headline animation"}>{loop?<Pause className="size-3" aria-hidden="true"/>:<Play className="size-3" aria-hidden="true"/>}{loop?"Pause motion":"Play motion"}</button>}</div><div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-white/65"><span>People Hub</span><span className="size-1 rounded-full bg-brand-500/60" aria-hidden="true"/><span>TimeSync</span><span className="size-1 rounded-full bg-brand-500/60" aria-hidden="true"/><span>PayEdge</span><ArrowUpRight className="size-3.5 text-brand-500" aria-hidden="true"/></div></div></footer>
 </div>;
}
