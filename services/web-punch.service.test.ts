import { beforeEach, expect, it, vi } from 'vitest';
import { webPunchService } from './web-punch.service';
import type { WebPunchInput } from '@/types/web-punch';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { post } }));

const input: WebPunchInput = {
  client_idempotency_key: 'punch-key',
  punch_type: 'in',
  lat: 24.86,
  lng: 67.01,
  accuracy_meters: 12,
  device_info: { user_agent: 'Test browser', timezone: 'Asia/Karachi' },
};

beforeEach(() => {
  post.mockReset();
  post.mockResolvedValue({ data: { success: true, message: 'Recorded' } });
});

it('attaches the selfie as the multipart file and reuses it for the same attempt', async () => {
  const selfie = new File(['photo'], 'selfie.jpg', { type: 'image/jpeg' });
  const attempt = { ...input, selfie };

  await webPunchService.submit(attempt);
  await webPunchService.submit(attempt);

  for (const [path, body, options] of post.mock.calls) {
    expect(path).toBe('/time-sync/punches/web');
    expect(body.get('file')).toBe(selfie);
    expect(body.get('client_idempotency_key')).toBe(input.client_idempotency_key);
    expect(body.get('punch_type')).toBe('in');
    expect(options.headers['Content-Type']).toBeUndefined();
  }
});

it('omits the file field when no selfie was selected', async () => {
  await webPunchService.submit(input);

  expect(post.mock.calls[0][1].has('file')).toBe(false);
});
