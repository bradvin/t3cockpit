// Copied into the disposable T3 web test workspace only by npm run screenshots.
import "~/index.css";
import { RegistryProvider } from "@effect/atom-react";
import { useLocation } from "@tanstack/react-router";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EMPTY_ENVIRONMENT_THREAD_STATE } from "@t3tools/client-runtime/state/threads";
import {
  EnvironmentId,
  ProjectId,
  ScheduledTaskId,
  ThreadId,
  type ProjectIconColor,
} from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult } from "effect/reactivity";
import { expect, it } from "vite-plus/test";
import { page, commands } from "vite-plus/test/browser";
import { SidebarProvider, Sidebar, SidebarContent, SidebarGroup } from "~/components/ui/sidebar";
import { SidebarChromeHeader, SidebarChromeFooter } from "~/components/sidebar/SidebarChrome";
import { SidebarFolderDrop } from "~/components/sidebar/SidebarFolderDrop";
import { CockpitNavigation, CockpitProjects } from "./portfolio/CockpitNavigation";
import { minuteTick } from "@t3tools/client-runtime/clock";
import { environmentThreadStateAtom } from "~/state/threads";
import { environmentSession } from "~/state/session";
import { serverEnvironment } from "~/state/server";
import { makeThreadProjectionFixture } from "~/test-fixtures";
import { threadWithHistory } from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { CockpitHome } from "./portfolio/CockpitHome";
import { copyKey } from "./portfolio/preferences";
import {
  cockpitSearch,
  indexProjects,
  type ProjectSource,
  type Conversation,
} from "./portfolio/projects";

const studio = EnvironmentId.make("studio");
const laptop = EnvironmentId.make("laptop");
const machines = new Map([
  [
    studio,
    { label: "Studio", state: "live", canReadBriefs: true, canOperate: true, workflows: true },
  ],
  [
    laptop,
    { label: "Laptop", state: "live", canReadBriefs: true, canOperate: true, workflows: false },
  ],
] as const);

function project(
  title: string,
  icon: string,
  color: ProjectIconColor,
  environmentId = studio,
): ProjectSource {
  const slug = title.toLowerCase().replaceAll(" ", "-");
  const repo = "github.com/fieldkit-labs/" + slug;
  return {
    ref: scopeProjectRef(environmentId, ProjectId.make(slug)),
    machine: machines.get(environmentId)!,
    details: {
      environmentId,
      title,
      hasCustomTitle: true,
      workspaceRoot: (environmentId === studio ? "/projects/" : "/work/") + slug,
      projectIcon: { kind: "lucide", name: icon, color },
      faviconPath: null,
      repositoryIdentity: {
        canonicalKey: repo,
        locator: { source: "git-remote", remoteName: "origin", remoteUrl: "https://" + repo },
      },
    },
  };
}

const atlas = project("Atlas", "map", "emerald");
const relay = project("Relay API", "radio", "violet", laptop);
const beacon = project("Beacon", "tower-control", "amber");
const prism = project("Prism UI", "layers", "pink", laptop);
const notes = project("Field Notes", "notebook-pen", "sky", laptop);
const starred = [
  atlas,
  relay,
  beacon,
  prism,
  notes,
  project("Campfire", "flame", "orange"),
  project("Orbit", "orbit", "blue", laptop),
  project("Summit", "mountain", "teal"),
];
const projects = [
  ...starred,
  project("Atlas", "map", "emerald", laptop),
  project("Compass", "compass", "gray"),
  project("Trail Docs", "book-open", "cyan"),
];
// Use T3's minute precision for all relative times in this run.
const minute = Date.parse(minuteTick.getSnapshot() + ":00.000Z");
const at = (minutes: number) => new Date(minute + minutes * 60000).toISOString();
const base = makeThreadProjectionFixture();
const { runs, items } = threadWithHistory(base.thread.id, 1);
const nextStep = "Test the offline map on a phone in airplane mode.";
const plan = [
  "Next: " + nextStep,
  "Goal: Let hikers follow a saved trail without a signal.",
  "Watch: The largest trail pack is still 12 MB over budget.",
].join("\n");

function thread(
  owner: ProjectSource,
  title: string,
  branch: string,
  status: Conversation["status"],
  age: number,
  preview?: string,
) {
  return {
    project: owner.ref,
    ref: scopeThreadRef(owner.ref.environmentId, ThreadId.make(branch)),
    title,
    branch,
    status,
    updatedAt: at(-age),
    preview,
    unread: status === "completed" && preview ? { completedAt: at(-age), local: true } : undefined,
  };
}
const threads = [
  thread(
    atlas,
    "Choose a default map radius",
    "map-cache",
    "input",
    3,
    "Should we save 5 km around the trail or let hikers choose the distance?",
  ),
  thread(atlas, "Run the offline migration on staging", "migration", "approval", 9),
  thread(atlas, "Compress elevation tiles", "tile-size", "working", 4),
  thread(atlas, "Retry interrupted downloads", "retry", "working", 12),
  thread(atlas, "Check contrast on contour lines", "contrast", "queued", 24),
  thread(
    atlas,
    "Add a storage estimate before download",
    "storage",
    "completed",
    35,
    "The download sheet now shows the file size and free space on the device.",
  ),
  {
    ...thread(atlas, "Offline maps launch", "main", "completed", 44),
    ref: scopeThreadRef(studio, base.thread.id),
    briefSource: { worktree: null, latest: runs[0]!.id },
  },
  thread(
    relay,
    "Set the retry limit for webhooks",
    "webhooks",
    "input",
    18,
    "How many attempts should we make before moving an event to the retry queue?",
  ),
  thread(beacon, "Group alerts by region", "regions", "working", 12),
  thread(prism, "Check keyboard navigation", "tabs", "working", 14),
  thread(notes, "Index trail names for search", "search", "queued", 20),
  thread(
    prism,
    "Add compact buttons",
    "buttons",
    "completed",
    47,
    "The compact variant passes the keyboard and contrast checks.",
  ),
];
const inventory = { ready: true, machines, projects: indexProjects(projects, threads) };
const projection = {
  ...base,
  thread: { ...base.thread, projectId: atlas.ref.projectId },
  runs,
  visibleTurnItems: items.map((item, position) => ({
    item: item.type === "assistant_message" ? { ...item, text: plan } : item,
    sourceItemId: item.id,
    sourceThreadId: base.thread.id,
    position,
    visibility: "local" as const,
  })),
};

function Demo() {
  const search = useLocation({ select: (location) => cockpitSearch(location.search) });
  return (
    <SidebarProvider style={{ "--sidebar-width": "18rem" } as React.CSSProperties}>
      <Sidebar>
        <SidebarFolderDrop>
          <SidebarChromeHeader isElectron={false} />
          <SidebarContent
            fixedHeader={
              <SidebarGroup>
                <CockpitNavigation />
              </SidebarGroup>
            }
          >
            <SidebarGroup>
              <CockpitProjects inventory={inventory} />
            </SidebarGroup>
          </SidebarContent>
          <SidebarChromeFooter />
        </SidebarFolderDrop>
      </Sidebar>
      <CockpitHome inventory={inventory} search={search} />
    </SidebarProvider>
  );
}

it("captures the example workspace in an isolated browser", async () => {
  localStorage.setItem("t3cockpit:sidebar:v1", "true");
  localStorage.setItem("t3cockpit:stars:v1", JSON.stringify(starred.map(copyKey)));
  localStorage.setItem("t3cockpit:ignore-project-files:v1:" + copyKey(atlas), "true");
  localStorage.setItem(
    "t3cockpit:pm:v1:" + copyKey(atlas),
    JSON.stringify({ id: base.thread.id, worktree: null }),
  );
  const work = ["Profile tile decoding", "Review trail labels", "Verify cache limits"];
  localStorage.setItem(
    "t3cockpit:work:v1:" + copyKey(atlas),
    JSON.stringify(work.map((brief) => ({ key: brief, brief, done: false }))),
  );
  const tasks = ["Launch check-in", "Weekly review"].map((title, i) => ({
    title,
    id: ScheduledTaskId.make("task-" + i),
    projectId: atlas.ref.projectId,
    threadId: base.thread.id,
    enabled: true,
    schedule: { type: "interval", everyMs: 86400000 },
    nextRunAt: at(i ? 4320 : 45),
  }));
  const history = ["Map rendering", "Tile downloads", "Cache tests", "Map legend"].map(
    (title, i) => ({
      title,
      runId: "run-" + i,
      status: i ? "completed" : "running",
      subject: { address: { projectId: atlas.ref.projectId } },
    }),
  );
  await page.viewport(1440, 850);
  await using screen = await render(
    <RegistryProvider
      initialValues={[
        [
          environmentThreadStateAtom(studio, base.thread.id),
          AsyncResult.success({
            ...EMPTY_ENVIRONMENT_THREAD_STATE,
            status: "live",
            data: Option.some(projection),
          }),
          { skipInitialRun: true },
        ],
        [
          environmentSession.sessionStateAtom(studio),
          AsyncResult.success({ authenticated: true, scopes: [] }),
          { skipInitialRun: true },
        ],
        [
          serverEnvironment.scheduledTasksLive({ environmentId: studio, input: {} }),
          AsyncResult.success({ tasks }, { waiting: true }),
          { skipInitialRun: true },
        ],
        [
          serverEnvironment.workflowsLive({ environmentId: studio, input: {} }),
          AsyncResult.success({ runs: history, questions: [] }, { waiting: true }),
          { skipInitialRun: true },
        ],
      ]}
    >
      <Demo />
    </RegistryProvider>,
    { router: "/cockpit?env=studio&project=atlas" },
  );
  await expect.element(screen.getByText(nextStep)).toBeVisible();
  await expect
    .element(screen.getByRole("complementary", { name: "Project activity" }))
    .toBeVisible();
  await screen.getByRole("button", { name: /Environments/ }).click();
  await screen.getByRole("button", { name: /Workflow history/ }).click();
  await commands.resetPointer();
  await expect.element(screen.getByRole("navigation", { name: "Environments" })).toBeVisible();
  await expect.element(screen.getByText("Map rendering")).toBeVisible();
  await expect.element(screen.getByRole("link", { name: /Next check-in/ })).toBeVisible();
  await capture("dashboard");
  await screen.getByRole("link", { name: /^Inbox/ }).click();
  await commands.resetPointer();
  await expect.element(screen.getByRole("heading", { name: /Unread replies/ })).toBeVisible();
  await page.viewport(1140, 890);
  await capture("inbox");
});

async function capture(view: string) {
  await document.fonts.ready;
  for (const theme of ["light", "dark"]) {
    document.documentElement.classList.toggle("dark", theme === "dark");
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
    await page.screenshot({ path: view + "-" + theme + ".png" });
  }
}
