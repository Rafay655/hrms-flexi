import { createElement, useState, type PropsWithChildren } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getMessaging, getToken } from "firebase/messaging";
import { registerDeviceToken } from "@/services/device-tokens";
import { useDeviceToken } from "./useDeviceToken";

const authState = vi.hoisted(() => ({ user: { id: "synthetic-user" }, isAuthenticated: true }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => authState }));
vi.mock("@/lib/firebase", () => ({ app: {} }));
vi.mock("firebase/messaging", () => ({ getMessaging: vi.fn(), getToken: vi.fn() }));
vi.mock("@/services/device-tokens", () => ({ registerDeviceToken: vi.fn() }));

function Wrapper({ children }: PropsWithChildren) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { mutations: { retry: false } } }));
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {} });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

it("keeps the authenticated app mounted when Firebase messaging cannot initialize", async () => {
  vi.mocked(getMessaging).mockImplementation(() => { throw new Error("Missing Firebase app configuration"); });
  const { result } = renderHook(() => useDeviceToken(), { wrapper: Wrapper });
  expect(result.current.registerToken).toBeTypeOf("function");
  await expect(result.current.registerToken()).resolves.toBeUndefined();
  expect(getToken).not.toHaveBeenCalled();
  expect(registerDeviceToken).not.toHaveBeenCalled();
});

it("still registers a device token when messaging is available", async () => {
  vi.mocked(getMessaging).mockReturnValue({} as ReturnType<typeof getMessaging>);
  vi.mocked(getToken).mockResolvedValue("synthetic-device-token");
  vi.mocked(registerDeviceToken).mockResolvedValue(undefined);
  renderHook(() => useDeviceToken(), { wrapper: Wrapper });
  await waitFor(() => expect(vi.mocked(registerDeviceToken).mock.calls[0]?.[0]).toMatchObject({
    token: "synthetic-device-token", platform: "web",
  }));
});
