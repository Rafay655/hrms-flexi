import { expect, it, vi } from "vitest";
import { api } from "./api";

vi.mock("@/store/store", () => ({ store: { dispatch: vi.fn() } }));

it("requests the API instead of the dashboard page when the deployment has no API base", async () => {
  for (const baseURL of ["", "https://api.example.test/api/v1"]) {
    const response = await api.get("/insight360/dashboard", {
      baseURL,
      adapter: async config => ({ status: 200, statusText: "OK", headers: {}, config, data: api.getUri(config) }),
    });
    expect(response.data).toBe((baseURL || "/api/v1") + "/insight360/dashboard");
  }
});
