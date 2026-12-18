/** UI prototype only. These capabilities are not backend permission grants. */
export const ACCESS_ACTIONS = ["view", "create", "edit", "delete", "approve", "export"] as const;
export type AccessAction = typeof ACCESS_ACTIONS[number];
export const ACTION_LABELS: Record<AccessAction,string> = {view:"View",create:"Add",edit:"Edit",delete:"Delete",approve:"Approve",export:"Export"};
export type CataloguePage = {id:string;name:string;group:string;path?:string;available:boolean;actions:AccessAction[];mappingPending:boolean};
export type CatalogueModule = {id:string;name:string;admin:boolean;pages:CataloguePage[]};
export type PreviewPolicy = {modules:string[];pages:Record<string,AccessAction[]>};
type MenuNode = {id:number;title:string;pathname?:string;disabled?:boolean;subMenu?:MenuNode[]};
type ModuleNode = {id:number;name:string;admin:boolean;Menu:MenuNode[]};

// Only known screens receive editing columns. This is a UI inventory, not a new permission registry.
const actionsFor: Record<string,AccessAction[]> = {
 "/people-hub/employees":["view","create","edit","delete","export"],
 "/people-hub/onboarding":["view","create","edit"],
 "/people-hub/profile-change-requests":["view","approve"],
 "/connect-central/access":["view","create","edit","delete"],
 "/connect-central/access/permissions":["view","create","edit","delete"],
 "/connect-central/access/modules":["view","edit"],
 "/connect-central/access/locks":["view","edit"],
 "/connect-central/policies":["view","edit"],
 "/connect-central/policies/password":["view","edit"],
 "/flexi-hq/form-builder":["view","create","edit","delete"],
 "/flexi-hq/validation-catalog":["view","create","edit","delete"],
 "/flexi-import/templates":["view","create","edit"],
 "/flexi-import/batches":["view"],
 "/ams/categories":["view","create","edit","delete"],
 "/ams/vendors":["view","create","edit","delete"],
 "/ams/assets":["view","create","edit","delete"],
 "/ams/assignments":["view","create","edit"],
 "/ams/maintenance":["view","create","edit","delete"],
 "/ams/disposals":["view","create","approve"],
 "/ams/licenses":["view","create","edit","delete"],
 "/ams/settings":["view","edit"],
 "/ams/reports":["view","export"],
 "/flexi-desk/tickets":["view","create","delete"],
 "/flexi-desk/grievances":["view","create"],
 "/flexi-desk/knowledge-base":["view","create","edit"],
 "/flexi-desk/settings/categories":["view","create","edit","delete"],
 "/flexi-desk/settings/routing":["view","create","edit","delete"],
 "/flexi-desk/settings/sla":["view","create","edit","delete"],
 "/flexi-desk/reports":["view","export"],
};
export function buildAccessCatalogue(modules:ModuleNode[]):CatalogueModule[] {
 return modules.map(workspace=>{
  const pages:CataloguePage[]=[];
  function visit(nodes:MenuNode[],group:string,parentDisabled=false){for(const node of nodes){const disabled=parentDisabled||!!node.disabled;const children=node.subMenu??[];
   if(node.pathname&&!node.pathname.startsWith("/connect-central/access/role-access-preview")){const actions=actionsFor[node.pathname];pages.push({id:`${workspace.id}:${node.pathname??`${node.id}:${node.title}`}`,name:node.title,group,path:node.pathname,available:!disabled,actions:actions??["view"],mappingPending:!actions});}
   else if(!children.length&&!node.pathname){pages.push({id:`${workspace.id}:${node.pathname??`${node.id}:${node.title}`}`,name:node.title,group,available:false,actions:[],mappingPending:true});}
   if(children.length)visit(children,group?`${group} / ${node.title}`:node.title,disabled);
  }}
  visit(workspace.Menu,"");return {id:String(workspace.id),name:workspace.name,admin:workspace.admin,pages:[...new Map(pages.map(page=>[page.id,page])).values()]};
 });
}
export const emptyPolicy=():PreviewPolicy=>({modules:[],pages:{}});
export function setModuleAccess(policy:PreviewPolicy,workspace:CatalogueModule,enabled:boolean):PreviewPolicy {
 const pages={...policy.pages};if(!enabled)for(const page of workspace.pages)delete pages[page.id];
 return {modules:enabled?[...new Set([...policy.modules,workspace.id])]:policy.modules.filter(id=>id!==workspace.id),pages};
}
export function setPageAction(policy:PreviewPolicy,workspace:CatalogueModule,page:CataloguePage,action:AccessAction,enabled:boolean):PreviewPolicy {
 if(!page.available||!page.actions.includes(action))return policy;
 const current=policy.pages[page.id]??[];
 const next=enabled?[...new Set<AccessAction>([...current,"view",action])]:action==="view"?[]:current.filter(value=>value!==action);
 const pages={...policy.pages};if(next.length)pages[page.id]=ACCESS_ACTIONS.filter(value=>next.includes(value));else delete pages[page.id];
 return {modules:enabled?[...new Set([...policy.modules,workspace.id])]:policy.modules,pages};
}
export function setModuleViews(policy:PreviewPolicy,workspace:CatalogueModule,enabled:boolean):PreviewPolicy {
 return workspace.pages.filter(page=>page.available).reduce((draft,page)=>setPageAction(draft,workspace,page,"view",enabled),policy);
}
export function accessSummary(policy:PreviewPolicy,catalogue:CatalogueModule[]) {
 const enabled=catalogue.filter(workspace=>policy.modules.includes(workspace.id));const pages=enabled.flatMap(workspace=>workspace.pages).filter(page=>page.available&&(policy.pages[page.id]??[]).includes("view"));
 return {modules:enabled.length,pages:pages.length,actions:pages.reduce((sum,page)=>sum+(policy.pages[page.id]??[]).filter(action=>action!=="view").length,0)};
}
export function policyChanges(saved:PreviewPolicy,draft:PreviewPolicy,catalogue:CatalogueModule[]) {
 const changes:{label:string;before:boolean;after:boolean}[]=[];
 for(const workspace of catalogue){const before=saved.modules.includes(workspace.id),after=draft.modules.includes(workspace.id);if(before!==after)changes.push({label:`${workspace.name} / Module access`,before,after});for(const page of workspace.pages)for(const action of page.actions){const before=!!saved.pages[page.id]?.includes(action),after=!!draft.pages[page.id]?.includes(action);if(before!==after)changes.push({label:`${workspace.name} / ${page.name} / ${ACTION_LABELS[action]}`,before,after});}}
 return changes;
}
export const DEMO_ROLES=[
 {id:"hr-manager",name:"HR Manager",note:"Employee administration and HR operations.",modules:["PeopleHub","FlexiHQ","LeaveEase","Flexi Import"]},
 {id:"hr-officer",name:"HR Officer",note:"Day-to-day employee records and HR support.",modules:["PeopleHub","LeaveEase"]},
 {id:"finance",name:"Finance Officer",note:"Payroll, loans, expenses and statutory work.",modules:["PayEdge","LoanHub","ExpenseHub","Pakistan Compliance"]},
 {id:"it-admin",name:"IT Administrator",note:"Assets, service desk and security administration.",modules:["ConnectCentral","FlexiDesk","AMS"]},
 {id:"manager",name:"Team Manager",note:"Team operations and request review.",modules:["My ESS","PeopleHub","TimeSync"]},
 {id:"employee",name:"Employee",note:"Personal employee self-service.",modules:["My ESS"]},
];
const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,"");
export function initialDemoPolicies(catalogue:CatalogueModule[]):Record<string,PreviewPolicy>{return Object.fromEntries(DEMO_ROLES.map(role=>{let policy=emptyPolicy();for(const workspace of catalogue.filter(workspace=>role.modules.some(name=>normalize(name)===normalize(workspace.name)))){policy=setModuleAccess(policy,workspace,true);for(const page of workspace.pages.filter(page=>page.available).slice(0,3))policy=setPageAction(policy,workspace,page,"view",true);}return [role.id,policy];}));}
