export type RoleModuleRules=Record<string,number[]>;
export function visibleModuleIds(ids:number[],roles:string[],rules:RoleModuleRules){if(!roles.length||roles.some(role=>!Object.hasOwn(rules,role)))return ids;const allowed=new Set(roles.flatMap(role=>rules[role]));return ids.filter(id=>allowed.has(id));}
