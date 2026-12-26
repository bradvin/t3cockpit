import "~/index.css";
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
import { formatDateTimeTimestamp } from "~/timestampFormat";
import { SidebarProvider } from "~/components/ui/sidebar";
import { environmentThreadStateAtom } from "~/state/threads";
import { environmentSession } from "~/state/session";
import { hasProjectFiles } from "../work/Actions";
import { serverEnvironment } from "~/state/server";
import { makeThreadProjectionFixture } from "~/test-fixtures";
import { threadWithHistory } from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";
import { CockpitNavigation } from "../portfolio/CockpitNavigation";
import { CockpitHome } from "../portfolio/CockpitHome";
import { indexProjects } from "../portfolio/projects";
import { readBrief } from "./brief";
import { isPMCheckIn, NextPMCheckIn, ThreadSchedules } from "./ThreadSchedules";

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
  nextRunAt: "2099-01-01T09:00:00Z",
  runCount: 1,
};

function Fixture({ available, root }: { available: boolean; root: string }) {
  // Keep the zero-TTL fixture alive between rendering and selecting a thread.
  useAtomMount(detail);
  useAtomMount(environmentSession.sessionStateAtom(project.environmentId));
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

function panel(
  status: EnvironmentThreadStatus = "live",
  available = true,
  root = "/shop",
  recurring = true,
) {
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
          environmentSession.sessionStateAtom(project.environmentId),
          AsyncResult.success({ authenticated: true, scopes: [] }),
          { skipInitialRun: true },
        ],
        [
          schedules,
          AsyncResult.success(
            {
              tasks: [
                { ...task, enabled: recurring },
                {
                  ...task,
                  id: ScheduledTaskId.make("paused"),
                  title: "Weekly recap",
                  enabled: false,
                  lastRunStatus: "never",
                },
                { ...task, title: "Another project", projectId: ProjectId.make("other") },
                {
                  ...task,
                  id: ScheduledTaskId.make("other"),
                  title: "Another thread",
                  threadId: ThreadId.make("other"),
                },
              ],
            },
            { waiting: true },
          ),
          { skipInitialRun: true },
        ],
      ]}
    >
      <Fixture available={available} root={root} />
    </RegistryProvider>
  );
}

async function previewPM() {
  await page.getByRole("button", { name: "Setup PM" }).click();
  const dialog = page.getByRole("dialog", { name: "Set up your project manager" });
  await dialog.getByRole("radio", { name: "Existing thread" }).click();
  await dialog.getByRole("combobox", { name: "Brief source" }).selectOptions(thread.id);
  return dialog;
}

async function savePM() {
  const dialog = await previewPM();
  await dialog.getByRole("button", { name: "Use as my PM" }).click();
}

it("keeps setup in the dialog and discards the preview on cancellation", async () => {
  await using screen = await render(panel());
  const setup = screen.getByRole("button", { name: "Setup PM" });
  expect(screen.container.textContent).not.toMatch(/PM brief preview|Draft new PM/);
  expect(screen.getByRole("combobox").elements()).toHaveLength(0);
  const dialog = await previewPM();
  await expect.element(dialog.getByText("Test payments")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect.element(setup).toBeVisible();
  await setup.click();
  await expect.element(dialog.getByRole("radio", { name: "New thread" })).toBeChecked();
  expect(dialog.getByRole("combobox").elements()).toHaveLength(0);
  await dialog.getByRole("radio", { name: "Existing thread" }).click();
  await expect.element(dialog.getByRole("combobox")).toHaveValue("");
  await expect.element(dialog.getByRole("button", { name: "Use as my PM" })).toBeDisabled();
});

it("offers a new PM draft when there are no eligible threads", async () => {
  await using screen = await render(panel("live", false));
  await screen.getByRole("button", { name: "Setup PM" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Existing thread" }).click();
  await expect.element(dialog.getByText(/No open top-level threads/)).toBeVisible();
  await dialog.getByRole("radio", { name: "New thread" }).click();
  await expect.element(dialog.getByRole("button", { name: "Draft new PM" })).toBeVisible();
});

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

it("shows only native tasks for the selected thread and hands off to the exact T3 settings page", async ({
  onTestFinished,
}) => {
  const { innerWidth, innerHeight } = window;
  onTestFinished(() => page.viewport(innerWidth, innerHeight));
  await page.viewport(1280, 800);
  await using screen = await render(panel());
  await expect.element(screen.getByText("2 failed")).toBeVisible();
  await expect.element(screen.getByText(task.title)).not.toBeVisible();
  await savePM();
  const schedulesView = screen.getByRole("region", { name: "T3 schedules" });
  await expect.element(schedulesView.getByText("1 failed")).toBeVisible();
  await expect.element(schedulesView.getByRole("button")).toHaveAttribute("aria-expanded", "false");
  await schedulesView.getByText("Schedules", { exact: true }).click();
  await expect.element(schedulesView.getByText(/Last dispatch failed/)).toBeVisible();
  await expect.element(schedulesView.getByText("Disabled")).toBeVisible();
  expect(screen.container.textContent).not.toMatch(
    /Another project|Another thread|Private instructions|Private error/,
  );
  expect(schedulesView.getByRole("button").elements()).toHaveLength(1);
  await schedulesView.getByRole("link", { name: task.title }).click();
  await screen.getByRole("button", { name: "PM settings" }).click();
  await page.getByRole("button", { name: "Forget PM" }).click();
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
    if (key === "empty") expect(screen.getByRole("button").element().textContent).toContain("0");
    else await expect.element(screen.getByText(/Could not verify/)).toBeVisible();
    expect(screen.container.textContent).not.toMatch(/Daily review|Private failure/);
  }
});

it("only opens a selected brief, keeps older values without metadata, retires superseded risks and links to its source", async () => {
  await using screen = await render(panel());
  expect(screen.container.textContent).not.toContain("Test payments");
  const panelView = await previewPM();
  await expect.element(panelView.getByText("Test payments")).toBeVisible();
  await expect.element(panelView.getByText("Improve checkout")).toBeVisible();
  expect(panelView.element().textContent).not.toMatch(/Turn [12]|Earlier reply|Open conversation/);
  expect(panelView.element().querySelector("time")).toBeNull();
  expect(panelView.element().textContent).not.toMatch(/No recent update|Watch/);
  expect(panelView.element().textContent).not.toContain("Old risk");
  await panelView.getByRole("link", { name: source.title }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.pathname).toBe("/laptop/thread-test"),
  );
});

it("hides cached or removed detail instead of substituting another source", async () => {
  await using screen = await render(panel("cached"));
  const panelView = await previewPM();
  await expect.element(panelView.getByText("Loading brief…")).toBeVisible();
  expect(panelView.element().textContent).not.toContain("Test payments");
  await screen.rerender(panel("live", false));
  await expect.element(panelView.getByText(/Brief unavailable/)).toBeVisible();
  expect(panelView.getByRole("link").elements()).toHaveLength(0);
  await expect.element(panelView.getByRole("button", { name: "Use as my PM" })).toBeDisabled();
});

it("clears a selected brief if the project root changes under the same ID", async () => {
  await using screen = await render(panel());
  const panelView = await previewPM();
  await expect.element(panelView.getByText("Test payments")).toBeVisible();
  await screen.rerender(panel("live", true, "/another"));
  await expect.element(screen.getByText(/another/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Test payments");
  expect(panelView.elements()).toHaveLength(0);
  await expect.element(screen.getByRole("button", { name: "Setup PM" })).toBeVisible();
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
    goal: "Keep",
  });
  const original = history("Next: First", "~~~\nGoal: Example\n~~~\n> Next: Quoted\nWatch: Review");
  const brief = readBrief(project, source, original);
  expect(brief?.goal).toBeUndefined();
  expect(brief?.next).toBe("First");
  expect(brief?.watch).toBe("Review");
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
  await savePM();
  await expect.element(screen.getByRole("button", { name: "PM settings" })).toBeVisible();
  const pm = screen.getByRole("region", { name: "PM brief" });
  const heading = pm
    .getByRole("heading", { name: "Project manager" })
    .element()
    .getBoundingClientRect();
  const link = pm.getByRole("link", { name: source.title });
  const bounds = link.element().getBoundingClientRect();
  expect(bounds.left).toBeGreaterThan(heading.right);
  expect(bounds.top).toBeLessThan(heading.bottom);
  await expect.element(link).toHaveAttribute("href", "/laptop/thread-test");
  expect(pm.element().textContent).not.toContain("Open conversation");
  expect(screen.container.querySelector("select")).toBeNull();
  expect(screen.container.textContent).not.toMatch(/Forget PM|Draft new PM|Change PM/);
  await screen.getByRole("button", { name: "PM settings" }).click();
  await page.getByRole("button", { name: "Change PM" }).click();
  await expect.element(screen.getByRole("combobox")).toHaveValue("");
  await screen.getByRole("button", { name: "Back to saved PM" }).click();
  await expect.element(screen.getByText("Test payments")).toBeVisible();
  expect(screen.container.querySelector("select")).toBeNull();
  await screen.rerender(panel("live", true, "/second"));
  expect(screen.container.textContent).not.toContain("Forget PM");
  await screen.rerender(panel());
  await expect.element(screen.getByText("Test payments")).toBeVisible();
  await screen.getByRole("button", { name: "PM settings" }).click();
  await expect.element(page.getByRole("button", { name: "Draft new PM" })).toBeVisible();
  await page.getByRole("button", { name: "Forget PM" }).click();
  expect(screen.container.textContent).not.toContain("Test payments");
});

it("requires all three project files in the PM checkout", () => {
  const files = ["overview", "goals", "rules"].map((name) => ({
    path: `.project/${name}.md`,
    kind: "file" as const,
  }));
  expect(hasProjectFiles(files)).toBe(true);
  expect(hasProjectFiles(files.slice(0, 2))).toBe(false);
  expect(
    hasProjectFiles([...files.slice(0, 2), { path: ".project/rules.md", kind: "directory" }]),
  ).toBe(false);
});

it("links the soonest upcoming PM check-in to its native task and updates as schedules change", async () => {
  const future = "2099-01-01T10:00:00Z";
  const later = { ...task, id: ScheduledTaskId.make("later"), nextRunAt: future };
  const stale = { ...task, nextRunAt: "2000-01-01T09:00:00Z" };
  const unknown = { ...task, nextRunAt: null };
  await using screen = await render(
    <NextPMCheckIn project={project} checkIns={[stale, unknown, later, task]} />,
  );
  const link = screen.getByRole("link", { name: /Next check-in/ });
  expect(link.element().querySelector("time")?.dateTime).toBe(task.nextRunAt);
  expect(screen.getByRole("button", { name: "Run check-in now" }).elements()).toHaveLength(0);
  await screen.rerender(<NextPMCheckIn project={project} checkIns={[stale, unknown]} />);
  await expect.element(screen.getByText("Next check-in time unavailable")).toBeVisible();
  expect(link.elements()).toHaveLength(0);
  await screen.rerender(<NextPMCheckIn project={project} checkIns={[later]} />);
  expect(link.element().querySelector("time")?.dateTime).toBe(future);
  await link.click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.pathname).toBe("/settings/scheduled-tasks"),
  );
  expect(screen.router!.state.location.search).toEqual({
    environmentId: project.environmentId,
    taskId: later.id,
  });
});

it("runs the displayed check-in once in its environment without opening settings", async () => {
  const later = { ...task, id: ScheduledTaskId.make("later"), nextRunAt: "2099-01-02T09:00:00Z" };
  const dispatch = Promise.withResolvers<boolean>();
  const runNow = vi.fn(() => dispatch.promise);
  await using screen = await render(
    <NextPMCheckIn project={project} checkIns={[later, task]} runNow={runNow} />,
  );
  const play = screen.getByRole("button", { name: "Run check-in now" });
  const starting = screen.getByRole("button", { name: /Starting check-in/ });
  const path = screen.router!.state.location.pathname;
  await play.click();
  await expect.element(starting).toBeDisabled();
  expect(runNow).toHaveBeenCalledExactlyOnceWith({
    environmentId: project.environmentId,
    input: { id: task.id },
  });
  dispatch.resolve(true);
  await expect.element(play).toBeEnabled();
  expect(screen.router!.state.location.pathname).toBe(path);
  await screen.rerender(
    <NextPMCheckIn
      project={project}
      checkIns={[{ ...task, lastRunStatus: "running" }]}
      runNow={runNow}
    />,
  );
  await expect.element(starting).toBeDisabled();
  await screen.rerender(
    <NextPMCheckIn project={project} checkIns={[{ ...task, nextRunAt: null }]} runNow={runNow} />,
  );
  expect(screen.getByRole("button").elements()).toHaveLength(0);
  expect(runNow).toHaveBeenCalledTimes(1);
});

it("ignores disabled, blocked, one-off and new-thread tasks for PM check-ins", () => {
  expect(isPMCheckIn(task)).toBe(true);
  expect(isPMCheckIn({ ...task, enabled: false })).toBe(false);
  expect(isPMCheckIn({ ...task, blockedByPolicy: "Blocked" })).toBe(false);
  expect(isPMCheckIn({ ...task, threadMode: "new_thread" })).toBe(false);
  expect(isPMCheckIn({ ...task, schedule: { type: "once", runAt: task.nextRunAt! } })).toBe(false);
});

it("hides the scheduled check-in shortcut independently and keeps both menu entries", async () => {
  await using screen = await render(panel());
  await savePM();
  const files = screen.getByRole("button", { name: "Set up project files" });
  const checkIns = screen.getByRole("button", { name: "Set up check-ins" });
  await expect.element(files).toBeVisible();
  expect(checkIns.elements()).toHaveLength(0);
  const timing = screen.getByRole("link", { name: /Next check-in/ });
  await expect.element(timing).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Run check-in now" })).toBeVisible();
  const time = timing.element().querySelector("time")!;
  expect(time.dateTime).toBe(task.nextRunAt);
  expect(time.textContent).toMatch(/^in \d+d$/);
  const top = timing.element().getBoundingClientRect().top;
  expect(top).toBeGreaterThan(
    screen.getByRole("heading", { name: "Project manager" }).element().getBoundingClientRect()
      .bottom,
  );
  expect(top).toBeLessThan(screen.getByText("Test payments").element().getBoundingClientRect().top);
  await timing.hover();
  const tooltip = page.getByText(formatDateTimeTimestamp(task.nextRunAt!, "locale"));
  await expect.element(tooltip).toBeVisible();
  expect(tooltip.element().closest('[data-slot="tooltip-popup"]')).not.toBeNull();
  await screen.getByRole("button", { name: "Ask PM" }).click();
  for (const name of ["Set up project files", "Set up check-ins"]) {
    await expect.element(page.getByRole("menuitem", { name })).toBeVisible();
  }
  await page.getByRole("menuitem", { name: "Set up project files" }).click();
  await expect.element(screen.getByText(/Nothing was sent/)).toBeVisible();
  await screen.getByRole("button", { name: "PM settings" }).click();
  await page.getByRole("button", { name: "Forget PM" }).click();
});

it("remembers ignored files per checkout, keeps setup in Ask PM and leaves schedules alone", async () => {
  await using screen = await render(panel());
  const settings = screen.getByRole("button", { name: "PM settings" });
  const ignore = page.getByRole("checkbox", { name: "Ignore project files" });
  const files = screen.getByRole("button", { name: "Set up project files" });
  const forget = page.getByRole("button", { name: "Forget PM" });
  await savePM();
  await settings.click();
  await ignore.click();
  await expect.element(ignore).toBeChecked();
  expect(files.elements()).toHaveLength(0);
  await page.getByRole("checkbox", { name: "Hide check-in setup button" }).click();
  expect(screen.container.textContent).toContain("Next check-in");
  await forget.click();
  await screen.rerender(panel("live", true, "/second"));
  await savePM();
  await expect.element(files).toBeVisible();
  await settings.click();
  await forget.click();
  await screen.rerender(panel());
  await savePM();
  expect(files.elements()).toHaveLength(0);
  await screen.getByRole("button", { name: "Ask PM" }).click();
  await page.getByRole("menuitem", { name: "Set up project files" }).click();
  await expect.element(screen.getByText(/Nothing was sent/)).toBeVisible();
  await settings.click();
  await expect.element(ignore).toBeChecked();
  await ignore.click();
  await forget.click();
});

it("shows setup actions only for the saved PM and keeps Ask PM accessible on a short screen", async () => {
  const { innerWidth, innerHeight } = window;
  await page.viewport(390, 640);
  try {
    await using screen = await render(panel("live", true, "/shop", false));
    const dialog = await previewPM();
    expect(dialog.element().textContent).not.toMatch(
      /Ask PM|Set up project files|Set up check-ins/,
    );
    await dialog.getByRole("button", { name: "Use as my PM" }).click();
    expect(screen.container.textContent).not.toContain("Next check-in");
    for (const name of ["Set up project files", "Set up check-ins"]) {
      const button = screen.getByRole("button", { name });
      await expect.element(button).toBeVisible();
      expect(button.element().getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    }
    expect(screen.container.textContent).not.toContain("Update rules");
    await screen.getByRole("button", { name: "Ask PM" }).click();
    expect(page.getByText(/Sends immediately/).elements()).toHaveLength(0);
    expect(page.getByRole("menuitem").elements()).toHaveLength(10);
    await page.getByRole("menuitem", { name: "Update rules" }).click();
    await expect.element(screen.getByText(/Nothing was sent/)).toBeVisible();
    await screen.getByRole("button", { name: "PM settings" }).click();
    const external = page.getByRole("checkbox", { name: "Hide check-in setup button" });
    await external.click();
    expect(screen.container.textContent).not.toContain("Set up check-ins");
    await external.click();
    expect(screen.container.textContent).toContain("Set up check-ins");
    await page.getByRole("button", { name: "Forget PM" }).click();
  } finally {
    await page.viewport(innerWidth, innerHeight);
  }
});
