import { expect, it, vi } from "vite-plus/test";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useComposerDraftStore } from "~/composerDraftStore";
import { makeThreadFixture } from "~/test-fixtures";
import { indexProjects } from "../portfolio/projects";
import { offerPrompt } from "./Actions";

const mocks = vi.hoisted(() => ({
  project: vi.fn(),
  thread: vi.fn(),
  operate: vi.fn(),
}));
vi.mock("~/state/entities", async (original) => ({
  ...(await original<typeof import("~/state/entities")>()),
  readProject: mocks.project,
  readThreadShell: mocks.thread,
}));
vi.mock("~/state/session", async (original) => ({
  ...(await original<typeof import("~/state/session")>()),
  readEnvironmentScope: mocks.operate,
}));

it("rechecks the checkout and permissions and protects an occupied PM composer", () => {
  const thread = makeThreadFixture();
  const { environmentId, projectId } = thread;
  const ref = scopeProjectRef(environmentId, projectId);
  const details = {
    environmentId,
    workspaceRoot: "/library",
    title: "Library",
    projectIcon: null,
    faviconPath: null,
    repositoryIdentity: null,
  };
  const project = indexProjects(
    [{ ref, details, machine: { label: "Laptop", state: "live", canOperate: true } }],
    [],
  )[0]!;
  const pm = {
    ref: scopeThreadRef(environmentId, thread.id),
    title: "Planning",
    branch: null,
    updatedAt: thread.updatedAt,
    status: "completed" as const,
    briefSource: { worktree: thread.worktreePath, latest: thread.source.latestRunId },
  };
  mocks.thread.mockReturnValue(thread);
  mocks.operate.mockReturnValue(true);
  mocks.project.mockReturnValue({
    ...details,
    repositoryIdentity: { canonicalKey: "example.org/other" },
  });
  expect(offerPrompt(pm, project, "wrong checkout")).toBe(false);
  mocks.project.mockReturnValue({ ...details, archivedAt: thread.updatedAt });
  expect(offerPrompt(pm, project, "archived")).toBe(false);
  mocks.project.mockReturnValue(details);
  mocks.operate.mockReturnValue(false);
  expect(offerPrompt(pm, project, "read only")).toBe(false);
  mocks.operate.mockReturnValue(true);
  const drafts = useComposerDraftStore.getState();
  try {
    expect(offerPrompt(pm, project, "existing draft")).toBe(true);
    expect(offerPrompt(pm, project, "replacement")).toBe(false);
    expect(useComposerDraftStore.getState().getComposerDraft(pm.ref)?.prompt).toBe(
      "existing draft",
    );
  } finally {
    drafts.setPrompt(pm.ref, "");
  }
});
