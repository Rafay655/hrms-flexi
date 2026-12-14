"use client";
import {useCallback,useSyncExternalStore} from 'react';
import {useAppSelector} from '@/store/hooks';
import {visibleModuleIds,type RoleModuleRules} from '@/lib/connect-central/module-visibility';
import {modules} from '@/lib/sidebarData';
const event='flexi-module-visibility';
export const moduleRuleKey=(company:string)=>`flexi:role-module-preview:${company}`;
export function readModuleRules(raw:string|null):RoleModuleRules{try{const data=JSON.parse(raw??'{}');if(!data||typeof data!=='object'||Array.isArray(data))return {};return Object.fromEntries(Object.entries(data).filter(([,value])=>Array.isArray(value)&&value.every(id=>typeof id==='number')).map(([role,value])=>[role,(value as number[]).filter(id=>modules.some(module=>module.id===id))]));}catch{return {};}}
export function saveModuleRules(company:string,rules:RoleModuleRules){localStorage.setItem(moduleRuleKey(company),JSON.stringify(rules));window.dispatchEvent(new Event(event));}
function subscribe(notify:()=>void){window.addEventListener(event,notify);window.addEventListener('storage',notify);return()=>{window.removeEventListener(event,notify);window.removeEventListener('storage',notify);};}
export function useModuleVisibility(){const company=useAppSelector(s=>s.auth.company?.id)||'none';const roles=useAppSelector(s=>s.auth.roles);const snapshot=useCallback(()=>{try{return localStorage.getItem(moduleRuleKey(company));}catch{return null;}},[company]);const raw=useSyncExternalStore(subscribe,snapshot,()=>null);const rules=readModuleRules(raw);const ids=visibleModuleIds(modules.map(module=>module.id),roles,rules);return {company,rules,visible:modules.filter(module=>ids.includes(module.id))};}
