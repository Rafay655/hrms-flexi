import {notFound} from "next/navigation";
import {EssRequestTracker} from "../request-tracker";
import {EssSection} from "../workspace";
import {EssSchedulePage} from "../schedule-page";
import {EssLeavePage} from "../leave-page";
import {EssAttendancePage} from "../attendance-page";
export default async function Page({params}:{params:Promise<{section:string}>}){const {section}=await params;if(!["profile","requests","attendance","leave","schedule","payslip","documents","assets","tickets","services","assistant","help"].includes(section))notFound();if(section==="schedule")return <EssSchedulePage/>;if(section==="leave")return <EssLeavePage/>;if(section==="attendance")return <EssAttendancePage/>;if(section==="requests")return <EssRequestTracker/>;return <EssSection section={section}/>;}
