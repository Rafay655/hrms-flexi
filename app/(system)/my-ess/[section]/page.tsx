import {EssExitPage} from "../exit-page";
import {EssPayslipPage} from "../personal-pages/payslip";
import {EssDocumentsPage} from "../personal-pages/documents";
import {EssAssetsPage} from "../personal-pages/assets";
import {EssTicketsPage} from "../personal-pages/tickets";
import Link from "next/link";
import {notFound} from "next/navigation";
import {EssRequestTracker} from "../request-tracker";
import {EssSection} from "../workspace";
import {EssSchedulePage} from "../schedule-page";
import {EssLeavePage} from "../leave-page";
import {EssAttendancePage} from "../attendance-page";
export default async function Page({params}:{params:Promise<{section:string}>}){const {section}=await params;if(!["exit","profile","requests","attendance","leave","schedule","payslip","documents","assets","tickets","services","assistant","help"].includes(section))notFound();if(["services","assistant","help"].includes(section))return <section className="rounded-lg border border-border bg-background p-8 font-sidebar"><h1 className="text-xl font-semibold text-primary">Service currently unavailable</h1><p className="mt-3 text-sm text-muted-foreground">This employee service is disabled for now.</p><Link href="/my-ess" className="mt-5 inline-block text-sm font-medium text-primary underline">Back to My workspace</Link></section>;if(section==="exit")return <EssExitPage/>;if(section==="payslip")return <EssPayslipPage/>;if(section==="documents")return <EssDocumentsPage/>;if(section==="assets")return <EssAssetsPage/>;if(section==="tickets")return <EssTicketsPage/>;if(section==="schedule")return <EssSchedulePage/>;if(section==="leave")return <EssLeavePage/>;if(section==="attendance")return <EssAttendancePage/>;if(section==="requests")return <EssRequestTracker/>;return <EssSection section={section}/>;}
