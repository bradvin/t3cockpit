import { projectKey } from "@t3tools/client-runtime/state/entities";
import type {
  WorkflowRunsSnapshot,
  EnvironmentId,
  RunId,
  ScopedProjectRef,
  ScopedThreadRef,
  ThreadId,
} from "@t3tools/contracts";
import { describeGroup, repositoryKey, type ProjectDetails } from "../native/repositories";

export type CockpitSearch = { env?: string; project?: string; list?: true };

function validId(value: unknown): string {
  return typeof value === "string" && value.length <= 512 && value.trim() === value ? value : "";
}

export function cockpitSearch(raw: Record<string, unknown>): CockpitSearch {
  if (raw.env === undefined && raw.project === undefined)
    return raw.list === true ? { list: true } : {};
  // Keep the selected copy when returning to the list, without any persisted preferences.
  const env = validId(raw.env);
  const project = validId(raw.project);
  return raw.list === true && env && project ? { env, project, list: true } : { env, project };
}

export type Machine = {
  label: string;
  state: "live" | "loading" | "offline";
  readOnly?: boolean;
  workflows?: boolean;
  canOperate?: boolean;
  canReadBriefs?: boolean;
};

export type Conversation = {
  ref: ScopedThreadRef;
  unread?: { completedAt: string; local: boolean } | undefined;
  directQuestion?: { id: string; worktree: string | null } | undefined;
  preview?: string | undefined;
  briefSource?: { worktree: string | null; latest: RunId | null } | undefined;
  title: string;
  branch: string | null;
  updatedAt: string;
  status: "input" | "approval" | "working" | "queued" | "failed" | "idle" | "completed";
};

// Only a verified private source can supply these facts. T3 project and thread pins are unrelated.
type ProjectFacts = {
  starred: boolean;
  pmThreadId: ThreadId | null;
  work?: "review" | "blocked" | "working" | "failed" | "queued" | "ready";
};

export type ProjectSource = {
  ref: ScopedProjectRef;
  details: ProjectDetails;
  machine: Machine;
  facts?: ProjectFacts;
};

const priority = [
  "attention",
  "working",
  "blocked",
  "failed",
  "queued",
  "ready",
  "idle",
  "finished",
  "loading",
  "offline",
] as const;
type State = (typeof priority)[number];

export type Project = ProjectSource & {
  threads: Conversation[];
  attention: number;
  state: State;
};

export type ProjectGroup = {
  key: string;
  title: string;
  copies: Project[];
  target: Project;
  machine: string | null;
  attention: number;
  state: State;
  threadCount: number;
};

export type DraftThread = Pick<Conversation, "ref" | "title" | "branch"> & {
  project: ScopedProjectRef;
};

export type Inventory = {
  ready: boolean;
  machines: ReadonlyMap<string, Machine>;
  projects: readonly Project[];
  draftTargets?: readonly DraftThread[];
  workflows?: readonly {
    environmentId: EnvironmentId;
    result: { _tag: "Initial" | "Failure" } | { _tag: "Success"; value: WorkflowRunsSnapshot };
  }[];
  peers?: { linkedOnly: string[]; incomplete: boolean; loading: boolean };
};

function needsAttention(thread: Conversation) {
  return thread.status === "input" || thread.status === "approval";
}

function summarize(source: ProjectSource, threads: Conversation[]): Project {
  const { machine, facts } = source;
  const work = facts?.work;
  let attention = work === "review" ? 1 : 0;
  let latest: Conversation | undefined;
  let working = work === "working";
  let queued = work === "queued";
  for (const thread of threads) {
    if (needsAttention(thread)) attention++;
    if (thread.status === "working") working = true;
    if (thread.status === "queued") queued = true;
    if (thread.ref.threadId === facts?.pmThreadId) continue;
    if (!latest || thread.updatedAt > latest.updatedAt) latest = thread;
  }
  let state: State = "idle";
  if (machine.state !== "live") state = machine.state;
  else if (attention > 0) state = "attention";
  else if (working) state = "working";
  else if (work === "blocked" || work === "failed") state = work;
  else if (queued) state = "queued";
  else if (work === "ready") state = "ready";
  else if (latest?.status === "failed") state = "failed";
  // Without the PM binding and work inventory, a completed thread proves nothing else.
  else if (facts && latest?.status === "completed" && !machine.readOnly) state = "finished";
  return { ...source, threads, attention, state };
}

export function indexProjects(
  projects: readonly ProjectSource[],
  threads: readonly (Conversation & { project: ScopedProjectRef })[],
): Project[] {
  const byProject = new Map<string, Conversation[]>();
  for (const thread of threads) {
    if (thread.project.environmentId !== thread.ref.environmentId) continue;
    const key = projectKey(thread.project);
    const list = byProject.get(key);
    if (list) list.push(thread);
    else byProject.set(key, [thread]);
  }
  return projects.map((project) =>
    summarize(
      project,
      project.machine.state === "live" ? (byProject.get(projectKey(project.ref)) ?? []) : [],
    ),
  );
}

function byUrgency(a: Project, b: Project) {
  return priority.indexOf(a.state) - priority.indexOf(b.state) || b.attention - a.attention;
}

function matches({ ref }: Project, search: CockpitSearch) {
  return ref.environmentId === search.env && ref.projectId === search.project;
}

export function projectGroupKey(project: Project) {
  const repository = repositoryKey(project.details);
  return repository ? "repo:" + repository : "project:" + projectKey(project.ref);
}

export function groupProjects(
  projects: readonly Project[],
  search: CockpitSearch,
  starredOnly = false,
  isStarred: (project: Project) => boolean = (project) => !!project.facts?.starred,
) {
  const members = new Map<string, Project[]>();
  let hiddenAttention = 0;
  for (const project of projects) {
    const key = projectGroupKey(project);
    const copies = members.get(key);
    if (copies) copies.push(project);
    else members.set(key, [project]);
    if (starredOnly && !isStarred(project)) hiddenAttention += project.attention;
  }

  const groups: ProjectGroup[] = [];
  for (const [key, copies] of members) {
    const starred = copies.filter(isStarred);
    if (starredOnly && starred.length === 0) continue;
    // Keep the order stable as attention moves between machines.
    copies.sort(
      (a, b) =>
        a.machine.label.localeCompare(b.machine.label) ||
        a.details.workspaceRoot.localeCompare(b.details.workspaceRoot) ||
        projectKey(a.ref).localeCompare(projectKey(b.ref)),
    );
    const visible = starredOnly ? starred : copies;
    const urgent = visible.toSorted(byUrgency)[0]!;
    const first = starred.length ? starred.toSorted(byUrgency)[0]! : urgent;
    const target = copies.find((copy) => matches(copy, search)) ?? first;
    const shared = copies.some((copy) => copy.ref.environmentId !== first.ref.environmentId);
    groups.push({
      key,
      title: describeGroup(copies.map((copy) => copy.details)),
      copies,
      target,
      machine: shared ? null : first.machine.label,
      attention: visible.reduce((sum, copy) => sum + copy.attention, 0),
      state: urgent.state,
      threadCount: visible.reduce((sum, copy) => sum + copy.threads.length, 0),
    });
  }
  groups.sort(
    (a, b) =>
      priority.indexOf(a.state) - priority.indexOf(b.state) ||
      b.attention - a.attention ||
      a.title.localeCompare(b.title) ||
      a.key.localeCompare(b.key),
  );
  return { groups, hiddenAttention };
}

export function sidebarProjectGroups(
  projects: readonly Project[],
  search: CockpitSearch,
  isStarred: (project: Project) => boolean,
) {
  // Stars control which shortcuts appear and where they open. All copies contribute activity.
  const selectedStar = projects.some((copy) => matches(copy, search) && isStarred(copy));
  const { groups } = groupProjects(projects, selectedStar ? search : {}, false, isStarred);
  return {
    total: groups.length,
    starred: groups.filter((group) => group.copies.some(isStarred)),
  };
}

export function projectView({ projects, machines, ready }: Inventory, search: CockpitSearch) {
  const { groups } = groupProjects(projects, search);
  if (search.list || (search.env === undefined && search.project === undefined)) {
    return { kind: "overview", groups } as const;
  }
  if (!search.env || !search.project) return { kind: "missing" } as const;
  const group = groups.find(({ target }) => matches(target, search));
  if (!group) {
    const machine = machines.get(search.env);
    if (machine?.state === "offline") return { kind: "offline", machine } as const;
    if (machine?.state === "loading" || (!machine && !ready)) return { kind: "loading" } as const;
    return { kind: "missing" } as const;
  }
  const project = group.target;
  const threads = project.threads.toSorted(
    (a, b) =>
      Number(needsAttention(b)) - Number(needsAttention(a)) ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
  return { kind: "project", group, project, threads } as const;
}
