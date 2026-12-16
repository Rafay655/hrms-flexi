import {expect,it} from 'vitest';
import {flexiDeskPreview} from './dashboard-preview';
import {formatDeskTime} from './dashboard-format';
it('formats every sample ticket timestamp without crashing',()=>{for(const ticket of flexiDeskPreview.recent_tickets){expect(Number.isNaN(Date.parse(ticket.created_at))).toBe(false);expect(formatDeskTime(ticket.created_at,'Asia/Karachi')).not.toBe('—');}expect(formatDeskTime(flexiDeskPreview.recent_tickets[0].created_at,'Asia/Karachi')).toBe('11:30');});
it('handles missing timestamps, malformed dates and invalid timezones safely',()=>{for(const value of [null,undefined,'','invalid','2026-12-16T11:30:00:00+05:00'])expect(formatDeskTime(value,'Asia/Karachi')).toBe('—');expect(formatDeskTime('2026-12-16T11:30:00+05:00','invalid-zone')).toBe('—');});
