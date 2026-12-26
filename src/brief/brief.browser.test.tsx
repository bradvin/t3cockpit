import { RegistryProvider, useAtomMount } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  EMPTY_ENVIRONMENT_THREAD_STATE,
  type EnvironmentThreadStatus,
} from "@t3tools/client-runtime/state/threads";
import {
  EnvironmentId,
  ProjectId,
  ThreadId,
  type OrchestrationV2ThreadProjection,
} from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";
import { SidebarProvider } from "~/components/ui/sidebar";
import { environmentThreadStateAtom } from "~/state/threads";
import { makeThreadProjectionFixture } from "~/test-fixtures";
import { threadWithHistory } from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";
import { CockpitNavigation } from "../portfolio/CockpitNavigation";
import { CockpitHome } from "../portfolio/CockpitHome";
import { indexProjects } from "../portfolio/projects";
import { readBrief } from "./brief";

const base = makeThreadProjectionFixture();
const { thread } = base;
const project = scopeProjectRef(EnvironmentId.make("laptop"), thread.projectId);
const { runs, items } = threadWithHistory(thread.id, 2);
const source = {
  ref: scopeThreadRef(project.environmentId, thread.id),
  title: "Planning",
  branch: "main",
  updatedAt: "2026-01-01T00:00:00Z",
  status: "completed" as const,
  briefSource: { worktree: null, latest: runs[1]!.id },
};

function history(first: string, last: string): OrchestrationV2ThreadProjection {
  const visibleTurnItems = items.map((item, position) => ({
    item:
      item.type === "assistant_message" ? { ...item, text: position === 1 ? first : last } : item,
    sourceItemId: item.id,
    sourceThreadId: thread.id,
    position,
    visibility: "local" as const,
  }));
  return { ...base, runs, visibleTurnItems };
}

const detail = environmentThreadStateAtom(project.environmentId, thread.id);

function Fixture({ available, root }: { available: boolean; root: string }) {
  // Keep the zero-TTL fixture alive between rendering and selecting a thread.
  useAtomMount(detail);
  const machine = { label: "Laptop", state: "live" as const, canReadBriefs: true };
  const details = {
    environmentId: project.environmentId,
    workspaceRoot: root,
    title: "Shop",
    projectIcon: null,
    faviconPath: null,
    repositoryIdentity: null,
  };
  const projects = indexProjects(
    [{ ref: project, machine, details }],
    available ? [{ ...source, project }] : [],
  );
  return (
    <CockpitHome
      inventory={{ ready: true, machines: new Map([[project.environmentId, machine]]), projects }}
      search={{ env: project.environmentId, project: project.projectId }}
    />
  );
}

function panel(status: EnvironmentThreadStatus = "live", available = true, root = "/shop") {
  const projection = history(
    "**Goal:** Improve checkout\nNext: Review\nWatch: Old risk",
    "- **Next**: Test payments",
  );
  const state = { ...EMPTY_ENVIRONMENT_THREAD_STATE, status, data: Option.some(projection) };
  return (
    <RegistryProvider
      initialValues={[[detail, AsyncResult.success(state), { skipInitialRun: true }]]}
    >
      <Fixture available={available} root={root} />
    </RegistryProvider>
  );
}

it("labels Cockpit even outside the dashboard and navigates without a hover", async () => {
  await using screen = await render(
    <SidebarProvider>
      <CockpitNavigation />
    </SidebarProvider>,
    { router: "/laptop/chat" },
  );
  const entry = screen.getByRole("link", { name: "Cockpit" });
  await expect.element(screen.getByText("Cockpit")).toBeVisible();
  await entry.click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/cockpit"));
  await expect.element(entry).toHaveAttribute("aria-current", "page");
});

it("only opens a selected brief, labels older lines, retires superseded risks and links to its source", async () => {
  await using screen = await render(panel());
  expect(screen.container.textContent).not.toContain("Test payments");
  await screen.getByRole("combobox", { name: "Brief source" }).selectOptions(thread.id);
  await expect.element(screen.getByText("Test payments")).toBeVisible();
  await expect.element(screen.getByText("Improve checkout")).toBeVisible();
  await expect.element(screen.getByText("Earlier reply")).toBeVisible();
  await expect.element(screen.getByText("Turn 1")).toBeVisible();
  await expect.element(screen.getByText("Turn 2")).toBeVisible();
  await expect.element(screen.getByText("No recent update")).toBeVisible();
  expect(screen.container.textContent).not.toContain("Old risk");
  expect(screen.container.querySelectorAll("time[datetime]")).toHaveLength(2);
  await screen.getByRole("link", { name: "Open conversation" }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.pathname).toBe("/laptop/thread-test"),
  );
});

it("hides cached or removed detail instead of substituting another source", async () => {
  await using screen = await render(panel("cached"));
  await screen.getByRole("combobox").selectOptions(thread.id);
  await expect.element(screen.getByText("Loading brief…")).toBeVisible();
  expect(screen.container.textContent).not.toContain("Test payments");
  await screen.rerender(panel("live", false));
  await expect.element(screen.getByText(/Brief unavailable/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Open conversation");
});

it("clears a selected brief if the project root changes under the same ID", async () => {
  await using screen = await render(panel());
  await screen.getByRole("combobox").selectOptions(thread.id);
  await expect.element(screen.getByText("Test payments")).toBeVisible();
  await screen.rerender(panel("live", true, "/another"));
  await expect.element(screen.getByText(/another/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Test payments");
  expect(screen.container.textContent).not.toContain("Open conversation");
});

it("rejects a changed environment, project, checkout, thread or lineage", () => {
  const original = history("Goal: Old", "Watch: Test");
  expect(
    readBrief({ ...project, environmentId: EnvironmentId.make("other") }, source, original),
  ).toBeNull();
  for (const change of [
    { projectId: ProjectId.make("other") },
    { id: ThreadId.make("other") },
    { worktreePath: "/another" },
    { archivedAt: thread.updatedAt },
    { deletedAt: thread.updatedAt },
    { settledOverride: "settled" as const },
    {
      lineage: {
        ...thread.lineage,
        parentThreadId: ThreadId.make("parent"),
        relationshipToParent: "fork" as const,
      },
    },
    { lineage: { ...thread.lineage, sideChat: true as const } },
    { lineage: { ...thread.lineage, workflowStep: true as const } },
  ])
    expect(
      readBrief(project, source, { ...original, thread: { ...thread, ...change } }),
    ).toBeNull();
});

it("does not present quoted, inherited, in-flight or failed work as an update", () => {
  expect(readBrief(project, source, history("Goal: Keep", "**Goal:**\n**Watch:**"))).toEqual({
    goal: expect.objectContaining({ text: "Keep", turn: 1, earlier: true }),
  });
  const original = history("Next: First", "~~~\nGoal: Example\n~~~\n> Next: Quoted\nWatch: Review");
  const brief = readBrief(project, source, original);
  expect(brief?.goal).toBeUndefined();
  expect(brief?.next).toMatchObject({ text: "First", turn: 1, earlier: true });
  expect(brief?.watch).toMatchObject({ text: "Review", turn: 2, earlier: false });
  const visibleTurnItems = original.visibleTurnItems;
  const assistant = visibleTurnItems.at(-1)!;
  if (assistant.item.type !== "assistant_message") throw Error("Expected assistant fixture");
  const item = assistant.item;
  for (const row of [
    { ...assistant, visibility: "inherited" as const },
    { ...assistant, sourceThreadId: ThreadId.make("another") },
    { ...assistant, item: { ...item, streaming: true } },
    { ...assistant, item: { ...item, phase: "commentary" as const } },
    { ...assistant, item: { ...item, delivery: "async" as const } },
  ])
    expect(readBrief(project, source, { ...original, visibleTurnItems: [row] })).toEqual({});
  expect(
    readBrief(project, source, {
      ...original,
      runs: runs.map((r) => ({ ...r, status: "failed" as const })),
    }),
  ).toEqual({});
});
