import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, type AxiosAdapter } from "axios";
import { beforeEach, expect, it, vi } from "vitest";
import { api, type SessionRequestConfig } from "@/lib/api";
import { performProService } from "@/services/performpro";
import type { PerformProSkillWorkspace } from "@/types/performpro";
import SkillEvidencePage from "./page";

const auth = vi.hoisted(() => ({
  user: { id: "user" },
  company: { id: "company" },
  permissions: ["performpro.skill.claim-own"],
  token: "test-token",
}));

vi.mock("@/store/hooks", () => ({ useAppSelector: (select: (state: { auth: typeof auth }) => unknown) => select({ auth }) }));
vi.mock("@/services/performpro", () => ({
  performProService: {
    skillWorkspace: vi.fn(),
    newSkillCommand: vi.fn(() => ({ command_uuid: "command", idempotencyKey: "same-command-key", occurred_at: "2026-11-04T09:00:00Z" })),
    claimSkillEvidence: vi.fn(),
    verifySkillEvidence: vi.fn(),
  },
}));

const employee = { uuid: "employee", name: "Ayesha" };
const base: PerformProSkillWorkspace = {
  scope: "SELF",
  capabilities: { maximum_scope: "SELF", has_employee_identity: true, can_claim: true, can_verify: false },
  employees: [employee],
  catalog: [{ uuid: "skill", name: "Reporting", category: "Operations", status: "ACTIVE" }],
  profiles: [],
  verification_queue: [],
};

function openWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><SkillEvidencePage /></QueryClientProvider>);
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem("accessToken", auth.token);
  localStorage.setItem("companyId", auth.company.id);
  auth.permissions = ["performpro.skill.claim-own"];
  vi.mocked(performProService.skillWorkspace).mockResolvedValue(base);
});

it("submits the authenticated employee's claim and retries an uncertain write with the same command", async () => {
  vi.mocked(performProService.claimSkillEvidence).mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce(undefined);
  openWorkspace();
  fireEvent.change(await screen.findByLabelText("Skill"), { target: { value: "skill" } });
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Project report" } });
  fireEvent.change(screen.getByLabelText("Claimed level"), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText("Evidence details"), { target: { value: "Prepared a project report." } });
  fireEvent.click(screen.getByRole("button", { name: "Submit evidence" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry the same submission" }));
  await screen.findByText("Evidence submitted for review.");
  const calls = vi.mocked(performProService.claimSkillEvidence).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0][0]).toMatchObject({ employee_uuid: "employee", skill_uuid: "skill", claimed_level: 3 });
  expect(calls[1]).toEqual(calls[0]);
});

it("keeps the reviewed version after refresh and requires a fresh review on conflict", async () => {
  auth.permissions = ["performpro.skill.verify"];
  const profile = {
    uuid: "profile", employee, skill: { uuid: "skill", name: "Reporting" },
    self_level: 4, verified_level: null, status: "CLAIMED" as const, lock_version: 2, evidence: [],
  };
  const data: PerformProSkillWorkspace = {
    ...base,
    scope: "TEAM",
    capabilities: { maximum_scope: "TEAM", has_employee_identity: true, can_claim: false, can_verify: true },
    profiles: [profile],
    verification_queue: [{
      uuid: "older", profile_uuid: "profile", employee, skill: profile.skill,
      title: "Earlier project", details: "Earlier project details", source_reference: null,
      claimed_level: 2, is_latest_claim: false, can_review: true,
    }],
  };
  vi.mocked(performProService.skillWorkspace).mockResolvedValue(data);
  vi.mocked(performProService.verifySkillEvidence).mockRejectedValueOnce({ response: { status: 409, data: { message: "Profile changed" } } });
  const client = openWorkspace();
  fireEvent.click(await screen.findByRole("button", { name: "Review evidence" }));
  expect(screen.getByText("Older claim · Decision kept in history")).toBeInTheDocument();
  vi.mocked(performProService.skillWorkspace).mockResolvedValue({ ...data, profiles: [{ ...profile, lock_version: 3 }] });
  await act(async () => { await client.invalidateQueries({ queryKey: ["perform-pro", "skills"] }); });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Reviewed the evidence." } });
  fireEvent.click(screen.getByRole("button", { name: "Record decision" }));
  await screen.findByText("Reopen the evidence and review the refreshed profile before submitting again.");
  expect(performProService.verifySkillEvidence).toHaveBeenCalledWith(
    "older", expect.objectContaining({ expected_profile_version: 2 }), expect.anything(),
    { token: auth.token, companyId: auth.company.id },
  );
  await waitFor(() => expect(screen.queryByRole("button", { name: "Record decision" })).not.toBeInTheDocument());
});

it("hides the open workspace after another tab changes the account", async () => {
  openWorkspace();
  await screen.findByLabelText("Evidence details");
  act(() => {
    localStorage.setItem("accessToken", "different-token");
    window.dispatchEvent(new StorageEvent("storage", { key: "accessToken", newValue: "different-token" }));
  });
  expect(screen.queryByLabelText("Evidence details")).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("The browser session changed");
  expect(localStorage.getItem("accessToken")).toBe("different-token");
});

it("cancels a stale skills request before the adapter can send it as the replacement account", async () => {
  const adapter = vi.fn();
  const config: SessionRequestConfig = { session: { token: auth.token, companyId: auth.company.id }, adapter };
  localStorage.setItem("accessToken", "different-token");
  await expect(api.get("/perform-pro/skills", config)).rejects.toMatchObject({ code: "ERR_CANCELED" });
  expect(adapter).not.toHaveBeenCalled();
});

it("keeps the replacement session when an in-flight request from the old session returns 401", async () => {
  const adapter: AxiosAdapter = async (config) => {
    expect(config.headers.get("Authorization")).toBe(`Bearer ${auth.token}`);
    expect(config.headers.get("X-Company-ID")).toBe(auth.company.id);
    localStorage.setItem("accessToken", "different-token");
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
      config, data: {}, headers: {}, status: 401, statusText: "Unauthorized",
    });
  };
  const config: SessionRequestConfig = { session: { token: auth.token, companyId: auth.company.id }, adapter };
  await expect(api.get("/perform-pro/skills", config)).rejects.toMatchObject({ response: { status: 401 } });
  expect(localStorage.getItem("accessToken")).toBe("different-token");
});
