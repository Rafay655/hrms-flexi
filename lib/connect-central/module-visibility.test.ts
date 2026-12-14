import {expect,it} from 'vitest';
import {visibleModuleIds} from './module-visibility';
it('uses the canonical server selection',()=>expect(visibleModuleIds([1,9,40],{module_ids:[40]})).toEqual([40]));
it('keeps an explicitly empty list empty',()=>expect(visibleModuleIds([1,9,40],{module_ids:[]})).toEqual([]));
it('does not grant modules before loading server data',()=>expect(visibleModuleIds([1,9,40],undefined)).toEqual([]));
it('ignores modules without a supported frontend identity',()=>expect(visibleModuleIds([9,40],{module_ids:[40,999]})).toEqual([40]));
