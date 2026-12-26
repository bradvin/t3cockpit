import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef, ScopedThreadRef } from "@t3tools/contracts";
import type { ProjectFaviconProject } from "~/components/ProjectFavicon";

export type CockpitSearch = { env?: string; project?: string };

function validId(value: unknown): string {
  return typeof value === "string" && value.length <= 512 && value.trim() === value ? value : "";
}

export function cockpitSearch(raw: Record<string, unknown>): CockpitSearch {
  if (raw.env === undefined && raw.project === undefined) return {};
  // A malformed or partial bookmark must never select a different project.
  return { env: validId(raw.env), project: validId(raw.project) };
}

export type Machine = {
  label: string;
  state: "live" | "loading" | "offline";
};

export type Conversation = {
  ref: ScopedThreadRef;
  title: string;
  branch: string | null;
  updatedAt: string;
  status: "input" | "approval" | "working" | "failed" | "idle";
};

export type Project = {
  ref: ScopedProjectRef;
  details: ProjectFaviconProject;
  machine: Machine;
  threads: Conversation[];
  attention: number;
};

export type Inventory = {
  ready: boolean;
  machines: ReadonlyMap<string, Machine>;
  projects: readonly Project[];
};

function needsAttention(thread: Conversation) {
  return thread.status === "input" || thread.status === "approval";
}

export function indexProjects(
  projects: readonly Pick<Project, "ref" | "details" | "machine">[],
  threads: readonly (Conversation & { project: ScopedProjectRef })[],
): Project[] {
  const byProject = new Map<string, Project>();
  for (const project of projects) {
    byProject.set(scopedProjectKey(project.ref), { ...project, threads: [], attention: 0 });
  }
  for (const thread of threads) {
    const owner = byProject.get(scopedProjectKey(thread.project));
    if (
      !owner ||
      owner.machine.state !== "live" ||
      owner.ref.environmentId !== thread.ref.environmentId
    )
      continue;
    owner.threads.push(thread);
    if (needsAttention(thread)) owner.attention++;
  }
  return [...byProject.values()].sort(
    (a, b) =>
      b.attention - a.attention ||
      a.details.title.localeCompare(b.details.title) ||
      a.machine.label.localeCompare(b.machine.label),
  );
}

export function projectView({ projects, machines, ready }: Inventory, search: CockpitSearch) {
  if (search.env === undefined && search.project === undefined) {
    return { kind: "overview" } as const;
  }
  if (!search.env || !search.project) return { kind: "missing" } as const;
  const machine = machines.get(search.env);
  if (machine?.state === "offline") return { kind: "offline", machine } as const;
  if (machine?.state === "loading" || (!machine && !ready)) return { kind: "loading" } as const;
  const project = projects.find(
    ({ ref }) => ref.environmentId === search.env && ref.projectId === search.project,
  );
  if (!machine || !project) return { kind: "missing" } as const;
  const threads = project.threads.toSorted(
    (a, b) =>
      Number(needsAttention(b)) - Number(needsAttention(a)) ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
  return { kind: "project", project, threads } as const;
}
