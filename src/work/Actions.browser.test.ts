import { expect, it } from "vite-plus/test";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useComposerDraftStore } from "~/composerDraftStore";
import { makeThreadFixture } from "~/test-fixtures";
import { indexProjects } from "../portfolio/projects";
import { fillEmptyDraft, matchesCheckout } from "./Actions";

it("rejects changed repository identity, archived checkouts and revoked access", () => {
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
  const current = { ...details, archivedAt: null };
  expect(matchesCheckout(project, current, true)).toBe(true);
  expect(matchesCheckout(project, null, true)).toBe(false);
  expect(
    matchesCheckout(
      project,
      {
        ...current,
        repositoryIdentity: {
          canonicalKey: "example.org/other",
          locator: {
            source: "git-remote",
            remoteName: "origin",
            remoteUrl: "https://example.org/other",
          },
        },
      },
      true,
    ),
  ).toBe(false);
  expect(matchesCheckout(project, { ...current, archivedAt: thread.updatedAt }, true)).toBe(false);
  expect(matchesCheckout(project, current, false)).toBe(false);
});

it("preserves an occupied PM composer", () => {
  const thread = makeThreadFixture();
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  const drafts = useComposerDraftStore.getState();
  try {
    expect(fillEmptyDraft(ref, "existing draft")).toBe(true);
    expect(fillEmptyDraft(ref, "replacement")).toBe(false);
    expect(useComposerDraftStore.getState().getComposerDraft(ref)?.prompt).toBe("existing draft");
  } finally {
    drafts.setPrompt(ref, "");
  }
});
