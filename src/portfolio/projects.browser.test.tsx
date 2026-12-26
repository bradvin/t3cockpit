import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import { useLocation } from "@tanstack/react-router";
import { isSidebarUtilityPage } from "~/components/sidebar/mainAppLocation";
import {
  scopeProjectRef,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, RunId, ThreadId } from "@t3tools/contracts";
import { expect, it, onTestFinished, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { copyKey } from "./preferences";
import { CockpitHome } from "./CockpitHome";
import { cockpitSearch, indexProjects, type Inventory, type Machine } from "./projects";

const laptop = EnvironmentId.make("laptop");
const studio = EnvironmentId.make("studio");
const projectId = ProjectId.make("shared");
const threadId = ThreadId.make("review");
const search = { env: studio, project: projectId };

async function desktopViewport() {
  const { innerWidth, innerHeight } = window;
  onTestFinished(() => page.viewport(innerWidth, innerHeight));
  await page.viewport(1280, 800);
}

function fixture(state: Machine["state"] = "live", grouped = false): Inventory {
  const machines = new Map<string, Machine>([
    [laptop, { label: "Laptop", state: "live" }],
    [studio, { label: "Studio", state, readOnly: grouped }],
  ]);
  const projects = [laptop, studio].map((environmentId) => ({
    ref: scopeProjectRef(environmentId, projectId),
    machine: machines.get(environmentId)!,
    details: {
      environmentId,
      title: "Library",
      workspaceRoot: environmentId === laptop ? "/library" : "/projects/library",
      repositoryIdentity: grouped
        ? {
            canonicalKey: "example.org/team/library",
            locator: {
              source: "git-remote" as const,
              remoteName: "origin",
              remoteUrl: "https://example.org/team/library",
            },
          }
        : null,
      faviconPath: null,
      projectIcon: null,
    },
  }));
  const threads = projects.map(({ ref }) => ({
    project: ref,
    ref: scopeThreadRef(ref.environmentId, threadId),
    title: ref.environmentId === studio ? "Waiting on Studio" : "Laptop only",
    branch: "main",
    status: grouped && ref.environmentId === laptop ? ("working" as const) : ("input" as const),
    updatedAt: "2026-12-26T12:00:00Z",
  }));
  return {
    ready: true,
    machines,
    projects: indexProjects(projects, threads),
    draftTargets: threads,
  };
}

function Dashboard({ inventory = fixture() }: { inventory?: Inventory }) {
  const query = useLocation({ select: (location) => location.search });
  return <CockpitHome inventory={inventory} search={cockpitSearch(query)} />;
}

it("keeps the exact environment and project through a native thread visit, Back and reload", async () => {
  expect(isSidebarUtilityPage("/cockpit")).toBe(true);
  expect(isSidebarUtilityPage("/cockpit/")).toBe(true);
  await using screen = await render(<Dashboard />, { router: "/cockpit?list=true" });
  const router = screen.router!;
  await screen.getByRole("link", { name: /Library.*Studio/ }).click();
  const row = screen.getByRole("link", { name: /Waiting on Studio.*Needs input/ });
  await expect.element(row).toBeVisible();
  expect(screen.container.textContent).not.toContain("Laptop only");
  expect(router.state.location.search).toEqual(search);
  const bookmark = router.state.location.href;
  await row.click();
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/studio/review"));
  router.history.back();
  await vi.waitFor(() => expect(router.state.location.href).toBe(bookmark));
  await expect.element(row).toBeVisible();
  await screen.unmount();
  await using reloaded = await render(<Dashboard />, { router: bookmark });
  await expect.element(reloaded.getByText("Waiting on Studio")).toBeVisible();
  await reloaded.getByRole("link", { name: "Cockpit" }).click();
  await expect.element(reloaded.getByRole("heading", { name: "Projects" })).toBeVisible();
});

it("does not open stale cached threads or substitute another environment while reconnecting", async () => {
  await desktopViewport();
  const view = (state: Machine["state"]) => (
    <CockpitHome inventory={fixture(state, true)} search={search} />
  );
  await using screen = await render(view("live"));
  await expect.element(screen.getByText("Waiting on Studio")).toBeVisible();
  await screen.rerender(view("offline"));
  await expect.element(screen.getByText(/Studio is offline/)).toBeVisible();
  await screen.getByRole("button", { name: /Environments/ }).click();
  await expect.element(screen.getByRole("link", { name: /Laptop.*library/ })).toBeVisible();
  expect(screen.container.textContent).not.toContain("Laptop only");
  expect(screen.container.textContent).not.toContain("Waiting on Studio");
  await screen.rerender(view("loading"));
  await expect.element(screen.getByText(/Loading project/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Laptop only");
  await screen.rerender(view("live"));
  await expect.element(screen.getByText("Waiting on Studio")).toBeVisible();
});

it("shows one repository row and selects the urgent checkout until another is explicitly chosen", async () => {
  await desktopViewport();
  const inventory = fixture("live", true);
  await using screen = await render(<Dashboard inventory={inventory} />, {
    router: "/cockpit?list=true",
  });
  const router = screen.router!;
  const group = screen.getByRole("link", { name: /Library.*Needs attention/ });
  await expect.element(group).toBeVisible();
  expect(screen.container.querySelectorAll("ul > li")).toHaveLength(1);
  expect(screen.container.textContent).not.toMatch(/Laptop|Studio/);
  await group.click();
  await expect.element(screen.getByText("Waiting on Studio")).toBeVisible();
  expect(router.state.location.search).toEqual(search);
  await screen.getByRole("button", { name: /Environments/ }).click();
  await expect
    .element(screen.getByRole("link", { name: /Studio.*Read only.*projects\/library/ }))
    .toHaveAttribute("aria-current", "page");
  await screen.getByRole("link", { name: /Laptop.*library/ }).click();
  await expect.element(screen.getByText("Laptop only")).toBeVisible();
  await screen.getByRole("link", { name: "Cockpit" }).click();
  await group.click();
  await expect.element(screen.getByText("Laptop only")).toBeVisible();
  expect(screen.container.textContent).not.toContain("Waiting on Studio");
  await screen.getByRole("link", { name: /Laptop only.*Working/ }).click();
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/laptop/review"));
});

it("keeps a reconnecting machine visible even without cached projects after startup", async () => {
  const inventory = fixture("loading", true);
  inventory.projects = inventory.projects.filter((p) => p.ref.environmentId === laptop);
  await using screen = await render(<Dashboard inventory={inventory} />, {
    router: "/cockpit?list=true",
  });
  await expect.element(screen.getByText(/Connecting.*Studio/)).toBeVisible();
  await expect.element(screen.getByRole("link", { name: "Manage connections" })).toBeVisible();
  await expect.element(screen.getByRole("link", { name: /Library.*Laptop/ })).toBeVisible();
  expect(screen.container.textContent).not.toContain("Waiting on Studio");
});

it("shows missing peer coverage and links to Connections without inventing a checkout", async () => {
  const peers = { linkedOnly: ["Server"], loading: false, incomplete: true };
  await using screen = await render(<Dashboard inventory={{ ...fixture("live", true), peers }} />, {
    router: "/cockpit",
  });
  await expect.element(screen.getByText(/Linked only.*Server/)).toBeVisible();
  await expect.element(screen.getByText(/could not be checked/)).toBeVisible();
  expect(screen.container.querySelectorAll("ul > li")).toHaveLength(1);
  await screen.getByRole("link", { name: "Manage connections" }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.pathname).toBe("/settings/connections"),
  );
});

it("distinguishes identical machine labels and checkout paths by their scoped IDs", async () => {
  await desktopViewport();
  const inventory = fixture("live", true);
  inventory.projects = inventory.projects.map((copy) => ({
    ...copy,
    machine: { ...copy.machine, label: "Build server" },
    details: { ...copy.details, workspaceRoot: "/work/library" },
  }));
  await using screen = await render(<CockpitHome inventory={inventory} search={search} />);
  await expect.element(screen.getByText(/Build server.*studio:shared/)).toBeVisible();
  await screen.getByRole("button", { name: /Environments/ }).click();
  await expect
    .element(screen.getByRole("link", { name: /Build server.*studio:shared/ }))
    .toBeVisible();
  await expect
    .element(screen.getByRole("link", { name: /Build server.*laptop:shared/ }))
    .toBeVisible();
});

it("distinguishes loading from empty, and rejects incomplete or malformed bookmarks", async () => {
  const empty = { ...fixture(), projects: [] };
  await using screen = await render(
    <CockpitHome inventory={{ ...empty, ready: false }} search={{}} />,
  );
  await expect.element(screen.getByText(/Loading projects/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("No projects");
  await screen.rerender(<CockpitHome inventory={empty} search={{}} />);
  await expect.element(screen.getByText(/No projects available/)).toBeVisible();
  for (const raw of [
    { project: projectId },
    { env: [studio], project: projectId },
    { env: studio, project: "shared " },
    search,
  ]) {
    await screen.rerender(
      <CockpitHome inventory={raw === search ? empty : fixture()} search={cockpitSearch(raw)} />,
    );
    await expect.element(screen.getByText(/This project is unavailable/)).toBeVisible();
  }
});

function withStars(inventory: Inventory, cleanup: DisposableStack) {
  const storageKey = "t3cockpit:stars:v1";
  const previous = localStorage.getItem(storageKey);
  cleanup.defer(() => {
    if (previous === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, previous);
  });
  localStorage.setItem(storageKey, JSON.stringify(inventory.projects.map(copyKey)));
}

it("opens the full directory from an empty starred list and stars only the checkout found by search", async () => {
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const { CockpitProjects } = await import("./CockpitNavigation");
  const inventory = fixture("live", true);
  using cleanup = new DisposableStack();
  withStars({ ...inventory, projects: [] }, cleanup);
  await using screen = await render(
    <SidebarProvider className="flex-col">
      <CockpitProjects inventory={inventory} />
      <Dashboard inventory={inventory} />
    </SidebarProvider>,
    { router: "/cockpit" },
  );
  const nav = screen.getByRole("navigation", { name: "Cockpit projects" });
  const empty = nav.getByText("Starred projects are listed here", { exact: true });
  await expect.element(empty).toBeVisible();
  await expect.element(nav.getByRole("separator")).toBeVisible();
  expect(nav.element().textContent).not.toMatch(/(?:Starred|Projects)\s*0/);
  expect(nav.element().querySelector("input")).toBeNull();
  await expect.element(nav.getByRole("link", { name: /Inbox\s*1/ })).toBeVisible();
  const projects = nav.getByRole("link", { name: /Projects\s*1/ });
  await projects.click();
  await expect.element(screen.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect.element(projects).toHaveAttribute("aria-current", "page");
  const field = screen.getByRole("searchbox", { name: "Search projects" });
  await field.fill("missing");
  await expect.element(screen.getByText("No matching projects")).toBeVisible();
  await expect.element(projects).toBeVisible();
  await field.fill("LAPTOP");
  const star = screen.getByRole("button", { name: /Star Library.*Laptop/ });
  await star.click();
  await expect.element(star).toHaveAttribute("aria-pressed", "true");
  const link = nav.getByRole("link", { name: /Library.*Needs attention/ });
  await expect.element(link).toBeVisible();
  expect(nav.element().querySelector(".lucide-star")).toBeNull();
  await field.fill("");
  await link.click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.search).toEqual({ env: laptop, project: projectId }),
  );
  await screen.getByRole("button", { name: "Star this checkout" }).click();
  await expect.element(empty).toBeVisible();
  await expect.element(nav.getByRole("link", { name: /Inbox\s*1/ })).toBeVisible();
});

it("refreshes a starred sidebar row when an unstarred environment changes", async () => {
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const { CockpitProjects } = await import("./CockpitNavigation");
  const inventory = fixture("live", true);
  const [local, remote] = inventory.projects;
  using cleanup = new DisposableStack();
  withStars({ ...inventory, projects: [local!] }, cleanup);
  const view = (state: Machine["state"], questions: number) => {
    const projects = indexProjects(
      [local!, { ...remote!, machine: { ...remote!.machine, state } }],
      [
        { ...local!.threads[0]!, project: local!.ref },
        ...Array.from({ length: questions }, (_, i) => ({
          ...remote!.threads[0]!,
          ref: scopeThreadRef(studio, ThreadId.make("question-" + i)),
          project: remote!.ref,
        })),
      ],
    );
    return (
      <SidebarProvider>
        <CockpitProjects inventory={{ ...inventory, projects }} />
      </SidebarProvider>
    );
  };
  await using screen = await render(view("live", 0), { router: "/cockpit" });
  const row = screen.getByRole("link", { name: /Library/ });
  await expect.element(row.getByText("Working", { exact: true })).toBeVisible();
  await screen.rerender(view("live", 2));
  await expect.element(row.getByText("Needs attention 2", { exact: true })).toBeVisible();
  await screen.rerender(view("offline", 2));
  await expect.element(row.getByText("Working", { exact: true })).toBeVisible();
  await screen.rerender(view("live", 1));
  await expect.element(row.getByText("Needs attention", { exact: true })).toBeVisible();
  await row.click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.search).toEqual({ env: laptop, project: projectId }),
  );
});

it("switches between Cockpit and standard T3, and groups starred copies", async () => {
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const { CockpitNavigation, CockpitProjects } = await import("./CockpitNavigation");
  using cleanup = new DisposableStack();
  withStars(fixture("live", true), cleanup);
  await using screen = await render(
    <SidebarProvider>
      <CockpitNavigation />
      <CockpitProjects inventory={fixture("live", true)} />
    </SidebarProvider>,
    { router: "/" },
  );
  const mode = screen.getByRole("switch", { name: "Cockpit view" });
  if (mode.element().getAttribute("aria-checked") === "true") await mode.click();
  await mode.click();
  await expect.element(mode).toHaveAttribute("aria-checked", "true");
  await expect
    .element(screen.getByRole("link", { name: /Library.*Needs attention/ }))
    .toBeVisible();
  expect(screen.container.textContent).not.toMatch(/Studio|Laptop/);
  await screen.getByRole("link", { name: /Library/ }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.search).toEqual(search));
  await mode.click();
  await expect.element(mode).toHaveAttribute("aria-checked", "false");
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/"));
});

it("stars only the selected copy and keeps hidden attention visible in All", async () => {
  await using screen = await render(<Dashboard />, { router: "/cockpit?list=true" });
  await screen.getByRole("link", { name: /Library.*Studio/ }).click();
  await screen.getByRole("button", { name: "Star this checkout" }).click();
  await screen.getByRole("link", { name: "Cockpit" }).click();
  await screen.getByRole("button", { name: "Starred" }).click();
  await expect.element(screen.getByRole("link", { name: /Library.*Studio/ })).toBeVisible();
  expect(screen.container.textContent).not.toContain("Laptop");
  await screen.getByRole("button", { name: "All" }).click();
  await expect.element(screen.getByRole("link", { name: /Library.*Laptop/ })).toBeVisible();
});

it("keeps the workflow inbox scoped and opens the exact question in T3", async () => {
  const { RunLinks } = await import("../work/Inbox");
  const { WorkflowRun } = await import("@t3tools/contracts");
  const { decodeUnknownSync } = await import("effect/Schema");
  const run = decodeUnknownSync(WorkflowRun)({
    runId: "run1",
    workflow: "Review",
    version: 1,
    title: "Review build",
    status: "waiting",
    detail: null,
    result: null,
    pauses: 0,
    retired: false,
    resumesAt: null,
    parentRunId: null,
    parentStep: null,
    tags: ["cockpit-project:shared", "cockpit-environment:studio"],
    startedAt: "2026-01-01",
    updatedAt: "2026-01-01",
    endedAt: null,
  });
  const project = fixture().projects[1]!;
  await using screen = await render(
    <RunLinks
      environmentId={studio}
      project={project}
      runs={[run, { ...run, runId: "other", tags: [], title: "Unrelated" }]}
      questions={[
        {
          runId: "run1",
          name: "gate",
          request: { title: "Ready for QA?" },
          thread: null,
          askedAt: "today",
        },
      ]}
    />,
  );
  expect(screen.container.textContent).not.toContain("Unrelated");
  await screen.getByRole("link", { name: /Ready for QA/ }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.search).toEqual({ env: studio, run: "run1" }),
  );
});

it("tracks work without starting a thread and separates environments", async () => {
  await desktopViewport();
  await using screen = await render(<Dashboard />, { router: "/cockpit?list=true" });
  await screen.getByRole("link", { name: /Library.*Studio/ }).click();
  await screen.getByText(/Tracked work/).click();
  await screen.getByRole("textbox", { name: "Work brief" }).fill("Fix search");
  await screen.getByRole("button", { name: "Track" }).click();
  await expect.element(screen.getByRole("checkbox", { name: "Fix search" })).toBeVisible();
  expect(screen.router!.state.location.search).toEqual(search);
  await screen.getByRole("link", { name: "Cockpit" }).click();
  await screen.getByRole("link", { name: /Library.*Laptop/ }).click();
  expect(screen.container.textContent).not.toContain("Fix search");
});

it("keeps pasted issue text in one JSON argument, with a stable workflow key", async () => {
  const { featureCommand } = await import("../work/FeatureCommand");
  const project = fixture().projects[1]!;
  const entry = { key: "a".repeat(36), brief: "Don't run $(example)\n' ; echo bad" };
  const command = featureCommand(project, entry)!;
  expect(command).toEqual(featureCommand(project, entry));
  expect(command.split("'")).toHaveLength(3);
  expect(JSON.parse(command.split("'")[1]!)).toEqual({
    environment: studio,
    project: projectId,
    checkout: "/projects/library",
    brief: entry.brief,
  });
  expect(featureCommand(project, { ...entry, key: "untrusted;" })).toBeNull();
});

it("requires matching workflow source and live revision before preparing a command", async () => {
  const { matchesWorkflow } = await import("../work/FeatureCommand");
  const { default: source } = await import("~/cockpit-feature.txt?raw");
  const definition = { revision: 2, problem: null };
  const file = {
    name: "cockpit-feature.ts",
    workflows: ["cockpit-feature@1"],
    problems: [],
    source,
  };
  const files = { ...definition, problems: [], files: [file] };
  const live = { definition, workflows: [{ name: "cockpit-feature", version: 1, triggers: [] }] };
  expect(matchesWorkflow(files, live)).toBe(true);
  expect(matchesWorkflow({ ...files, files: [{ ...file, source: "changed" }] }, live)).toBe(false);
  expect(matchesWorkflow({ ...files, revision: 3 }, live)).toBe(false);
  expect(matchesWorkflow(files, { ...live, workflows: [] })).toBe(false);
});

it("opens the starred checkout even when an unstarred sibling has a pending question", async () => {
  await desktopViewport();
  await using screen = await render(<Dashboard inventory={fixture("live", true)} />, {
    router: "/cockpit?list=true",
  });
  await screen.getByRole("link", { name: /Library.*Needs attention/ }).click();
  await screen.getByRole("button", { name: /Environments/ }).click();
  await screen.getByRole("link", { name: /Laptop.*library/ }).click();
  await screen.getByRole("button", { name: "Star this checkout" }).click();
  await expect.element(screen.getByText("Needs attention · Studio")).toBeVisible();
  await screen.getByRole("button", { name: /Environments/ }).click();
  await screen.getByRole("link", { name: /Studio.*library/ }).click();
  await screen.getByRole("link", { name: "Cockpit" }).click();
  await screen.getByRole("button", { name: "Starred" }).click();
  await screen.getByRole("link", { name: /Library.*Working/ }).click();
  await expect.element(screen.getByText("Laptop only")).toBeVisible();
  await screen.getByRole("button", { name: "Star this checkout" }).click();
});

it("defaults to a live cross-project inbox, preserving exact targets and the project browser", async () => {
  const inventory = fixture();
  const [a, b] = inventory.projects;
  const first = a!.threads[0]!;
  inventory.projects = [
    {
      ...a!,
      threads: [
        {
          ...first,
          status: "completed",
          unread: { completedAt: first.updatedAt, local: false },
          title: "Report ready",
          preview: "All tests passed",
        },
        {
          ...first,
          ref: scopeThreadRef(laptop, ThreadId.make("old")),
          status: "completed",
          title: "Already read",
        },
        {
          ...first,
          ref: scopeThreadRef(laptop, ThreadId.make("busy")),
          status: "working",
          title: "Still running",
        },
        {
          ...first,
          ref: scopeThreadRef(laptop, ThreadId.make("approval")),
          status: "approval",
          title: "Install package",
        },
      ],
    },
    b!,
  ];
  await using screen = await render(<Dashboard inventory={inventory} />, { router: "/cockpit" });
  await expect.element(screen.getByRole("heading", { name: "Inbox" })).toBeVisible();
  const content = screen.container.textContent!;
  expect(content).not.toMatch(/Already read|Still running/);
  expect(content.indexOf("Install package")).toBeLessThan(content.indexOf("Report ready"));
  expect(content).toContain("All tests passed");
  expect(screen.container.querySelector("button[aria-expanded]")).toBeNull();
  const { threadEnvironment } = await import("~/state/threads");
  const Effect = await import("effect/Effect");
  using visit = vi
    .spyOn(threadEnvironment.visit, "run")
    .mockReturnValue(Effect.succeed({ sequence: 1 }));
  await screen.getByRole("button", { name: "Mark all as read" }).click();
  expect(visit.mock.calls.map(([, command]) => command)).toEqual([
    { environmentId: laptop, input: { threadId, visitedAt: first.updatedAt } },
  ]);
  await screen.getByRole("link", { name: "Projects" }).click();
  await expect.element(screen.getByRole("button", { name: "Starred" })).toBeVisible();
  await screen.getByRole("link", { name: "Inbox" }).click();
  await screen.getByRole("link", { name: /Waiting on Studio/ }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/studio/review"));
});

it("marks only displayed replies read across machines and keeps later completions unread", async () => {
  const { useUiStateStore } = await import("~/uiStateStore");
  const { makeThreadFixture } = await import("~/test-fixtures");
  const { conversations } = await import("../native/threads");
  const { CockpitProjects } = await import("./CockpitNavigation");
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const inventory = fixture();
  const before = "2026-12-26T10:00:00.000Z";
  const completedAt = "2026-12-26T11:00:00.000Z";
  const later = "2026-12-26T12:00:00.000Z";
  const replies = [laptop, studio].map((environmentId) =>
    makeThreadFixture({
      environmentId,
      projectId,
      id: threadId,
      updatedAt: later,
      latestRun: {
        runId: RunId.make("done"),
        status: "completed",
        requestedAt: null,
        startedAt: null,
        completedAt,
        assistantMessageId: null,
      },
    }),
  );
  const pending = { ...replies[0]!, id: ThreadId.make("question"), hasPendingUserInput: true };
  const shells = [...replies, pending];
  const keys = shells.map((shell) =>
    scopedThreadKey(scopeThreadRef(shell.environmentId, shell.id)),
  );
  const original = useUiStateStore.getState().threadLastVisitedAtById;
  onTestFinished(() => useUiStateStore.setState({ threadLastVisitedAtById: original }));
  useUiStateStore.setState({
    threadLastVisitedAtById: Object.fromEntries(keys.map((key) => [key, before])),
  });

  function Inbox() {
    const visits = useUiStateStore((state) => state.threadLastVisitedAtById);
    const projects = indexProjects(inventory.projects, conversations(shells, later, visits));
    const live = { ...inventory, projects };
    return (
      <SidebarProvider className="flex-col">
        <CockpitProjects inventory={live} />
        <Dashboard inventory={live} />
      </SidebarProvider>
    );
  }

  await using screen = await render(<Inbox />, { router: "/cockpit" });
  await expect.element(screen.getByRole("link", { name: /Inbox\s*3/ })).toBeVisible();
  const button = screen.getByRole("button", { name: "Mark all as read" });
  await button.click();
  await expect.element(screen.getByRole("link", { name: /Inbox\s*1/ })).toBeVisible();
  expect(button.elements()).toHaveLength(0);
  await expect.element(screen.getByText("Needs input")).toBeVisible();
  const visits = useUiStateStore.getState().threadLastVisitedAtById;
  expect(keys.map((key) => visits[key])).toEqual([completedAt, completedAt, before]);
  const next = { ...replies[0]!, latestRun: { ...replies[0]!.latestRun!, completedAt: later } };
  expect(conversations([next], later, visits)[0]?.unread).toEqual({
    completedAt: later,
    local: true,
  });
  expect(conversations([{ ...next, lastVisitedAt: before }], later, visits)[0]?.unread).toEqual({
    completedAt: later,
    local: false,
  });
});

it("removes stale requests and leaves unlinked workflow questions accessible", async () => {
  const inventory = fixture("offline", true);
  await using screen = await render(<Dashboard inventory={inventory} />, { router: "/cockpit" });
  expect(screen.container.textContent).not.toContain("Waiting on Studio");
  await expect.element(screen.getByText(/No pending items/)).toBeVisible();
  await screen.rerender(
    <Dashboard
      inventory={{
        ...inventory,
        workflows: [
          {
            environmentId: laptop,
            result: {
              _tag: "Success",
              value: {
                workflows: [],
                runs: [],
                questions: [
                  {
                    runId: "gate",
                    name: "ask",
                    askedAt: "2026-01-01",
                    request: { title: "Check release?" },
                    thread: null,
                  },
                ],
              },
            },
          },
        ],
      }}
    />,
  );
  await screen.getByRole("link", { name: /Check release/ }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.search).toEqual({ env: laptop, run: "gate" }),
  );
});

it("links Inbox and Projects above stars and clears the selected checkout", async () => {
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const { CockpitProjects } = await import("./CockpitNavigation");
  const sidebar = (inventory: Inventory) => (
    <SidebarProvider>
      <CockpitProjects inventory={inventory} />
    </SidebarProvider>
  );
  const inventory = fixture();
  const laptopCopy = inventory.projects[0]!;
  inventory.projects = [
    {
      ...laptopCopy,
      threads: [
        {
          ...laptopCopy.threads[0]!,
          status: "completed",
          unread: { completedAt: laptopCopy.threads[0]!.updatedAt, local: false },
        },
      ],
    },
    inventory.projects[1]!,
  ];
  await using screen = await render(sidebar(inventory), {
    router: "/cockpit?env=studio&project=shared",
  });
  const inbox = screen.getByRole("link", { name: /Inbox\s*2/ });
  const projects = screen.getByRole("link", { name: /Projects\s*2/ });
  expect(screen.container.querySelector("nav a")).toBe(inbox.element());
  expect(inbox.element().nextElementSibling).toBe(projects.element());
  expect(projects.element().getAttribute("aria-current")).toBeNull();
  await projects.click();
  await vi.waitFor(() => expect(screen.router!.state.location.href).toBe("/cockpit?list=true"));
  await expect.element(projects).toHaveAttribute("aria-current", "page");
  expect(inbox.element().getAttribute("aria-current")).toBeNull();
  await expect.element(inbox).toBeVisible();
  await inbox.click();
  await vi.waitFor(() => expect(screen.router!.state.location.href).toBe("/cockpit"));
  await expect.element(inbox).toHaveAttribute("aria-current", "page");
  expect(projects.element().getAttribute("aria-current")).toBeNull();
  await screen.rerender(sidebar(fixture("offline", true)));
  await expect.element(screen.getByRole("link", { name: /Inbox\s*0/ })).toBeVisible();
});

it("tracks new drafts and replies across machines and resumes each original composer", async () => {
  const { DraftId, useComposerDraftStore } = await import("~/composerDraftStore");
  const initial = useComposerDraftStore.getState();
  using stack = new DisposableStack();
  stack.defer(() => useComposerDraftStore.setState(initial, true));
  const inventory = fixture();
  const local = inventory.projects[0]!;
  const remote = inventory.projects[1]!;
  const reply = remote.threads[0]!.ref;
  const draft = DraftId.make("fresh");
  initial.setProjectDraftThreadId(local.ref, draft, { threadId: ThreadId.make("new") });
  initial.setPrompt(draft, "New idea");
  initial.setPrompt(reply, "My reply\nPrivate second line");
  initial.setPrompt(local.threads[0]!.ref, "   ");
  await using screen = await render(<Dashboard inventory={inventory} />, { router: "/cockpit" });
  await expect.element(screen.getByRole("heading", { name: /Drafts\s*2/ })).toBeVisible();
  expect(screen.container.querySelector("h1 + *")?.textContent).toBe("4");
  expect(screen.container.textContent).not.toContain("Private second line");
  const router = screen.router!;
  await screen.getByRole("link", { name: /Library.*Studio.*Waiting on Studio.*My reply/ }).click();
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/studio/review"));
  expect(initial.getComposerDraft(reply)?.prompt).toBe("My reply\nPrivate second line");
  router.history.back();
  await screen.getByRole("link", { name: /Library.*Laptop.*New idea/ }).click();
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/draft/fresh"));
  router.history.back();
  await expect.element(screen.getByText("New idea")).toBeVisible();
  initial.markDraftThreadPromoting(draft, scopeThreadRef(laptop, ThreadId.make("new")));
  await expect.element(screen.getByRole("heading", { name: /Drafts\s*1/ })).toBeVisible();
  initial.clearComposerContent(reply);
  await vi.waitFor(() => expect(screen.container.textContent).not.toContain("Drafts"));
});

it("counts attachment-only replies in a quiet inbox and excludes disconnected drafts", async () => {
  const { useComposerDraftStore } = await import("~/composerDraftStore");
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const { CockpitProjects } = await import("./CockpitNavigation");
  const initial = useComposerDraftStore.getState();
  using stack = new DisposableStack();
  stack.defer(() => useComposerDraftStore.setState(initial, true));
  const inventory = fixture("offline", true);
  initial.setPrompt(scopeThreadRef(studio, threadId), "Offline draft");
  const ref = scopeThreadRef(laptop, threadId);
  const file = new File(["report"], "report.pdf", { type: "application/pdf" });
  initial.addFiles(ref, [
    {
      type: "file",
      id: "report",
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      file,
    },
  ]);
  await using screen = await render(
    <SidebarProvider className="flex-col">
      <CockpitProjects inventory={inventory} />
      <Dashboard inventory={inventory} />
    </SidebarProvider>,
    { router: "/cockpit" },
  );
  await expect.element(screen.getByRole("link", { name: /Inbox\s*1/ })).toBeVisible();
  await expect
    .element(screen.getByRole("link", { name: /Laptop only.*1 attachment/ }))
    .toBeVisible();
  expect(screen.container.textContent).not.toMatch(/No pending items|Offline draft/);
  initial.clearComposerContent(ref);
  await expect.element(screen.getByRole("link", { name: /Inbox\s*0/ })).toBeVisible();
  await expect.element(screen.getByText(/No pending items/)).toBeVisible();
});

it("lists every unsent draft for just the selected checkout and resumes the original draft", async () => {
  const { DraftId, useComposerDraftStore } = await import("~/composerDraftStore");
  const initial = useComposerDraftStore.getState();
  using stack = new DisposableStack();
  stack.defer(() => useComposerDraftStore.setState(initial, true));
  const add = (id: string, prompt: string, env = studio, project = projectId) => {
    const draftId = DraftId.make(id);
    initial.setProjectDraftThreadId(scopeProjectRef(env, project), draftId, {
      threadId: ThreadId.make(id),
      createdAt: id === "newer" ? "2026-01-02T00:00:00Z" : "2026-01-01T00:00:00Z",
    });
    initial.setPrompt(draftId, prompt);
    return draftId;
  };
  add("older", "First draft");
  const current = add("newer", "Second draft\nMore detail");
  add("foreign", "Other machine", laptop);
  add("neighbor", "Other project", studio, ProjectId.make("different"));
  add("blank", "");
  initial.markDraftThreadPromoting(add("sent", "Already sent"), scopeThreadRef(studio, threadId));
  await using screen = await render(
    <CockpitHome inventory={fixture("live", true)} search={search} />,
  );
  await expect.element(screen.getByRole("heading", { name: /Draft threads\s*2/ })).toBeVisible();
  const text = screen.container.textContent!;
  expect(text).not.toMatch(/Other machine|Other project|Already sent|More detail/);
  expect(text.indexOf("Second draft")).toBeLessThan(text.indexOf("First draft"));
  await screen.getByRole("link", { name: "Second draft" }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/draft/newer"));
  expect(initial.getComposerDraft(current)?.prompt).toBe("Second draft\nMore detail");
});

it("remembers sidebar sorting and moves projects by keyboard and pointer without opening them", async () => {
  const { SidebarProvider } = await import("~/components/ui/sidebar");
  const { CockpitProjects } = await import("./CockpitNavigation");
  const inventory = fixture();
  inventory.projects = inventory.projects.map((project) => ({
    ...project,
    details: {
      ...project.details,
      title: project.ref.environmentId === studio ? "Zebra" : "Atlas",
    },
  }));
  const sidebar = (
    <SidebarProvider>
      <CockpitProjects inventory={inventory} />
    </SidebarProvider>
  );
  using cleanup = new DisposableStack();
  withStars(inventory, cleanup);
  cleanup.defer(() => localStorage.removeItem("t3cockpit:project-sort:v1"));
  await using screen = await render(sidebar, { router: "/cockpit" });
  const titles = () =>
    [...screen.container.querySelectorAll("nav a[title]")].map((row) => row.getAttribute("title"));
  const choose = async (name: string) => {
    await screen.getByRole("button", { name: /Sort projects/ }).click();
    await page.getByRole("menuitemradio", { name }).click();
  };
  expect(titles()).toEqual(["Atlas", "Zebra"]);
  await choose("Name Z–A");
  await vi.waitFor(() => expect(titles()).toEqual(["Zebra", "Atlas"]));
  await screen.getByRole("link", { name: /Zebra/ }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.search).toEqual(search));
  screen.router!.history.back();
  await vi.waitFor(() => expect(screen.router!.state.location.href).toBe("/cockpit"));
  await choose("Manual");
  const handle = screen.getByRole("button", { name: "Reorder Zebra" });
  await expect.element(handle).toBeVisible();
  handle.element().focus();
  await userEvent.keyboard("[Space]");
  await expect.element(handle).toHaveAttribute("aria-pressed", "true");
  await userEvent.keyboard("[ArrowDown]");
  await userEvent.keyboard("[Space]");
  await vi.waitFor(() => expect(titles()).toEqual(["Atlas", "Zebra"]));
  expect(screen.router!.state.location.href).toBe("/cockpit");
  await choose("Name Z–A");
  await screen.unmount();
  await using restored = await render(sidebar, { router: "/cockpit" });
  await expect
    .element(restored.getByRole("button", { name: "Sort projects by Name Z–A" }))
    .toBeVisible();
  await restored.getByRole("button", { name: /Sort projects/ }).click();
  await page.getByRole("menuitemradio", { name: "Manual" }).click();
  await expect.element(restored.getByRole("button", { name: "Reorder Atlas" })).toBeVisible();
  expect(restored.container.querySelector("nav a[title]")?.getAttribute("title")).toBe("Atlas");
  await userEvent.dragAndDrop(
    restored.getByRole("button", { name: "Reorder Atlas" }),
    restored.getByRole("button", { name: "Reorder Zebra" }),
    { steps: 12 },
  );
  await vi.waitFor(() =>
    expect(restored.container.querySelector("nav a[title]")?.getAttribute("title")).toBe("Zebra"),
  );
  expect(restored.router!.state.location.href).toBe("/cockpit");
});
