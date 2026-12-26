import "~/index.css";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  AuthStandardClientScopes,
  EnvironmentId,
  ProjectId,
  RunId,
  ThreadId,
} from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { AsyncResult, type Atom } from "effect/reactivity";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { environmentProjects } from "~/state/projects";
import { environmentSession } from "~/state/session";
import { RegistryContext } from "@effect/atom-react";
import { EMPTY_ENVIRONMENT_THREAD_STATE } from "@t3tools/client-runtime/state/threads";
import * as Option from "effect/Option";
import { environmentThreadStateAtom, environmentThreadShells } from "~/state/threads";
import { makeThreadFixture, makeThreadProjectionFixture } from "~/test-fixtures";
import { render } from "../../../test/render";
import { assignSentPM, preparePMDraft, usePMBinding } from "../brief/pmBinding";
import { copyKey } from "./preferences";
import { PMActionButtons } from "../work/Actions";
import checkIn from "../work/pm-check-in.txt?raw";
import { conversations } from "../native/threads";
import { CockpitHome } from "./CockpitHome";
import { indexProjects } from "./projects";

function seed<A>(cleanup: DisposableStack, atom: Atom.Atom<A>, value: A) {
  cleanup.defer(appAtomRegistry.mount(atom));
  const node = appAtomRegistry.ensureNode(atom);
  const original = node.value();
  cleanup.defer(() => node.setInitialValue(original));
  node.setInitialValue(value);
}

function grantAccess(cleanup: DisposableStack) {
  seed(
    cleanup,
    environmentSession.sessionStateAtom(environmentId),
    AsyncResult.success({
      authenticated: true,
      scopes: AuthStandardClientScopes,
      auth: {
        policy: "loopback-browser",
        bootstrapMethods: ["one-time-token"],
        sessionMethods: ["browser-session-cookie"],
        sessionCookieName: "t3_session",
      },
    }),
  );
}

const now = "2026-01-01T00:00:00.000Z";
const environmentId = EnvironmentId.make("studio");
const projectId = ProjectId.make("library");
const ref = scopeProjectRef(environmentId, projectId);
const details = {
  environmentId,
  id: projectId,
  title: "Library",
  workspaceRoot: "/work/library",
  defaultModelSelection: null,
  createdAt: now,
  updatedAt: now,
  scripts: [],
  repositoryIdentity: {
    canonicalKey: "github.com/parent/library",
    locator: {
      source: "git-remote" as const,
      remoteName: "upstream",
      remoteUrl: "git@github.com:parent/library.git",
    },
    origin: { canonicalKey: "github.com/team/library" },
  },
};
const shells = ["First", "Second"].map((title) =>
  makeThreadFixture({ environmentId, projectId, title, id: ThreadId.make(title) }),
);
function landing(canOperate = true, github = true) {
  const machine = { label: "Studio", state: "live" as const, canOperate, canReadBriefs: true };
  const projects = indexProjects(
    [{ ref, machine, details: github ? details : { ...details, repositoryIdentity: null } }],
    conversations(shells, now),
  );
  return (
    <CockpitHome
      search={{ env: environmentId, project: projectId }}
      inventory={{ projects, ready: true, machines: new Map([[environmentId, machine]]) }}
    />
  );
}

it("links the checkout's GitHub origin and keeps Environments available without GitHub", async ({
  onTestFinished,
}) => {
  const { innerWidth, innerHeight } = window;
  onTestFinished(() => page.viewport(innerWidth, innerHeight));
  await page.viewport(1280, 800);
  await using screen = await render(landing(false));
  const sidebar = screen.getByRole("complementary", { name: "Project activity" });
  for (const [name, suffix] of [
    ["team/library", ""],
    ["Issues", "/issues"],
    ["Pull requests", "/pulls"],
  ] as const) {
    const link = sidebar.getByRole("link", { name });
    await expect.element(link).toHaveAttribute("href", "https://github.com/team/library" + suffix);
    await expect.element(link).toHaveAttribute("target", "_blank");
  }
  expect(screen.getByRole("button", { name: "New thread" }).elements()).toHaveLength(0);
  await screen.rerender(landing(false, false));
  expect(screen.container.textContent).not.toMatch(/team\/library|Issues|Pull requests/);
  await sidebar.getByRole("button", { name: /Environments.*1/ }).click();
  await expect
    .element(sidebar.getByRole("link", { name: /Studio.*library/ }))
    .toHaveAttribute("aria-current", "page");
});

it("opens a blank composer for this checkout in one click without replacing an unsent draft", async () => {
  using cleanup = new DisposableStack();
  const initial = useComposerDraftStore.getState();
  cleanup.defer(() => useComposerDraftStore.setState(initial, true));
  grantAccess(cleanup);
  seed(cleanup, environmentProjects.projectsAtom, [details]);
  seed(cleanup, environmentProjects.projectAtom(ref), details);
  const draft = DraftId.make("existing");
  initial.setProjectDraftThreadId(ref, draft, { threadId: ThreadId.make("other") });
  initial.setPrompt(draft, "Unsent");
  await using screen = await render(landing());
  await screen.getByRole("button", { name: "New thread" }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toMatch(/^\/draft\//));
  const id = DraftId.make(screen.router!.state.location.pathname.slice("/draft/".length));
  expect(initial.getDraftSession(id)).toMatchObject({ ...ref, environmentSelection: "manual" });
  expect(initial.getComposerDraft(id)?.prompt ?? "").toBe("");
  expect(initial.getComposerDraft(draft)?.prompt).toBe("Unsent");
});

it("only offers existing PM threads with read-only access", async () => {
  await using screen = await render(landing(false));
  await screen.getByRole("button", { name: "Setup PM" }).click();
  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByRole("combobox", { name: "Brief source" })).toBeVisible();
  expect(dialog.getByRole("button", { name: "Draft new PM" }).elements()).toHaveLength(0);
});

it("opens a PM kickoff draft in the selected checkout without sending it", async () => {
  using cleanup = new DisposableStack();
  const initial = useComposerDraftStore.getState();
  cleanup.defer(() => useComposerDraftStore.setState(initial, true));
  grantAccess(cleanup);
  seed(cleanup, environmentProjects.projectsAtom, [details]);
  seed(cleanup, environmentProjects.projectAtom(ref), details);
  await using screen = await render(landing());
  await screen.getByRole("button", { name: "Setup PM" }).click();
  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByText(/tracks the project goal/)).toBeVisible();
  await expect.element(dialog.getByRole("radio", { name: "New thread" })).toBeChecked();
  expect(dialog.getByRole("combobox").elements()).toHaveLength(0);
  await dialog.getByRole("button", { name: "Draft new PM" }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toMatch(/^\/draft\//));
  const id = DraftId.make(screen.router!.state.location.pathname.slice("/draft/".length));
  expect(initial.getDraftSession(id)).toMatchObject({ ...ref, environmentSelection: "manual" });
  const prompt = initial.getComposerDraft(id)?.prompt ?? "";
  expect(prompt).toContain("Be my project manager");
  expect(prompt).toContain("separate work threads");
  expect(prompt).toMatch(/autonomous/i);
  expect(prompt).toMatch(/Goal.*Next.*Watch/);
  expect(prompt).toContain("75 words");
  expect(prompt.trim().split(/\s+/).length).toBeLessThanOrEqual(100);
});

it("ignores ordinary, superseded and wrong-checkout drafts and honors later manual decisions", async () => {
  const key = copyKey({ ref, details });
  const draft = DraftId.make("pm");
  const newer = DraftId.make("newer");
  const thread = { ...makeThreadProjectionFixture().thread, projectId };
  const sent = scopeThreadRef(environmentId, thread.id);
  function Controls() {
    const { saved, choosePM } = usePMBinding(key);
    return (
      <>
        <output>{saved?.id ?? "none"}</output>
        <button type="button" onClick={() => choosePM({ id: "manual", worktree: null })}>
          Select
        </button>
        <button type="button" onClick={() => choosePM(null)}>
          Forget
        </button>
      </>
    );
  }
  await using screen = await render(<Controls />);
  const current = screen.getByRole("status");
  await screen.getByText("Select").click();
  preparePMDraft(details, draft, true);
  preparePMDraft(details, newer, true);
  assignSentPM(details, draft, sent, thread);
  assignSentPM({ ...details, workspaceRoot: "/another" }, newer, sent, thread);
  assignSentPM(details, newer, scopeThreadRef(EnvironmentId.make("another"), thread.id), thread);
  await expect.element(current).toHaveTextContent("manual");
  preparePMDraft(details, newer, false);
  assignSentPM(details, newer, sent, thread);
  await expect.element(current).toHaveTextContent("manual");
  preparePMDraft(details, draft, true);
  assignSentPM(details, draft, sent, thread);
  await expect.element(current).toHaveTextContent(thread.id);
  preparePMDraft(details, newer, true);
  await screen.getByText("Select").click();
  assignSentPM(details, newer, sent, thread);
  await expect.element(current).toHaveTextContent("manual");
  preparePMDraft(details, newer, true);
  await screen.getByText("Forget").click();
  assignSentPM(details, newer, sent, thread);
  await expect.element(current).toHaveTextContent("none");
});

function pmPanel(cleanup: DisposableStack, busy?: "running" | "input") {
  const startTurn = vi.fn(async () => true);
  const initial = useComposerDraftStore.getState();
  cleanup.defer(() => useComposerDraftStore.setState(initial, true));
  grantAccess(cleanup);
  const shell = shells[1]!;
  const source = conversations([shell], now)[0]!;
  seed(cleanup, environmentProjects.projectAtom(ref), details);
  seed(cleanup, environmentThreadShells.threadShellAtom(source.ref), {
    ...shell,
    hasPendingUserInput: busy === "input",
    source:
      busy === "running" ? { ...shell.source, activeRunId: RunId.make("running") } : shell.source,
  });
  const machine = { label: "Studio", state: "live" as const, canOperate: true };
  const project = indexProjects([{ ref, machine, details }], [source])[0]!;
  const projection = makeThreadProjectionFixture();
  const data = Option.some({
    ...projection,
    thread: { ...projection.thread, id: shell.id, projectId, lineage: shell.lineage },
  });
  const state = { ...EMPTY_ENVIRONMENT_THREAD_STATE, status: "live" as const, data };
  seed(cleanup, environmentThreadStateAtom(environmentId, shell.id), AsyncResult.success(state));
  const panel = (
    <RegistryContext value={appAtomRegistry}>
      <PMActionButtons
        project={project}
        source={source}
        send={startTurn}
        showFiles={busy !== undefined}
        showCheckIns={busy !== undefined}
      />
    </RegistryContext>
  );
  return { panel, source, initial, startTurn };
}

it.each([
  ["Set up project files", "Inspect README"],
  ["Set up check-ins", checkIn.trim()],
  ["Check progress", "Do not contact threads"],
  ["What’s next?", "Recommend one next step"],
])("sends %s to an idle PM without disturbing the composer", async (name, prompt) => {
  using cleanup = new DisposableStack();
  const { panel, source, initial, startTurn } = pmPanel(cleanup);
  initial.setPrompt(source.ref, "Unsent");
  await using screen = await render(panel);
  await screen.getByRole("button", { name: "Ask PM" }).click();
  await page.getByRole("menuitem", { name }).click();
  expect(startTurn).toHaveBeenCalledTimes(1);
  expect(startTurn).toHaveBeenCalledWith({
    environmentId,
    input: expect.objectContaining({
      threadId: source.ref.threadId,
      dispatchMode: "start",
      message: expect.objectContaining({
        role: "user",
        text: expect.stringContaining(prompt),
        attachments: [],
      }),
    }),
  });
  expect(screen.router!.state.location.pathname).toBe("/");
  expect(initial.getComposerDraft(source.ref)?.prompt).toBe("Unsent");
});

it.each(["", "Unsent"])(
  "opens a PM waiting for input and preserves any draft (%s)",
  async (draft) => {
    using cleanup = new DisposableStack();
    const { panel, source, initial, startTurn } = pmPanel(cleanup, "input");
    if (draft) initial.setPrompt(source.ref, draft);
    await using screen = await render(panel);
    await screen.getByRole("button", { name: "Ask PM" }).click();
    await page.getByRole("menuitem", { name: "Set up project files" }).click();
    await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/studio/Second"));
    expect(initial.getComposerDraft(source.ref)?.prompt).toContain(draft || "Inspect README");
    expect(startTurn).not.toHaveBeenCalled();
  },
);

it("drafts a setup shortcut when the PM has just started working", async () => {
  using cleanup = new DisposableStack();
  const { panel, source, initial, startTurn } = pmPanel(cleanup, "running");
  await using screen = await render(panel);
  await screen.getByRole("button", { name: "Set up check-ins" }).click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/studio/Second"));
  const prompt = initial.getComposerDraft(source.ref)?.prompt;
  expect(prompt).toMatch(/reuse existing schedules.*timing/i);
  expect(prompt).toMatch(/approval before creating or changing schedules/i);
  expect(prompt).toContain("Do not run now");
  expect(prompt).toContain(`~~~text\n${checkIn.trim()}\n~~~`);
  expect(prompt).not.toMatch(/read.only|Do not start new work/i);
  expect(startTurn).not.toHaveBeenCalled();
});

it("authorizes autonomous work in separate threads and requires verification", () => {
  expect(checkIn).toMatch(/authorize.*start or resume.*without asking/i);
  expect(checkIn).toContain("separate T3 threads");
  expect(checkIn).toMatch(/t3_pending_request.*resume.*highest-priority/i);
  expect(checkIn).toContain("one active work thread");
  expect(checkIn).toMatch(/t3_thread_send.*empty queue.*t3_thread_launch/);
  expect(checkIn).toMatch(/reconcile.*retry/i);
  expect(checkIn).toMatch(/verify.*acceptance criteria/i);
  expect(checkIn).toMatch(/continue until verified.*report evidence/i);
  expect(checkIn).not.toMatch(/read only|await approval|do not run now/i);
});

it("keeps the recurring prompt short and ends with the three PM brief fields", () => {
  expect(checkIn.trim().split(/\s+/).length).toBeLessThanOrEqual(200);
  expect(checkIn).toContain("75 words");
  expect(checkIn.trim()).toMatch(/Goal: .+\nNext: .+\nWatch: .+$/);
});

it("does not retry or draft a send with unknown delivery", async () => {
  using cleanup = new DisposableStack();
  const { panel, source, initial, startTurn } = pmPanel(cleanup);
  startTurn.mockRejectedValueOnce(new Error("Connection lost"));
  await using screen = await render(panel);
  await screen.getByRole("button", { name: "Ask PM" }).click();
  await page.getByRole("menuitem", { name: "Check progress" }).click();
  await expect.element(screen.getByText(/Could not confirm delivery/)).toBeVisible();
  expect(startTurn).toHaveBeenCalledTimes(1);
  expect(initial.getComposerDraft(source.ref)?.prompt ?? "").toBe("");
});

it("opens T3 actions for each row and starts renaming the chosen thread without following its link", async () => {
  using cleanup = new DisposableStack();
  grantAccess(cleanup);
  for (const shell of shells) {
    seed(
      cleanup,
      environmentThreadShells.threadShellAtom(scopeThreadRef(environmentId, shell.id)),
      shell,
    );
  }
  await using screen = await render(landing());
  for (const shell of shells) {
    await screen.getByRole("button", { name: "Thread actions for " + shell.title }).click();
    await expect.element(page.getByRole("menuitem", { name: "Archive thread" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Rename thread" }).click();
    await expect
      .element(screen.getByRole("textbox", { name: "Thread title" }))
      .toHaveValue(shell.title);
    await userEvent.keyboard("{Escape}");
    expect(screen.router!.state.location.pathname).toBe("/");
  }
});

it("uses the centered chat lane and switches the details card to a popover on narrow screens", async ({
  onTestFinished,
}) => {
  const { innerWidth, innerHeight } = window;
  onTestFinished(() => page.viewport(innerWidth, innerHeight));
  await page.viewport(1600, 900);
  await using screen = await render(landing());
  const toggle = screen.getByRole("button", { name: "Project activity" });
  const activity = screen.getByRole("complementary", { name: "Project activity" });
  await expect.element(activity).toBeVisible();
  expect(activity.element().querySelector("[data-thread-details-card]")).not.toBeNull();
  const lane = screen.getByRole("heading", { name: "Library" }).element()
    .parentElement!.parentElement!;
  const bounds = lane.getBoundingClientRect();
  const control = toggle.element().getBoundingClientRect();
  expect(control.bottom).toBeLessThanOrEqual(
    screen.container.querySelector("header")!.getBoundingClientRect().bottom,
  );
  expect(window.innerWidth - control.right).toBeLessThan(24);
  const machine = screen.getByText("Studio", { exact: true }).element().getBoundingClientRect();
  const folder = screen
    .getByText("/work/library", { exact: true })
    .element()
    .getBoundingClientRect();
  expect(machine.top).toBeGreaterThanOrEqual(bounds.bottom);
  expect(folder.top).toBeGreaterThanOrEqual(machine.bottom);
  expect(folder.left).toBe(machine.left);
  expect(Math.abs(bounds.left + bounds.right - window.innerWidth)).toBeLessThan(2);
  expect(bounds.right).toBeLessThan(activity.element().getBoundingClientRect().left);
  await toggle.click();
  await expect.element(activity).not.toBeInTheDocument();
  await toggle.click();
  await expect.element(activity).toBeVisible();
  await activity.getByRole("button", { name: /Tracked work/ }).click();
  await activity.getByRole("textbox", { name: "Work brief" }).fill("Unfinished note");
  await page.viewport(390, 740);
  await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  const popover = page.getByRole("dialog", { name: "Project activity" });
  await expect.element(popover).toBeVisible();
  await expect.element(popover.getByRole("link", { name: "team/library" })).toBeVisible();
  await expect.element(popover.getByRole("button", { name: /Environments/ })).toBeVisible();
  await popover.getByRole("button", { name: /Tracked work/ }).click();
  await expect
    .element(popover.getByRole("textbox", { name: "Work brief" }))
    .toHaveValue("Unfinished note");
  expect(lane.scrollWidth).toBeLessThanOrEqual(lane.clientWidth);
  await userEvent.keyboard("{Escape}");
  await expect.element(popover).not.toBeInTheDocument();
});
