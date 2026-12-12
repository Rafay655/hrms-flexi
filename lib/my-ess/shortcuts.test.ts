import {describe,it,expect} from 'vitest';
import {shortcutHref} from './shortcuts';
describe('personal shortcut destinations',()=>{
 it('accepts app paths and full web URLs',()=>{expect(shortcutHref(' /time-sync/my-schedule ')).toBe('/time-sync/my-schedule');expect(shortcutHref('https://example.com/portal')).toBe('https://example.com/portal');});
 it('rejects executable schemes, ambiguous URLs and credentials',()=>{for(const value of ['javascript:alert(1)','data:text/html,test','//example.com','/\\example.com','https://user:password@example.com','https://example.com/\nunsafe','example.com'])expect(shortcutHref(value)).toBeNull();});
});
