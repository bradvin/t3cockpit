import { reorderSidebarProjects, sortSidebarProjects, type SidebarSortMode } from "./sidebarSort";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, ThreadId, type RepositoryIdentity } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { peerCoverage } from "../native/coverage";
import {
  groupProjects,
  indexProjects,
  projectView,
  sidebarProjectGroups,
  type Conversation,
  type ProjectSource,
} from "./projects";

const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const peer = EnvironmentId.make("linked");
const projectId = ProjectId.make("library");
const review = ThreadId.make("review");

function identity(canonicalKey: string): RepositoryIdentity {
  return {
    canonicalKey,
    locator: {
      source: "git-remote",
      remoteName: "origin",
      remoteUrl: "https://example.org/team/library",
    },
  };
}

function copy(
  environmentId: EnvironmentId,
  repositoryIdentity: RepositoryIdentity | null = identity("example.org/team/library"),
): ProjectSource {
  return {
    ref: scopeProjectRef(environmentId, projectId),
    machine: { state: "live", label: environmentId },
    details: { title: "Library", environmentId, workspaceRoot: "/library", repositoryIdentity },
  };
}

function thread({ ref }: ProjectSource, status: Conversation["status"], threadId = review) {
  return {
    title: "Review",
    branch: "main",
    updatedAt: "2026-12-01T12:00:00.000Z",
    ref: scopeThreadRef(ref.environmentId, threadId),
    project: ref,
    status,
  };
}

it("groups by T3 origin across aliases and keeps unrelated or unidentified copies separate", () => {
  const origin = identity("Example.org/Team/Library");
  const a = copy(local, origin);
  const b = copy(remote, {
    ...identity("example.org/parent/project"),
    origin: { canonicalKey: "example.org/team/library" },
  });
  const others = [
    copy(peer, identity("example.org/other/library")),
    copy(EnvironmentId.make("one"), null),
    copy(EnvironmentId.make("two"), null),
  ];
  const projects = indexProjects([a, b, ...others], [thread(a, "working"), thread(b, "input")]);
  const { groups } = groupProjects(projects, {});
  expect(groups).toHaveLength(4);
  expect(groups[0]).toMatchObject({
    machine: null,
    state: "attention",
    target: { ref: b.ref },
    attention: 1,
  });
  expect(groups[0]?.copies.map((c) => c.ref)).toEqual([a.ref, b.ref]);
  expect(groups.slice(1).every((group) => group.machine !== null)).toBe(true);
  expect(groupProjects(projects, { env: local, project: projectId }).groups[0]?.target.ref).toEqual(
    a.ref,
  );
});

it("keeps local paths, placeholders and project IDs with separators scoped", () => {
  for (const key of ["/home/user/git", "T3 project shared", "file:///home/library"]) {
    const a = copy(local, identity(key));
    const b = copy(remote, identity(key));
    expect(groupProjects(indexProjects([a, b], []), {}).groups).toHaveLength(2);
  }
  const a = copy(EnvironmentId.make("local:team"), null);
  const b = { ...copy(local, null), ref: scopeProjectRef(local, ProjectId.make("team:library")) };
  const projects = indexProjects([a, b], [thread(b, "input")]);
  expect(projects.map((p) => p.attention)).toEqual([0, 1]);
  expect(groupProjects(projects, {}).groups).toHaveLength(2);
});

it("keeps each checkout addressable and shows the machine for a single environment", () => {
  const a = copy(local);
  const second = {
    ...a,
    ref: scopeProjectRef(local, ProjectId.make("alternate")),
    details: { ...a.details, workspaceRoot: "/alternate" },
  };
  const wrong = { ...thread(a, "input"), ref: scopeThreadRef(remote, review) };
  const projects = indexProjects([a, second], [wrong, thread(second, "approval")]);
  const { groups } = groupProjects(projects, {});
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({ machine: "local", attention: 1, target: { ref: second.ref } });
  expect(projects[0]?.threads).toHaveLength(0);
});

it("keeps per-copy Cockpit stars separate and accounts for hidden decisions", () => {
  const a = { ...copy(local), facts: { starred: true, pmThreadId: null } };
  const b = { ...copy(remote), facts: { starred: false, pmThreadId: null } };
  const c = { ...copy(peer, null), facts: b.facts };
  const projects = indexProjects(
    [a, b, c],
    [thread(a, "working"), thread(b, "input"), thread(c, "approval")],
  );
  const sidebar = sidebarProjectGroups(projects, { env: remote, project: projectId }, (copy) =>
    Boolean(copy.facts?.starred),
  );
  expect(sidebar.total).toBe(2);
  expect(sidebar.starred).toHaveLength(1);
  expect(sidebar.starred[0]).toMatchObject({
    state: "attention",
    attention: 1,
    threadCount: 2,
    target: { ref: a.ref },
  });
  const menu = groupProjects(projects, {}, true);
  expect(menu.hiddenAttention).toBe(2);
  expect(menu.groups).toHaveLength(1);
  expect(menu.groups[0]).toMatchObject({
    state: "working",
    target: { ref: a.ref },
    machine: null,
    attention: 0,
  });
  expect(
    groupProjects(projects, { env: remote, project: projectId }, true).groups[0]?.target.ref,
  ).toEqual(b.ref);
  expect(groupProjects(projects, {}).groups).toHaveLength(2);
  expect(
    groupProjects(
      indexProjects([a, { ...b, facts: a.facts }], [thread(a, "working"), thread(b, "input")]),
      {},
    ).groups[0]?.target.ref,
  ).toEqual(b.ref);
});

it("never infers completion from a PM reply, unknown PM, offline data or read-only work", () => {
  const a = copy(local);
  const pm = ThreadId.make("pm");
  const known = { ...a, facts: { starred: true, pmThreadId: pm } };
  const job = thread(a, "completed");
  const reply = { ...thread(a, "completed", pm), updatedAt: "2026-12-02T12:00:00.000Z" };
  const state = (p: ProjectSource, threads = [job, reply]) => indexProjects([p], threads)[0]?.state;
  expect(state(a)).toBe("idle");
  expect(state(known, [reply])).toBe("idle");
  expect(state(known)).toBe("finished");
  expect(state({ ...known, machine: { ...a.machine, readOnly: true } })).toBe("idle");
  expect(state({ ...known, machine: { ...a.machine, state: "offline" } })).toBe("offline");
  expect(state({ ...known, facts: { ...known.facts, work: "blocked" } })).toBe("blocked");
  expect(
    state({ ...known, facts: { ...known.facts, work: "review" } }, [thread(a, "working")]),
  ).toBe("attention");
  expect(state(known, [thread(a, "failed"), reply])).toBe("failed");
});

it("shows coverage gaps against the former inventory without offering a peer as a local target", () => {
  const machines = new Map([
    [local, copy(local).machine],
    [remote, copy(remote).machine],
  ]);
  const former = [local, remote, peer];
  const names = former.map((environmentId) => ({ environmentId, label: environmentId }));
  const success = { _tag: "Success" as const, value: { links: names } };
  const peers = peerCoverage(machines, [success, success], 2);
  expect(peers).toEqual({ linkedOnly: ["linked"], incomplete: false, loading: false });
  expect(
    peerCoverage(machines, [success, { _tag: "Failure" }, { _tag: "Initial" }], 3),
  ).toMatchObject({ incomplete: true, loading: true });
  expect(peerCoverage(machines, [], 1).incomplete).toBe(true);
  const projects = indexProjects([copy(local), copy(remote)], []);
  expect(
    projectView({ ready: true, machines, projects, peers }, { env: peer, project: projectId }).kind,
  ).toBe("missing");
});

it("rolls workflow decisions into the right environment, without marking an entire project done", async () => {
  const { withWorkflowStatus } = await import("../work/scope");
  const projects = indexProjects([copy(local), copy(remote)], []);
  const live = {
    runs: [
      {
        runId: "one",
        tags: ["cockpit-project:library", "cockpit-environment:local"],
        status: "running" as const,
      },
    ],
    questions: [{ runId: "one" }],
  };
  const result = withWorkflowStatus(
    projects,
    [local, remote].map((environmentId) => ({
      environmentId,
      result: { _tag: "Success", value: live },
    })),
  );
  expect(result.map((p) => p.state)).toEqual(["attention", "idle"]);
  expect(groupProjects(result, {}).groups[0]?.attention).toEqual(1);
  expect(
    withWorkflowStatus(projects, [{ environmentId: local, result: { _tag: "Failure" } }])[0]!.state,
  ).toEqual("idle");
});

it("sorts sidebar groups across checkouts without changing the selected copy or directory", () => {
  const a = copy(local);
  const b = copy(remote);
  const c = copy(peer, null);
  c.details = { ...c.details, title: "Archive" };
  const projects = indexProjects(
    [a, b, c],
    [
      thread(a, "idle"),
      { ...thread(b, "completed"), updatedAt: "2026-12-12T10:00:00.000Z" },
      thread(c, "input"),
    ],
  );
  const { starred: groups } = sidebarProjectGroups(
    projects,
    {},
    (project) => project.ref.environmentId !== remote,
  );
  const [archive, library] = groups;
  const sorted = (mode: SidebarSortMode) =>
    sortSidebarProjects(groups, mode, [library!.key, "missing"]);
  expect(sorted("priority")).toEqual([archive, library]);
  expect(sorted("az")).toEqual([archive, library]);
  for (const mode of ["za", "recent", "manual"] as const) {
    expect(sorted(mode)).toEqual([library, archive]);
    expect(sorted(mode)[0]?.target.ref).toEqual(a.ref);
  }
  expect(groups).toEqual([archive, library]);
});

it("keeps unstarred and disconnected slots in manual order when new projects appear", () => {
  const saved = ["a", "filtered", "b", "offline", "c"];
  const visible = ["a", "b", "c", "new"];
  expect(reorderSidebarProjects(saved, visible, "new", "b")).toEqual([
    "a",
    "filtered",
    "new",
    "offline",
    "b",
    "c",
  ]);
  expect(reorderSidebarProjects(saved, visible, "a", "c")).toEqual([
    "b",
    "filtered",
    "c",
    "offline",
    "a",
    "new",
  ]);
  expect(reorderSidebarProjects(saved, visible, "a", "gone")).toEqual(saved);
});
