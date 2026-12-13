import Pusher from "pusher-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { disconnectRealtime, initRealtime } from "./realtime";

beforeEach(() => {
  // Keep real Echo/Pusher configuration and channels; stop only the socket dial.
  vi.spyOn(Pusher.prototype, "connect").mockImplementation(() => {});
  vi.stubEnv("NEXT_PUBLIC_REVERB_APP_KEY", "phase0-local-key");
  vi.stubEnv("NEXT_PUBLIC_REVERB_HOST", "127.0.0.1");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8010/api/v1");
  vi.stubEnv("NEXT_PUBLIC_REVERB_PORT", "");
  vi.stubEnv("NEXT_PUBLIC_REVERB_SCHEME", "");
});

afterEach(() => {
  disconnectRealtime();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("connects to local Reverb over ws and authorizes against the local API", () => {
  vi.stubEnv("NEXT_PUBLIC_REVERB_PORT", "8080");
  vi.stubEnv("NEXT_PUBLIC_REVERB_SCHEME", "http");

  const realtime = initRealtime("local-qa-token", 42)!;
  const pusher = realtime.connector.pusher as Pusher;

  expect(pusher.key).toBe("phase0-local-key");
  expect(pusher.config).toMatchObject({
    wsHost: "127.0.0.1",
    wsPort: 8080,
    wssPort: 8080,
    useTLS: false,
    enabledTransports: ["ws"],
  });
  expect(pusher.options.authEndpoint).toBe("http://127.0.0.1:8010/api/broadcasting/auth");
  expect(pusher.options.auth?.headers).toEqual({
    Authorization: "Bearer local-qa-token", Accept: "application/json",
  });
  expect(pusher.channel("private-user.42")).toBeDefined();
});

it("keeps TLS on port 443 for existing deployments without transport overrides", () => {
  vi.stubEnv("NEXT_PUBLIC_REVERB_HOST", "flexiapi.myflexihr.com");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://flexiapi.myflexihr.com/api/v1/");

  const pusher = initRealtime("production-token", 42)!.connector.pusher as Pusher;

  expect(pusher.config).toMatchObject({
    wsHost: "flexiapi.myflexihr.com",
    wsPort: 443,
    wssPort: 443,
    useTLS: true,
    enabledTransports: ["wss"],
  });
  expect(pusher.options.authEndpoint).toBe("https://flexiapi.myflexihr.com/api/broadcasting/auth");
});

it("uses a same-origin auth route when no API base is configured", () => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "");

  const pusher = initRealtime("same-origin-token", 42)!.connector.pusher as Pusher;

  expect(pusher.options.authEndpoint).toBe("/api/broadcasting/auth");
});
