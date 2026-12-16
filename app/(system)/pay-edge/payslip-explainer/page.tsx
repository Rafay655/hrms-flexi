"use client";
import {useState,type ReactNode} from 'react';
import {motion,useReducedMotion} from 'framer-motion';
import {PieChart,Pie,Cell,ResponsiveContainer,Tooltip} from 'recharts';
import {Briefcase,Building,TrendingUp,TrendingDown,Clock,Shield,Info,Wallet,RotateCcw,ArrowRight,ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Slider} from '@/components/ui/slider';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {listingButton} from '@/components/shared/listing-ui';
const colors=['var(--color-brand-800)','var(--color-brand-600)','var(--color-brand-500)','var(--color-brand-400)','var(--color-brand-700)'];
interface EarningComponent {
  name: string;
  amount: number;
  description: string;
  formula: string;
  statutory: boolean;
  taxable: boolean;
  icon: React.ElementType;
}

interface DeductionComponent {
  name: string;
  amount: number;
  description: string;
  formula: string;
  statutory: boolean;
  mandatory: boolean;
  icon: React.ElementType;
}

/* -------------------------------------------------------------------------- */
/*  Mock data                                                                 */
/* -------------------------------------------------------------------------- */

const earnings: EarningComponent[] = [
  {
    name: "Basic Salary",
    amount: 120000,
    description: "Fixed component and main base used for other salary calculations.",
    formula: "As per employment contract (usually 40–50% of CTC)",
    statutory: false,
    taxable: true,
    icon: Briefcase,
  },
  {
    name: "HRA (House Rent Allowance)",
    amount: 60000,
    description: "Allowance paid to support house rent expenses.",
    formula: "Based on company structure and rent rules",
    statutory: false,
    taxable: true,
    icon: Building,
  },
  {
    name: "Special Allowance",
    amount: 25000,
    description: "Flexible fixed allowance given as part of compensation.",
    formula: "Fixed amount as per company policy",
    statutory: false,
    taxable: true,
    icon: TrendingUp,
  },
  {
    name: "Overtime",
    amount: 8000,
    description: "Extra payment for additional approved working hours.",
    formula: "Hourly rate × overtime hours × overtime multiplier",
    statutory: true,
    taxable: true,
    icon: Clock,
  },
  {
    name: "Performance Bonus",
    amount: 15000,
    description: "Bonus based on performance or business targets.",
    formula: "Based on rating / company policy",
    statutory: false,
    taxable: true,
    icon: TrendingUp,
  },
];

const deductions: DeductionComponent[] = [
  {
    name: "EOBI Contribution",
    amount: 370,
    description: "Employees' Old-Age Benefits Institution statutory contribution.",
    formula: "Illustrative employee contribution: PKR 370",
    statutory: true,
    mandatory: true,
    icon: Shield,
  },
  {
    name: "Social Security (sample)",
    amount: 1000,
    description: "PESSI / SESSI / KPESSP contribution based on province of employment.",
    formula: "Illustrative deduction; applicability follows your payroll policy",
    statutory: true,
    mandatory: true,
    icon: Shield,
  },
  {
    name: "Loan Recovery",
    amount: 5000,
    description: "Monthly installment against advance or loan.",
    formula: "Fixed deduction as per agreement",
    statutory: false,
    mandatory: false,
    icon: TrendingDown,
  },
  {
    name: "Other Deductions",
    amount: 1000,
    description: "Miscellaneous approved deductions.",
    formula: "As per employee authorization / policy",
    statutory: false,
    mandatory: false,
    icon: Info,
  },
];

const totalGross=earnings.reduce((sum,item)=>sum+item.amount,0);
const totalDeductions=deductions.reduce((sum,item)=>sum+item.amount,0);
const netPay=totalGross-totalDeductions;
const money=(value:number)=>`PKR ${Math.round(value).toLocaleString('en-PK')}`;
function Panel({title,note,children}:{title:string;note?:string;children:ReactNode}){return <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-background"><header className="border-b border-border px-5 py-4"><h2 className="text-sm font-semibold text-primary">{title}</h2>{note&&<p className="mt-1 text-xs leading-5 text-muted-foreground">{note}</p>}</header><div className="p-5">{children}</div></section>;}
function Breakdown({title,items,reduced}:{title:string;items:(EarningComponent|DeductionComponent)[];reduced:boolean}){const total=items.reduce((sum,item)=>sum+item.amount,0);return <Panel title={title} note="Select a component below to explore its explanation."><div className="grid items-center gap-5 sm:grid-cols-[180px_1fr]"><div role="img" aria-label={`${title}: ${money(total)}`} className="relative h-44"><ResponsiveContainer width="100%" height="100%" minWidth={0}><PieChart><Pie data={items.map(item=>({name:item.name,value:item.amount}))} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="90%" stroke="none" paddingAngle={3} isAnimationActive={!reduced} animationDuration={350}>{items.map((item,i)=><Cell key={item.name} fill={colors[i%colors.length]}/>)}</Pie><Tooltip formatter={value=>money(Number(value))} contentStyle={{background:'var(--background)',border:'1px solid var(--border)',borderRadius:6,fontFamily:'var(--font-poppins)',fontSize:11}}/></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-xl font-semibold text-primary">{items.length}</span><span className="mt-1 text-[10px] text-muted-foreground">Components</span></div></div><div className="space-y-3">{items.map((item,i)=><div key={item.name} className="flex items-start gap-2.5 text-xs"><span className="mt-1 size-2 shrink-0 rounded-full" style={{background:colors[i%colors.length]}}/><span className="min-w-0 flex-1 leading-5 text-muted-foreground">{item.name}</span><strong className="shrink-0 py-0.5 text-primary">{money(item.amount)}</strong></div>)}</div></div><div className="mt-5 divide-y divide-border border-t border-border">{items.map(item=><details key={item.name} className="group"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-xs font-medium text-primary focus-visible:outline-2 focus-visible:outline-primary">{item.name}<ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"/></summary><div className="space-y-2 pb-4 text-xs leading-6 text-muted-foreground"><p>{item.description}</p><p className="rounded border border-border bg-muted/20 px-3 py-2">{item.formula}</p><div className="flex flex-wrap gap-2 text-[10px]"><span className="border border-primary/10 bg-primary/5 px-2 py-0.5">{item.statutory?'Statutory · sample classification':'Company component'}</span>{'taxable' in item&&<span className="border border-border px-2 py-0.5">{item.taxable?'Taxable':'Non-taxable'}</span>}{'mandatory' in item&&<span className="border border-border px-2 py-0.5">{item.mandatory?'Mandatory · sample classification':'Policy based'}</span>}</div></div></details>)}</div></Panel>;}
export default function PayslipExplainer(){const reduced=useReducedMotion();const [basic,setBasic]=useState(120000);const [bonus,setBonus]=useState(15000);const [hours,setHours]=useState(16);const overtime=hours*(basic/208)*2;const gross=basic+60000+25000+overtime+bonus;const demoSalaryDeduction=basic*.12;const demoGrossDeduction=gross*.0075;const fixed=6200;const deductionTotal=demoSalaryDeduction+demoGrossDeduction+fixed;const net=gross-deductionTotal;const difference=net-netPay;const reset=()=>{setBasic(120000);setBonus(15000);setHours(16);};const numeric=(value:string)=>Math.max(0,Math.min(100000000,Number.isFinite(Number(value))?Number(value):0));return <div className="space-y-5 py-2 font-sidebar"><header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight text-primary">Payslip explainer</h1><p className="mt-1 text-[13px] leading-6 text-muted-foreground">A clearer look at your earnings, deductions and take-home pay.</p></div><span className="border border-brand-500/40 bg-brand-500/15 px-2.5 py-1.5 text-[10px] font-medium text-primary">Illustrative salary</span></header>
<div className="grid auto-rows-fr gap-4 sm:grid-cols-3">{[{label:'Gross earnings',value:totalGross,note:'Before deductions',icon:TrendingUp,tone:'border-primary/10 bg-primary/5'},{label:'Total deductions',value:totalDeductions,note:'From the sample breakdown',icon:TrendingDown,tone:'border-brand-400/30 bg-brand-400/15'},{label:'Net take-home',value:netPay,note:'Gross earnings less deductions',icon:Wallet,tone:'border-brand-500/40 bg-brand-500/25'}].map((item,i)=><motion.section key={item.label} initial={reduced?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.18,delay:i*.03}} className={`flex min-w-0 flex-col rounded-lg border p-5 ${item.tone}`}><div className="flex items-center justify-between gap-2"><h2 className="text-xs font-medium text-primary">{item.label}</h2><item.icon className="size-4 text-primary/60"/></div><p className="mt-4 break-words text-2xl font-semibold tracking-tight text-primary">{money(item.value)}</p><p className="mt-2 text-[11px] text-muted-foreground">{item.note}</p></motion.section>)}</div>
<Tabs defaultValue="breakdown" className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3"><TabsList className="h-10 rounded-none border border-border bg-muted/30 p-1"><TabsTrigger value="breakdown" className="rounded-none px-4 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Salary breakdown</TabsTrigger><TabsTrigger value="calculator" className="rounded-none px-4 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">What-if calculator</TabsTrigger></TabsList><p className="text-[11px] text-muted-foreground">{earnings.length} earnings · {deductions.length} deductions · PKR</p></div>
<TabsContent value="breakdown" className="space-y-4"><div className="grid gap-5 xl:grid-cols-2"><Breakdown title="Where your earnings come from" items={earnings} reduced={!!reduced}/><Breakdown title="What is deducted" items={deductions} reduced={!!reduced}/></div><div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-muted/10 px-5 py-4 text-xs"><div className="flex flex-wrap items-center gap-3"><span className="text-muted-foreground">Gross</span><strong>{money(totalGross)}</strong><span>−</span><span className="text-muted-foreground">Deductions</span><strong>{money(totalDeductions)}</strong><ArrowRight className="size-4 text-muted-foreground"/></div><div className="flex items-center gap-3"><span className="text-muted-foreground">Net pay</span><strong className="text-base text-primary">{money(netPay)}</strong></div></div></TabsContent>
<TabsContent value="calculator"><div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"><Panel title="Adjust your scenario" note="Explore the illustrative formula without changing payroll."><div className="space-y-5"><div className="grid gap-4 sm:grid-cols-2">{[{id:'scenario-basic',label:'Basic salary (PKR)',value:basic,onChange:setBasic},{id:'scenario-bonus',label:'Performance bonus (PKR)',value:bonus,onChange:setBonus}].map(item=><label key={item.id} htmlFor={item.id} className="space-y-2 text-xs font-medium text-primary">{item.label}<Input id={item.id} type="number" min={0} max={100000000} step={100} value={item.value} onChange={event=>item.onChange(numeric(event.target.value))} className="mt-2 h-10 rounded-none text-sm"/></label>)}</div><div className="rounded-lg border border-border p-4"><div className="mb-5 flex items-center justify-between gap-3"><label htmlFor="scenario-hours" className="text-xs font-medium">Overtime hours</label><span className="bg-primary/5 px-2 py-1 text-xs font-semibold text-primary">{hours}h</span></div><Slider id="scenario-hours" aria-label="Overtime hours" value={[hours]} onValueChange={values=>setHours(values[0]??0)} min={0} max={50} step={1}/><p className="mt-4 text-[11px] leading-6 text-muted-foreground">Illustrative hourly rate: {money(basic/208)} · Overtime multiplier: 2×</p></div><details className="rounded-lg border border-border bg-muted/10 p-4"><summary className="cursor-pointer text-xs font-medium text-primary">View calculator assumptions</summary><ul className="mt-3 list-disc space-y-2 pl-4 text-[11px] leading-6 text-muted-foreground"><li>House rent: {money(60000)}. Special allowance: {money(25000)}.</li><li>208 working hours; overtime uses 2× the illustrative hourly rate.</li><li>Demo deductions: 12% of basic + 0.75% of gross + {money(fixed)} fixed.</li><li>These are sample assumptions, not statutory rates or a payroll calculation.</li></ul></details><Button variant="outline" className={listingButton} onClick={reset}><RotateCcw className="size-3.5"/>Reset scenario</Button></div></Panel>
<Panel title="Your projected take-home" note="Updates as you change the scenario."><div aria-live="polite" className="rounded-lg border border-primary/10 bg-gradient-to-br from-primary/5 to-brand-500/20 p-5"><p className="text-xs text-muted-foreground">Projected net pay</p><p className="mt-3 break-words text-3xl font-semibold tracking-tight text-primary">{money(net)}</p><p className="mt-2 text-xs text-muted-foreground">{difference>=0?'+':'−'}{money(Math.abs(difference))} compared with the sample payslip</p></div><dl className="mt-5 divide-y divide-border">{[{label:'Basic salary',value:basic},{label:'House rent allowance',value:60000},{label:'Special allowance',value:25000},{label:'Overtime',value:overtime},{label:'Performance bonus',value:bonus},{label:'Projected gross',value:gross},{label:'Demo basic-based deduction (12%)',value:demoSalaryDeduction},{label:'Demo gross-based deduction (0.75%)',value:demoGrossDeduction},{label:'Fixed sample deductions',value:fixed},{label:'Total projected deductions',value:deductionTotal}].map(item=><div key={item.label} className="flex items-start justify-between gap-4 py-3 text-xs"><dt className="leading-5 text-muted-foreground">{item.label}</dt><dd className="shrink-0 font-medium text-primary">{money(item.value)}</dd></div>)}</dl><p className="mt-4 flex items-start gap-2 rounded-lg bg-muted/30 p-3 text-[11px] leading-6 text-muted-foreground"><Info className="mt-1 size-3.5 shrink-0"/>For illustration only. Actual salary, eligibility and deductions come from your approved payroll records and company policies.</p></Panel></div></TabsContent></Tabs>
</div>;}
