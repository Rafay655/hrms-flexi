/** Effective selections are already resolved by the server. Missing data and explicit empty lists never grant modules. */
export function visibleModuleIds(catalogue:number[],effective:{module_ids:number[]}|undefined){const ids=new Set(effective?.module_ids??[]);return catalogue.filter(id=>ids.has(id));}
