import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";

import { useSnoozeWakeClock } from "~/components/Sidebar.logic";
import {
  useAllEnvironmentShellsBootstrapped,
  useProjects,
  useVisibleThreadShells,
} from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { liveShellEnvironmentIdsAtom } from "~/state/shell";
import {
  indexProjects,
  type Conversation,
  type Inventory,
  type Machine,
} from "../portfolio/projects";

function statusFor(status: ThreadListStatus): Conversation["status"] {
  switch (status) {
    case "input":
    case "approval":
    case "working":
    case "failed":
      return status;
    case "limited":
      return "failed";
    case "request":
      return "input";
    case "preparing":
      return "working";
    default:
      return "idle";
  }
}

export function useCockpit(): Inventory {
  const { environments, isReady } = useEnvironments();
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const bootstrapped = useAllEnvironmentShellsBootstrapped();
  const live = useAtomValue(liveShellEnvironmentIdsAtom);
  const now = new Date(useSnoozeWakeClock(threads)).toISOString();
  const machines = new Map<string, Machine>();
  for (const { environmentId, label, connection } of environments) {
    const phase = connection.phase;
    const online = phase === "connected" && live.has(environmentId);
    const syncing = phase === "connected" || phase === "connecting" || phase === "reconnecting";
    machines.set(environmentId, {
      label,
      state: online ? "live" : syncing ? "loading" : "offline",
    });
  }

  // Join only direct, live thread summaries. Cached projects remain identifiable while offline.
  const rows = projects.flatMap((project) => {
    const machine = machines.get(project.environmentId);
    if (!machine || project.archivedAt != null || project.isScratch) return [];
    return [{ ref: scopeProjectRef(project.environmentId, project.id), details: project, machine }];
  });
  const conversations = threads.flatMap((thread) => {
    if (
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
        status: statusFor(resolveThreadListStatus(thread)),
      },
    ];
  });
  return { ready: isReady && bootstrapped, machines, projects: indexProjects(rows, conversations) };
}
