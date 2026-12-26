import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  threadFollowsConnection,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { isListedThreadLineage } from "@t3tools/contracts";
import type { Conversation } from "../portfolio/projects";

function statusFor(thread: EnvironmentThreadShell): Conversation["status"] {
  const status = resolveThreadListStatus(thread);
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

export function conversations(threads: readonly EnvironmentThreadShell[], now: string) {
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
    return [
      {
        project: scopeProjectRef(thread.environmentId, thread.projectId),
        ref: scopeThreadRef(thread.environmentId, thread.id),
        title: thread.title,
        branch: thread.branch,
        updatedAt: thread.updatedAt,
        status: statusFor(thread),
      },
    ];
  });
}
