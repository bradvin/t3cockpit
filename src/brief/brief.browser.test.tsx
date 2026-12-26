import { page } from "vite-plus/test/browser";
import { RegistryProvider, useAtomMount } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  EMPTY_ENVIRONMENT_THREAD_STATE,
  type EnvironmentThreadStatus,
} from "@t3tools/client-runtime/state/threads";
import {
  EnvironmentId,
  ProjectId,
  ScheduledTaskId,
  type ScheduledTask,
  ThreadId,
  type OrchestrationV2ThreadProjection,
} from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";
import { SidebarProvider } from "~/components/ui/sidebar";
import { environmentThreadStateAtom } from "~/state/threads";
import { serverEnvironment } from "~/state/server";
import { makeThreadProjectionFixture } from "~/test-fixtures";
import { threadWithHistory } from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";
import { CockpitNavigation } from "../portfolio/CockpitNavigation";
import { CockpitHome } from "../portfolio/CockpitHome";
import { indexProjects } from "../portfolio/projects";
import { readBrief } from "./brief";
import { ThreadSchedules } from "./ThreadSchedules";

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
const schedules = serverEnvironment.scheduledTasksLive({
  environmentId: project.environmentId,
  input: {},
});
const task: ScheduledTask = {
  id: ScheduledTaskId.make("review"),
  title: "Daily review",
  projectId: project.projectId,
  threadId: thread.id,
  prompt: "Private instructions",
  enabled: true,
  schedule: { type: "interval", everyMs: 60000 },
  workspaceStrategy: { type: "root" },
  modelSelection: thread.modelSelection,
  runtimeMode: "approval-required",
  interactionMode: "default",
  createdBy: "user",
  creationSource: "web",
  createdAt: source.updatedAt,
  updatedAt: source.updatedAt,
  lastRunStatus: "failed",
  lastRunError: "Private error",
  lastRunAt: source.updatedAt,
  nextRunAt: "2027-01-01T09:00:00Z",
  runCount: 1,
};

function Fixture({ available, root }: { available: boolean; root: string }) {
  // Keep the zero-TTL fixture alive between rendering and selecting a thread.
  useAtomMount(detail);
  useAtomMount(schedules);
  const machine = {
    label: "Laptop",
    state: "live" as const,
    canReadBriefs: true,
    canOperate: true,
  };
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
      initialValues={[
        [detail, AsyncResult.success(state), { skipInitialRun: true }],
        [
          schedules,
          AsyncResult.success({
            tasks: [
              task,
              {
                ...task,
                id: ScheduledTaskId.make("paused"),
                title: "Weekly recap",
                enabled: false,
                lastRunStatus: "never",
              },
              { ...task, title: "Another project", projectId: ProjectId.make("other") },
              { ...task, title: "Another thread", threadId: ThreadId.make("other") },
            ],
          }),
          { skipInitialRun: true },
        ],
      ]}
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

it("shows only native tasks for the selected thread and hands off to the exact T3 settings page", async () => {
  await using screen = await render(panel());
  expect(screen.container.textContent).not.toContain(task.title);
  await screen.getByRole("combobox").selectOptions(thread.id);
  const schedulesView = screen.getByRole("region", { name: "T3 schedules" });
  await expect.element(schedulesView.getByText("1 failed")).toBeVisible();
  expect(schedulesView.element().querySelector("details")?.open).toBe(false);
  await schedulesView.getByText("Schedules", { exact: true }).click();
  await expect.element(schedulesView.getByText(/Last dispatch failed/)).toBeVisible();
  await expect.element(schedulesView.getByText("Disabled")).toBeVisible();
  expect(screen.container.textContent).not.toMatch(
    /Another project|Another thread|Private instructions|Private error/,
  );
  expect(schedulesView.element().querySelector("button")).toBeNull();
  await schedulesView.getByRole("link", { name: task.title }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.pathname).toBe("/settings/scheduled-tasks"),
  );
  expect(screen.router!.state.location.search).toEqual({
    environmentId: project.environmentId,
    taskId: task.id,
  });
});

it("never substitutes tasks from another machine, or treats a failed schedule read as empty", async () => {
  const other = { ...project, environmentId: EnvironmentId.make("studio") };
  const remote = serverEnvironment.scheduledTasksLive({
    environmentId: other.environmentId,
    input: {},
  });
  for (const [key, result] of [
    ["empty", AsyncResult.success({ tasks: [] })],
    ["failed", AsyncResult.fail(new Error("Private failure"))],
  ] as const) {
    await using screen = await render(
      <RegistryProvider
        initialValues={[
          [schedules, AsyncResult.success({ tasks: [task] }), { skipInitialRun: true }],
          [remote, result, { skipInitialRun: true }],
        ]}
      >
        <ThreadSchedules project={other} threadId={thread.id} />
      </RegistryProvider>,
    );
    if (key === "empty")
      expect(screen.container.querySelector("summary")?.textContent).toContain("0");
    else await expect.element(screen.getByText(/Could not verify/)).toBeVisible();
    expect(screen.container.textContent).not.toMatch(/Daily review|Private failure/);
  }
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
  expect(screen.container.textContent).not.toMatch(/No recent update|Watch/);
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

it("keeps a PM shortcut on one checkout and never selects a replacement implicitly", async () => {
  await using screen = await render(panel());
  await screen.getByRole("combobox").selectOptions(thread.id);
  await screen.getByRole("button", { name: "Use as my PM" }).click();
  await expect.element(screen.getByRole("button", { name: "PM settings" })).toBeVisible();
  expect(screen.container.textContent).not.toContain("Forget PM");
  await screen.rerender(panel("live", true, "/second"));
  expect(screen.container.textContent).not.toContain("Forget PM");
  await screen.rerender(panel());
  await expect.element(screen.getByText("Test payments")).toBeVisible();
  await screen.getByRole("button", { name: "PM settings" }).click();
  await expect.element(page.getByRole("button", { name: "Draft new PM" })).toBeVisible();
  await page.getByRole("button", { name: "Forget PM" }).click();
  expect(screen.container.textContent).not.toContain("Test payments");
});

it("keeps all nine drafts behind Ask PM and reaches the last action on a short screen", async () => {
  const { innerWidth, innerHeight } = window;
  await page.viewport(390, 640);
  try {
    await using screen = await render(panel());
    await screen.getByRole("combobox").selectOptions(thread.id);
    expect(screen.container.textContent).not.toContain("Ask PM");
    await screen.getByRole("button", { name: "Use as my PM" }).click();
    expect(screen.container.textContent).not.toContain("Update rules");
    await screen.getByRole("button", { name: "Ask PM" }).click();
    await expect.element(page.getByText("Opens a draft in T3. Nothing is sent.")).toBeVisible();
    expect(page.getByRole("menuitem").elements()).toHaveLength(9);
    await page.getByRole("menuitem", { name: "Update rules" }).click();
    await expect.element(screen.getByText(/Nothing was sent/)).toBeVisible();
    await screen.getByRole("button", { name: "PM settings" }).click();
    await page.getByRole("button", { name: "Forget PM" }).click();
  } finally {
    await page.viewport(innerWidth, innerHeight);
  }
});
