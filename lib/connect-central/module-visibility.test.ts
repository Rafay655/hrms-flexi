import {it,expect} from 'vitest';
import {visibleModuleIds} from './module-visibility';
it('shows the union for configured roles and respects an explicit empty selection',()=>{expect(visibleModuleIds([1,2,3],['employee','manager'],{employee:[1],manager:[2]})).toEqual([1,2]);expect(visibleModuleIds([1,2],['employee'],{employee:[]})).toEqual([]);});
it('preserves the documented all-module default for unconfigured roles',()=>{expect(visibleModuleIds([1,2],['employee','manager'],{employee:[1]})).toEqual([1,2]);expect(visibleModuleIds([1,2],[],{})).toEqual([1,2]);});
