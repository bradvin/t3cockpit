import {
  threadAwaitsAdoption,
  threadHandoffClosesComposer,
} from "@t3tools/client-runtime/state/peerLinks";
import {
  scopeProjectRef,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import {
  threadFollowsConnection,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import {
  isListedThreadLineage,
  type OrchestrationV2AppThread,
  type OrchestrationV2ThreadShell,
} from "@t3tools/contracts";
import { resolveThreadLastVisitedAt } from "~/components/Sidebar.logic";
import type { Conversation, DraftThread } from "../portfolio/projects";

// A snoozed or settled conversation can still have an unsent reply.
export function draftTargets(threads: readonly EnvironmentThreadShell[]): DraftThread[] {
  return threads.flatMap((thread) =>
    thread.deletedAt != null || thread.archivedAt != null
      ? []
      : [
          {
            project: scopeProjectRef(thread.environmentId, thread.projectId),
            ref: scopeThreadRef(thread.environmentId, thread.id),
            title: thread.title,
            branch: thread.branch,
          },
        ],
  );
}

// A pin, title or matching repository never grants a thread a PM role.
export function isBriefSource(thread: OrchestrationV2AppThread | OrchestrationV2ThreadShell) {
  return (
    isListedThreadLineage(thread.lineage) &&
    thread.lineage.rootThreadId === thread.id &&
    thread.lineage.parentThreadId === null &&
    thread.lineage.relationshipToParent === null &&
    !thread.forkedFrom &&
    !thread.workflowRun &&
    // linkOrigin also appears on top-level PM launches. Only delegation makes one a child.
    !thread.delegatedFrom &&
    !thread.handoff &&
    thread.archivedAt == null &&
    thread.deletedAt == null &&
    thread.settledOverride !== "settled"
  );
}

function statusFor(thread: EnvironmentThreadShell): Conversation["status"] {
  const status = resolveThreadListRowStatus(thread);
  switch (status) {
    case "input":
    case "approval":
    case "failed":
      return status;
    case "request":
      return "input";
    case "limited":
      return "failed";
    case "working":
      return thread.runtime?.status === "queued" ? "queued" : "working";
    case "preparing":
      return "working";
    case "waiting":
      // T3 can park a completed turn at idle while a child or an awaited task is still running.
      if (threadFollowsConnection(thread)) return "working";
  }
  return thread.latestRun?.status === "completed" ? "completed" : "idle";
}

export function conversations(
  threads: readonly EnvironmentThreadShell[],
  now: string,
  visits: Readonly<Record<string, string>> = {},
) {
  return threads.flatMap((thread) => {
    // T3 rolls child requests up to the listed parent. Forks remain independently selectable.
    if (
      !isListedThreadLineage(thread.lineage) ||
      thread.deletedAt != null ||
      thread.archivedAt != null ||
      thread.settledOverride === "settled" ||
      effectiveSnoozed(thread, { now })
    )
      return [];
    const ref = scopeThreadRef(thread.environmentId, thread.id);
    const visited = {
      ...thread,
      lastVisitedAt:
        resolveThreadLastVisitedAt(thread.lastVisitedAt, visits[scopedThreadKey(ref)]) ?? null,
    };
    const last = thread.source.latestVisibleMessage;
    return [
      {
        project: scopeProjectRef(thread.environmentId, thread.projectId),
        ref,
        directQuestion:
          thread.source.pendingRuntimeRequest?.kind === "user_input" &&
          !thread.source.pendingRuntimeRequest.userOnly &&
          !threadHandoffClosesComposer(thread.handoff) &&
          !threadAwaitsAdoption(thread.source)
            ? { id: thread.source.pendingRuntimeRequest.id, worktree: thread.worktreePath }
            : undefined,
        unread:
          thread.latestRun?.completedAt && hasUnseenCompletion(visited)
            ? {
                completedAt: thread.latestRun.completedAt,
                local: thread.lastVisitedAt === undefined,
              }
            : undefined,
        preview: last?.role === "assistant" ? last.text.slice(0, 240) : undefined,
        title: thread.title,
        branch: thread.branch,
        updatedAt: thread.updatedAt,
        status: statusFor(visited),
        briefSource: isBriefSource(thread.source)
          ? { worktree: thread.worktreePath, latest: thread.source.latestRunId }
          : undefined,
      },
    ];
  });
}
