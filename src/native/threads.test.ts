import { presentThreadShell } from "@t3tools/client-runtime/state/shell";
import { RunId, ThreadId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { makeThreadFixture } from "~/test-fixtures";
import { conversations, draftTargets } from "./threads";

const now = "2026-12-01T12:00:00.000Z";
const base = makeThreadFixture();
const run = RunId.make("run");
const running = presentThreadShell(base.environmentId, {
  ...base.source,
  activeRunId: run,
  latestRunId: run,
  status: "running",
});

it("offers a linked top-level PM for reading but excludes delegated tasks and workflow steps", () => {
  const linked = {
    ...base.source,
    createdBy: "agent" as const,
    creationSource: "mcp" as const,
    linkOrigin: { sessionId: "link", label: "Studio" },
    latestRunId: run,
  };
  const rows = conversations(
    [
      presentThreadShell(base.environmentId, linked),
      presentThreadShell(base.environmentId, {
        ...linked,
        delegatedFrom: {
          environmentId: base.environmentId,
          threadId: ThreadId.make("owner"),
          title: "Parent",
        },
      }),
      presentThreadShell(base.environmentId, {
        ...linked,
        workflowRun: {
          environmentId: base.environmentId,
          runId: run,
          workflow: "Review",
          step: "Check",
        },
      }),
    ],
    now,
  );
  expect(rows.map((row) => row.briefSource)).toEqual([
    { worktree: null, latest: run },
    undefined,
    undefined,
  ]);
});

it("includes the 21st wait, a wait without a question form, and a distinct approval", () => {
  const questions = Array.from({ length: 21 }, (_, i) => ({
    ...running,
    id: ThreadId.make(`question-${i}`),
    hasPendingUserInput: true,
  }));
  const background = presentThreadShell(base.environmentId, {
    ...running.source,
    id: ThreadId.make("wait"),
    pendingBackgroundTasks: [
      { taskId: "sign-in", kind: "command", awaited: true, needsUserAction: true },
    ],
  });
  const rows = conversations(
    [...questions, background, { ...running, hasPendingApprovals: true }],
    now,
  );
  expect(rows).toHaveLength(23);
  expect(rows[20]?.status).toBe("input");
  expect(rows[21]).toMatchObject({ status: "input", ref: { threadId: "wait" } });
  expect(rows[22]?.status).toBe("approval");
});

it("keeps awaited work active after a turn ends, but leaves unrelated commands alone", () => {
  const afterTurn = (pendingBackgroundTasks: typeof base.pendingBackgroundTasks) =>
    presentThreadShell(base.environmentId, {
      ...base.source,
      status: "completed",
      latestRunId: run,
      pendingBackgroundTasks,
    });
  const command = { taskId: "command", kind: "command" as const };
  const rows = conversations(
    [
      afterTurn([{ taskId: "child", kind: "subagent" }]),
      afterTurn([{ ...command, awaited: true }]),
      afterTurn([{ ...command, awaited: true, needsUserAction: true }]),
      afterTurn([command]),
      afterTurn([]),
    ],
    now,
  );
  expect(rows.map((row) => row.status)).toEqual([
    "working",
    "working",
    "input",
    "completed",
    "completed",
  ]);
});

it("hides archived, settled, deleted and snoozed work while honoring T3 wake-ups", () => {
  const snoozed = { ...running, snoozedAt: now, snoozedUntil: "2026-12-05T12:00:00.000Z" };
  expect(
    draftTargets([
      { ...running, archivedAt: now },
      { ...running, settledOverride: "settled", id: ThreadId.make("settled") },
      { ...running, deletedAt: now },
      snoozed,
    ]).map((thread) => thread.ref.threadId),
  ).toEqual(["settled", running.id]);
  expect(
    conversations(
      [
        { ...running, archivedAt: now },
        { ...running, settledOverride: "settled" },
        { ...running, deletedAt: now },
        snoozed,
        { ...snoozed, hasPendingApprovals: true },
      ],
      now,
    ).map((t) => t.status),
  ).toEqual(["approval"]);
  expect(conversations([snoozed], snoozed.snoozedUntil)[0]?.status).toBe("working");
});

it("keeps a completed fork, rolls child requests up once and distinguishes work from operator input", () => {
  const lineage = { ...base.lineage, parentThreadId: base.id };
  const fork = presentThreadShell(base.environmentId, {
    ...base.source,
    id: ThreadId.make("fork"),
    latestRunId: run,
    status: "completed",
    lineage: { ...lineage, relationshipToParent: "fork" },
  });
  const child = {
    ...fork,
    id: ThreadId.make("child"),
    lineage: { ...lineage, relationshipToParent: "subagent" as const },
  };
  const rows = conversations(
    [
      fork,
      child,
      { ...child, hasPendingUserInput: true },
      { ...base, pendingSubagentRequest: "user_input" },
      { ...running, blockedOnThreadWait: true },
      presentThreadShell(base.environmentId, { ...running.source, status: "queued" }),
    ],
    now,
  );
  expect(rows.map((t) => t.status)).toEqual(["completed", "input", "working", "queued"]);
  expect(rows[0]?.ref.threadId).toBe("fork");
});
